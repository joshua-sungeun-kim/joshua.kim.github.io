// 플레이어, 양, 맹수, 골리앗, 투석 판정
import { T, G, V, clamp, lerp, damp, dampAngle, angleTo, rand, dist2, smooth, wait } from './state.js';
import { U, puff, ring, shake, post, scene } from './engine.js';
import { ground, onGround, collide } from './world.js';
import { humanoid, beast, MAT, mesh, part, surface } from './models.js';
import { Rig, animBeast, dirOf } from './motion.js';
import { prop } from './assets.js';
import { Sling, stoneMesh, flyStone } from './sling.js';
import { play, cry, bark } from './audio.js';
import { I, pressed } from './input.js';
import { ui } from './ui.js';

const DIFF = { easy: .45, normal: 1, hard: 1.6 };
export const slowmo = (s, secs) => { G.slow = s; G.slowT = secs; };
export const has = k => (G.save.skills || []).includes(k); // 고른 은사
const full = () => has('quick') ? .58 : .78; // 물매가 다 돌아가는 데 걸리는 시간
const flat = (a, b) => V(b.x - a.x, 0, b.z - a.z);
const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

/* ---------- 투석 ---------- */
function throwStone(from, vel, dmg, perfect) { const m = stoneMesh(perfect); m.position.copy(from); G.level.add(m); G.stones.push({ m, p: from.clone(), v: vel, t: 0, dmg, perfect }); }
const seg = V(), rel = V();
function segHit(a, b, c, r) { seg.copy(b).sub(a); const l = seg.lengthSq(), t = l ? clamp(rel.copy(c).sub(a).dot(seg) / l) : 0; return rel.copy(a).addScaledVector(seg, t).distanceTo(c) < r ? t : -1; }
export function updateStones(dt) {
  for (const s of [...G.stones]) {
    s.t += dt; const a = s.p.clone(); s.v.y -= 9 * dt; s.p.addScaledVector(s.v, dt); s.m.position.copy(s.p); flyStone(s.m, s.v, s.t);
    if (Math.random() < (s.perfect ? .6 : .3)) puff(s.p, 1, { color: s.perfect ? 0xffc860 : 0xf2e2c0, size: s.perfect ? .09 : .07, life: .28, speed: .1, up: .05, add: 1, alpha: .5, spread: .05 });
    let best = null; for (const e of [...G.enemies, ...(G.targets || [])]) { if (e.gone || e.hp <= 0 || s.past?.has(e)) continue; for (const q of e.points()) { const t = segHit(a, s.p, q.p, q.r + .09); if (t >= 0 && (!best || t < best.t)) best = { t, e, q }; } }
    if (best) { best.e.hit(s.dmg, { part: best.q.part, at: s.p.clone(), from: G.player.pos, stone: true, perfect: s.perfect }); }
    if (best && s.perfect && has('pierce') && !best.e.boss && (s.past ||= new Set()).size < 2) { s.past.add(best.e); best = null; }
    const floor = s.p.y < ground(s.p.x, s.p.z); if (floor) { puff(s.p, 7, { size: .4, speed: 1.6, up: 1.6 }); play('stone', s.p); }
    if (best || floor || s.t > 3) { G.level.remove(s.m); G.stones.splice(G.stones.indexOf(s), 1); }
  }
}
export class Jar {
  constructor(x, z) { this.hp = 1; this.g = new T.Group(); this.g.position.copy(onGround(x, z)); this.pot = prop('gear', '^jar$'); this.pot.traverse(o => o.material && surface(o.material)); this.pot.scale.setScalar(1.05); const rock = prop('rockC', '_near$'); rock.traverse(o => o.material && surface(o.material)); rock.scale.set(1.25, 1.75, 1.6); rock.position.y = -.08; this.pot.position.y = .76; this.g.add(rock, this.pot); G.level.add(this.g); this.pos = this.g.position; G.obstacles.push({ x, z, r: .6 }); }
  points() { const p = this.pos.clone(); p.y += 1.12; return [{ p, r: .38, part: 'body' }]; }
  hit(d, o) { this.hp = 0; this.gone = true; this.g.remove(this.pot); play('jar', this.pos); puff(o.at, 16, { color: 0xb06a40, size: .22, speed: 3.4, up: 3, grav: 9, alpha: 1 }); }
}

/* ---------- 충격파 ---------- */
let hopped = false; const hopTip = () => { if (!hopped) { hopped = true; ui.toast(I.touch ? '땅을 울리는 공격은 점프로 뛰어넘으세요' : '땅을 울리는 공격은 Space로 뛰어넘으세요', 4); } };
export function wave(pos, max, spd, dmg, color = 0xffb060) { G.waves.push({ p: pos.clone(), r: .5, max, spd, dmg, done: false }); ring(pos, max, max / spd, color); puff(pos, 34, { size: 1.5, speed: 7, up: 2.2, life: 1, spread: .6, grow: 2 }); shake(.55); play('slam', pos); }
export function updateWaves(dt) { for (const w of [...G.waves]) { w.r += w.spd * dt; const d = dist2(w.p, G.player.pos); if (!w.done && d < w.r && d > w.r - w.spd * dt * 2 - .7) { w.done = true; if (G.player.lift > .25) { G.player.gain(10); play('slow'); } else G.player.hurt(w.dmg, w.p, { knock: 7 }); } if (w.r > w.max) G.waves.splice(G.waves.indexOf(w), 1); } }

/* ---------- 다윗 ---------- */
export class Player {
  constructor() {
    this.B = humanoid('david'); this.rig = new Rig(this.B); this.root = this.B.root; scene.add(this.root); this.pos = this.root.position; this.vel = V(); this.max = 100;
    this.lamp = new T.PointLight(0xffb468, 0, 15, 1.6); scene.add(this.lamp); this.harp = this.makeHarp(); this.sling = new Sling(); this.reset();
  }
  makeHarp() { const g = new T.Group(), a = new T.TorusGeometry(.17, .017, 7, 22, Math.PI); g.add(mesh([part(a, 0x9a6a30, [0, 0, 0], [0, 0, Math.PI]), part(new T.CylinderGeometry(.015, .015, .42, 7), 0x9a6a30, [0, .15, 0], [0, 0, 1.57]), part(new T.CylinderGeometry(.014, .014, .16, 7), 0x9a6a30, [.17, .07, 0]), part(new T.CylinderGeometry(.014, .014, .16, 7), 0x9a6a30, [-.17, .07, 0]), ...[-3, -2, -1, 0, 1, 2, 3].map(i => part(new T.CylinderGeometry(.0022, .0022, .28, 4), 0xf5e3b0, [i * .038, .01, 0]))])); g.visible = false; this.B.torso.add(g); g.position.set(0, .12, .3); return g; }
  reset() { Object.assign(this, { hp: this.max, stam: 100, praise: this.praise || 0, yaw: Math.PI, st: 'free', t: 0, ph: 0, sp: 0, aiming: false, charge: 0, hold: 0, inv: 0, combo: 0, comboT: 0, spin: 0, throwT: 0, target: null, smooth: this.smooth || 0, vy: 0, harpT: 0, stamWait: 0, lock: null, bufMelee: 0, bufDodge: 0, bufJump: 0, air: false, lift: 0, landT: 9, landV: 0 }); this.vel.set(0, 0, 0); this.root.rotation.set(0, 0, 0); this.was = 'free'; this.thrown = 0; this.rig.reset(); }
  place(p, yaw = Math.PI) { this.pos.copy(p); this.pos.y = ground(p.x, p.z); this.yaw = this.root.rotation.y = yaw; G.cam.yaw = yaw; G.cam.pitch = .16; G.cam.snap = true; this.vel.set(0, 0, 0); this.air = false; this.lift = this.vy = 0; this.rig.reset(); this.was = 'free'; U.uPlayer.value.copy(this.pos); }
  isPerfect() { return this.aiming && this.hold > full() && this.hold < full() + .28; }
  isPerfect0() { return this.hold > full() && this.hold < full() + .28; }
  gain(n) { if (has('thanks')) n *= 1.5; const b = this.praise; this.praise = Math.min(100, this.praise + n); if (b < 100 && this.praise >= 100) ui.toast(I.touch ? '찬양이 준비되었습니다' : '찬양 준비 완료 (R)'); }
  forward() { return V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  findTarget(cone = .16) { const c = G.cam, o = c.pos, d = c.dir; let best = null, bs = cone; for (const e of [...G.enemies, ...(G.targets || [])]) { if (e.gone || e.hp <= 0) continue; for (const q of e.points()) { const v = q.p.clone().sub(o), L = v.length(); if (L > 58 || dist2(q.p, this.pos) < 1) continue; let a = v.normalize().angleTo(d); if (a > cone) continue; a -= q.weak ? .05 : q.part === 'head' ? .012 : 0; if (a < bs) { bs = a; best = { e, q, L }; } } } return best; }
  update(dt) {
    const act = G.mode === 'play' && this.st !== 'down'; this.t += dt; this.inv -= dt; this.comboT -= dt; this.throwT -= dt; this.harpT -= dt; this.stamWait -= dt; this.bufMelee -= dt; this.bufDodge -= dt; this.bufJump -= dt; this.landT += dt;
    this.max = has('water') ? 125 : 100; if (act && has('water')) this.hp = Math.min(this.max, this.hp + 1.2 * dt);
    if (this.stamWait < 0) this.stam = Math.min(100, this.stam + 34 * dt); if (!G.enemies.some(e => !e.gone) && act) this.hp = Math.min(this.max, this.hp + 3 * dt);
    if (act) { if (pressed('melee')) this.bufMelee = .25; if (pressed('dodge')) this.bufDodge = .25; if (pressed('jump')) this.bufJump = .18; if (pressed('lock')) this.lock = this.lock ? null : this.nearest(26); }
    const cy = G.cam.yaw, mx = act ? I.mx : 0, mz = act ? I.mz : 0, wish = V(Math.sin(cy) * mz - Math.cos(cy) * mx, 0, Math.cos(cy) * mz + Math.sin(cy) * mx), wl = Math.min(1, wish.length());
    const depth = clamp((G.def.water?.y ?? -99) - ground(this.pos.x, this.pos.z), 0, 1); let max = 0, face = null;
    if (this.st === 'free') {
      if (act && !this.air && this.bufDodge > 0 && this.stam > 14) { this.st = 'dodge'; this.t = 0; this.bufDodge = 0; this.stam -= 24; this.stamWait = .5; this.dodgeDir = wl > .1 ? wish.clone().normalize() : this.forward().negate(); this.aiming = false; this.hold = this.charge = 0; play('dodge'); puff(this.pos, 6, { size: .6, speed: 2 }); }
      else if (act && !this.air && this.bufMelee > 0) this.startMelee(); else if (act && !this.air && this.bufJump > 0 && this.harpT <= 0 && this.stam > 6) this.jump(); else if (act && !this.air && pressed('praise') && this.praise >= 100) this.sing();
      const run = I.run && wl > .5 && !this.aiming && this.stam > 1; if (run) { this.stam -= (G.enemies.some(e => !e.gone) ? 13 : 0) * dt; if (this.stam < 2) this.stamWait = 1; }
      max = (this.aiming ? 2.5 : run ? 6.9 : 3.8) * (1 - depth * .4); this.runK = damp(this.runK || 0, run ? 1 : 0, 6, dt);
      if (act && I.aim && this.throwT < .12) { if (!this.aiming) { this.aiming = true; this.hold = 0; } this.hold += dt; this.charge = clamp(this.hold / full()); const b = Math.floor(this.spin / 6.283); this.spin += dt * lerp(9, 23, this.charge); if (Math.floor(this.spin / 6.283) > b) play('whirl'); face = cy; } else if (this.aiming) { this.aiming = false; if (act) this.release(); this.hold = this.charge = 0; }
      if (this.harpT > 0) max = 0;
    }
    if (this.st === 'dodge') { const k = 1 - this.t / .6; this.vel.copy(this.dodgeDir).multiplyScalar(3.4 + 6.8 * Math.max(0, k)); face = Math.atan2(this.dodgeDir.x, this.dodgeDir.z); if (this.t > .6) this.st = 'free'; }
    else if (this.st === 'melee') { this.vel.multiplyScalar(Math.exp(-9 * dt)); if (!this.struck && this.t > SWING[this.combo].hit) this.strike(); if (this.struck && this.t > SWING[this.combo].hit + .16) { this.comboT = .5; if (act && this.bufMelee > 0) this.startMelee(); else if (this.t > SWING[this.combo].end || (wl > .3 && this.t > SWING[this.combo].hit + .22)) this.st = 'free'; } }
    else if (this.st === 'hurt') { this.vel.multiplyScalar(Math.exp(-5 * dt)); if (this.t > .38) this.st = 'free'; }
    else if (this.st === 'down') this.vel.multiplyScalar(Math.exp(-6 * dt)); else { const grab = this.air ? 2.6 : 11; this.vel.x = damp(this.vel.x, wish.x * max, grab, dt); this.vel.z = damp(this.vel.z, wish.z * max, grab, dt); if (wl > .08 && max && face === null) face = Math.atan2(wish.x, wish.z); }
    if (this.walkTo && G.mode === 'cine') { const d = flat(this.pos, this.walkTo.p), L = d.length(); if (L < .25) { this.walkTo = null; this.vel.set(0, 0, 0); } else { d.setLength(this.walkTo.v); this.vel.copy(d); face = Math.atan2(d.x, d.z); } }
    if (this.faceYaw != null && G.mode === 'cine' && !this.walkTo) face = this.faceYaw;
    if (face !== null) this.yaw = dampAngle(this.yaw, face, this.st === 'dodge' ? 30 : 10, dt);
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; collide(this.pos); this.fly(dt); this.root.rotation.y = this.yaw; U.uPlayer.value.copy(this.pos);
    this.target = this.aiming ? this.findTarget() : null; this.animate(dt, depth);
    if (this.lock && (this.lock.gone || this.lock.hp <= 0 || dist2(this.lock.pos, this.pos) > 34)) this.lock = null;
    const L = (G.chapter === 2 || G.night) && !this.carry ? 17 + Math.sin(G.time * 11) * 1.6 + Math.sin(G.time * 23) : 0; this.lamp.intensity = L; this.lamp.position.set(this.pos.x - Math.sin(G.cam.yaw - .5) * 1.5, this.pos.y + 2.5, this.pos.z - Math.cos(G.cam.yaw - .5) * 1.5); // 카메라 쪽에서 비춰 밤에도 다윗이 또렷하다
  }
  jump() { this.bufJump = 0; this.air = true; this.vy = 6.2; this.stam -= 8; this.stamWait = Math.max(this.stamWait, .35); this.lead = Math.cos(this.ph) > 0 ? 1 : -1; this.rig.blendFrom(.12); play('jump'); puff(this.pos, 5, { size: .5, speed: 1.4, up: .6, alpha: .3 }); }
  fly(dt) { // 뛰어오른 동안에는 중력을 따르고, 내려올 때 조금 더 빨리 떨어져 묵직하게 착지한다
    const g = ground(this.pos.x, this.pos.z); if (!this.air) { this.pos.y = damp(this.pos.y, g, 22, dt); this.lift = 0; return; }
    if (G.mode !== 'play') this.vy = Math.min(this.vy, 0); const a = this.vy > 0 ? 16 : 21; this.pos.y += this.vy * dt - a * dt * dt / 2; this.vy -= a * dt; this.lift = Math.max(0, this.pos.y - g);
    if (this.pos.y <= g && this.vy <= 0) { this.landV = clamp(-this.vy / 8); this.pos.y = g; this.air = false; this.vy = this.lift = this.landT = 0; this.rig.blendFrom(.14); const wet = (G.def.water?.y ?? -99) > g + .1; play(wet ? 'splash' : 'land'); puff(this.pos, wet ? 14 : 9, wet ? { color: 0xdcecf0, size: .24, speed: 2.4, up: 3, grav: 9, alpha: .8 } : { size: .55, speed: 1.9, up: .5, alpha: .35 }); }
  }
  nearest(r) { let b = null; for (const e of G.enemies) if (!e.gone && e.hp > 0) { const d = dist2(e.pos, this.pos); if (d < r) { r = d; b = e; } } return b; }
  startMelee() { this.bufMelee = 0; this.st = 'melee'; this.t = 0; this.struck = false; this.aiming = false; this.hold = this.charge = 0; this.combo = this.comboT > 0 ? (this.combo + 1) % 3 : 0; const e = this.nearest(4.2); if (e) this.yaw = yawTo(this.pos, e.pos); this.vel.copy(this.forward()).multiplyScalar(e ? 5.5 : 3.5); play('swing'); if (G.enemies.length) bark('kiai', null, this.combo === 2 ? 1 : .75); const S = SWING[this.combo]; this.rig.play(S.clip, { from: S.from, to: S.to, dur: S.dur, mirror: S.mirror, fade: .12, out: .3 }); }
  strike() { this.struck = true; for (const e of [...G.enemies, ...(G.targets || [])]) { if (e.gone || e.hp <= 0) continue; if (dist2(e.pos, this.pos) < 1.75 + (e.rad || .5) && Math.abs(angleTo(this.yaw, yawTo(this.pos, e.pos))) < 1.35) { const at = e.pos.clone().lerp(this.pos, .4); at.y = this.pos.y + 1; e.hit((this.combo === 2 ? 20 : 12) * (has('staff') ? 1.35 : 1), { part: 'body', at, from: this.pos, melee: true, heavy: this.combo === 2 }); if (this.combo === 2 && has('hook') && e.poise && e.st !== 'stagger' && e.st !== 'flee') { if (e.boss) e.pz += 60; else { e.set('stagger'); e.stun = 1.2; } } shake(.16); slowmo(.12, .05); } } }
  release() {
    const perfect = this.isPerfect0(), c = this.charge, tgt = this.findTarget(), from = this.pos.clone().add(V(0, 1.75, 0)).addScaledVector(this.forward(), .45), spd = lerp(30, 56, c); let aim, vel = V();
    if (tgt) { aim = tgt.q.p.clone(); const t = aim.distanceTo(from) / spd; if (tgt.e.vel) aim.addScaledVector(tgt.e.vel, t * .85); aim.y += 4.5 * t * t; } else { const d = G.cam.dir; aim = G.cam.pos.clone().addScaledVector(d, 60); for (let s = 4; s < 60; s += 1.5) { const q = G.cam.pos.clone().addScaledVector(d, s); if (q.y < ground(q.x, q.z)) { aim = q; break; } } const t = aim.distanceTo(from) / spd; aim.y += 4.5 * t * t; }
    vel.copy(aim).sub(from).setLength(spd); throwStone(from, vel, (perfect ? 38 : lerp(9, 26, c)) * (has('arm') ? 1.25 : 1), perfect); if (perfect) G.stats.perfects = (G.stats.perfects || 0) + 1; this.throwT = .3; this.lastPerfect = perfect; G.stats.throws++; play('throw'); if (G.enemies.length && !(perfect && bark('take', null, .6)) && c > .35) bark('kiai', null, .7); if (perfect) { play('perfect'); shake(.1); }
  }
  sing() { this.praise = 0; this.harpT = 1.25; this.inv = 1.5; this.hp = Math.min(this.max, this.hp + (has('song') ? 125 : 50)); post.grace.value = 1; play('grace'); ring(this.pos, 15, 1, 0xffd27a); puff(this.pos, 60, { color: 0xffd27a, size: .22, life: 1.8, speed: 6, up: 3.5, add: 1, alpha: 1, spread: .7 }); for (const e of G.enemies) if (!e.gone && dist2(e.pos, this.pos) < 15) e.awe?.(); }
  parry(e) { // 덮치는 순간 지팡이로 쳐내면 상대가 크게 휘청인다
    G.stats.parries = (G.stats.parries || 0) + 1; this.inv = .5; this.gain(18); if (has('ward')) this.hp = Math.min(this.max, this.hp + 10); const at = this.pos.clone().addScaledVector(this.forward(), .9).add(V(0, 1.15, 0)); puff(at, 34, { color: 0xffe2a0, size: .16, speed: 8, up: 4, life: .45, add: 1, alpha: 1, grav: 9 }); ring(this.pos, 4.5, .35, 0xffd890); play('parry'); shake(.5); slowmo(.12, .32); post.focus.value = .7; e.parried?.(this.pos); bark('nope', null, .8) || bark('kiai'); G.onParry?.();
  }
  hurt(dmg, from, o = {}) {
    if (G.mode !== 'play' || this.st === 'down') return false;
    if (this.st === 'dodge' && this.t < .46) { if (!this.evaded || G.time - this.evaded > .6) { this.evaded = G.time; slowmo(.28, .55); play('slow'); this.gain(14); post.focus.value = 1; } return false; }
    if (o.by && this.st === 'melee' && this.t < (has('ward') ? .34 : .24) && Math.abs(angleTo(this.yaw, yawTo(this.pos, from))) < 1.5) { this.parry(o.by); return false; }
    if (this.inv > 0) return false; dmg *= DIFF[G.save.level]; this.hp -= dmg; G.stats.hits++; this.inv = .75; post.hurt.value = 1; shake(.45); play('hurt'); const k = flat(from, this.pos); if (k.lengthSq() < .01) k.set(0, 0, 1); this.vel.copy(k.setLength(o.knock || 5)); const hy = Math.atan2(k.x, k.z) - this.yaw; this.rig.hit(Math.sin(hy) * 6.5, Math.cos(hy) * 6.5); this.st = 'hurt'; this.t = 0; this.aiming = false; this.hold = this.charge = 0; this.harpT = 0; puff(this.pos.clone().add(V(0, 1.1, 0)), 8, { size: .5, speed: 3 });
    if (this.hp <= 0) { this.hp = 0; this.st = 'down'; G.onDeath(); } else if (this.hp < this.max * .3) wait(.7).then(() => this.st !== 'down' && G.mode === 'play' && bark('still')); if (G.boss?.kind === 'goliath') bark('gloat', G.boss.pos, this.hp ? .6 : 1); return true;
  }
  animate(dt, depth) {
    const B = this.B, R = this.rig, st = this.st, sp = Math.hypot(this.vel.x, this.vel.z), harp = this.harpT > 0 || !!this.play; this.sp = damp(this.sp, sp, 14, dt); this.ph = R.ph * 6.283;
    if (st !== this.was) { if (st === 'dodge') R.play('roll', { from: .12, to: .95, dur: .7, fade: .1, out: .18, free: true }); else if (st === 'down') R.play('fall', { from: .1, dur: 1.05, fade: .15, free: true, hold: true }); else if (st === 'hurt' || (this.was === 'melee' && sp > 1.5)) R.stop(.2); this.was = st; }
    if (this.throwT > this.thrown) R.play('throw', { from: .43, to: .76, dur: .46, fade: .11, out: .3, upper: sp > .8 ? 1 : .45 }); else if (this.aiming && R.act?.c.name === 'throw') R.stop(.18); this.thrown = this.throwT;
    if (R.steps && st === 'free' && !this.air) { play(depth > .1 ? 'splash' : 'step'); puff(this.pos, depth > .1 ? 7 : sp > 5 ? 3 : 1, depth > .1 ? { color: 0xdcecf0, size: .2, speed: 1.6, up: 2.6, grav: 9, alpha: .8 } : { size: .45, speed: .7, up: .5, alpha: .25 }); }
    const p = {}, jog = smooth(1.8, 3.2, sp), busy = !!R.act && !R.act.upper; let k = 12;
    if (!busy) { p.armL = [lerp(-.32, .06 + Math.sin(this.ph) * .2, jog), 0, lerp(.16, .34, jog), lerp(.92, .8, jog)]; p.foreL = [lerp(-1.3, -.62, jog), 0, 0, lerp(.92, .8, jog)]; } // 달릴 때는 지팡이 든 팔을 벌려 몸과 망토를 비킨다
    if (this.air && !busy) { // 떠오를 때 한쪽 무릎을 끌어올리고, 내려올 때 다리를 뻗어 디딜 준비를 한다
      const f = smooth(2.5, -4, this.vy), go = clamp(sp / 4), a = this.lead > 0 ? 'L' : 'R', b = a === 'L' ? 'R' : 'L'; k = 16;
      p['leg' + a] = [lerp(lerp(-.75, -1.15, go), lerp(-.5, -.8, go), f), 0, 0]; p['shin' + a] = [lerp(1.35, .55, f), 0, 0]; p['leg' + b] = [lerp(lerp(-.35, .5, go), lerp(-.12, .32, go), f), 0, 0]; p['shin' + b] = [lerp(lerp(.95, .8, go), lerp(.4, .7, go), f), 0, 0];
      p.torso = [lerp(.14, .2, f), 0, 0, .7]; p.armR = [lerp(-.9, -.35, f), 0, lerp(-.45, -.8, f)]; p.foreR = [-.7, 0, 0]; p.armL = [lerp(-.35, .05, f), 0, lerp(.5, .7, f)];
    }
    if (st === 'down' && this.t > .5) { k = 6; p.armL = [-.25, 0, .7]; p.foreL = [-.35, 0, 0]; p.armR = [-.2, 0, -.6]; p.foreR = [-.4, 0, 0]; }
    if (this.aiming) { k = 15; Object.assign(p, { torso: [-.06, -.55, 0, .85], armR: [-2.45 + Math.cos(this.spin) * .08, 0, -.62 + Math.sin(this.spin) * .08], foreR: [-.75 + Math.sin(this.spin) * .15, 0, .25 + Math.cos(this.spin) * .15], handR: [0, 0, 0], armL: [-.75, 0, .42], foreL: [-.35, 0, 0] }); }
    if (harp) { const t = G.time, a = Math.sin(t * 2.1), f = Math.sin(t * 6.3) * (.5 + .5 * Math.sin(t * .9)); Object.assign(p, { armL: [-.75, .4, .1], foreL: [-1.3 + a * .03, 0, 0], armR: [-.9 + a * .06, -.3, 0], foreR: [-1.2 + f * .09, a * .08, 0], handR: [f * .16, 0, a * .1], head: [.25 + a * .03, .15 + Math.sin(t * .6) * .08, Math.sin(t * 1.05) * .05] }); }
    if (this.custom) Object.assign(p, this.custom);
    if (this.carry) Object.assign(p, { armL: [-.75, 0, .42], foreL: [-2.15, 0, -.35], armR: [-.75, 0, -.42], foreR: [-2.15, 0, .35] });
    // 시선: 겨눈 적이나 가까운 적, 없으면 카메라가 보는 쪽
    const gs = Math.sin(G.time * 5.2) * (.6 + .4 * Math.sin(G.time * 1.3)), grip = harp ? [[.2, .2, .27], [-.02 + gs * .07, .2 + Math.cos(G.time * 5.2) * .02, .41]] : null; let look = [0, 0]; if (G.mode === 'play' && st === 'free' && !harp) { const e = this.lock || this.nearest(13); let y = angleTo(this.yaw, e ? yawTo(this.pos, e.pos) : G.cam.yaw); if (Math.abs(y) > 2.1) y = 0; look = this.aiming ? [.5 + y * .5, -G.cam.pitch * .6] : [y * (e ? .9 : .6), e ? .05 : -G.cam.pitch * .35]; } else if (this.custom) look = [.5, .05];
    // 지팡이: 서 있을 때는 세우고, 달릴 때는 앞으로 눕히고, 휘두를 때는 궤적을 따라간다
    const hold = []; if (!harp && !this.carry) { const S = SWING[this.combo]; if (st === 'melee') { const [y, x] = S.path(this.t); hold.push({ side: 'L', prop: B.staff, dir: dirOf(y, x, aimD), k: 40, both: S.both, wrist: 1.5 }); } else if (st === 'down') hold.push({ side: 'L', prop: B.staff, dir: dirOf(1.1, 0, aimD), k: 5 }); else hold.push({ side: 'L', prop: B.staff, dir: this.aiming ? dirOf(.7, 1.3, aimD) : dirOf(lerp(.05, -.24, jog), lerp(1.5, .16, jog), aimD), slide: jog * .16, k: st === 'dodge' ? 5 : 10 }); }
    R.update(dt, { pos: this.pos, yaw: this.yaw, vel: this.vel, ov: p, k, look, hold, grip, lean: st === 'hurt' ? .3 : 1, air: this.air, sink: this.landT < .34 ? Math.sin(Math.PI * Math.min(1, this.landT / .34) ** .6) * .17 * this.landV : 0 });
    this.harp.visible = harp; B.staff.visible = !harp && !this.carry; const aim = this.aiming || !!this.custom; if (this.custom) this.spin += dt * 20;
    this.sling.g.visible = B.staff.visible; this.sling.update(dt, { hand: R.fist('R', this.pos, this.yaw, handAt), yaw: this.yaw, pos: this.pos, whirl: aim, angle: this.spin, rate: this.custom ? 20 : lerp(9, 23, this.charge), charge: this.custom ? 1 : this.charge, perfect: aim ? this.isPerfect() : this.lastPerfect, thrown: this.throwT > 0, run: jog });
    B.cape.rotation.x = damp(B.cape.rotation.x, st === 'dodge' || st === 'down' ? .12 : clamp(sp / 7.8) * .55 + .04 + (this.air ? clamp(-this.vy / 7, -.15, .6) : 0) + Math.sin(this.ph * 2) * .035 * clamp(sp / 4), 7, dt);
  }
}
const handAt = V(), aimD = V(), key = (t, K) => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], u = clamp((t - a[0]) / (b[0] - a[0])), e = u * u * (3 - 2 * u); return [lerp(a[1], b[1], e), lerp(a[2], b[2], e)]; };
// 지팡이 3연타: 클립 구간, 맞는 시점, 지팡이 끝의 궤적 [시각, 좌우각, 올려본각]
const SIDE = [[0, -2, .55], [.09, -1.7, .25], [.18, .1, .02], [.29, 1.35, -.05], [.5, 1.6, -.15]], SWING = [
  { clip: 'swing', from: .25, to: .68, dur: .46, hit: .16, end: .5, both: .3, path: t => key(t, SIDE) },
  { clip: 'swing', mirror: true, from: .25, to: .68, dur: .46, hit: .15, end: .5, both: -.3, path: t => { const [y, x] = key(t, SIDE); return [-y, x]; } },
  { clip: 'chop', from: .45, to: .95, dur: .5, hit: .2, end: .58, both: .32, path: t => key(t, [[0, 0, 2.1], [.1, 0, 2], [.21, 0, .15], [.3, 0, -.45], [.6, 0, .1]]) },
];

/* ---------- 양 ---------- */
export class Sheep {
  constructor(x, z, kind = 'sheep') { this.b = beast(kind); this.root = this.b.root; this.pos = this.root.position; this.pos.copy(onGround(x, z)); this.home = this.pos.clone(); this.yaw = rand(6.28); this.st = 'graze'; this.t = rand(3); this.sp = 0; this.ph = rand(6); this.kind = kind; this.goal = null; this.baa = rand(3, 12); this.root.scale.multiplyScalar(rand(.94, 1.1)); G.level.add(this.root); G.sheep.push(this); }
  sound() { play(this.kind === 'lamb' ? 'lamb' : 'baa', this.pos); }
  update(dt) {
    this.t -= dt; this.baa -= dt; if (this.baa < 0) { this.baa = rand(7, 20); this.sound(); } let want = 0, look = 0; const P = G.player;
    if (this.st === 'graze' || this.st === 'penned') { if (this.t < 0) { this.t = rand(2, 7); const r = this.st === 'penned' ? 5 : 4, a = rand(6.28), c = this.st === 'penned' ? V() : this.home; this.goal = Math.random() < .55 ? V(c.x + Math.cos(a) * rand(r), 0, c.z + Math.sin(a) * rand(r)) : null; } if (this.goal && dist2(this.goal, this.pos) > .5) want = 1; else this.goal = null; }
    else if (this.st === 'script') want = this.want || 0;
    else if (this.st === 'follow') { const i = G.sheep.filter(s => s.st === 'follow').indexOf(this), d = dist2(this.pos, P.pos), keep = 2.2 + i * .75; this.goal = P.pos; want = d > keep ? clamp((d - keep) * .9, .6, 8.2) : 0; if (d > 42) want = 9; if (G.fold && dist2(this.pos, V(0, 0, 9.5)) < 5) { this.st = 'enter'; this.gate = false; } }
    else if (this.st === 'enter') { this.goal = this.gate ? V(0, 0, 2) : V(0, 0, 8.6); want = 3.4; if (dist2(this.pos, this.goal) < 1.3) { if (this.gate) { this.st = 'penned'; this.t = 0; this.sound(); G.onPenned?.(this); } this.gate = true; } }
    if (this.goal && want) this.yaw = dampAngle(this.yaw, yawTo(this.pos, this.goal), 6, dt); this.sp = damp(this.sp, want, 5, dt); this.pos.x += Math.sin(this.yaw) * this.sp * dt; this.pos.z += Math.cos(this.yaw) * this.sp * dt;
    for (const s of G.sheep) if (s !== this) { const dx = this.pos.x - s.pos.x, dz = this.pos.z - s.pos.z, d = Math.hypot(dx, dz); if (d < .95 && d > .01) { this.pos.x += dx / d * (.95 - d) * .3; this.pos.z += dz / d * (.95 - d) * .3; } }
    if (this.st === 'penned') { const r = Math.hypot(this.pos.x, this.pos.z); if (r > 6.3) { this.pos.x *= 6.3 / r; this.pos.z *= 6.3 / r; } }
    this.pos.y = ground(this.pos.x, this.pos.z); this.root.rotation.y = this.yaw; const eat = (this.st === 'graze' || (this.st === 'script' && this.eat)) && !want && this.sp < .2; animBeast(this.b, dt, this.sp, this.yaw, { neck: eat ? .95 : 0, chew: eat, look: this.st === 'follow' && !want ? clamp(angleTo(this.yaw, yawTo(this.pos, P.pos)), -1, 1) : look, roll: this.lie ? .25 : 0, crouch: this.lie ? 1.6 : 0 });
  }
}

/* ---------- 맹수 ---------- */
const ATK = {
  lunge: { wind: .58, dur: .46, spd: 13, dmg: 14, min: 2.5, max: 7.5, rec: .95 }, bite: { wind: .42, dur: .26, spd: 6, dmg: 12, min: 0, max: 3, rec: .8 },
  swipe: { wind: .62, dur: .3, spd: 6, dmg: 22, min: 0, max: 4, rec: .9 }, charge: { wind: .95, dur: 1.25, spd: 12.5, dmg: 26, min: 6, max: 20, rec: 1.4 }, slam: { wind: .95, dur: .2, spd: 0, dmg: 24, min: 0, max: 8, rec: 1.5, wave: 9.5 }, pounce: { wind: .7, dur: .62, spd: 15.5, dmg: 24, min: 5, max: 13, rec: 1, wave: 5 }, rush: { wind: .5, dur: .42, spd: 15, dmg: 13, min: 3, max: 11, rec: .5, next: 'rush2' }, rush2: { wind: .42, dur: .42, spd: 15, dmg: 15, min: 99, max: 99, rec: 1.15 }, combo: { wind: .5, dur: .3, spd: 9, dmg: 16, min: 0, max: 5, rec: .22, next: 'swipe' },
};
const LEAP = { lunge: 1, rush: 1, rush2: 1 };
const KIND = { alpha: { hp: 760, walk: 2.9, run: 7.6, rad: .95, tall: 1.9, atk: ['rush', 'rush', 'bite', 'lunge'], poise: 170, cool: 1.05, keep: 5.2 },  wolf: { hp: 58, walk: 2.6, run: 6.6, rad: .75, tall: 1.3, atk: ['lunge', 'bite'], poise: 34, cool: 1.5, keep: 5.5 }, bear: { hp: 400, walk: 2.2, run: 5.4, rad: 1.35, tall: 2.3, atk: ['swipe', 'charge', 'slam'], poise: 190, cool: 1.1, keep: 3.4 }, lion: { hp: 720, walk: 2.7, run: 7.8, rad: 1.15, tall: 2.3, atk: ['combo', 'pounce', 'swipe', 'slam'], poise: 260, cool: .95, keep: 5.5 } };
export class Beast {
  constructor(kind, x, z, o = {}) { Object.assign(this, KIND[kind], { kind, b: beast(kind), st: 'idle', t: 0, sp: 0, ph: rand(6), yaw: 0, vel: V(), pz: 0, cool: rand(.4, 1.6), side: Math.random() < .5 ? -1 : 1, phase: 1, boss: o.boss }); this.max = this.hp; this.root = this.b.root; this.pos = this.root.position; this.pos.copy(onGround(x, z)); this.spawn = this.pos.clone(); this.yaw = yawTo(this.pos, G.player.pos); this.root.rotation.y = this.yaw; if (kind !== 'wolf') this.b.eyes.forEach(e => e.scale.setScalar(1.1)); G.level.add(this.root); G.enemies.push(this); }
  reset() { if (this.st === 'flee' || this.gone) return; this.hp = this.max; this.pos.copy(this.spawn); this.st = 'idle'; this.t = 0; this.cool = 1.5; this.phase = 1; this.pz = 0; }
  points() { const p = this.pos, r = this.b.r; return [{ p: V(p.x, p.y + this.b.base * this.root.scale.y, p.z), r: r[0], part: 'body' }, { p: this.b.head.getWorldPosition(V()).add(V(Math.sin(this.yaw) * .1, .02, Math.cos(this.yaw) * .1)), r: r[1], part: 'head' }]; }
  set(st) { this.st = st; this.t = 0; this.did = this.lit = false; }
  awe() { this.set('stagger'); this.stun = (this.boss ? 2 : 3) + (has('song') ? 1.5 : 0); }
  parried(from) { this.set('stagger'); this.stun = this.boss ? 1.9 : 1.7; this.pz = 0; this.cool = 1; this.sp = 0; this.pos.addScaledVector(flat(from, this.pos).normalize(), .5); this.hp = Math.max(1, this.hp - (this.boss ? 26 : 16)); cry('hurt', this); }
  hit(d, o) {
    if (this.st === 'flee' || this.gone) return; this.prey = null; const head = o.part === 'head'; if (head) d *= 1.35; if (this.st === 'stagger' || this.st === 'recover') d *= 1.2; this.hp -= d; this.pz += d * (o.heavy || o.perfect ? 1.35 : 1); G.player.gain(o.perfect ? 9 : head ? 7 : 4);
    puff(o.at, head || o.perfect ? 16 : 8, { color: 0xffdf9e, size: .2, speed: 4.5, up: 2, life: .35, add: 1, alpha: 1 }); puff(o.at, 5, { color: 0x8d7860, size: .5, speed: 2 }); play('hit', this.pos); shake(o.perfect ? .3 : .12); if (o.perfect || head) { slowmo(.15, .07); if (o.stone) bark('got', null, .45); }
    this.yaw = lerp(this.yaw, this.yaw + rand(-.3, .3), .4); if (this.st === 'idle') this.set('hunt');
    if (this.hp <= 0) { this.hp = 0; this.set('flee'); slowmo(.25, this.boss ? 1 : .22); G.player.gain(12); cry(this.boss && this.kind !== 'alpha' ? 'roar' : 'hurt', this); this.away = yawTo(G.player.pos, this.pos); G.onBeaten?.(this); return; }
    if (this.pz >= this.poise) { this.pz = 0; this.set('stagger'); this.stun = this.boss ? 1.7 : 1; cry('hurt', this); }
    if (this.kind === 'alpha' && this.calls?.length && this.hp < this.max * this.calls[0]) { this.calls.shift(); this.set('roar'); G.onHowl?.(this); }
    if (this.kind === 'lion' && this.phase === 1 && this.hp < this.max * .5) { this.phase = 2; this.set('roar'); }
  }
  update(dt) {
    this.t += dt; this.cool -= dt; this.pz = Math.max(0, this.pz - 7 * dt); const P = G.player, d = dist2(this.pos, P.pos), live = G.mode === 'play' && P.st !== 'down'; let v = 0, turn = 5, want = yawTo(this.pos, P.pos), o = {}, dir = null, fast = this.phase === 2 ? 1.3 : 1;
    switch (this.st) {
      case 'idle': o.crouch = .5; o.neck = .15; if (live && (d < 30 || this.t > 4)) this.set('hunt'); break;
      case 'hunt': {
        if (!live) { v = .6; break; }
        if (this.prey) { const q = dist2(this.pos, this.prey); if (d < 6.5) this.prey = null; else { want = yawTo(this.pos, this.prey); if (q > 11.4) v = this.run * .8; else { o.neck = -.2; o.jaw = .6; G.onPrey?.(dt, this); } break; } } const k = this.keep; if (d > k + 4) v = this.run; else { dir = want + this.side * (d < k - 1 ? 2.1 : 1.35); v = this.walk * fast; turn = 5; if (Math.random() < dt * .25) this.side *= -1; }
        if (this.cool < 0 && G.time - (G.lastAtk || 0) > (this.boss ? 0 : .85)) { const L = this.atk.filter(a => d >= ATK[a].min && d <= ATK[a].max && (a !== 'slam' || this.kind === 'bear' || this.phase === 2)); if (L.length) { this.a = L[Math.random() * L.length | 0]; this.set('wind'); G.lastAtk = G.time; cry(this.kind !== 'wolf' && this.kind !== 'alpha' && Math.random() < .4 ? 'roar' : 'growl', this); bark(G.chapter === 1 ? 'flock' : 'drive', null, .5); } else if (d > k) v = this.run; } break; }
      case 'wind': { const A = ATK[this.a]; if (A.wave) hopTip(); const u = clamp(this.t / A.wind * fast); o.jaw = .5; if (this.a === 'slam') o.pitch = -.8 * smooth(.1, .8, u); else if (this.a === 'swipe' || this.a === 'combo') { o.crouch = .5; o.paw = -.25; o.pawY = .7 * smooth(.2, .7, u); o.spin = .28; o.look = -.2; } else if (this.a === 'bite') { o.crouch = .7; o.neck = -.35; o.coil = .5; } else { o.crouch = 1; o.coil = smooth(0, .7, u); o.neck = .25; } turn = 8; if (this.t > A.wind / fast) { this.set('attack'); if (this.kind === 'wolf' || this.kind === 'alpha') cry('bite', this); } if (!this.lit && this.t > A.wind / fast - .16) { this.lit = true; const h = this.b.head.getWorldPosition(V()); puff(h, 7, { color: 0xffe9b0, size: .3, speed: 1.6, up: .6, life: .2, add: 1, alpha: 1, spread: .1 }); play('glint', this.pos); } break; }
      case 'attack': { const A = ATK[this.a]; v = A.spd * fast; turn = this.a === 'charge' ? 1.1 : .4; o.jaw = .9; const u = clamp(this.t / A.dur); if (this.a === 'swipe' || this.a === 'combo') { o.paw = 1.1; o.pawY = .55 * (1 - u); o.spin = -.4; o.look = .3; o.reach = .15; } else if (this.a === 'bite') { o.neck = .35; o.reach = .3; } else if (this.a === 'pounce' || LEAP[this.a]) { o.air = Math.sin(u * 3.14); o.reach = Math.cos(u * 3.14) * .9; o.pitch = lerp(-.32, .3, u); o.neck = -.1; } else if (this.a === 'charge') o.neck = .3;  const fw = angleTo(this.yaw, want); if (!this.did && A.spd && d < this.rad + .95 && Math.abs(fw) < 1.2) { this.did = true; P.hurt(A.dmg, this.pos, { knock: 7, by: this }); if (this.st !== 'attack') break; } if (this.t > A.dur) { if (A.wave && !G.over) wave(this.pos, A.wave, 11, A.dmg * .8); if (A.next) { this.a = A.next; this.set('wind'); this.t = .2; } else this.set('recover'); } if (A.spd > 9) puff(this.pos, 1, { size: .8, speed: 1 }); break; }
      case 'recover': turn = 1.5; o.neck = .3; if (this.t > ATK[this.a].rec / fast) { this.cool = this.cool > 0 ? this.cool : rand(.5, 1) * KIND[this.kind].cool / fast; this.set('hunt'); } break;
      case 'stagger': turn = 0; o.neck = .7; o.roll = Math.sin(this.t * 14) * .1 * Math.exp(-this.t * 2); o.crouch = .5; if (this.t > (this.stun || 1)) this.set('hunt'); break;
      case 'roar': turn = 4; o.neck = -.5; o.jaw = 1; o.pitch = -.12; if (!this.did && this.t > .4) { this.did = true; cry('roar', this); shake(.7); ring(this.pos, 16, .9, 0xffa050); if (live && d < 9) P.vel.addScaledVector(flat(this.pos, P.pos).normalize(), 12); if (this.boss && this.phase === 2) ui.toast('사자가 분노했습니다. 더 빨라집니다'); } if (this.t > 1.7) this.set('hunt'); break;
      case 'flee': if (this.boss) { turn = 0; o.roll = 1.45; o.neck = .25; if (this.t > 5 && !this.keepBody) this.gone = true; } else { want = this.away; v = this.t < .3 ? 0 : 8.5; turn = 9; o.roll = this.t < .3 ? .4 : 0; if (this.t > 2) { const s = clamp(1 - (this.t - 2) * 2, .001); this.root.scale.multiplyScalar(s); } if (this.t > 2.6) { this.gone = true; this.root.visible = false; } } break;
    }
    if (turn) this.yaw = dampAngle(this.yaw, want, turn, dt); this.sp = damp(this.sp, v, this.st === 'attack' ? 26 : 7, dt); const a = dir ?? this.yaw; this.vel.set(Math.sin(a) * this.sp, 0, Math.cos(a) * this.sp); this.pos.addScaledVector(this.vel, dt);
    if (this.st !== 'flee') { for (const e of G.enemies) if (e !== this && !e.gone) this.push(e.pos, this.rad + e.rad * .8); this.push(P.pos, this.rad + .15); collide(this.pos, this.rad * .6); }
    this.pos.y = damp(this.pos.y, ground(this.pos.x, this.pos.z) + (this.st === 'attack' && this.a === 'pounce' ? Math.sin(clamp(this.t / .62) * 3.14) * 1.9 : this.st === 'attack' && LEAP[this.a] ? Math.sin(clamp(this.t / .46) * 3.14) * .55 : 0), 24, dt); this.root.rotation.y = this.yaw; animBeast(this.b, dt, this.sp, this.yaw, o, a); const g = this.st === 'wind' ? 2 + Math.sin(this.t * 30) : 1; this.b.eyes.forEach(e => e.scale.setScalar(g));
  }
  push(p, r) { const dx = this.pos.x - p.x, dz = this.pos.z - p.z, d = Math.hypot(dx, dz); if (d < r && d > .01) { this.pos.x += dx / d * (r - d) * .5; this.pos.z += dz / d * (r - d) * .5; } }
}

/* ---------- 골리앗 ---------- */
const qa = new T.Quaternion(), qb = new T.Quaternion(), qc = new T.Quaternion().setFromEuler(new T.Euler(1.42, 0, 0));
const GA = {
  sweep: { wind: .85, dur: .3, rec: 1.15, dmg: 24, min: 0, max: 6 }, thrust: { wind: .75, dur: .28, rec: .95, dmg: 26, min: 3, max: 9 }, stomp: { wind: 1, dur: .22, rec: 1.45, dmg: 22, min: 0, max: 9 },
  javelin: { wind: .95, dur: .25, rec: 1, dmg: 20, min: 9, max: 40 }, leap: { wind: .8, dur: .85, rec: 1.6, dmg: 28, min: 7, max: 20 }, bash: { wind: .55, dur: .3, rec: .9, dmg: 18, min: 0, max: 4 }, slash2: { wind: .6, dur: .26, rec: .3, dmg: 20, min: 0, max: 5.5, next: 'sweep' },
};
export class Goliath {
  constructor(x, z) { this.b = humanoid('goliath'); this.rig = new Rig(this.b, { scale: 1.65, gait: [['heavy', 0], ['walk', .9], ['jog', 2.2]], stretch: 1.25 }); this.root = this.b.root; this.root.scale.setScalar(1.65); this.pos = this.root.position; this.pos.copy(onGround(x, z)); this.spawn = this.pos.clone(); Object.assign(this, { hp: 270, max: 270, phase: 1, st: 'stand', t: 0, yaw: 0, sp: 0, ph: 0, vel: V(), rad: 1.1, tall: 3.6, cool: 1.5, boss: true, kind: 'goliath' }); const s = new T.Sprite(new T.SpriteMaterial({ color: 0xffd070, transparent: true, depthTest: false, fog: false, blending: T.AdditiveBlending, map: glow() })); s.position.set(0, .2, .13); s.scale.setScalar(.15); s.visible = false; this.b.head.add(s); this.mark = s; G.level.add(this.root); G.enemies.push(this); }
  set(s) { this.st = s; this.t = 0; this.did = false; }
  reset() { this.pos.copy(this.spawn); this.hp = this.max; this.cool = 1.5; this.rig.reset(); this.sink = 0; if (this.phase < 4) this.set('hunt'); else this.set('final'); }
  headPos() { return this.b.head.getWorldPosition(V()).add(V(Math.sin(this.yaw) * .12, .3, Math.cos(this.yaw) * .12)); }
  points() { const p = this.pos, fin = this.phase === 4; if (fin) return [{ p: this.headPos(), r: .42, part: 'head', weak: true }, { p: V(p.x, p.y + 1.9, p.z), r: .62, part: 'body' }]; return [{ p: this.headPos(), r: .32, part: 'head' }, { p: V(p.x, p.y + 2.1, p.z), r: .62, part: 'body' }, { p: V(p.x, p.y + 1.05, p.z), r: .5, part: 'legs' }]; }
  awe() { if (this.phase < 4) { this.damage(18); if (this.st !== 'broken') { this.set('stagger'); } } }
  hit(d, o) {
    if (this.st === 'dead' || this.st === 'broken') return; const head = o.part === 'head';
    if (this.phase === 4) { if (head && o.stone) { this.set('dead'); G.onFinal(o); } else { play('clang', this.pos); ui.toast('갑옷이 아니라 이마를 노리세요'); } return; }
    const front = Math.abs(angleTo(this.yaw, yawTo(this.pos, o.from))) < 1, open = this.st === 'recover' || this.st === 'stagger'; const blocked = this.phase === 1 && front && !open && !head;
    d *= blocked ? .22 : open ? 1.7 : 1; if (head) d *= 1.5; if (o.melee) d *= .6; if (blocked && !this.told) { this.told = true; ui.toast('방패에 막혔습니다. 공격 직후의 빈틈이나 머리를 노리세요', 5); }
    puff(o.at, blocked ? 9 : 16, { color: 0xffc060, size: .14, speed: 6, up: 3, life: .45, add: 1, alpha: 1, grav: 7 }); play('clang', this.pos); { const a = yawTo(o.from, this.pos) - this.yaw, f = (blocked ? 1.2 : head ? 4.5 : 3) * (o.perfect ? 1.4 : 1); this.rig.hit(Math.sin(a) * f, Math.cos(a) * f); } if (!blocked) { play('hit', this.pos); shake(o.perfect ? .32 : .15); if (o.perfect) slowmo(.15, .07); if (this.hp > d && G.time - (this.ouch || 0) > 1.6 && Math.random() < .7) { this.ouch = G.time; play('grunt', this.pos, this); } if (o.stone && (head || o.perfect)) bark('got', null, .45); } G.player.gain(blocked ? 1 : o.perfect ? 8 : 5); this.damage(d);
  }
  damage(d) { this.hp -= d; if (this.hp <= 0) { this.set('broken'); this.breakPart(); } }
  breakPart() {
    const names = ['방패', '창', '투구'], B = this.b, src = [B.shield, B.spear, B.helm][this.phase - 1], w = src.getWorldPosition(V()), g = src.clone(); G.level.add(g); g.position.copy(w); g.scale.setScalar(1.65); src.visible = false; const v = V(rand(-4, 4), 8, rand(-3, 3)).addScaledVector(flat(G.player.pos, this.pos).normalize(), 3); G.updaters.push(dt => { if (g.done) return; v.y -= 15 * dt; g.position.addScaledVector(v, dt); g.rotation.x += 7 * dt; g.rotation.z += 5 * dt; if (g.position.y < ground(g.position.x, g.position.z) + .15) { v.y *= -.3; v.x *= .5; v.z *= .5; play('clang', g.position); if (Math.abs(v.y) < 1.2) g.done = true; } });
    ui.toast(`골리앗의 ${names[this.phase - 1]}${this.phase === 2 ? '이' : '가'} 떨어져 나갔습니다`, 4); slowmo(.22, .9); shake(.9); play('clang', this.pos); play('shout', this.pos, this); { const k = ['shield', 'spear', 'helm'][this.phase - 1]; wait(1.5).then(() => G.mode === 'play' && !G.over && bark(k, this.pos)); } puff(w, 40, { color: 0xffc060, size: .2, speed: 8, up: 5, life: .8, add: 1, alpha: 1, grav: 8 }); if (this.phase === 2) B.sword.visible = true; this.phase++; this.hp = this.max; G.onBreak?.(this.phase);
  }
  update(dt) {
    this.t += dt; this.cool -= dt; const P = G.player, d = dist2(this.pos, P.pos), live = G.mode === 'play' && P.st !== 'down', to = yawTo(this.pos, P.pos), fast = [1, 1, 1.12, 1.3, 1][this.phase]; let v = 0, turn = 3.2, p = null, k = 9; const W = this.t; this.mark.visible = this.phase === 4 && this.st !== 'dead'; this.mark.scale.setScalar(.15 + Math.sin(G.time * 7) * .03); if (this.b.hairTop) this.b.hairTop.visible = !this.b.helm.visible; this.b.cape.rotation.x = damp(this.b.cape.rotation.x, clamp(this.sp / 9) * .5 + (this.air ? .45 : 0), 4, dt);
    const guard = { torso: [.08, -.12, 0], head: [-.02, 0, 0], armL: this.phase === 1 ? [-1.15, -.35, .1] : [-.3, 0, .3], foreL: [-.75, 0, 0], armR: [-.35, 0, -.25], foreR: [-.9, 0, 0], legL: [-.18, 0, .08], legR: [.18, 0, -.1], shinR: [.2, 0, 0] };
    switch (this.st) {
      case 'stand': p = { ...guard, armL: [-.45, 0, .3], foreL: [-.7, 0, 0], armR: [-.1, 0, -.3], foreR: [-.5, 0, 0] }; turn = 2; break;
      case 'taunt': p = { torso: [-.28, 0, 0], head: [-.3, 0, 0], armL: [-1.1, 0, 1.1], foreL: [-.6, 0, 0], armR: [-2.6, 0, -.6], foreR: [-.4, 0, 0], legL: [0, 0, .14], legR: [0, 0, -.14] }; break;
      case 'hunt': if (!live) break; if (d > 5) v = (d > 14 ? 3.7 : 2.6) * fast; if (this.cool < 0) { const n = { 1: ['sweep', 'thrust', 'bash', 'javelin', 'stomp'], 2: ['sweep', 'thrust', 'stomp', 'javelin', 'leap'], 3: ['slash2', 'slash2', 'stomp', 'leap', 'sweep'] }[this.phase] || [], L = n.filter(a => a !== this.last && d >= GA[a].min && d <= GA[a].max); if (L.length) { this.a = this.last = L[Math.random() * L.length | 0]; this.set('wind'); if (!bark('threat', this.pos, .75)) play(Math.random() < .5 ? 'shout' : 'grunt', this.pos, this); } } break;
      case 'wind': { const A = GA[this.a]; if (this.a === 'stomp' || this.a === 'leap') hopTip(); turn = 4.5; k = 7; p = { stomp: { torso: [-.3, 0, 0], armR: [-2.9, 0, -.2], armL: [-2.6, 0, .3], legR: [-1.4, 0, 0], shinR: [1.3, 0, 0] }, leap: { torso: [.6, 0, 0], legL: [-1.1, 0, 0], legR: [-1.1, 0, 0], shinL: [1.8, 0, 0], shinR: [1.8, 0, 0], armR: [.7, 0, -.4], armL: [.7, 0, .4] }, bash: { torso: [0, -.6, 0], armL: [-1, .5, 0], foreL: [-1.6, 0, 0] } }[this.a] || {}; if (W > A.wind / fast) { this.set('attack'); this.from = this.pos.clone(); this.dest = P.pos.clone(); play(this.a === 'stomp' ? 'dodge' : 'heavy', this.pos); } break; }
      case 'attack': { const A = GA[this.a], a = this.a, fw = Math.abs(angleTo(this.yaw, to)); turn = .3; k = 24;
        p = { stomp: { torso: [.75, 0, 0], armR: [-.9, 0, 0], armL: [-.9, 0, 0] }, leap: { torso: [.2, 0, 0], armR: [-2.9, 0, -.2], armL: [-2.6, 0, .3], legL: [-.8, 0, 0], shinL: [1.2, 0, 0] }, bash: { torso: [.3, .8, 0], armL: [-1.5, -.1, 0], foreL: [-.2, 0, 0] } }[a] || {};
        if (a === 'thrust' || a === 'bash') v = 9; if (a === 'leap') { const q = clamp(W / A.dur); this.pos.x = lerp(this.from.x, this.dest.x, q); this.pos.z = lerp(this.from.z, this.dest.z, q); this.air = Math.sin(q * 3.14) * 3 + .001; }
        if (!this.did) { const reach = { sweep: 4.6, slash2: 4.3, thrust: 5.2, bash: 2.9 }[a], arc = { sweep: 1.7, slash2: 1.6, thrust: .38, bash: 1 }[a]; if (reach && W > .06 && d < reach && fw < arc) { this.did = true; P.hurt(A.dmg, this.pos, { knock: 9 }); } if (a === 'javelin' && W > .05) { this.did = true; this.cast(A.dmg); } }
        if (W > A.dur) { this.air = 0; if (a === 'stomp' || a === 'leap') { this.squash = a === 'leap' ? .3 : .16; } if (a === 'stomp' || a === 'leap') wave(this.pos, a === 'leap' ? 9 : 13, 11.5, A.dmg); if (A.next) { this.a = A.next; this.set('wind'); this.t = .25; } else this.set('recover'); } break; }
      case 'recover': turn = 1; k = 5; p = GCLIP[this.a] ? {} : { torso: [.45 - clamp(W / 1.4) * .3, .15, 0], head: [.2, 0, 0], armR: [-.4, 0, -.2], foreR: [-.4, 0, 0], armL: [-.3, 0, .5] }; if (W > GA[this.a].rec / fast) { this.cool = rand(.45, 1) / fast; this.set('hunt'); } break;
      case 'stagger': turn = 0; p = { torso: [-.4, .3, 0], armL: [-.6, 0, .9], armR: [-.6, 0, -.9] }; if (W > 1.4) this.set('hunt'); break;
      case 'broken': turn = 0; k = 6; p = { torso: [.65, 0, 0], head: [.35, 0, 0], legL: [-1.4, 0, 0], shinL: [1.6, 0, 0], legR: [.1, 0, 0], shinR: [1.6, 0, 0], armR: [-.6, 0, -.3], armL: [-.7, 0, .3], foreL: [-.6, 0, 0] }; this.kneel = 1; if (W > 2.4) { this.kneel = 0; this.set(this.phase === 4 ? 'final' : 'hunt'); this.cool = .8; } break;
      case 'final': turn = 3; if (live) { v = d > 3.6 ? 2.7 : 0; p = { ...guard, torso: [.12, 0, 0], armR: [-2.5, 0, -.5], foreR: [-.7, 0, 0], armL: [-.5, 0, .8] }; if (d < 3.8) { if (!this.did) { this.did = true; this.w0 = W; } if (W - this.w0 > .75) { P.inv = 0; P.hurt(18, this.pos, { knock: 24 }); this.set('final'); this.t = 0; play('swing', this.pos); } } } break;
      case 'dead': turn = 0; k = 5; p = { torso: [-.2, 0, 0], head: [-.5, 0, 0], armL: [-.4, 0, 1], armR: [-.4, 0, -1] }; // 무릎이 꺾인 뒤 얼굴을 땅에 대고 엎드러진다
        if (this.fall) { const q = clamp((this.fall += dt * .8) - .001), a = smooth(0, .42, q), u = clamp((q - .36) / .64), th = 1.52 * u ** 2.3, m = Math.sin(a * 3.14), arm = smooth(.1, .8, u), T1 = this.b.rig0 ||= { l: -this.rig.rest[10].y, h: this.b.base }, ls = -this.rig.rest[11].y, low = (t, f) => T1.l * Math.cos(t) + Math.max(.07, ls * Math.cos(t + f) + .06) + .03, y = Math.max(.12, low(th - .75 * m, 1.35 * m + 1.55 * a - th), low(th - .6 * m, 1.2 * m + 1.55 * a - th)); k = 40; p = { hips: [th, 0, 0], torso: [lerp(.1, .4, a) * (1 - u) + .02, 0, u * .05], head: [lerp(.1, .5, a) * (1 - u) - .1 * u, u * .9, 0], legL: [-.75 * m, 0, .05], legR: [-.6 * m, 0, -.05], shinL: [1.35 * m + 1.55 * a - th, 0, 0], shinR: [1.2 * m + 1.55 * a - th, 0, 0], footL: [.9 * a, 0, 0], footR: [.9 * a, 0, 0], armL: [-.2 - arm * 2.3, 0, .35 + arm * .4], foreL: [-.5, 0, 0], armR: [-.15 - arm * 1.2, 0, -.5 - arm * .7], foreR: [-.6, 0, 0] }; this.hipAt = [y, T1.l * Math.sin(th) - .1 * a]; } break;
    }
    if (turn) this.yaw = dampAngle(this.yaw, to, turn, dt); this.sp = damp(this.sp, v, this.st === 'attack' ? 22 : 5, dt); this.vel.set(Math.sin(this.yaw) * this.sp, 0, Math.cos(this.yaw) * this.sp); this.pos.addScaledVector(this.vel, dt);
    if (this.st !== 'dead') { const dx = this.pos.x - P.pos.x, dz = this.pos.z - P.pos.z, q = Math.hypot(dx, dz); if (q < 1.45 && q > .01 && !this.air && live) { P.pos.x -= dx / q * (1.45 - q); P.pos.z -= dz / q * (1.45 - q); } const r = Math.hypot(this.pos.x, this.pos.z + 4); if (r > 27) { this.pos.x *= 27 / r; this.pos.z = (this.pos.z + 4) * 27 / r - 4; } }
    this.pos.y = ground(this.pos.x, this.pos.z) + (this.air || 0); this.root.rotation.y = this.yaw; if (this.rig.steps && !this.air && this.st !== 'attack') { shake(.11 * smooth(22, 4, d)); I2(this.pos); }
    this.animate(dt, p, guard, k, W, fast, d);
  }
  animate(dt, p, guard, k, W, fast, d) {
    const B = this.b, R = this.rig, st = this.st, C = GCLIP[this.a], on = st === 'wind' || st === 'attack' || st === 'recover'; let act = null, spd = 9, yaw = -.1, pit = this.phase < 3 ? 1.3 : .45;
    if (on && C) { // 동작 시간에 클립을 맞춘다: 천천히 당겼다가 한 번에 휘두르고 힘을 추스른다
      if (st === 'wind' && this.swinging !== this.a + (this.n || 0)) { if (this.lastSt !== 'wind') this.n = (this.n || 0) + 1; this.swinging = this.a + this.n; R.play(C.c, { from: C.k[0], fade: .3 }); }
      act = R.act; const A = GA[this.a], e = clamp(W / A.wind * fast); if (act) act.t = st === 'wind' ? lerp(C.k[0], C.k[1], 1 - (1 - e) ** 2.2) : st === 'attack' ? lerp(C.k[1], C.k[2], clamp(W / A.dur) ** 1.3) : lerp(C.k[2], C.k[3], 1 - (1 - clamp(W / A.rec * fast)) ** 1.6);
      const w = C.w, u = st === 'attack' ? clamp(W / A.dur) : 0; if (st === 'wind') { [yaw, pit] = w[0]; spd = 7; } else if (st === 'attack') { yaw = lerp(w[0][0], w[1][0], u); pit = lerp(w[0][1], w[1][1], u); spd = 45; } else { if (W < .35) [yaw, pit] = w[1]; spd = 4; }
    } else if (R.act) { R.stop(.4); this.swinging = null; }
    this.lastSt = st; if (st === 'final' && d < 3.8) { yaw = -.2; pit = 2; } else if (st === 'taunt') pit = this.phase < 3 ? 1.5 : 1.3; else if (st === 'dead') { pit = -.1; yaw = -.6; }
    if (this.sp > .5 && !on) { p = { ...(p || guard) }; for (const n of ['legL', 'legR', 'shinL', 'shinR']) delete p[n]; if (this.phase > 1 && st === 'hunt') p = { armR: [...guard.armR, .6], foreR: [...guard.foreR, .6] }; }
    p ||= guard; if (this.phase === 1 && st !== 'dead' && st !== 'stand' && this.a !== 'stomp' && !(on && this.a === 'bash')) p = { ...p, armL: guard.armL, foreL: guard.foreL };
    this.squash = Math.max(0, (this.squash || 0) - dt * .5); this.sink = damp(this.sink || 0, (this.kneel ? .38 : 0) + (st === 'wind' && this.a === 'leap' ? .26 : 0) + this.squash, 11, dt);
    const g = B.sword.visible ? B.sword : B.spear, P = G.player, to = angleTo(this.yaw, yawTo(this.pos, P.pos)); R.update(dt, { pos: this.pos, yaw: this.yaw, vel: this.vel, ov: p, k, air: !!this.air || !!this.fall, hipAt: this.fall ? this.hipAt : null, sink: this.sink, look: st === 'dead' || st === 'broken' ? [0, 0] : [to * .8, -.18], lean: .6, hold: this.fall ? [] : [{ side: 'R', prop: g, dir: dirOf(yaw, pit, aimG), k: spd, wrist: 1.3 }] });
    if (this.phase === 1) this.holdShield();
  }
  holdShield() { const s = this.b.shield; s.parent.getWorldQuaternion(qa).invert(); this.root.getWorldQuaternion(qb); s.quaternion.copy(qa.multiply(qb).multiply(qc)); }
  cast(dmg) { const g = this.b.spear.clone(); g.visible = true; g.rotation.set(0, 0, 0); const m = new T.Group(); g.rotation.x = 1.57; m.add(g); m.position.copy(this.pos).add(V(0, 3, 0)); m.scale.setScalar(1.2); G.level.add(m); const P = G.player, tgt = P.pos.clone().addScaledVector(P.vel, .28).add(V(0, .9, 0)), v = tgt.sub(m.position).setLength(27); m.lookAt(m.position.clone().add(v)); let t = 0; this.b.spear.visible = false; const me = this; G.updaters.push(dt => { if (t > 4) return; t += dt; if (t > .9 && me.phase < 3) me.b.spear.visible = true; if (m.stuck) { if (t > 3.8) { G.level.remove(m); t = 9; } return; } m.position.addScaledVector(v, dt); puff(m.position, 1, { size: .3, speed: .2, alpha: .3 }); const c = P.pos.clone(); c.y += .95; if (!m.done && m.position.distanceTo(c) < 1) { m.done = true; P.hurt(dmg, me.pos, { knock: 8 }); } if (m.position.y < ground(m.position.x, m.position.z) + .3) { m.stuck = true; play('stone', m.position); puff(m.position, 10, { size: .7, speed: 2 }); } }); }
}
// 공격별 클립과 구간 [시작, 다 당긴 순간, 다 휘두른 순간, 끝], 무기 방향 [당김, 끝] (좌우각, 올려본각)
const aimG = V(), GCLIP = { sweep: { c: 'slash', k: [.1, .34, .66, 1], w: [[-2, .35], [1.3, -.05]] }, slash2: { c: 'chop', k: [.2, .42, .78, 1], w: [[-.2, 2.1], [.15, -.45]] }, thrust: { c: 'stab', k: [0, .24, .46, .95], w: [[-.05, .02], [0, -.06]] }, javelin: { c: 'throw', k: [.12, .4, .58, .95], w: [[-.1, .3], [0, -.1]] } };
const I2 = p => { play('step', p); puff(p, 4, { size: .9, speed: 1.4, alpha: .3 }); };
let glowTex; export function glow() { if (glowTex) return glowTex; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.25, '#ffd98a'); g.addColorStop(1, '#0000'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return glowTex = new T.CanvasTexture(c); }

/* ---------- 가시덤불: 지팡이로 걷어 낸다 ---------- */
export class Thorn {
  constructor(x, z) { this.hp = 2; this.rad = .7; this.g = new T.Group(); this.g.position.copy(onGround(x, z)); const b = prop('broom', '_(leaf|wood)0'); b.traverse(o => o.material && surface(o.material)); b.scale.setScalar(1.5); b.rotation.y = rand(6); this.g.add(b); G.level.add(this.g); this.pos = this.g.position; this.ob = { x, z, r: .75 }; G.obstacles.push(this.ob); }
  points() { const p = this.pos.clone(); p.y += .7; return [{ p, r: .6, part: 'body' }]; }
  hit(d, o) { this.hp--; play('stone', this.pos); puff(o.at, 14, { color: 0x6f7a3c, size: .25, speed: 3, up: 2.5, grav: 7, alpha: .9 }); this.g.rotation.z = rand(-.2, .2); this.g.scale.multiplyScalar(.8); if (this.hp <= 0) { this.gone = true; G.level.remove(this.g); G.obstacles.splice(G.obstacles.indexOf(this.ob), 1); } }
}

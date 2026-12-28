// 움직임. 사람은 모션캡처 클립을 섞고 발을 땅에 붙인다. 짐승은 실제 보행 순서와 다리 IK로 걷는다
import { T, V, G, clamp, lerp, damp, smooth, angleTo } from './state.js';
import { A } from './assets.js';
import { ground } from './world.js';

const N = 15, NAMES = ['hips', 'torso', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'], PAR = [-1, 0, 1, 1, 3, 4, 1, 6, 7, 0, 9, 10, 0, 12, 13], ID = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const MIRROR = [0, 1, 2, 6, 7, 8, 3, 4, 5, 12, 13, 14, 9, 10, 11], UPPER = [0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0];
const quats = () => Array.from({ length: N }, () => new T.Quaternion()), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), I4 = new T.Quaternion();
const q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion(), qi = new T.Quaternion(), e1 = new T.Euler(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V();

/* 클립: 30fps 안팎의 뼈 회전과 골반 위치 */
export const CLIPS = {};
export function loadClips(j) {
  for (const [k, c] of Object.entries(j.clips)) { const s = atob(c.q), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); const d = new Int16Array(b.buffer), q = new Float32Array(d.length); for (let i = 0; i < d.length; i++) q[i] = d[i] / 32767; CLIPS[k] = { ...c, q, p: new Float32Array(c.p), name: k }; }
}
A.anim = loadClips;
const pa = [0, 0, 0];
function sample(c, t, out, hip, mirror) { // t는 0~1. 반복 클립은 끝에서 처음으로 이어진다
  const n = c.n, f = c.loop ? (t - Math.floor(t)) * n : clamp(t) * (n - 1), i = Math.min(Math.floor(f), n - 1), j = c.loop ? (i + 1) % n : Math.min(i + 1, n - 1), a = f - i, q = c.q;
  for (let b = 0; b < N; b++) { const u = (i * N + b) * 4, w = (j * N + b) * 4, s = q[u] * q[w] + q[u + 1] * q[w + 1] + q[u + 2] * q[w + 2] + q[u + 3] * q[w + 3] < 0 ? -a : a, o = out[mirror ? MIRROR[b] : b], m = mirror ? -1 : 1; o.set(q[u] * (1 - a) + q[w] * s, (q[u + 1] * (1 - a) + q[w + 1] * s) * m, (q[u + 2] * (1 - a) + q[w + 2] * s) * m, q[u + 3] * (1 - a) + q[w + 3] * s).normalize(); }
  for (let k = 0; k < 3; k++) pa[k] = lerp(c.p[i * 3 + k], c.p[j * 3 + k], a); hip.set(mirror ? -pa[0] : pa[0], pa[1], pa[2]);
}
const between = (a, b, o) => o.setFromUnitVectors(v4.copy(a).normalize(), v5.copy(b).normalize());
export const dirOf = (yaw, pitch, o = V()) => o.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); // 좌우각(왼쪽 +)과 올려본각

const FIST = { L: V(-.025, -.09, 0), R: V(.025, -.09, 0) };
export class Rig {
  fist(side, pos, yaw, o) { const i = side === 'L' ? 5 : 8; return o.copy(FIST[side]).applyQuaternion(this.W[i]).add(this.P[i]).multiplyScalar(this.scale).applyAxisAngle(Y, yaw).add(pos); } // 주먹의 월드 위치
  constructor(B, o = {}) {
    this.B = B; this.scale = o.scale || 1; this.gait = o.gait || [['walk', 0], ['jog', 2.6], ['run', 5.2]]; this.stretch = o.stretch || 1; this.idle = o.idle || .25; this.rest = NAMES.map(n => B[n].position.clone()); this.k = B.base / .942; this.leg = -this.rest[10].y - this.rest[11].y;
    this.cur = quats(); this.tmp = quats(); this.W = quats(); this.P = NAMES.map(() => V()); this.hip = V(); this.th = V(); this.last = quats(); this.lastHip = V(0, B.base, 0); this.off = quats(); this.offHip = V(); this.offT = 0; this.offD = .2; this.ov = NAMES.map(() => ({ q: new T.Quaternion(), w: 0 }));
    this.feet = [9, 12].map(i => ({ i, lock: null, off: V(), t: V(), q: new T.Quaternion(), down: true })); this.ph = 0; this.it = Math.random(); this.legYaw = 0; this.back = false; this.vel = V(); this.acc = V(); this.drop = 0; this.bump = V(); this.bumpV = V(); this.look = [0, 0]; this.act = null; this.steps = 0; this.moving = 0; this.props = new Map(); this.fresh = true;
  }
  reset() { this.act = null; this.fresh = true; this.offT = 0; this.vel.set(0, 0, 0); this.acc.set(0, 0, 0); this.bump.set(0, 0, 0); this.bumpV.set(0, 0, 0); this.legYaw = this.drop = 0; for (const o of this.ov) o.w = 0; for (const f of this.feet) { f.lock = null; f.off.set(0, 0, 0); } }
  blendFrom(t = .2) { for (let i = 0; i < N; i++) this.last[i].copy(this.B[NAMES[i]].quaternion); this.lastHip.copy(this.B.hips.position); this.offD = this.offT = t; this.offNew = true; } // 지금 자세와 새 자세의 차이를 기억해 두었다가 서서히 없앤다
  play(name, o = {}) { this.blendFrom(o.fade ?? .16); this.act = { c: CLIPS[name], t: o.from || 0, ...o }; if (o.dur) this.act.rate = ((o.to ?? 1) - this.act.t) / o.dur; }
  stop(fade = .25) { if (this.act) { this.blendFrom(fade); this.act = null; } }
  hit(x, z) { this.bumpV.x += z; this.bumpV.z -= x; } // 맞은 방향으로 상체가 밀렸다 돌아온다
  locomotion(dt, sp, rel) { // 속도에 맞는 걸음을 섞고, 보폭에 맞춰 위상을 돌린다
    const g = this.gait; let i = 0; while (i < g.length - 1 && sp > g[i + 1][1]) i++; const a = g[i], b = g[Math.min(i + 1, g.length - 1)], w = a === b ? 0 : smooth(lerp(a[1], b[1], .62), b[1], sp), A1 = CLIPS[a[0]], B1 = CLIPS[b[0]];
    const m = this.moving = damp(this.moving, clamp(sp / .9), 12, dt), st = lerp(A1.v * A1.dur, B1.v * B1.dur, w) * this.k, grow = this.sz = 1 + (this.stretch - 1) * clamp(sp / 1.6) + clamp((sp - 4.6) / 2.4) * .2, one = Math.max(st * grow * lerp(.72, 1, clamp(sp / 1.25)), .3);
    if (sp > .25) { const r = Math.abs(rel); if (this.back ? r < 1.6 : r > 1.95) this.back = !this.back; const y = this.back ? angleTo(Math.PI, rel) : rel; this.legYaw = lerp(this.legYaw, clamp(y, -1.75, 1.75), 1 - Math.exp(-10 * dt)); } else { this.legYaw = damp(this.legYaw, 0, 6, dt); this.back = false; }
    const p0 = this.ph; if (sp > .12) this.ph += dt * sp / one * (this.back ? -1 : 1); this.steps = Math.floor(p0 * 2) !== Math.floor(this.ph * 2) && sp > .8 ? 1 : 0;
    this.it += dt / CLIPS.idle.dur; sample(CLIPS.idle, this.it, this.cur, this.hip); if (m < .01) return;
    sample(A1, this.ph, this.tmp, this.th); const o = m; for (let k = 0; k < N; k++) this.cur[k].slerp(this.tmp[k], o); this.hip.lerp(this.th, o); if (w > 0) { sample(B1, this.ph, this.tmp, this.th); for (let k = 0; k < N; k++) this.cur[k].slerp(this.tmp[k], w * o); this.hip.lerp(this.th, w * o); }
  }
  fk() { const { W, P, cur, rest } = this; for (let i = 0; i < N; i++) { const p = PAR[i]; if (p < 0) { W[0].copy(cur[0]); P[0].copy(this.hip); } else { W[i].multiplyQuaternions(W[p], cur[i]); P[i].copy(rest[i]).applyQuaternion(W[p]).add(P[p]); } } }
  setWorld(i, q) { this.W[i].copy(q); this.cur[i].copy(qi.copy(this.W[PAR[i]]).invert().multiply(q)); }
  ik(i, target, pole, w = 1) { // i 위팔·허벅지, i+1 아래, i+2 끝. 끝 뼈의 방향은 그대로 둔다
    const { W, P, rest } = this, S = P[i], a = rest[i + 1].length(), b = rest[i + 2].length(); v1.copy(target).sub(S); if (w < 1) v1.lerp(v2.copy(P[i + 2]).sub(S), 1 - w); const L = clamp(v1.length(), Math.abs(a - b) + .02, a + b - .002); v1.normalize(); q3.copy(W[i + 2]);
    const c = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), s = Math.sqrt(1 - c * c); v2.copy(pole).addScaledVector(v1, -pole.dot(v1)).normalize(); const M = v3.copy(v1).multiplyScalar(c * a).addScaledVector(v2, s * a).clone(), E = v1.clone().multiplyScalar(L);
    between(v2.copy(P[i + 1]).sub(S), M, q1); this.setWorld(i, q1.multiply(W[i])); W[i + 1].multiplyQuaternions(W[i], this.cur[i + 1]); v2.copy(rest[i + 2]).applyQuaternion(W[i + 1]); between(v2, v3.copy(E).sub(M), q1); this.setWorld(i + 1, q1.multiply(W[i + 1])); this.setWorld(i + 2, q3); P[i + 1].copy(S).add(M); P[i + 2].copy(S).add(E);
  }
  /* o: pos, yaw, vel(월드), ov(뼈 자세 덮어쓰기 {뼈:[x,y,z,세기]}), k, air, plant, lean, look[좌우,상하], sink */
  update(dt, o) {
    const { B, cur, W, P, hip, k } = this, s = this.scale, yaw = o.yaw; if (dt <= 0) return;
    const vx = o.vel.x / s, vz = o.vel.z / s, sp = Math.hypot(vx, vz); v1.set((vx - this.vel.x) / dt, 0, (vz - this.vel.z) / dt).clampLength(0, 40); this.vel.set(vx, 0, vz); this.acc.lerp(v1, 1 - Math.exp(-7 * dt)); if (this.fresh) this.acc.set(0, 0, 0);
    this.locomotion(dt, sp, sp > .25 ? angleTo(yaw, Math.atan2(vx, vz)) : 0);
    let full = 0; const a = this.act; if (a) { if (a.rate) a.t += a.rate * dt; sample(a.c, a.t, this.tmp, this.th, a.mirror); const u = a.upper || 0; full = 1 - u; for (let i = 0; i < N; i++) if (UPPER[i] || u < 1) cur[i].slerp(this.tmp[i], UPPER[i] ? a.w ?? 1 : 1 - u); hip.lerp(this.th, 1 - u); if (a.rate && !a.hold && a.t >= (a.to ?? 1)) { this.stop(a.out ?? .28); a.done = true; } }
    hip.multiplyScalar(k); const free = o.air || (a && a.free);
    const ly = this.legYaw * (1 - full); if (Math.abs(ly) > .001 && !free) { q1.setFromAxisAngle(Y, ly); q2.multiplyQuaternions(cur[0], cur[1]); cur[0].premultiply(q1); hip.applyQuaternion(q1); q2.premultiply(q3.setFromAxisAngle(Y, ly * .2)); cur[1].copy(qi.copy(cur[0]).invert().multiply(q2)); }
    // 덮어쓰는 자세
    const e = 1 - Math.exp(-(o.k || 12) * dt); for (let i = 0; i < N; i++) { const t = o.ov?.[NAMES[i]], r = this.ov[i]; if (t) { q1.setFromEuler(e1.set(t[0], t[1], t[2])); if (r.w < .02) r.q.copy(cur[i]); r.q.slerp(q1, e); r.w += ((t[3] ?? 1) - r.w) * e; } else r.w += -r.w * e; if (r.w > .01) cur[i].slerp(r.q, r.w); }
    // 맞은 충격과 시선
    this.bumpV.addScaledVector(this.bump, -190 * dt).multiplyScalar(Math.exp(-13 * dt)); this.bump.addScaledVector(this.bumpV, dt); cur[1].premultiply(q1.setFromEuler(e1.set(clamp(this.bump.x, -.8, .8), 0, clamp(this.bump.z, -.6, .6)))); cur[2].premultiply(q1.setFromEuler(e1.set(this.bump.x * -.5, 0, this.bump.z * -.4)));
    const lk = o.look || [0, 0]; this.look[0] = damp(this.look[0], clamp(lk[0], -1.1, 1.1), 5, dt); this.look[1] = damp(this.look[1], clamp(lk[1], -.5, .5), 5, dt); cur[2].premultiply(q1.setFromEuler(e1.set(-this.look[1], this.look[0] * .75, 0, 'YXZ'))); cur[1].premultiply(q1.setFromAxisAngle(Y, this.look[0] * .2)); e1.order = 'XYZ';
    // 자세 전환
    if (this.offNew) { this.offNew = false; for (let i = 0; i < N; i++) this.off[i].copy(cur[i]).invert().multiply(this.last[i]); this.offHip.copy(this.lastHip).sub(hip); }
    if (this.offT > 0) { this.offT -= dt; const w = smooth(0, 1, clamp(this.offT / this.offD)); for (let i = 0; i < N; i++) cur[i].multiply(q1.copy(I4).slerp(this.off[i], w)); hip.addScaledVector(this.offHip, w); }
    if (o.sink) hip.y -= o.sink; if (o.hipAt) hip.set(0, o.hipAt[0], o.hipAt[1]); this.fk(); const cs = Math.cos(yaw), sn = Math.sin(yaw); let drop = 0;
    if (free) { for (const f of this.feet) { f.lock = null; f.off.set(0, 0, 0); f.g = undefined; } // 구르거나 쓰러질 때는 몸 전체를 땅 기울기에 맞춘다
      if (!o.air || o.hipAt) { const gz = (ground(o.pos.x + sn * .8, o.pos.z + cs * .8) - ground(o.pos.x - sn * .8, o.pos.z - cs * .8)) / 1.6, gx = (ground(o.pos.x + cs * .5, o.pos.z - sn * .5) - ground(o.pos.x - cs * .5, o.pos.z + sn * .5)), u = smooth(.75, .3, hip.y / this.B.base); if (u > 0) { q1.setFromEuler(e1.set(-Math.atan(clamp(gz, -.6, .6)) * u, 0, Math.atan(clamp(gx, -.6, .6)) * u)); cur[0].premultiply(q1); hip.applyQuaternion(q1); this.fk(); } }
    } else for (const f of this.feet) { // 발 목표: 클립의 발 위치 + 보폭 늘리기 + 땅 높이 + 디딘 자리 고정
      const p = f.t.copy(P[f.i + 2]), str = 1 + (this.sz - 1) * this.moving * (1 - full); if (str !== 1) { const c = Math.cos(ly), d = Math.sin(ly), z = p.x * d + p.z * c, z2 = z * str; p.x += d * (z2 - z); p.z += c * (z2 - z); }
      p.y = Math.max(p.y, .06 * k); f.q.copy(W[f.i + 2]); const wx = o.pos.x + (p.x * cs + p.z * sn) * s, wz = o.pos.z + (-p.x * sn + p.z * cs) * s, low = p.y < (.063 + (this.moving > .5 ? .022 : .05)) * k, L = Math.hypot(f.off.x, f.off.z);
      if (this.fresh) { f.lock = null; f.off.set(0, 0, 0); } if (low && !f.lock && L < .035 * s) f.lock = V(wx + f.off.x, 0, wz + f.off.z); if (f.lock) { f.off.set(f.lock.x - wx, 0, f.lock.z - wz); if (!low || Math.hypot(f.off.x, f.off.z) > (this.moving > .5 ? .2 : .17) * s) f.lock = null; } else { f.off.multiplyScalar(Math.exp(-(sp > 1 ? 16 : 11) * dt)); if (low && this.moving < .5) p.y += Math.min(L / s, .12) * .55; }
      p.x += (f.off.x * cs - f.off.z * sn) / s; p.z += (f.off.x * sn + f.off.z * cs) / s; const g = clamp((ground(wx + f.off.x, wz + f.off.z) - o.pos.y) / s, -.4, .4); f.g = f.g === undefined || this.fresh ? g : damp(f.g, g, 18, dt); p.y += f.g; drop = Math.min(drop, f.g);
    }
    this.drop = this.fresh ? drop : damp(this.drop, free ? 0 : drop, 12, dt);
    if (!free) { // 가속과 방향 전환에 맞춰 몸을 기울이고 다리를 다시 붙인다
      const ax = this.acc.x * cs - this.acc.z * sn, az = this.acc.x * sn + this.acc.z * cs, m = (o.lean ?? 1) * (1 - full * .7); hip.y += this.drop; const px = clamp(az * .011, -.16, .2) * m + (o.tilt || 0), pz = clamp(-ax * .016, -.24, .24) * m; q1.setFromEuler(e1.set(px, 0, pz)); cur[0].premultiply(q1); hip.x -= Math.sin(pz) * hip.y * .5; hip.z += Math.sin(px) * hip.y * .3; this.fk();
      let need = 0; for (const f of this.feet) { v1.copy(f.t).sub(P[f.i]); const h = Math.hypot(v1.x, v1.z), r = this.leg * .998; if (v1.length() > r) need = Math.max(need, Math.min(.16, -v1.y - Math.sqrt(Math.max(.05, r * r - h * h)))); } if (need > 0) { hip.y -= need; this.fk(); }
      for (const f of this.feet) { W[f.i + 2].copy(f.q); this.ik(f.i, f.t, v5.set(f.i === 9 ? .12 : -.12, 0, 1).applyQuaternion(this.W[0]).clone()); }
    }
    this.hands(dt, o); this.fresh = false; for (let i = 0; i < N; i++) B[NAMES[i]].quaternion.copy(cur[i]); B.hips.position.copy(hip);
  }
  hands(dt, o) { // 쥔 물건을 몸 기준 방향으로 겨눈다. 주먹은 자루 쪽으로 돌아가고, 두 손으로 쥐면 다른 손이 자루를 찾아간다
    this.gw = damp(this.gw || 0, o.grip ? 1 : 0, 9, dt); if (o.grip) this.grip = o.grip; if (this.gw > .02 && this.grip) for (const j of [3, 6]) this.ik(j, v2.set(...this.grip[j === 3 ? 0 : 1]).applyQuaternion(this.W[1]).add(this.P[1]).clone(), V(j === 3 ? .8 : -.8, -.8, -.2), this.gw); // 악기처럼 몸에 붙은 물건에 손을 댄다
    for (const h of o.hold || []) {
      const i = h.side === 'L' ? 5 : 8, g = h.prop; let st = this.props.get(g); if (!st) this.props.set(g, st = { d: h.dir.clone(), w: 0, at: g.position.clone(), slide: 0 }); if (this.fresh) st.d.copy(h.dir); if (h.fast) st.d.copy(h.dir); else { between(st.d, h.dir, q1); q2.copy(I4).slerp(q1, 1 - Math.exp(-(h.k || 12) * dt)); st.d.applyQuaternion(q2).normalize(); }
      v1.copy(Z).applyQuaternion(this.W[i]); between(v1, st.d, q1); const a = 2 * Math.acos(clamp(Math.abs(q1.w))), lim = h.wrist ?? 1.1; q2.copy(I4).slerp(q1, a > lim ? lim / a : 1); this.setWorld(i, q2.multiply(this.W[i]).clone());
      q1.setFromUnitVectors(Y, st.d); g.quaternion.copy(qi.copy(this.W[i]).invert().multiply(q1)); st.slide = damp(st.slide, h.slide || 0, 8, dt); g.position.copy(st.at).addScaledVector(v2.copy(Y).applyQuaternion(g.quaternion), st.slide); st.w = damp(st.w, h.both ? 1 : 0, 18, dt);
      if (st.w > .02) { const j = i === 5 ? 6 : 3; v2.copy(g.position).applyQuaternion(this.W[i]).add(this.P[i]).addScaledVector(st.d, h.both || .3); v3.set(j === 6 ? .025 : -.025, -.09, 0).applyQuaternion(this.W[j + 2]); this.ik(j, v2.sub(v3).clone(), V(j === 6 ? -.6 : .6, -.7, -.3), st.w); v1.copy(Z).applyQuaternion(this.W[j + 2]); between(v1, st.d, q1); q2.copy(I4).slerp(q1, .8 * st.w); this.setWorld(j + 2, q2.multiply(this.W[j + 2]).clone()); }
    }
  }
}

/* 네발짐승: 다리 순서 [앞왼, 앞오른, 뒤왼, 뒤오른] */
const GAIT = [{ off: [.25, .75, 0, .5], duty: .64, lift: .16, bob: .018 }, { off: [.5, 1, 0, .5], duty: .46, lift: .22, bob: .035 }, { off: [.56, 1.44, .1, 1], duty: .3, lift: .3, bob: .07 }];
const mix = (a, b, t) => ({ off: a.off.map((x, i) => lerp(x, b.off[i], t)), duty: lerp(a.duty, b.duty, t), lift: lerp(a.lift, b.lift, t), bob: lerp(a.bob, b.bob, t) });
export function animBeast(b, dt, v, yaw, o = {}, dir = yaw) {
  const s = b.root.scale.y, S = b.gs ||= { ph: Math.random(), g: 0, m: 0, v: 0, yaw, turn: 0, a: 0, tail: [0, 0], tv: [0, 0], feet: b.legs.map(l => ({ z: 0, x: 0, y: 0 })), rest: b.legs.map(l => ({ p: l.u.position.clone(), a: l.l.position.clone(), h: b.base + l.u.position.y })), o: {}, h: 0 }; if (dt <= 0 || s < .05) return;
  const H = b.base, hW = H * s, fr = v * v / (9.8 * hW), gW = fr < .5 ? 0 : fr < 2.4 ? smooth(.5, 1, fr) : 1 + smooth(2.4, 4.2, fr); S.g = damp(S.g, gW, 7, dt); S.m = damp(S.m, clamp(v / (hW * .9)), 9, dt); const g = S.g < 1 ? mix(GAIT[0], GAIT[1], S.g) : mix(GAIT[1], GAIT[2], S.g - 1), run = clamp(S.g - 1);
  const stride = Math.max(H * .9, H * 2.4 * Math.max(fr, .02) ** .34), duty = Math.min(g.duty, 1.15 * H / stride); S.ph += dt * v / s / stride; const ph = S.ph, w = S.m, tau = 6.2832; S.steps = Math.floor(ph * 2) !== Math.floor((ph - dt * v / s / stride) * 2);
  S.turn = damp(S.turn, clamp(angleTo(S.yaw, yaw) / dt, -4, 4), 8, dt); S.a = damp(S.a, clamp((v - S.v) / dt / hW, -12, 12), 7, dt); S.yaw = yaw; S.v = v;
  for (const [n, k] of [['crouch', 9], ['reach', 16], ['pitch', 8], ['roll', 7], ['neck', 6], ['look', 7], ['jaw', 16], ['paw', 13], ['pawY', 13], ['coil', 10], ['spin', 14]]) S.o[n] = damp(S.o[n] || 0, o[n] || 0, k, dt); const q = S.o, rel = angleTo(yaw, dir) * w, cd = Math.cos(rel), sd = Math.sin(rel), t = G.time;
  // 땅 기울기
  const r = b.root.position, cs = Math.cos(yaw), sn = Math.sin(yaw), at = (x, z) => ground(r.x + (x * cs + z * sn) * s, r.z + (-x * sn + z * cs) * s) - r.y, len = Math.abs(S.rest[0].p.z), air = o.air || 0, gf = at(0, len), gb = at(0, -len), slope = air ? 0 : clamp(Math.atan2(gf - gb, 2 * len * s), -.5, .5); S.slope = damp(S.slope || 0, slope, 9, dt);
  // 몸통: 걸음마다 오르내리고, 질주할 때는 앞뒤로 출렁인다
  const bob = lerp(Math.cos(ph * tau * 2) * g.bob, Math.sin(ph * tau + .6) * g.bob, run) * H * w, br = Math.sin(t * 1.8 + H * 9) * .006 * H; b.body.position.y = H + bob + br - q.crouch * H * .17 - q.coil * H * .1 - run * w * H * .05 + Math.max(0, Math.sin(-q.pitch) - .2) * Math.abs(S.rest[2].p.z) * 1.1; b.body.position.z = -q.coil * H * .22 + q.reach * H * .08;
  const pitch = -S.slope + q.pitch + Math.sin(ph * tau - .5) * .085 * run * w + clamp(-S.a * .012, -.09, .09) + q.coil * .06; b.body.rotation.set(pitch, q.spin + Math.sin(ph * tau) * .035 * w * (1 - run), q.roll + Math.sin(ph * tau) * .03 * w * (1 - run) - clamp(S.turn * v / hW * .006, -.16, .16), 'YXZ');
  if (Math.abs(q.roll) > .9) b.body.position.y = lerp(b.body.position.y, b.r[0] / s * .62, smooth(.9, 1.4, Math.abs(q.roll)));
  qi.copy(b.body.quaternion).invert(); const down = smooth(.7, 1.2, Math.abs(q.roll));
  b.legs.forEach((l, i) => {
    const R = S.rest[i], front = i < 2, p = ph + g.off[i], u = p - Math.floor(p), amp = stride * duty * .5, F = S.feet[i]; let z, y = 0; if (u < duty) z = amp * (1 - 2 * u / duty); else { const k = (u - duty) / (1 - duty), e = k * k * (3 - 2 * k); z = amp * (2 * e - 1); y = Math.sin(Math.PI * k ** .8) * g.lift * H * (front ? 1 : .8); }
    z *= w; y *= clamp(w * 1.4); const push = front ? .04 : -.1; let fx = R.p.x * (1 - .18 * w) + z * sd, fz = R.p.z + R.a.z + push * H * run * w + z * cd + (front ? 1 : -1) * q.reach * H * .55 + (front ? q.crouch * .12 : 0) * H, fy = y + q.reach * H * (front ? .3 : .12) + (o.air || 0) * H * (front ? .28 : .1);
    if (i === 1) { fz += q.paw * H * .5; fy += q.pawY * H * .75; fx += q.spin * H * .35; } if (q.pitch < -.3 && front) { fy += -q.pitch * H * 1.05; fz += H * .12; }
    if (w < .3 && !o.air) { const wy = S.turn * dt; F.y = damp(F.y, Math.abs(S.turn) > .5 && Math.sin(t * 9 + (i === 0 || i === 3 ? 0 : 3.14)) > 0 ? .1 * H : 0, 12, dt); fy += F.y; } // 제자리에서 돌 때는 발을 번갈아 뗀다
    fy += air ? 0 : clamp(at(fx, fz) / s, -.35 * H, .35 * H); v1.set(fx, fy, fz).sub(b.body.position).applyQuaternion(qi).sub(R.p); if (down > 0) v1.lerp(v2.set(R.p.x * .4, -R.h * .8, (front ? .3 : -.25) * H), down);
    // 두 마디 IK. 기본 다리 모양의 각도를 빼 주어 원래 모델과 어긋나지 않게 한다
    const la = Math.hypot(R.a.y, R.a.z), lb = R.h + R.a.y, side = Math.atan2(v1.x, -v1.y), D = Math.hypot(v1.x, v1.y), L = clamp(Math.hypot(D, v1.z), Math.abs(la - lb) + .06 * H, la + lb - .001), dirA = Math.atan2(v1.z, D), ca = Math.acos(clamp((la * la + L * L - lb * lb) / (2 * la * L), -1, 1)), cb = Math.acos(clamp((la * la + lb * lb - L * L) / (2 * la * lb), -1, 1)), bend = front ? 1 : 1, rest = Math.atan2(R.a.z, -R.a.y);
    const thU = dirA + ca * bend, thL = thU - (Math.PI - cb) * bend; l.u.rotation.set(-(thU - rest), 0, side, 'ZXY'); l.l.rotation.set(-(thL - thU + rest), 0, 0);
  });
  // 목은 몸의 출렁임을 거슬러 머리를 고정하고, 꼬리는 늦게 따라온다
  const nod = lerp(Math.sin(ph * tau * 2 + .8) * .05, Math.sin(ph * tau + 2.2) * .1, run) * w; b.neck.rotation.set(-pitch * .75 + q.neck + nod - run * w * .05 + Math.sin(t * .9 + H) * .02, q.look * .6 + clamp(S.turn * .09, -.35, .35) - q.spin * .7, -q.roll * .3 * (1 - down)); b.head.rotation.set(-q.neck * .25 - nod * .6 - q.jaw * .12 + (o.chew ? Math.sin(t * 7) * .03 : 0), q.look * .4 + Math.sin(t * .47 + H * 5) * .08 * (1 - w), 0); b.jaw.rotation.x = q.jaw * .42 + (o.chew ? Math.max(0, Math.sin(t * 7 + H)) * .1 : 0);
  const want = [-.1 - run * w * .85 + Math.sin(ph * tau * (2 - run)) * .09 * w - S.a * .02 - q.crouch * .15, -S.turn * .16 + Math.sin(t * 1.7 + H * 7) * .16 + Math.sin(ph * tau) * .14 * w]; for (let i = 0; i < 2; i++) { S.tv[i] += ((want[i] - S.tail[i]) * 60 - S.tv[i] * 9) * Math.min(dt, .033); S.tail[i] += S.tv[i] * Math.min(dt, .033); } b.tail.rotation.set(S.tail[0], S.tail[1] * .6, S.tail[1]);
}

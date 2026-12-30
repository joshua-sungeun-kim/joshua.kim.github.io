// 1장: 푸른 초장. 물매 연습, 여섯 마리 양, 물가의 수금, 밤 파수
import { T, G, V, rand, dist2, until, wait, persist, clamp, angleTo } from './state.js';
import { setSky, puff, shake, ring } from './engine.js';
import { onGround, ground, addFire, streamX } from './world.js';
import { Sheep, Beast, Jar, Thorn, glow, has } from './actors.js';
import { shot, beginCine, endCine } from './camera.js';
import { ui, key } from './ui.js';
import { play, setMusic } from './audio.js';
import { I } from './input.js';
import { performHarp } from './harp.js';
import { SKILLS, PSALM23 } from './lore.js';
import { startChapter, checkpoint, rel, live } from './story.js';

const at = (x, y, z) => onGround(x, z, y), say = (t, s = 4.2, who = '다윗') => ui.say(who, t, s), P = () => G.player;
const save = n => { G.save.stage = n; persist(); };
const spawn = (kind, x, z, o) => { const q = V(x, 0, z); G.def.clamp(q); return new Beast(kind, q.x, q.z, o); };

/* 은사: 갈래마다 하나씩, 아직 받지 않은 것을 보여 준다 */
async function gift(id0, why) { // 같은 자리에서 두 번 받지 않는다
  G.save.gifts ||= []; if (G.save.gifts.includes(id0)) return; G.save.gifts.push(id0);
  const have = G.save.skills, cards = ['물매', '지팡이', '찬양'].map(k => { const L = Object.entries(SKILLS).filter(([id, s]) => s.kind === k && !have.includes(id)); if (!L.length) return null; const [id, s] = L[Math.random() * L.length | 0]; return { id, ...s }; }).filter(Boolean); if (!cards.length) return;
  play('unlock'); const id = await ui.choose('은사를 하나 고르세요', why, cards); G.save.skills.push(id); persist(); play('grace'); ui.toast(`${SKILLS[id].name}: ${SKILLS[id].text}`, 5);
}

/* 시편 두루마리: 들판 곳곳에 빛기둥으로 서 있다 */
const SPOTS = [[30, 60], [66, 30], [60, -38], [27, -66], [-20, 62], [-22, -62]];
function scrolls() {
  const roll = new T.CylinderGeometry(.075, .075, .42, 14).rotateZ(Math.PI / 2), end = new T.CylinderGeometry(.03, .03, .56, 10).rotateZ(Math.PI / 2), paper = new T.MeshStandardMaterial({ color: 0xe8d3a0, roughness: .9, emissive: 0x7a5420, emissiveIntensity: .5 }), wood = new T.MeshStandardMaterial({ color: 0x5a3517, roughness: .8 });
  const beam = new T.CylinderGeometry(.16, .34, 15, 14, 1, true).translate(0, 7.5, 0);
  SPOTS.forEach(([x, z], i) => {
    if (G.save.verses.includes(i)) return; const g = new T.Group(); g.position.copy(at(x, 0, z)); const m = new T.Group(); m.add(new T.Mesh(roll, paper), new T.Mesh(end, wood)); m.position.y = 1; g.add(m); const s = new T.Sprite(new T.SpriteMaterial({ map: glow(), color: 0xffcf80, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })); s.position.y = 1; s.scale.setScalar(2.2); g.add(s);
    const b = new T.Mesh(beam, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying float h; varying vec3 n,w; void main(){ h=position.y/15.; n=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); w=normalize(-p.xyz); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying float h; varying vec3 n,w; void main(){ float e=pow(abs(dot(normalize(n),w)),2.); gl_FragColor=vec4(vec3(1.,.72,.32)*e*pow(1.-h,1.6)*.55,1.); }' })); g.add(b); G.level.add(g);
    G.updaters.push(dt => {
      if (g.done) return; m.rotation.y += dt * .9; m.position.y = 1 + Math.sin(G.time * 1.7 + i) * .1; s.material.opacity = .6 + Math.sin(G.time * 2.4 + i) * .25; if (G.mode !== 'play' || dist2(P().pos, g.position) > 1.8) return; g.done = true; G.level.remove(g); G.save.verses.push(i); persist(); P().hp = P().max; P().gain(25); play('grace'); puff(g.position.clone().add(V(0, 1, 0)), 50, { color: 0xffd48a, size: .18, speed: 4, up: 4, life: 1.5, add: 1, alpha: 1 }); ui.verse(PSALM23[i], `시편 23:${i + 1}  두루마리 ${G.save.verses.length} / 6`, 7);
      if (G.save.verses.length === 6) wait(7.5).then(() => until(() => G.mode === 'play' && !live().length)).then(() => gift('psalm', '시편 23편을 모두 찾았습니다'));
    });
  });
}

/* 여섯 마리 양 */
const FLOCK = [
  { n: '방울이', x: 27, z: 45, hint: '풀을 뜯고 있습니다', found: '방울아, 여기 있었구나. 같이 가자.' },
  { n: '고집이', x: 47, z: 14, hint: '뛰어가면 놀라 달아납니다. 걸어서 다가가세요', found: '그래, 착하지. 겁낼 것 없어.' },
  { n: '덤벙이', x: -21, z: 36, hint: '가시덤불에 갇혔습니다. 지팡이로 덤불을 걷어 내세요', found: '또 덤불에 들어갔구나. 다친 데는 없니?' },
  { n: '먹보', x: 38, z: -33, hint: '늑대가 노리고 있습니다. 서두르세요', found: '이제 괜찮아. 아무도 너를 해치지 못해.' },
  { n: '잠꾸러기', x: -17, z: -38, hint: '깊이 잠들었습니다. 수금을 들려주세요', found: '잘 잤니? 해가 지기 전에 돌아가야지.' },
  { n: '모험이', x: 11, z: -55, hint: '늑대 떼의 우두머리가 가까이 있습니다', found: '이렇게 멀리까지 오다니. 정말 못 말리겠구나.' },
];
function flock() {
  return FLOCK.map((f, i) => { const s = new Sheep(f.x, f.z); Object.assign(s, f, { i, met: false }); if (i === 1) { s.scare = 0; s.free = false; } if (i === 2) { s.st = 'script'; s.eat = false; s.thorns = [0, 1, 2, 3, 4].map(k => new Thorn(f.x + Math.cos(k * 1.257) * 1.5, f.z + Math.sin(k * 1.257) * 1.5)); } if (i === 4) { s.st = 'script'; s.lie = true; } return s; });
}

function sheepStep(L) { // 양마다 다른 사정을 처리한다
  const p = P(); return dt => {
    for (const s of L) {
      if (s.st === 'follow' || s.st === 'enter' || s.st === 'penned') continue; const d = dist2(s.pos, p.pos);
      if (!s.met && d < 26 && G.mode === 'play' && !live().length) { s.met = true; ui.toast(`${s.n}: ${s.hint}`, 5); s.sound(); }
      if (s.i === 1 && s.scare < 3) { const sp = Math.hypot(p.vel.x, p.vel.z); if (s.st === 'graze' && d < 12 && sp > 4.6) { s.scare++; s.st = 'script'; s.runT = 1.7; s.baa = .1; const a = Math.atan2(s.pos.x - p.pos.x, s.pos.z - p.pos.z) + rand(-.5, .5), q = V(s.pos.x + Math.sin(a) * 16, 0, s.pos.z + Math.cos(a) * 16); if (dist2(q, s.home) > 26) q.lerp(s.home, .7); s.goal = q; s.want = 8; if (s.scare === 3) ui.toast('고집이가 지쳤습니다. 이제 달아나지 못합니다'); } }
      if (s.runT > 0 && (s.runT -= dt) <= 0) { s.st = 'graze'; s.want = 0; s.goal = null; }
      if (s.i === 2 && s.thorns.filter(t => t.gone).length >= 2 && s.st === 'script') { s.st = 'graze'; s.home.copy(s.pos); s.t = 9; G.targets = G.targets.filter(t => !s.thorns.includes(t)); ui.toast('덤벙이가 풀려났습니다'); }
    }
  };
}

/* 다시 나올 때도 쓰는 양들: 우리 안에 넣어 둔다 */
function pennedFlock() { return FLOCK.map((f, i) => { const a = i * 1.05, s = new Sheep(Math.cos(a) * 3.6, Math.sin(a) * 3.6); Object.assign(s, f, { i, st: 'penned', met: true }); return s; }); }

export async function one(stage = 0) {
  const p = P(); if (stage < 1) { G.save.skills = []; G.save.verses = []; G.save.gifts = []; persist(); } G.fold = true; scrolls(); G.fires = [addFire(G.level, 6.5, 13), addFire(G.level, -12.5, 2), addFire(G.level, 1, -13)];
  if (stage < 1) await practice(); else { G.mode = 'cine'; }
  if (stage < 2) await gather(stage === 1); if (stage < 3) await rest(stage === 2); await watchNight(stage === 3); await tally();
  G.save.stage = 0; startChapter(2);
}

/* 물매 연습 */
async function practice() {
  const p = P(); setMusic('pasture'); p.faceYaw = Math.PI; p.play = true; for (const [x, z] of [[9, 40], [-4, 42]]) { const s = new Sheep(x, z); s.extra = true; } ui.chapter('1장', '푸른 초장', '베들레헴 들판');
  await shot({ from: at(52, 17, 62), to: at(30, 10, 50), look: V(0, 2, 0), look2: V(0, 1, 12), dur: 7.5, fov: 48 });
  await shot({ from: rel(3.4, 2.2, 1.1), to: rel(2.6, 1.2, 1.5), look: rel(0, 0, 1.35), dur: 6.5, fov: 36, verse: [PSALM23[0], '시편 23:1'] });
  p.play = false; await shot({ from: rel(-3, -1.4, 1.9), to: rel(-4.6, -.8, 2.1), look: rel(6, 0, 1.2), dur: 4, fov: 50, say: ['다윗', '간밤 천둥에 놀라 여섯 마리가 흩어졌구나. 해가 지기 전에 모두 데려와야 해.'] });
  endCine(Math.PI); G.marker = () => G.targets.find(j => !j.gone)?.pos; ui.toast(I.touch ? '점프와 구르기 버튼으로 몸을 풀어 보세요' : '방향키로 걷고, Space로 점프, Q로 구릅니다', 6);
  const round = async (spots, title, tip) => { G.targets = spots.map(([x, z]) => new Jar(x, z)); ui.goal(title, `항아리 0 / ${spots.length}`); ui.tip(tip); let k = 0; await until(() => { const n = G.targets.filter(j => j.gone).length; if (n !== k) { k = n; ui.sub(`항아리 ${n} / ${spots.length}`); } return n === spots.length; }); };
  say('나가기 전에 물매부터 손에 익혀 두자.'); await round([[11, 22], [14.5, 20], [18, 23]], '물매를 연습하세요', `${key('마우스 왼쪽', '물매')} 길게 눌러 돌리고, 놓으면 던집니다`);
  say('좋아. 이번에는 더 먼 것을.'); await round([[31, 25], [35, 19], [28, 8]], '먼 항아리를 맞히세요', '고리가 <em>금빛</em>일 때 놓으면 훨씬 강하게 날아갑니다'); ui.tip('');
  await wait(.8); await gift('stone', '돌을 고르는 손끝에 힘이 붙었습니다'); save(1);
}

/* 흩어진 양 */
async function gather(resume) {
  const p = P(); for (const s of G.sheep) if (s.extra) { s.st = 'script'; G.level.remove(s.root); } G.sheep = G.sheep.filter(s => !s.extra); const L = flock(), step = sheepStep(L); setMusic('pasture'); G.targets = []; G.updaters.push(step);
  if (resume) { p.place(at(0, 0, 16), Math.PI); checkpoint(p.pos, Math.PI); endCine(Math.PI); }
  let penned = 0, fights = 0, busy = false, taught = false; ui.goal('흩어진 양을 우리로 데려오세요', '우리에 들어온 양 0 / 6'); ui.tip(`양에게 다가가 ${key('E', '행동')} 를 누르면 따라옵니다. 빛기둥이 선 곳에는 시편 두루마리가 있습니다`); wait(9).then(() => { if (!taught) ui.tip(''); });
  G.onPenned = s => { penned++; ui.sub(`우리에 들어온 양 ${penned} / 6`); play('pick'); p.gain(12); checkpoint(at(0, 0, 13.5), Math.PI); if (penned === 1) say('양은 목자의 음성을 알아듣지. 다음 양을 찾으러 가자.'); if (penned === 3) wait(1.5).then(() => until(() => G.mode === 'play' && !live().length)).then(() => gift('three', '양 세 마리를 찾았습니다')); if (penned === 5) say('이제 하나만 더.'); };
  const lost = () => L.filter(s => s.st === 'graze' || s.st === 'script'), ready = s => s.st === 'graze' && !(s.i === 3 && s.guard !== 2) && !(s.i === 5 && s.guard !== 2);
  G.marker = () => { if (live().length) return null; const f = L.filter(s => s.st === 'follow' || s.st === 'enter'), g = lost(); if (f.length && (f.length >= 3 || !g.length)) return V(0, ground(0, 9), 9); return g.sort((a, b) => dist2(a.pos, p.pos) - dist2(b.pos, p.pos))[0]?.pos; };
  const can = () => { const s = lost().filter(s => dist2(s.pos, p.pos) < 8).sort((a, b) => dist2(a.pos, p.pos) - dist2(b.pos, p.pos))[0]; return s && !busy && !live().length ? s : null; };
  G.prompter = () => { const s = can(); if (!s) return null; if (s.i === 4 && s.lie) return '잠꾸러기에게 수금 들려주기'; return ready(s) ? `${s.n} 부르기` : null; };
  G.onAct = async () => {
    const s = can(); if (!s) return; if (s.i === 4 && s.lie) { busy = true; await lullaby(s); busy = false; return; } if (!ready(s)) return;
    s.st = 'follow'; s.goal = null; s.sound(); play('call'); ring(p.pos, 9, .7, 0xffe0a0); ui.tip(''); say(s.found, 3.6);
  };
  const [, , thorny, greedy, , bold] = L;
  await until(() => {
    const d = i => dist2(L[i].pos, p.pos); if (G.mode !== 'play') return false;
    if (!thorny.set && d(2) < 24) { thorny.set = true; G.targets = [...thorny.thorns]; }
    if (!greedy.guard && d(3) < 25 && !live().length) { greedy.guard = 1; fights++; const a = Math.atan2(greedy.pos.x - p.pos.x, greedy.pos.z - p.pos.z); for (const o of [-.7, .7]) spawn('wolf', greedy.pos.x + Math.sin(a + o) * 9, greedy.pos.z + Math.cos(a + o) * 9); play('howl'); setMusic('battle'); say('늑대다! 먹보에게서 떨어져!'); taught = true; ui.tip(`늑대의 눈이 번뜩이고 덮치는 순간 ${key('F', '지팡이')} 를 누르면 <em>되받아칩니다</em>. ${key('Space', '구르기')} 로 피해도 됩니다`); }
    if (!bold.guard && d(5) < 27 && !live().length) { bold.guard = 1; meetAlpha(bold); }
    if (greedy.guard === 1 && !live().length) { greedy.guard = 2; setMusic('pasture'); ui.tip(''); ui.toast('늑대를 쫓아냈습니다'); }
    return penned >= 6 && !live().length;
  });
  G.onAct = G.prompter = G.marker = null; G.targets = []; G.updaters.splice(G.updaters.indexOf(step), 1); save(2); await wait(1.2);
}
async function lullaby(s) {
  const p = P(); G.mode = 'cine'; document.body.classList.add('letter'); p.vel.set(0, 0, 0); p.aiming = false; const a = Math.atan2(s.pos.x - p.pos.x, s.pos.z - p.pos.z); p.faceYaw = a; p.pos.copy(at(s.pos.x - Math.sin(a) * 2.6, 0, s.pos.z - Math.cos(a) * 2.6)); p.play = true; setMusic('hush'); ui.toast(I.touch ? '빛이 고리에 닿을 때 그 줄을 누르세요' : '빛이 고리에 닿을 때 A S D F 를 누르세요', 5);
  shot({ from: rel(2.4, 2.6, 1.5), to: rel(1.6, 3, 1.3), look: rel(1.1, 0, .8), dur: 40, fov: 40, lock: true }); const k = await performHarp({ short: true }); if (P().play !== true) return; p.play = false; s.lie = false; s.st = 'graze'; s.t = 9; s.goal = null; s.sound(); p.gain(20 + k * 40); endCine(a); setMusic('pasture'); ui.toast(k > .8 ? '잠꾸러기가 기분 좋게 눈을 떴습니다' : '잠꾸러기가 눈을 떴습니다');
}
async function meetAlpha(s) { // 우두머리와의 첫 만남. 체력이 깎이면 물러난다
  const p = P(); beginCine(); G.enemies = G.enemies.filter(e => !e.gone); const a = Math.atan2(s.pos.x - p.pos.x, s.pos.z - p.pos.z), w = spawn('alpha', s.pos.x + Math.sin(a) * 5, s.pos.z + Math.cos(a) * 5, { boss: true }); w.calls = []; w.st = 'recover'; w.a = 'bite'; w.t = -99; w.keepBody = true; setMusic('tense'); p.faceYaw = a; w.yaw = a + Math.PI; const f = (d, r, y) => () => V(w.pos.x + Math.sin(w.yaw) * d + Math.cos(w.yaw) * r, w.pos.y + y, w.pos.z + Math.cos(w.yaw) * d - Math.sin(w.yaw) * r);
  await shot({ from: f(4.6, 1.8, .7), to: f(3.4, .9, 1), look: f(0, 0, 1.1), dur: 3.4, fov: 36 }); w.set('roar'); await shot({ from: f(3, -.8, 1), to: f(3.8, -.5, 1.2), look: f(0, 0, 1.2), dur: 2.4, fov: 42, say: ['다윗', '저렇게 큰 늑대는 처음 봐…'] });
  endCine(a); w.set('hunt'); setMusic('battle'); G.boss = w; ui.boss('잿빛 늑대'); ui.tip(`우두머리는 두 번 잇달아 덮칩니다. 번뜩임을 보고 ${key('F', '지팡이')} 로 쳐내세요`); const out = w.max * .7; await until(() => w.hp < out || w.gone); w.keepBody = false; w.boss = false; w.hp = 0; w.set('flee'); w.away = a; play('howl'); G.boss = null; ui.boss(null); ui.tip(''); setMusic('pasture'); s.guard = 2; say('물러갔나… 아니, 해가 지면 다시 오겠지.', 5);
}

/* 쉴만한 물가 */
async function rest(resume) {
  const p = P(); if (resume) pennedFlock(); G.mode = 'cine'; beginCine(); ui.goal(''); ui.tip(''); setSky('dusk', resume ? 0 : 9); setMusic('dusk'); p.pos.copy(at(0, 0, 12.6)); p.yaw = p.faceYaw = Math.PI; checkpoint(p.pos, Math.PI);
  await shot({ from: at(14, 5, 17), to: at(10, 3.4, 15), look: V(0, 1, 0), dur: 6, fov: 45, verse: [PSALM23[1], '시편 23:2'] });
  await shot({ from: rel(2.6, .9, 1.45), to: rel(2, .6, 1.55), look: rel(0, 0, 1.5), dur: 3.6, fov: 34, say: ['다윗', '모두 놀랐을 테니, 노래를 들려줄게.'] });
  p.play = true; setMusic('hush'); ui.toast(I.touch ? '빛이 고리에 닿을 때 그 줄을 누르세요' : '빛이 고리에 닿을 때 A S D F 를 누르세요', 5); shot({ from: at(2.6, 1.7, 15.8), to: at(3.6, 2.3, 16.6), look: V(innerWidth < innerHeight ? -.9 : 1.7, 1.1, innerWidth < innerHeight ? 11 : 9), dur: 40, fov: 44, lock: true }); const k = await performHarp(); p.play = false; for (const s of G.sheep) s.lie = Math.random() < .75; play('grace');
  p.praise = 100; G.stats.harp = Math.round(k * 100); await shot({ from: at(10, 3, -6), to: at(9, 5.4, -8), look: V(0, .6, 1), dur: 4.6, fov: 44, say: ['다윗', k > .85 ? '다들 편안히 누웠구나. 참 좋은 저녁이야.' : '이제 좀 편안해 보이는구나.'] });
  endCine(Math.PI); await wait(.4); await gift('harp', k > .85 ? '마음을 다한 연주에 양 떼가 평안히 누웠습니다' : '노래를 들은 양 떼가 평안히 누웠습니다'); save(3);
}

/* 밤 파수: 세 차례의 습격과 우두머리 */
async function watchNight(resume) {
  const p = P(); if (resume) { pennedFlock(); p.place(at(0, 0, 13), Math.PI); setSky('dusk'); endCine(Math.PI); } checkpoint(at(0, 0, 13), Math.PI); setMusic('dusk');
  ui.goal('해가 지기 전에 모닥불을 피우세요', '모닥불 0 / 3'); say('불을 피워 두면 늑대들도 쉽게 다가오지 못해.'); const cold = () => G.fires.filter(f => !f.lit).sort((a, b) => dist2(a.pos, p.pos) - dist2(b.pos, p.pos))[0]; G.marker = () => cold()?.pos; G.prompter = () => { const f = cold(); return f && dist2(f.pos, p.pos) < 3.2 ? '불 피우기' : null; };
  G.onAct = () => { const f = cold(); if (!f || dist2(f.pos, p.pos) > 3.2) return; f.lit = true; play('fire', f.pos); puff(f.pos.clone().add(V(0, .6, 0)), 40, { color: 0xffa040, size: .16, speed: 3, up: 5, life: 1.4, add: 1, alpha: 1 }); ui.sub(`모닥불 ${G.fires.filter(f => f.lit).length} / 3`); };
  await until(() => !cold()); G.marker = G.prompter = G.onAct = null; setSky('night', 7); setMusic('night'); ui.goal('양 우리를 지키세요', '어둠이 내립니다'); await wait(4); G.night = true; play('howl'); say('온다…'); await wait(2.4);
  const calm = { hp: 100, max: 100, pos: V(), rad: 0 }, home = V(0, 0, 0); let lost = false; G.onPrey = (dt, e) => { calm.hp -= dt * 5; if (!calm.told) { calm.told = true; ui.toast('늑대가 양 우리를 위협합니다! 돌을 던져 이쪽으로 끌어내세요', 5); } if (Math.random() < dt * 1.2) G.sheep[Math.random() * G.sheep.length | 0]?.sound(); for (const s of G.sheep) s.lie = false; if (calm.hp <= 0 && !lost) { lost = true; ui.toast('양 떼가 겁에 질렸습니다', 4); p.hp = 0; p.st = 'down'; p.t = 0; G.onDeath(); } };
  G.marker = () => live().filter(e => e.prey).sort((a, b) => dist2(a.pos, home) - dist2(b.pos, home))[0]?.pos;
  const pack = list => list.map(([deg, prey]) => { const a = deg * Math.PI / 180, e = spawn('wolf', Math.sin(a) * 34, Math.cos(a) * 34); e.st = 'hunt'; e.wants = prey; e.prey = prey ? home : null; return e; });
  let alpha = null; G.onRetry = () => { calm.hp = Math.max(calm.hp, 70); lost = false; for (const e of live()) if (e.wants) e.prey = home; if (alpha && alpha.hp > 0) { G.boss = alpha; alpha.calls = [.66, .33]; } };
  const waves = [[[150, 1], [205, 1]], [[60, 1], [180, 1], [290, 0]], [[30, 1], [120, 1], [200, 0], [270, 1]]], names = ['첫째 습격', '둘째 습격', '셋째 습격'];
  for (let i = 0; i < 3; i++) { G.boss = calm; ui.boss('양 떼의 평안'); ui.goal('양 우리를 지키세요', names[i]); setMusic('battle'); play('howl'); pack(waves[i]); await until(() => !live().length); setMusic('night'); calm.hp = Math.min(100, calm.hp + 30); p.gain(20); checkpoint(at(0, 0, 13), Math.PI); if (i < 2) { say(['잠시 숨을 고르자. 아직 끝나지 않았어.', '이번엔 더 많이 올 거야.'][i]); await wait(5); } }
  await wait(1.5); beginCine(); G.boss = null; ui.boss(null); setMusic('tense'); p.pos.copy(at(0, 0, 14)); p.yaw = p.faceYaw = 0; G.enemies = []; alpha = spawn('alpha', 0, 27, { boss: true }); alpha.calls = [.66, .33]; alpha.yaw = Math.PI; alpha.st = 'recover'; alpha.a = 'bite'; alpha.t = -99; const w = alpha, f = (d, r, y) => () => V(w.pos.x + Math.sin(w.yaw) * d + Math.cos(w.yaw) * r, w.pos.y + y, w.pos.z + Math.cos(w.yaw) * d - Math.sin(w.yaw) * r);
  await shot({ from: rel(-3.4, 1, 1.8), to: rel(-2.8, .8, 1.7), look: () => w.pos.clone().add(V(0, 1.2, 0)), dur: 3.6, fov: 38, say: ['다윗', '역시 너였구나.'] }); await shot({ from: f(4.4, 1.4, .6), to: f(3, .7, .9), look: f(0, 0, 1.1), dur: 3, fov: 36 }); alpha.set('roar'); await shot({ from: f(3, -.8, .9), to: f(4, -.6, 1.2), look: f(0, 0, 1.25), dur: 2.2, fov: 44 });
  endCine(0); alpha.set('hunt'); G.boss = alpha; ui.boss('잿빛 늑대'); setMusic('boss'); ui.goal('잿빛 늑대를 물리치세요', '되받아치면 크게 휘청입니다');
  G.onHowl = () => { ui.toast('잿빛 늑대가 무리를 부릅니다'); const n = G.save.level === 'easy' ? 1 : 2; for (let k = 0; k < n; k++) { const a = rand(6.28), e = spawn('wolf', p.pos.x + Math.sin(a) * 17, p.pos.z + Math.cos(a) * 17); e.st = 'hunt'; } };
  await until(() => alpha.hp <= 0); for (const e of live()) { e.hp = 0; e.set('flee'); e.away = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z); } G.boss = null; ui.boss(null); ui.goal(''); G.onPrey = G.onHowl = G.onRetry = G.marker = null; setMusic('dusk'); ui.verse('이스라엘을 지키시는 자는 졸지도 아니하고 주무시지도 아니하시리로다', '시편 121:4', 7); await wait(6);
}

/* 셈: 막내가 없다. 기록을 보여 주고 다음 장으로 */
async function tally() {
  const p = P(); beginCine(); p.pos.copy(at(0, 0, 11.6)); p.yaw = p.faceYaw = Math.PI; await shot({ from: rel(2.6, .9, 1.45), to: rel(2, .6, 1.55), look: rel(0, 0, 1.5), dur: 4.4, fov: 34, say: ['다윗', '하나, 둘, 셋… 여섯. 막내 어린양이 없어!'] }); play('lamb');
  await shot({ from: rel(-3.6, 1.2, 2), to: rel(-3, .9, 2.1), look: V(0, 4, -80), dur: 4.4, fov: 40, say: ['다윗', '저 울음소리… 골짜기 쪽이야. 혼자 둘 수는 없어.'] }); const s = G.stats, m = Math.floor(s.time / 60), c = [];
  c.push(`걸린 시간 ${m}분 ${Math.floor(s.time % 60)}초`, `금빛 고리로 던진 돌 ${s.perfects || 0}개, 되받아치기 ${s.parries || 0}번`, `수금 연주 ${s.harp ?? 0}점, 시편 두루마리 ${G.save.verses.length} / 6`, s.falls ? `다시 일어선 횟수 ${s.falls}번` : '한 번도 쓰러지지 않았습니다'); await ui.choose('푸른 초장을 마쳤습니다', c.join('\n'), [{ id: 'next', name: '골짜기로' }]);
}

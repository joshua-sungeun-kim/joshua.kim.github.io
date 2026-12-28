// 이야기: 세 장의 진행, 컷신, 목표. 성경 본문은 개역한글
import { T, G, V, rand, dist2, until, wait, tasks, persist, damp } from './state.js';
import { setSky, puff, post, shake, ring } from './engine.js';
import { loadLevel, onGround, ground, pathX, streamZ } from './world.js';
import { Player, Sheep, Beast, Goliath, Jar, slowmo, glow } from './actors.js';
import { shot, beginCine, endCine, dropShot } from './camera.js';
import { ui, key } from './ui.js';
import { play, setMusic } from './audio.js';
import { pressed } from './input.js';
import { need } from './assets.js';

const at = (x, y, z) => onGround(x, z, y), P = () => G.player;
const near = (p, r) => until(() => G.mode === 'play' && dist2(P().pos, p) < r);
const live = () => G.enemies.filter(e => e.hp > 0);
const checkpoint = (p, yaw) => { G.checkpoint = p.clone(); G.checkYaw = yaw; };
// 카메라가 플레이어를 기준으로 움직이도록 상대 좌표를 만든다
const rel = (f, r, y) => () => { const p = P(), s = Math.sin(p.yaw), c = Math.cos(p.yaw); return V(p.pos.x + s * f - c * r, p.pos.y + y, p.pos.z + c * f + s * r); };

export function prepare(n) {
  tasks.clear(); dropShot(); G.targets = []; G.waves = []; G.over = false; G.fold = false; G.onPenned = G.onBeaten = G.onBreak = G.onFinal = null; G.chapter = n; G.slow = 1; G.slowT = 0;
  loadLevel(n); G.player ||= new Player(); const p = P(), [x, z, yaw] = G.def.start; p.reset(); p.carry = p.play = p.custom = p.faceYaw = p.walkTo = null; p.smooth = 0; p.place(V(x, 0, z), yaw); checkpoint(p.pos, yaw); ui.boss(null); ui.goal(''); ui.tip(''); ui.hush();
}
export function titleScene() { prepare(1); G.mode = 'title'; const p = P(); p.yaw = p.root.rotation.y = 2.2; for (const [x, z] of [[6, 31], [8.5, 34], [1, 29.5], [5, 27], [-3, 28], [10, 30]]) new Sheep(x, z); setMusic('pasture'); }
let starting = 0;
export async function startChapter(n) {
  const turn = ++starting;
  G.mode = 'loading'; ui.screen(null); ui.fade(1, .6); const ready = need(n); await wait(.7); ui.busy(true); try { await ready; } catch { ui.busy(false); ui.toast('그림 파일을 받지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요', 8); ui.fade(0, .5); G.mode = 'title'; ui.screen('title'); return; } if (turn !== starting) return; ui.busy(false); prepare(n); if (n === 1) G.stats = { time: 0, hits: 0, throws: 0, falls: 0 };
  G.save.chapter = n; G.save.unlocked = Math.max(G.save.unlocked, n); persist(); beginCine(); await wait(.3); ui.fade(0, 1.8); [, one, two, three][n]();
}

/* 1장 */
async function one() {
  setMusic('pasture'); G.fold = true; [[27, 45], [47, 14], [-21, 34], [38, -33], [-17, -36], [10, -50]].forEach(([x, z]) => new Sheep(x, z)); const p = P(); p.faceYaw = Math.PI; p.play = true;
  ui.chapter('1장', '푸른 초장', '베들레헴 들판');
  await shot({ from: at(52, 17, 62), to: at(30, 10, 50), look: V(0, 2, 0), look2: V(0, 1, 12), dur: 7.5, fov: 48 });
  await shot({ from: rel(3.4, 2.2, 1.1), to: rel(2.6, 1.2, 1.5), look: rel(0, 0, 1.35), dur: 6.5, fov: 36, verse: ['여호와는 나의 목자시니 내가 부족함이 없으리로다', '시편 23:1'] });
  p.play = false; await shot({ from: rel(-3, -1.4, 1.9), to: rel(-4.6, -.8, 2.1), look: rel(6, 0, 1.2), dur: 4, fov: 50, say: ['다윗', '양들이 멀리 흩어졌구나. 해가 지기 전에 모두 데려와야 해.'] });
  endCine(Math.PI);
  G.targets = [new Jar(11, 22), new Jar(14.5, 20), new Jar(18, 23)]; G.marker = () => G.targets.find(j => !j.gone)?.pos;
  ui.goal('물매를 연습하세요', '항아리 0 / 3'); ui.tip(`${key('마우스 왼쪽', '물매')} 길게 눌러 돌리고, 고리가 금빛일 때 놓으면 강하게 날아갑니다`);
  let k = 0; await until(() => { const n = G.targets.filter(j => j.gone).length; if (n !== k) { k = n; ui.sub(`항아리 ${n} / 3`); } return n === 3; });
  ui.goal('흩어진 양을 우리로 데려오세요', '우리에 들어온 양 0 / 6'); ui.tip(`양에게 다가가 ${key('E', '행동')} 를 누르면 목자의 노래를 듣고 따라옵니다. 돌담 우리로 데려가세요`);
  let penned = 0, raid = false; G.onPenned = () => { penned++; ui.sub(`우리에 들어온 양 ${penned} / 6`); play('pick'); p.gain(12); if (penned === 1) ui.toast('양들은 목자의 목소리를 압니다'); };
  G.marker = () => { const f = G.sheep.filter(s => s.st === 'follow'), g = G.sheep.filter(s => s.st === 'graze'); if (f.length && (f.length >= 3 || !g.length)) return V(0, ground(0, 9), 9); return g.sort((a, b) => dist2(a.pos, p.pos) - dist2(b.pos, p.pos))[0]?.pos; };
  G.prompter = () => G.sheep.some(s => s.st === 'graze' && dist2(s.pos, p.pos) < 9) ? '양 부르기' : null;
  G.onAct = () => { let n = 0; for (const s of G.sheep) if (s.st === 'graze' && dist2(s.pos, p.pos) < 16) { s.st = 'follow'; s.sound(); n++; } play('call'); ring(p.pos, 16, .8, 0xffe0a0); if (n) ui.tip(''); };
  await until(() => { if (!raid && penned >= 2 && G.mode === 'play' && p.pos.length() > 20) { raid = true; const a = p.yaw + rand(-.5, .5); for (const o of [-.35, .35]) { const x = p.pos.x + Math.sin(a + o) * 19, z = p.pos.z + Math.cos(a + o) * 19; const q = V(x, 0, z); G.def.clamp(q); new Beast('wolf', q.x, q.z); } play('howl'); setMusic('battle'); ui.toast('늑대가 양을 노립니다!'); ui.tip(`${key('Space', '구르기')} 구르기, ${key('F', '지팡이')} 지팡이. 공격이 닿는 순간 구르면 시간이 느려집니다`); G.raid = true; } if (G.raid && !live().length) { G.raid = false; setMusic('pasture'); ui.tip(''); ui.toast('늑대를 쫓아냈습니다'); } return penned >= 6 && !live().length; });
  G.onAct = G.prompter = null; G.marker = null; await wait(1); beginCine(); setSky('dusk', 9); setMusic('dusk'); ui.goal(''); ui.tip('');
  p.pos.set(0, ground(0, 13), 13); p.yaw = Math.PI; p.faceYaw = Math.PI;
  await shot({ from: at(14, 5, 17), to: at(10, 3.4, 15), look: V(0, 1, 0), dur: 6, fov: 45, verse: ['그가 나를 푸른 초장에 누이시며 쉴만한 물 가으로 인도하시는도다', '시편 23:2'] });
  await shot({ from: rel(2.6, .9, 1.45), to: rel(2, .6, 1.55), look: rel(0, 0, 1.5), dur: 4, fov: 34, say: ['다윗', '하나, 둘, 셋… 막내 어린양이 보이지 않아.'] }); play('lamb');
  await shot({ from: rel(-3.6, 1.2, 2), to: rel(-3, .9, 2.1), look: V(0, 4, -80), dur: 4.4, fov: 40, say: ['다윗', '저 울음소리… 골짜기 쪽이야. 혼자 둘 수는 없어.'] });
  endCine(Math.PI); checkpoint(p.pos, Math.PI); const exit = at(0, 0, -79); G.marker = exit; ui.goal('잃어버린 어린양을 찾으세요', '골짜기 입구로 가세요'); await near(exit, 6); startChapter(2);
}

/* 2장 */
async function two() {
  const p = P(), zs = [86, 52, 8, -28, -60]; setMusic('night'); p.faceYaw = Math.PI; ui.chapter('2장', '사망의 음침한 골짜기', '해가 진 뒤'); const lamb = new Sheep(pathX(-88), -88, 'lamb'); lamb.lie = true; lamb.home = lamb.pos.clone(); lamb.st = 'wait';
  await shot({ from: at(pathX(70), 15, 70), to: at(pathX(82), 5, 82), look: V(pathX(30), 4, 30), look2: rel(0, 0, 1.4), dur: 7, fov: 52 }); play('howl');
  await shot({ from: rel(3, 1.3, 1.2), to: rel(2.2, .8, 1.5), look: rel(0, 0, 1.45), dur: 8, fov: 38, verse: ['내가 사망의 음침한 골짜기로 다닐찌라도 해를 두려워하지 않을 것은 주께서 나와 함께 하심이라', '시편 23:4'] });
  endCine(Math.PI); ui.goal('골짜기를 지나 어린양을 찾으세요', '꺼진 모닥불을 밝히면 체력이 회복됩니다');
  const nextFire = () => G.fires.find(f => !f.lit), hot = () => G.fires.find(f => !f.lit && dist2(f.pos, p.pos) < 3.4); G.prompter = () => hot() ? '불 밝히기' : null;
  G.onAct = () => { const f = hot(); if (!f) return; f.lit = true; play('fire', f.pos); p.hp = p.max; p.gain(18); const q = onGround(pathX(f.pos.z) - .5, f.pos.z + 2.2); checkpoint(q, Math.PI); puff(f.pos.clone().add(V(0, .6, 0)), 40, { color: 0xffa040, size: .16, speed: 3, up: 5, life: 1.4, add: 1, alpha: 1 }); ui.toast('불을 밝혔습니다. 이곳에서 다시 시작합니다'); };
  G.marker = () => (live().length ? null : nextFire()?.pos || lamb.pos);
  const fight = async (z, gate, list, msg) => { await until(() => G.mode === 'play' && p.pos.z < z); G.gate = gate; list.forEach(([k, dx, dz]) => new Beast(k, pathX(z + dz) + dx, z + dz)); play('howl'); setMusic('battle'); ui.goal(msg, ''); await until(() => !live().length); G.gate = null; setMusic('night'); ui.goal('골짜기를 지나 어린양을 찾으세요', '꺼진 모닥불을 밝히면 체력이 회복됩니다'); };
  await fight(46, 28, [['wolf', -4, -14], ['wolf', 5, -16]], '늑대를 물리치세요'); await fight(3, -16, [['wolf', 0, -15], ['wolf', -8, -10], ['wolf', 8, -11]], '늑대 떼를 물리치세요');
  await until(() => G.mode === 'play' && p.pos.z < -31); G.gate = -52; beginCine(); const bear = new Beast('bear', pathX(-46), -46, { boss: true }); bear.st = 'roar'; bear.t = -1; setMusic('tense'); p.faceYaw = Math.PI;
  await shot({ from: at(pathX(-38) + 3, 1, -39), to: at(pathX(-38) + 2, 1.4, -40.5), look: () => bear.pos.clone().add(V(0, 1.4, 0)), dur: 3.4, fov: 42 }); endCine(Math.atan2(bear.pos.x - p.pos.x, bear.pos.z - p.pos.z)); checkpoint(p.pos, Math.PI); G.boss = bear; ui.boss('골짜기의 곰'); setMusic('battle'); ui.goal('곰을 물리치세요', '땅을 내리치면 물결이 닿을 때 구르세요');
  await until(() => bear.hp <= 0); ui.boss(null); G.boss = null; G.gate = null; setMusic('night'); ui.goal('어린양의 울음소리를 따라가세요', '마지막 모닥불을 밝히세요'); play('lamb');
  await until(() => G.mode === 'play' && p.pos.z < -70); G.gate = -89; beginCine(); G.fill.position.copy(onGround(pathX(-84) + 4, -79, 6)); const lion = new Beast('lion', pathX(-84) + 1, -83.5, { boss: true }); lion.keepBody = true; lion.st = 'recover'; lion.a = 'pounce'; lion.t = -99; setMusic('tense'); p.faceYaw = Math.PI;
  await shot({ from: at(pathX(-88) - 1.6, .7, -86.2), to: at(pathX(-88) - 1.2, .8, -86.6), look: () => lamb.pos.clone().add(V(0, .35, 0)), dur: 3, fov: 36, say: ['다윗', '저기 있다. 다치지 않았구나.'] }); play('lamb');
  await shot({ from: () => lion.pos.clone().add(V(1.8, .7, 5)), to: () => lion.pos.clone().add(V(.7, 1.1, 3.6)), look: () => lion.pos.clone().add(V(0, 1.35, .4)), dur: 3.6, fov: 38 }); lion.set('roar'); lion.phase = 1;
  await shot({ from: () => lion.pos.clone().add(V(-.9, 1.1, 3.4)), to: () => lion.pos.clone().add(V(-.6, 1.2, 4.2)), look: () => lion.pos.clone().add(V(0, 1.5, .5)), dur: 2, fov: 44 });
  endCine(Math.atan2(lion.pos.x - p.pos.x, lion.pos.z - p.pos.z)); checkpoint(onGround(pathX(-71), -71), Math.PI); G.boss = lion; lion.set('hunt'); ui.boss('굶주린 사자'); setMusic('boss'); ui.goal('사자에게서 어린양을 지키세요', '눈이 번뜩이면 곧 덤벼듭니다');
  await until(() => lion.hp <= 0); G.over = true; ui.boss(null); G.boss = null; G.gate = null; setMusic('dusk'); ui.goal('어린양에게 가세요'); G.marker = lamb.pos; G.onAct = null; G.prompter = () => dist2(lamb.pos, p.pos) < 3 ? '어린양 안아 올리기' : null; let took = false; G.onAct = () => { if (dist2(lamb.pos, p.pos) < 3) took = true; }; await until(() => took);
  G.marker = null; G.prompter = G.onAct = null; beginCine(); ui.goal(''); lamb.st = 'carried'; lamb.root.scale.multiplyScalar(.95); p.carry = true; lamb.update = function (dt) { const q = p.B.torso.localToWorld(V(0, .36, -.15)); this.pos.copy(q); this.pos.y -= .3; this.root.rotation.set(0, p.yaw + Math.PI / 2, 0); this.b.legs.forEach(l => { l.u.rotation.x = .2; }); }; play('lamb'); play('grace'); setSky('glory', 9);
  p.pos.copy(onGround(pathX(-78), -78)); p.yaw = 0; p.faceYaw = 0; p.walkTo = { p: V(pathX(-60), 0, -58), v: 1.4 };
  await shot({ from: rel(4.2, 1.6, 1), to: rel(4.6, .8, 1.4), look: rel(0, 0, 1.5), dur: 6, fov: 38, say: ['다윗', '이제 괜찮아. 집으로 가자.'] });
  await shot({ from: rel(-3.5, 2, 1.2), to: rel(-6, 3, 4), look: rel(2, 0, 1.6), dur: 8.5, fov: 44, verse: ['내가 따라가서 그것을 치고 그 입에서 새끼를 건져내었고', '사무엘상 17:35'] }); startChapter(3);
}

/* 3장 */
async function three() {
  const p = P(); setMusic('tense'); p.faceYaw = Math.PI; ui.chapter('3장', '엘라 골짜기', '얼마 뒤, 전쟁터');
  const gol = new Goliath(0, -16); G.enemies = []; const heads = V(0, 3, -50); G.updaters.push(dt => { if (!G.enemies.includes(gol)) gol.update(dt); });
  await shot({ from: at(42, 24, 60), to: at(24, 14, 46), look: V(0, 5, -30), look2: heads, dur: 7, fov: 50 });
  await shot({ from: at(10, 1.8, 67), to: at(5, 1.8, 66), look: at(-4, 2, 76), look2: at(2, 2, 74), dur: 4.6, fov: 42, say: ['이스라엘 병사', '저 거인이 사십 일이나 우리를 모욕하는데, 나설 사람이 아무도 없다니.'] });
  await shot({ from: rel(2.8, .9, 1.4), to: rel(2.1, .5, 1.55), look: rel(0, 0, 1.5), dur: 6.5, fov: 34, verse: ['여호와께서 나를 사자의 발톱과 곰의 발톱에서 건져내셨은즉 나를 이 블레셋 사람의 손에서도 건져내시리이다', '사무엘상 17:37'] });
  endCine(Math.PI); ui.goal('시내에서 매끄러운 돌 다섯을 고르세요', '0 / 5');
  const spots = [-11, -5, .5, 6, 12].map(x => { const z = streamZ(x) + rand(-.8, .8), g = new T.Mesh(new T.SphereGeometry(.16, 16, 12).scale(1.2, .75, 1), new T.MeshStandardMaterial({ color: 0xf0e4c8, roughness: .25, emissive: 0xffc060, emissiveIntensity: .4 })), s = new T.Sprite(new T.SpriteMaterial({ map: glow(), color: 0xffcf80, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })); g.position.set(x, -.3, z); s.scale.setScalar(1.7); g.add(s); G.level.add(g); return g; });
  G.updaters.push(() => spots.forEach((s, i) => { if (s.visible) { s.position.y = -.26 + Math.sin(G.time * 2 + i) * .05; s.children[0].material.opacity = .65 + Math.sin(G.time * 3 + i) * .3; } }));
  const left = () => spots.filter(s => s.visible).sort((a, b) => dist2(a.position, p.pos) - dist2(b.position, p.pos))[0]; G.marker = () => left()?.position; G.prompter = () => left() && dist2(left().position, p.pos) < 2.1 ? '돌 줍기' : null;
  G.onAct = () => { const s = left(); if (s && dist2(s.position, p.pos) < 2.1) { s.visible = false; p.smooth++; play('pick'); play('splash'); puff(s.position, 14, { color: 0xffd48a, size: .16, speed: 2, up: 3, add: 1, alpha: 1 }); ui.sub(`${p.smooth} / 5`); } };
  await until(() => p.smooth >= 5); G.onAct = G.prompter = null; ui.verse('시내에서 매끄러운 돌 다섯을 골라서 자기 목자의 제구 곧 주머니에 넣고', '사무엘상 17:40', 6); const mark = at(0, 0, 18); G.marker = mark; ui.goal('골리앗 앞으로 나아가세요', '두 진영이 지켜보고 있습니다'); await near(mark, 4);

  G.marker = null; beginCine(); G.arena = true; p.pos.copy(at(0, 0, 13)); p.yaw = p.faceYaw = Math.PI; play('shofar'); ui.goal(''); const gp = gol.pos;
  await shot({ from: at(2.6, .5, -10), to: at(1.6, .7, -11), look: () => gp.clone().add(V(0, 1.2, 0)), look2: () => gp.clone().add(V(0, 2.9, 0)), dur: 4.6, fov: 48 }); gol.set('taunt'); play('shout');
  await shot({ from: at(-1.4, 2.1, -11.4), to: at(-1, 2.3, -12), look: () => gol.headPos(), dur: 4.4, fov: 34, say: ['골리앗', '막대기를 들고 나오다니, 네가 나를 개로 여기느냐!'] }); gol.set('stand');
  await shot({ from: rel(2.7, -1, 1.2), to: rel(1.9, -.55, 1.5), look: rel(0, 0, 1.52), dur: 8.5, fov: 34, verse: ['너는 칼과 창과 단창으로 내게 오거니와 나는 만군의 여호와의 이름으로… 네게 가노라', '사무엘상 17:45 중에서'] });
  await shot({ from: at(17, 5, 4), to: at(15, 3, 1), look: V(0, 1.6, -2), dur: 3, fov: 46 }); endCine(Math.PI); checkpoint(at(0, 0, 12), Math.PI);
  G.enemies = [gol]; G.boss = gol; gol.set('hunt'); setMusic('boss'); ui.boss('가드 사람 골리앗'); const g = ['', '방패를 무너뜨리세요', '창을 무너뜨리세요', '투구를 벗기세요']; ui.goal(g[1], '정면은 방패가 막습니다. 머리나 공격 직후를 노리세요'); play('cheer');
  G.onBreak = n => { play('cheer'); p.hp = Math.min(p.max, p.hp + 30); if (n < 4) ui.goal(g[n], n === 2 ? '뛰어오르면 착지 지점에서 벗어나세요' : '칼을 휘두르는 속도가 빨라집니다'); else { ui.boss(null); setMusic('tense'); ui.goal('이마를 겨누세요', '단 하나의 돌이면 됩니다'); ui.verse('여호와의 구원하심이 칼과 창에 있지 아니함을 이 무리로 알게 하리라', '사무엘상 17:47', 7); } };
  const hit = await new Promise(done => { G.onFinal = done; });

  // 마지막 한 돌: 돌을 따라가는 컷신
  G.over = true; beginCine(); setMusic(null); ui.goal(''); ui.boss(null); G.boss = null; G.waves = []; const gy = gol.yaw, d = V(Math.sin(gy), 0, Math.cos(gy)), dst = Math.max(9, dist2(p.pos, gol.pos)); p.pos.copy(gol.pos).addScaledVector(d, dst); p.pos.y = ground(p.pos.x, p.pos.z); p.yaw = p.faceYaw = gy + Math.PI; const A = p.pos.clone().add(V(0, 1.8, 0)), stone = new T.Mesh(new T.DodecahedronGeometry(.05, 2), new T.MeshStandardMaterial({ color: 0x85786a, roughness: .45 })); stone.visible = false; G.level.add(stone);
  p.custom = { torso: [-.06, -.55, 0], armR: [-2.75, 0, -.35], head: [.05, .5, 0] }; play('whirl'); await shot({ from: rel(1.6, .7, 1.5), to: rel(1.3, .4, 1.6), look: rel(0, 0, 1.6), dur: 1.7, fov: 34 }); p.custom = null; p.throwT = .5; play('throw'); play('slow'); stone.visible = true; let q = 0; const H = gol.headPos().add(V(0, .06, 0)), dir = H.clone().sub(A).normalize(), sd = V(-dir.z, 0, dir.x);
  G.updaters.push(dt => { if (q < 1) { q = Math.min(1, q + dt / 2.4); stone.position.lerpVectors(A, H, q); stone.rotation.x += dt * 9; puff(stone.position, 1, { color: 0xffd890, size: .06, life: .4, speed: .05, up: 0, add: 1, alpha: .7, spread: .02 }); } });
  await shot({ from: () => stone.position.clone().addScaledVector(dir, -.95).addScaledVector(sd, .3).add(V(0, .16, 0)), look: () => stone.position.clone().addScaledVector(dir, 2), dur: 2.4, fov: 52 }); q = 1; stone.visible = false; post.grace.value = .5; shake(.9); play('hit'); play('clang'); puff(H, 40, { color: 0xffe0a0, size: .2, speed: 7, up: 3, add: 1, alpha: 1 }); await wait(.5);
  gol.fall = .001; let boom = false; G.updaters.push(() => { if (!boom && gol.fall >= 1) { boom = true; shake(1.1); play('slam'); play('cheer'); puff(gol.pos.clone().addScaledVector(d, 2), 80, { size: 2, speed: 8, up: 2.5, life: 1.6, spread: 1.6, grow: 2 }); } });
  const gb = gol.pos.clone(); await shot({ from: gb.clone().addScaledVector(sd, 8).addScaledVector(d, 3).add(V(0, 1, 0)), to: gb.clone().addScaledVector(sd, 9.5).addScaledVector(d, 4).add(V(0, 1.8, 0)), look: gb.clone().add(V(0, 2, 0)), look2: gb.clone().addScaledVector(d, 1.5).add(V(0, .8, 0)), dur: 4.6, fov: 46 });
  setSky('glory', 7); setMusic('glory'); p.faceYaw = Math.PI;
  await shot({ from: rel(3.2, 1.5, .9), to: rel(2.7, .9, 1.35), look: rel(0, 0, 1.5), dur: 7, fov: 36, verse: ['전쟁은 여호와께 속한 것인즉 그가 너희를 우리 손에 붙이시리라', '사무엘상 17:47'] });
  play('cheer'); await shot({ from: at(9, 3, 24), to: at(20, 22, 40), look: V(0, 1, 6), look2: V(0, 2, -20), dur: 10, fov: 46, verse: ['나의 평생에 선하심과 인자하심이 정녕 나를 따르리니 내가 여호와의 집에 영원히 거하리로다', '시편 23:6'] });
  ui.hush(); G.save.done = true; persist(); G.mode = 'end'; document.body.classList.remove('letter'); const s = G.stats; document.getElementById('result').textContent = `플레이 시간 ${Math.floor(s.time / 60)}분 ${Math.floor(s.time % 60)}초, 던진 돌 ${s.throws}개, 다시 일어선 횟수 ${s.falls}번`; ui.screen('end');
}

/* 쓰러졌을 때: 체크포인트에서 다시 일어난다 */
G.onDeath = async () => {
  G.stats.falls++; slowmo(.35, 1.4); const mode = G.mode; await wait(1.2); if (mode !== 'play') return; G.mode = 'dead'; ui.fade(1, 1.2); await wait(1.1); ui.verse('내 영혼을 소생시키시고 자기 이름을 위하여 의의 길로 인도하시는도다', '시편 23:3', 4.5); await wait(3.2);
  const p = P(), pr = p.praise; p.reset(); p.praise = Math.max(pr, 40); p.place(G.checkpoint, G.checkYaw); p.inv = 2; G.waves = []; for (const e of G.enemies) e.reset(); if (G.raid) for (const e of live()) { e.pos.copy(onGround(p.pos.x + rand(-16, 16), p.pos.z - 20)); } G.mode = 'play'; ui.fade(0, 1.2); play('grace');
};

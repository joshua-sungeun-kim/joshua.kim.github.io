// 시작, 조작, 이동, 고치기, 지도, 카메라
import { T, V, U, ground, roadAt, roadDir, nearRoad, roadLen, prog, landColor, clamp, lerp, smooth, damp, angleTo } from './land.js';
import { STOPS, RIDES, GEAR } from './data.js';
import * as snd from './sound.js';
import { lang, tr, of, onLang, setLang } from './lang.js';

const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const track = (event, p) => window.dataLayer?.push({ event, ...p });
const LAST = STOPS.length - 1, KEY = 'journey.fixed', manual = new URLSearchParams(location.search).has('test');

/* 글로 읽기: 3D를 쓰지 못해도 모든 내용을 볼 수 있다 */
const HARD = () => tr('어려웠던 점', 'The problem'), SOLVE = s => s.hard ? tr('해결한 방법', 'How I solved it') : tr('지금 하는 일', 'What I do now'), ALSO = s => s.also ? `<p class="meta">${tr('함께 한 일', 'Also worked on')}: ${esc(s.also)}</p>` : '', TECH = s => `<p class="meta">${tr('쓴 기술', 'Built with')}: ${esc(s.tech)}</p>`;
/* 화면 글: HTML에는 한국어를 두고 영어는 data-en에 둔다 */
function words() {
  document.documentElement.lang = lang; document.title = tr('조슈아 솔루션의 여행', 'The Joshua Solution Journey');
  for (const e of document.querySelectorAll('[data-en]')) { e.dataset.ko ??= e.innerHTML; e.innerHTML = tr(e.dataset.ko, e.dataset.en); } for (const e of document.querySelectorAll('[data-en-label]')) { e.dataset.koLabel ??= e.getAttribute('aria-label'); e.setAttribute('aria-label', tr(e.dataset.koLabel, e.dataset.enLabel)); }
  $('btnLang').textContent = tr('EN', '한국어'); $('btnLang').lang = tr('en', 'ko'); $('btnLang').setAttribute('aria-label', tr('Switch to English', '한국어로 바꾸기')); $('btnSound').textContent = $('btnSound').getAttribute('aria-pressed') === 'true' ? tr('소리 켜짐', 'Sound on') : tr('소리 꺼짐', 'Sound off');
  $('readBody').innerHTML = STOPS.map(of).map(s => `<section><h3>${esc(s.name)}<small>${esc(s.years)}, ${esc(s.role)}</small></h3>${s.lead ? `<p>${esc(s.lead)}</p>` : ''}${s.hard ? `<h4>${HARD()}</h4><p>${esc(s.hard)}</p>` : ''}<h4>${SOLVE(s)}</h4><p>${esc(s.solve)}</p>${ALSO(s)}${TECH(s)}</section>`).join('');
}
words(); onLang(words); $('btnLang').onclick = () => { setLang(tr('en', 'ko')); track('journey_lang', { lang }); };
let readFrom; const read = v => { if (v) readFrom = document.activeElement; $('read').hidden = !v; if (v) { snd.hush(); $('readClose').focus(); } else readFrom?.focus?.(); };
$('btnRead').onclick = $('read2').onclick = () => { read(true); track('journey_read'); }; $('readClose').onclick = () => read(false);

/* 불러오기 */
let E, A, W, R, PLACES, sign; const fail = (m, e) => { $('go').textContent = m; read(true); throw e; };
try { E = await import('./engine.js'); } catch (e) { fail(tr('이 브라우저에서는 3D를 볼 수 없습니다', 'This browser cannot show 3D'), e); }
const { scene, cam, renderer, tier } = E;
try {
  [A, W, R, { PLACES, sign }] = await Promise.all([import('./assets.js'), import('./world.js'), import('./rider.js'), import('./places.js')]);
  await Promise.all([A.need(E.touch, f => { $('go').textContent = `${tr('길을 만드는 중', 'Building the road')} ${Math.round(f * 100)}%`; }), Promise.race([Promise.all([document.fonts.load('40px "Do Hyeon"', '가0'), document.fonts.load('700 15px "Pretendard J"', '가0')]).catch(() => {}), new Promise(r => setTimeout(r, 4000))])]);
} catch (e) { fail(tr('불러오지 못했습니다. 새로고침해 주세요', 'Could not load. Please refresh the page'), e); }
const RING = new T.RingGeometry(.44, .6, 40).rotateX(-Math.PI / 2), RM = new T.MeshBasicMaterial({ color: 0xffc531, fog: false, transparent: true, depthWrite: false });
const breathe = () => new Promise(r => setTimeout(r, 0)); await breathe(); R.initClips(); const world = W.build(); await breathe();

/* 장소 */
let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const spots = []; for (const [i, s] of STOPS.entries()) {
  const g = new T.Group(); g.position.set(s.pos.x, s.y, s.pos.z); g.rotation.y = s.rot; scene.add(g);
  const p = PLACES[s.id](g), w = (x, z, y = 0) => V(x, y, z).applyAxisAngle(V(0, 1, 0), s.rot).add(g.position), ok = !!saved[s.id];
  const sg = sign(s); sg.position.set(-7.6, 0, 8.2); sg.rotation.y = .35; g.add(sg);
  const nodes = p.nodes.map(([x, z, h]) => { const c = new T.Mesh(RING, RM); c.position.set(x, .06, z); g.add(c); return { p: w(x, z), h, c }; });
  U.uSt.value[i].set(s.pos.x, s.pos.z, ok ? 46 : 0);
  spots.push({ s, i, p, g, w, nodes, solids: [...p.solids, [-8.6, 7.9, .3], [-6.6, 8.5, .3]].map(([x, z, r]) => ({ p: w(x, z), r })), fixed: p.nodes.map(() => ok), k: p.nodes.map(() => +ok), u: +ok, done: ok, arrive: w(i === LAST ? -1.5 : 0, 10.8), face: s.rot + Math.PI, fresh: true }); await breathe();
}
const lamp = new T.PointLight(0xffffff, 0, 16, 1.8); scene.add(lamp); let lit = null;

/* 여행자와 조작 */
const me = { pos: roadAt(.004), vy: 0, lift: 0, yaw: 0, v: 0, ride: 0, t: 0 }, man = R.traveler(scene); { const d = roadDir(.004); me.yaw = Math.atan2(d.x, d.z); }
const look = { yaw: me.yaw, pitch: .2, dist: 5.4, idle: 9 }, keys = new Set(), stick = { x: 0, y: 0, id: null }; let mode = 'intro', trip = null, tour = null, shot = null, here = null, target = null, time = 0;
const MOVE = { ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
const editing = e => e.target.closest?.('button, a') || !$('read').hidden;
addEventListener('keydown', e => {
  if (e.code === 'Escape') { if (!$('read').hidden) read(false); document.body.classList.remove('mapon'); endTour(); return; }
  if (!$('read').hidden || e.ctrlKey || e.metaKey || e.altKey || mode === 'intro') return;
  if (MOVE[e.code]) { keys.add(MOVE[e.code]); trip = shot = null; endTour(); e.preventDefault(); }
  else if (e.code.startsWith('Shift')) keys.add('run'); else if (e.code === 'KeyE' && !e.repeat) act();
  else if (e.code === 'Space' && !editing(e)) { jump(); e.preventDefault(); }
});
addEventListener('keyup', e => { if (MOVE[e.code]) keys.delete(MOVE[e.code]); if (e.code.startsWith('Shift')) keys.delete('run'); });
addEventListener('blur', () => keys.clear());
const view = $('view'), ptr = new Map(); let pinch = 0;
view.addEventListener('pointerdown', e => {
  view.setPointerCapture(e.pointerId); if (tour) { endTour(); return; } if (mode === 'intro') return; view.focus({ preventScroll: true });
  if (e.pointerType === 'touch' && e.clientX < innerWidth * .45 && stick.id === null) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; const q = $('stick'); q.style.left = e.clientX + 'px'; q.style.top = e.clientY + 'px'; q.classList.add('on'); q.firstChild.style.transform = ''; return; }
  ptr.set(e.pointerId, [e.clientX, e.clientY]);
});
view.addEventListener('pointermove', e => {
  if (e.pointerId === stick.id) { let x = e.clientX - stick.ox, y = e.clientY - stick.oy; const l = Math.hypot(x, y), m = Math.min(1, 46 / (l || 1)); x *= m; y *= m; stick.x = x / 46; stick.y = y / 46; if (l > 8) trip = shot = null; $('stick').firstChild.style.transform = `translate(${x}px,${y}px)`; return; }
  const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY;
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return; }
  look.yaw -= dx * .005; look.pitch = clamp(look.pitch + dy * .004, -.12, 1.15); shot = null; look.idle = 0;
});
const up = e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('stick').classList.remove('on'); } ptr.delete(e.pointerId); pinch = 0; };
view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
const zoom = f => { look.dist = clamp(look.dist * f, 2.6, 22); }; view.addEventListener('wheel', e => { e.preventDefault(); if (mode !== 'intro') zoom(Math.exp(clamp(e.deltaY, -80, 80) * .002)); }, { passive: false });
function jump() { if (!me.lift && !trip && !tour && me.ride < 2) me.vy = 6.2; }

/* 고치기 */
const cap = t => { const e = $('cap'); e.textContent = t; e.hidden = !t; }, said = new Set(), say = id => { said.add(id); snd.say(id, cap); };
function act() { if (!target || trip || tour) return; const { spot, n } = target; spot.fixed[n] = true; snd.fix(spot.s.id, spot.fixed.filter(Boolean).length - 1); card(spot); target = null; $('act').hidden = true; }
$('act').onclick = () => { act(); view.focus({ preventScroll: true }); };
function solveAll(spot) { spot.fixed.fill(true); snd.fix(spot.s.id, 0); card(spot); }
function finish(spot) {
  spot.done = true; saved[spot.s.id] = 1; try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} snd.done(); track('journey_fix', { place: spot.s.id }); drawMap(); if (here === spot) { card(spot); say(spot.i === LAST ? 'home' : spot.s.id + '1'); } list();
  if (spot.i === LAST) startTour(); else if (here === spot && !calm) shot = { spot, f: 0, from: cam.position.clone(), q: cam.quaternion.clone() };
}
function card(spot) {
  const c = $('card'), s = spot && of(spot.s); if (!spot) { c.hidden = true; return; } const n = spot.fixed.filter(Boolean).length, all = n === spot.fixed.length, nx = STOPS[spot.i + 1] && of(STOPS[spot.i + 1]);
  const hard = s.hard ? `<h3>${HARD()}</h3><p>${esc(s.hard)}</p>` : '', small = innerWidth <= 860;
  c.classList.toggle('min', small && !all); c.innerHTML = `<header><h2>${esc(s.name)}</h2><p>${esc(s.years)}, ${esc(s.role)}</p></header>${all ? '' : `<div class="task">${esc(s.task)}<span>${spot.fixed.map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span></div>`}<div class="b">${all
    ? `<h3>${SOLVE(s)}</h3><p>${esc(s.solve)}</p>${hard}${s.lead ? `<p>${esc(s.lead)}</p>` : ''}${ALSO(s)}${TECH(s)}`
    : `${s.lead ? `<p>${esc(s.lead)}</p>` : ''}${hard}`}</div><footer>${all ? (nx ? `<button class="next" type="button" data-go="${spot.i + 1}">${tr('다음 장소로', 'Next stop')}: ${esc(nx.name)}</button>` : `<a class="next" href="../#contact">${tr('함께 일하기', 'Work with me')}</a><button class="skip" type="button" data-tour>${tr('걸어온 길 다시 보기', 'See the road again')}</button>`) : `<button class="skip" type="button" data-solve>${s.hard ? tr('고치지 않고 해결한 방법 보기', 'Skip to how I solved it') : tr('바로 보기', 'Skip ahead')}</button>`}</footer>`;
  c.hidden = false; c.scrollTop = 0;
}
$('card').onclick = e => { const b = e.target.closest('button'); if (!b) { if (innerWidth <= 860 && !e.target.closest('a')) $('card').classList.toggle('min'); return; } if (b.dataset.go) go(+b.dataset.go); else if ('solve' in b.dataset) solveAll(here); else if ('tour' in b.dataset) startTour(); view.focus({ preventScroll: true }); };

/* 이동: 지도는 길을 따라서, 이름은 바로 */
function start() {
  if (mode !== 'intro') return; mode = 'play'; document.body.classList.remove('intro'); snd.start(); snd.ready('tent'); say('intro'); track('journey_start'); view.focus({ preventScroll: true }); setTimeout(() => document.body.classList.add('knows'), 14000);
}
function go(i, t) {
  endTour(); shot = null; snd.hush(); document.body.classList.remove('mapon'); const s = spots[i], to = s ? s.s.t : t; if (s) snd.ready(s.s.id); if (calm) return s ? warp(i) : warpTo(roadAt(t), look.yaw);
  const from = nearRoad(me.pos.x, me.pos.z).t, len = Math.abs(to - from) * roadLen; trip = { from, to, end: s ? s.arrive : roadAt(to), face: s?.face, a: me.pos.clone(), f: 0, dur: clamp(len / 13, 4, 30) };
}
function warpTo(p, yaw) { trip = shot = null; endTour(); snd.hush(); document.body.classList.remove('mapon'); const run = () => { me.pos.copy(p); me.yaw = look.yaw = yaw; look.pitch = .2; me.v = me.lift = me.vy = 0; me.turn = undefined; focus = null; }; if (calm) return run(); $('fade').classList.add('on'); setTimeout(() => { run(); $('fade').classList.remove('on'); }, 320); }
const warp = i => { snd.ready(STOPS[i].id); warpTo(spots[i].arrive, spots[i].face); track('journey_jump', { place: STOPS[i].id }); };

function startTour() { shot = null; if (calm) { U.uCol.value = 1; toast(tr('걸어온 길의 색이 모두 돌아왔습니다', 'All the color has returned to the road')); return; } trip = null; tour = { f: 0, from: cam.position.clone(), q: cam.quaternion.clone() }; $('card').hidden = true; document.body.classList.add('tour'); toast(tr('화면을 누르면 멈춥니다', 'Tap the screen to stop')); }
function endTour() { if (!tour) return; tour = null; document.body.classList.remove('tour'); focus = null; if (here) card(here); }

let toastT; function toast(s) { const e = $('toast'); e.textContent = s; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2800); }

/* 지도: 위쪽이 지금이다 */
const MX = 118, MZ0 = -186, MZ1 = 196, tmpC = new T.Color(), base = (() => { const w = 118, h = 191, d = new ImageData(w, h), c = new T.Color(); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = -MX + i * 2, z = MZ0 + j * 2, y = ground(x, z), k = (j * w + i) * 4; if (y < .1) continue; const sl = ground(x + 2, z) - y; landColor(x, z, y, Math.abs(sl) / 2, c); { const l = c.r * .3 + c.g * .59 + c.b * .11; c.lerp(tmpC.setRGB(l, l, l), .28); } c.convertLinearToSRGB(); const f = 1.14 + clamp(sl, -1, 1) * .16; d.data.set([c.r * 255 * f, c.g * 255 * f, c.b * 255 * f, 255], k); } return d; })();
let mr = null;
function drawMap() {
  const box = $('mapBox').getBoundingClientRect(); if (!box.width) return; const sc = Math.min(box.width / (MX * 2), box.height / (MZ1 - MZ0)), w = MX * 2 * sc, h = (MZ1 - MZ0) * sc, c = $('mapC'), pr = Math.min(2, devicePixelRatio);
  mr = { x: (box.width - w) / 2, y: (box.height - h) / 2, sc }; c.width = w * pr; c.height = h * pr; Object.assign(c.style, { width: w + 'px', height: h + 'px', left: mr.x + 'px', top: mr.y + 'px' });
  const d = new ImageData(new Uint8ClampedArray(base.data), base.width, base.height); for (let k = 0; k < d.data.length; k += 4) { const i = k / 4, x = -MX + (i % base.width) * 2, z = MZ0 + Math.floor(i / base.width) * 2; let s = lerp(.1, .5, prog(z)); for (const q of spots) if (q.done) s = Math.max(s, 1 - smooth(30, 46, Math.hypot(x - q.s.pos.x, z - q.s.pos.z))); const l = d.data[k] * .3 + d.data[k + 1] * .59 + d.data[k + 2] * .11; for (let n = 0; n < 3; n++) d.data[k + n] = lerp(l, d.data[k + n], s); }
  const o = document.createElement('canvas'); o.width = base.width; o.height = base.height; o.getContext('2d').putImageData(d, 0, 0); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(o, 0, 0, c.width, c.height);
  x.beginPath(); for (let i = 0; i <= 160; i++) { const p = roadAt(i / 160); x.lineTo((p.x + MX) * sc * pr, (p.z - MZ0) * sc * pr); } x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#fff'; x.lineWidth = 5 * pr; x.stroke(); x.strokeStyle = '#30363a'; x.lineWidth = 3 * pr; x.stroke();
  [...$('pins').children].forEach((b, i) => { const q = at(STOPS[i].pos); b.style.left = q[0] + 'px'; b.style.top = q[1] + 'px'; });
}
const at = p => [mr.x + (p.x + MX) * mr.sc, mr.y + (p.z - MZ0) * mr.sc];
function places() {
  $('pins').innerHTML = STOPS.map(of).map((s, i) => `<button type="button" data-i="${i}" title="${esc(s.name)}" aria-label="${tr('길 따라가기', 'Follow the road to')}: ${esc(s.name)}">${i + 1}</button>`).join('');
  $('list').innerHTML = STOPS.map(of).map((s, i) => `<li><button type="button" data-i="${i}" aria-label="${tr('바로 가기', 'Jump to')}: ${esc(s.name)}"><b>${i + 1}</b><small>${esc(s.years.slice(0, 4))}</small>${esc(s.name)}</button></li>`).join('');
}
places(); onLang(() => { places(); list(); drawMap(); snd.hush(); if (here && !tour) card(here); if (mode === 'intro' && !$('go').disabled) $('go').textContent = GO(); });
const GO = () => tr('2009년으로 출발', 'Start in 2009');
function list() { for (const box of ['pins', 'list']) $(box).querySelectorAll('button').forEach((b, i) => { b.classList.toggle('done', spots[i].done); b.classList.toggle('here', spots[i] === here); }); }
$('mapBox').onclick = e => { const b = e.target.closest('button'); if (b) return go(+b.dataset.i); const r = $('mapBox').getBoundingClientRect(), x = (e.clientX - r.left - mr.x) / mr.sc - MX, z = (e.clientY - r.top - mr.y) / mr.sc + MZ0; go(-1, clamp(nearRoad(x, z).t, .004, .998)); };
$('list').onclick = e => { const b = e.target.closest('button'); if (b) { warp(+b.dataset.i); view.focus({ preventScroll: true }); } };
$('mapOpen').onclick = () => { document.body.classList.add('mapon'); drawMap(); }; $('mapClose').onclick = () => document.body.classList.remove('mapon');
$('btnSound').onclick = e => { const v = snd.toggle(); e.currentTarget.setAttribute('aria-pressed', v); e.currentTarget.textContent = v ? tr('소리 켜짐', 'Sound on') : tr('소리 꺼짐', 'Sound off'); };

/* 매 프레임 */
let focus = null, lift = 0, side = 0, stepN = 0; const SPEED = [3.4, 8, 11, 15, 20], tmp = V(), eye = V(), aim = V(), q0 = new T.Quaternion(), box = V();
function rideAt(t) { let i = 0; while (i <= LAST && t > STOPS[i].t) i++; return STOPS[Math.min(i, LAST)].ride; }
const solid = (c, cz, r) => { const dx = me.pos.x - c, dz = me.pos.z - cz, d = Math.hypot(dx, dz); if (d < r && d > .001) { me.pos.x = c + dx / d * r; me.pos.z = cz + dz / d * r; } };
function step(dt) {
  time += dt; const nr = nearRoad(me.pos.x, me.pos.z); me.t = nr.t; let speed = 0;
  let near = null, nd = 1e9; for (const q of spots) { const d = Math.hypot(me.pos.x - q.s.pos.x, me.pos.z - q.s.pos.z); if (d < nd) { nd = d; near = q; } }
  // 장소에 들어서면 내려서 걷는다
  const want = mode === 'intro' || (nd < 13.5 && !trip) || (trip && trip.f * trip.dur > trip.dur - .7 && trip.face !== undefined) ? 0 : rideAt(nr.t);
  if (want !== me.ride || time === dt) { if (want > me.ride && want > (me.best || 0)) { me.best = want; toast(tr(...RIDES[want])); if (want > 2) snd.play('carstart', .5); } me.ride = want; man.set(want); }
  { let g = 0; while (g < GEAR.length - 1 && nr.t > GEAR[g + 1][0]) g++; man.dress(g); if (g > (me.gear || 0) && mode === 'play') { me.gear = g; toast(tr(GEAR[g][1], GEAR[g][2])); snd.play('latch', .5); } }

  if (trip) {
    const a = trip; a.f = Math.min(1, a.f + dt / a.dur); const e = smooth(0, 1, a.f), t = lerp(a.from, a.to, e), sec = a.f * a.dur, p = roadAt(t), old = me.pos.clone();
    p.lerp(a.a, 1 - smooth(0, .8, sec)); p.lerp(a.end, smooth(a.dur - .9, a.dur, sec)); me.pos.copy(p); const mv = tmp.copy(p).sub(old); mv.y = 0; speed = mv.length() / dt;
    if (speed > .5) { me.yaw += angleTo(me.yaw, Math.atan2(mv.x, mv.z)) * (1 - Math.exp(-9 * dt)); look.yaw += angleTo(look.yaw, me.yaw) * (1 - Math.exp(-3.2 * dt)); look.pitch = damp(look.pitch, .2, 2, dt); }
    if (a.f >= 1) { trip = null; if (a.face !== undefined) { me.yaw = a.face; me.turn = a.face; } }
  } else if (mode === 'play' && !tour) {
    let x = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0) + stick.x, y = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0) - stick.y; const m = Math.min(1, Math.hypot(x, y));
    if (m > .12) {
      me.turn = undefined; const h = look.yaw + Math.atan2(-x, y); me.yaw += angleTo(me.yaw, h) * (1 - Math.exp(-(me.ride > 2 ? 4 : me.ride ? 6 : 11) * dt)); let top = SPEED[me.ride] * m * (keys.has('run') || (stick.id !== null && m > .95 && !me.ride) ? (me.ride ? 1.35 : 1.7) : 1); if (me.ride && nr.d > 6) top *= .5;
      me.v = damp(me.v, top, me.ride ? 2 : 9, dt); if (look.idle > .8) look.yaw += angleTo(look.yaw, me.yaw) * (1 - Math.exp(-(me.ride ? 1.7 : .8) * dt)) * (y < -.3 ? 0 : 1);
    } else me.v = damp(me.v, 0, me.ride ? 3 : 12, dt);
    if (me.turn !== undefined) { look.yaw += angleTo(look.yaw, me.turn) * (1 - Math.exp(-4 * dt)); if (Math.abs(angleTo(look.yaw, me.turn)) < .01) me.turn = undefined; }
    speed = me.v; const nx = me.pos.x + Math.sin(me.yaw) * me.v * dt, nz = me.pos.z + Math.cos(me.yaw) * me.v * dt, g0 = ground(me.pos.x, me.pos.z), ok = (a, b) => { const g = ground(a, b); return g > .05 && g - g0 < .12 + 1.5 * me.v * dt; };
    if (ok(nx, nz)) { me.pos.x = nx; me.pos.z = nz; } else if (ok(nx, me.pos.z)) me.pos.x = nx; else if (ok(me.pos.x, nz)) me.pos.z = nz; else me.v = 0;
    const body = me.ride > 2 ? 1 : .36; if (nd < 22) for (const c of near.solids) solid(c.p.x, c.p.z, c.r + .32); if (nr.d > 3) for (const t of W.TREES) if (Math.abs(t.x - me.pos.x) < 4 && Math.abs(t.z - me.pos.z) < 4) solid(t.x, t.z, Math.min(1.7, .3 * t.s) + body);
  }
  if (me.vy || me.lift) { me.vy -= 17 * dt; me.lift = Math.max(0, me.lift + me.vy * dt); if (!me.lift) me.vy = 0; }
  box.set(0, 0, 0); if (nd < 12 && near.p.floor) { box.copy(me.pos).sub(near.g.position).setY(0).applyAxisAngle(V(0, 1, 0), -near.s.rot); me.up = damp(me.up || 0, near.p.floor(box.x, box.z), 14, dt); } else me.up = 0;
  look.idle += dt; me.pos.y = ground(me.pos.x, me.pos.z) + .015 + me.up + me.lift; man.root.position.copy(me.pos); man.root.rotation.y = me.yaw;
  if (me.ride > 0) { const L = 1.1, fy = ground(me.pos.x + Math.sin(me.yaw) * L, me.pos.z + Math.cos(me.yaw) * L), by = ground(me.pos.x - Math.sin(me.yaw) * L, me.pos.z - Math.cos(me.yaw) * L); man.root.rotation.x = damp(man.root.rotation.x, Math.atan2(by - fy, 2 * L), 10, dt); } else man.root.rotation.x = 0;
  man.animate(speed, dt, me.lift > .05, me.pos, me.yaw, me.vy); U.uMe.value.copy(me.pos).y += .9; if (man.stepped && !me.lift && (time - stepN) > .2) { stepN = time; snd.step(nd < 11 ? nr.t > .3 : nr.d < 3.4 && nr.t > .42); }

  // 장소
  const now = mode === 'play' && !trip && nd < 14 ? near : (here && nd < 17 && near === here && !trip ? here : null);
  if (now !== here) { here = now; tour || card(here); list(); if (here) { snd.hush(); track('journey_visit', { place: here.s.id }); snd.ready(here.s.id); if (!here.done && here.i !== LAST && !said.has(here.s.id + '0')) say(here.s.id + '0'); } }
  const vis = Math.min(260, 1.9 / scene.fog.density) * tier.far;   // 안개에 묻히는 거리까지만 그린다
  for (const q of spots) {
    q.k.forEach((v, i) => { if (q.fixed[i] && v < 1) { q.k[i] = Math.min(1, v + dt / 1.3); q.fresh = true; } });
    if (!q.done && q.k.every(v => v >= 1)) finish(q);
    if (q.done && q.u < 1) { q.u = Math.min(1, q.u + dt / 2.6); U.uSt.value[q.i].z = 46 * smooth(0, 1, q.u); q.fresh = true; }
    const d = Math.hypot(q.s.pos.x - cam.position.x, q.s.pos.z - cam.position.z); q.g.visible = d < vis; if (q.fresh || d < 70 || (tour && d < 110)) { q.p.update(q.k, q.u, time, dt); q.fresh = false; }
    q.nodes.forEach((n, i) => { n.c.visible = !q.fixed[i] && mode === 'play' && d < 60 && !shot; });
  }
  RM.opacity = .7 + Math.sin(time * 3.2) * .25; if (near !== lit && nd < 40) { lit = near; const [x, y, z, c] = near.p.lamp; lamp.position.copy(near.w(x, z, y)); lamp.color.set(c); } if (lit) lamp.intensity = lit.p.lamp[4] * lit.u * (1 + Math.sin(time * 9) * .04);
  target = null; if (here && !tour && !shot) { let b = 2.4; here.nodes.forEach((n, i) => { if (here.fixed[i]) return; const d = Math.hypot(n.p.x - me.pos.x, n.p.z - me.pos.z); if (d < b) { b = d; target = { spot: here, n: i, node: n }; } }); }

  // 카메라
  const big = innerWidth > 860;
  if (tour) {
    tour.f += dt / 19; const e = tour.f, back = e < .8 ? smooth(0, 1, e / .8) : 1 - smooth(0, 1, (e - .8) / .2), t = lerp(.985, .03, back), p = roadAt(t), q = roadAt(clamp(t - .09)); U.uCol.value = Math.max(U.uCol.value, back);
    const w = e < .8 ? 1 : 1 - smooth(.8, .97, e); eye.set(p.x * .55 * w + (1 - w) * p.x + 6 * w, ground(p.x, p.z) + 17, p.z + 4); aim.set(q.x * .7, ground(q.x, q.z), q.z + 16); if (e > .8) aim.lerp(tmp.set(0, 14, 30), smooth(.8, .9, e));
    const k = smooth(0, .07, e); cam.position.copy(tour.from).lerp(eye, k); cam.lookAt(aim); if (k < 1) cam.quaternion.slerp(tour.q, 1 - k); if (e >= 1) endTour();
  } else if (mode === 'intro') {
    const q = spots[0], a = Math.sin(time * .1) * .16; cam.position.copy(q.w(Math.sin(a + .42) * 13, Math.cos(a + .42) * 13, 2.5)); cam.position.y = Math.max(cam.position.y, ground(cam.position.x, cam.position.z) + .8); cam.lookAt(q.w(0, -.5, 1.8));
  } else {
    const drive = me.ride > 2; tmp.copy(me.pos); tmp.y += (drive ? 1.25 : 1.45) - me.lift * .6; if (!focus) focus = tmp.clone(); else { focus.x = tmp.x; focus.z = tmp.z; focus.y = damp(focus.y, tmp.y, 9, dt); }
    look.far = damp(look.far || 1, drive ? 1.5 : me.ride ? 1.12 : 1, 2.5, dt); const d = look.dist * look.far * (cam.aspect < 1 ? 1.15 : 1), c = Math.cos(look.pitch); eye.set(focus.x - Math.sin(look.yaw) * d * c, focus.y + Math.sin(look.pitch) * d, focus.z - Math.cos(look.yaw) * d * c); eye.y = Math.max(eye.y, ground(eye.x, eye.z) + .45); cam.position.copy(eye); cam.lookAt(focus.x, focus.y + .1, focus.z);
    // 다 고치면 카메라가 잠깐 물러나 되살아난 모습을 보여 준다
    if (shot) { const s = shot; s.f += dt / 6.2; const k = smooth(0, .2, s.f) * (1 - smooth(.84, 1, s.f)), a = .34 - s.f * .3; if (s.f >= 1 || s.spot !== here) shot = null; else { q0.copy(cam.quaternion); eye.copy(s.spot.w(Math.sin(a) * 14.5, Math.cos(a) * 14.5, 3.4)); eye.y = Math.max(eye.y, ground(eye.x, eye.z) + 1); cam.position.lerp(eye, k); tmp.copy(cam.position); cam.position.copy(eye); cam.lookAt(s.spot.w(0, -1.4, 2.1)); q0.slerp(cam.quaternion, k); cam.position.copy(tmp); cam.quaternion.copy(q0); } }
  }
  // 카드와 지도에 가리지 않게 화면을 옮긴다
  const c = $('card'), sheet = !big && innerHeight > 520 && !c.hidden, wide = innerWidth / 1440; lift = damp(lift, sheet ? c.offsetHeight / 2 : 0, 6, dt); side = damp(side, mode === 'intro' ? (big ? -190 * wide : 0) : big && !tour ? (c.hidden ? 60 : -105) * Math.min(1, wide) : 0, mode === 'intro' ? 99 : 3, dt); if (mode === 'intro' && !big) lift = innerHeight * .2; cam.setViewOffset(innerWidth, innerHeight, side, lift, innerWidth, innerHeight); cam.updateMatrixWorld();
  man.vis(mode === 'play' && !(tour && tour.f > .05) && !(shot && shot.f > .12 && shot.f < .9));
  const p = tour ? Math.max(prog(cam.position.z), .5) : prog(mode === 'intro' ? spots[0].s.pos.z : me.pos.z), f = tour ? tmp.set(cam.position.x, ground(cam.position.x, cam.position.z), cam.position.z) : mode === 'intro' ? spots[0].g.position : me.pos; look.p = look.p === undefined || Math.abs(look.p - p) > .12 ? p : damp(look.p, p, 3, dt); world(look.p, f, dt); E.light(look.p, f);
  E.flash.value = near.u > 0 && near.u < 1 ? Math.sin(near.u * Math.PI) * .7 : 0;
  { const cx = cam.position.x, cz = cam.position.z, D = i => Math.hypot(cx - spots[i].s.pos.x, cz - spots[i].s.pos.z), h = spots[6], zn = 1 - smooth(13, 36, D(6)); snd.update(dt, { p: look.p, wet: 1 - smooth(.1, .24, look.p), sea: 1 - smooth(4, 14, cam.position.y - 1) * .75, zone: zn, zones: zn > 0 ? h.p.zones.map(([x, z]) => 1 - smooth(1.5, 9, h.w(x, z).distanceTo(me.pos))) : [0, 0, 0, 0], k: h.k, market: spots[7].u * (1 - smooth(10, 40, D(7))), wheel: spots[4].k[2] * (1 - smooth(6, 26, D(4))), ride: mode === 'play' && !tour ? me.ride : 0, speed, top: SPEED[me.ride] }); }
  hud();
}
function hud() {
  const a = $('act'); if (target) { const t = esc(of(target.spot.s).fix[target.n]); if (a.dataset.t !== t) { a.dataset.t = t; a.innerHTML = `<kbd>E</kbd>${t}`; } tmp.copy(target.node.p).setY(target.spot.s.y + target.node.h).project(cam); a.style.left = clamp((tmp.x + 1) / 2 * innerWidth, 90, innerWidth - 90) + 'px'; a.style.top = clamp((1 - tmp.y) / 2 * innerHeight, 110, innerHeight - 90) + 'px'; a.hidden = tmp.z > 1; } else a.hidden = true;
  if (mr) { const p = at(me.pos), e = $('me'); e.style.left = p[0] + 'px'; e.style.top = p[1] + 'px'; e.style.transform = `rotate(${Math.PI - me.yaw}rad)`; }
}

function resize() { E.resize(); drawMap(); }
resize(); addEventListener('resize', resize); new ResizeObserver(drawMap).observe($('mapBox')); list();
document.addEventListener('visibilitychange', () => snd.pause(document.hidden));
step(.016); E.render(); $('go').textContent = GO(); $('go').disabled = false; $('go').onclick = start; document.body.classList.add('ready');
// 뒤쪽 장소의 소품은 첫 화면을 띄운 다음에 받는다
A.props('mid').catch(() => {}).then(() => A.props('late')).catch(() => {}); E.warm();
let last = performance.now();
function frame(t) { const ms = t - last; last = t; if ($('read').hidden && !document.hidden) { step(clamp(ms / 1000, .001, .05)); E.render(); E.watch(ms); } requestAnimationFrame(frame); }
if (manual) window.J = { step, me, look, spots, warp, go, start, solveAll, startTour, keys, act, snap: E.render, info: renderer.info, E, get here() { return here; }, get trip() { return trip; }, get tour() { return tour; }, get shot() { return shot; }, get target() { return target; } }; else requestAnimationFrame(frame);

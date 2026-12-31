// 시작, 조작, 이동, 고치기, 지도, 카메라
import { T, V, U, build, ground, roadAt, roadDir, nearRoad, roadLen, prog, landColor, clamp, lerp, smooth, damp, angleTo } from './world.js';
import { STOPS, RIDES } from './data.js';
import { PLACES, traveler, sign } from './places.js';
import * as snd from './sound.js';

const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const track = (event, p) => window.dataLayer?.push({ event, ...p });
const LAST = STOPS.length - 1, KEY = 'journey.fixed';

/* 글로 읽기: 3D를 쓰지 못해도 모든 내용을 볼 수 있다 */
$('readBody').innerHTML = STOPS.map(s => `<section><h3>${esc(s.years)} ${esc(s.name)}</h3><p class="role">${esc(s.role)}</p>${s.lead ? `<p>${esc(s.lead)}</p>` : ''}${s.hard ? `<h4>어려웠던 점</h4><p>${esc(s.hard)}</p>` : ''}<h4>${s.hard ? '해결한 방법' : '지금 하는 일'}</h4><p>${esc(s.solve)}</p>${s.also ? `<p class="meta">함께 한 일: ${esc(s.also)}</p>` : ''}<p class="meta">쓴 기술: ${esc(s.tech)}</p></section>`).join('');
let readFrom; const read = v => { if (v) readFrom = document.activeElement; $('read').hidden = !v; if (v) $('readClose').focus(); else readFrom?.focus?.(); };
$('btnRead').onclick = $('read2').onclick = () => { read(true); track('journey_read'); }; $('readClose').onclick = () => read(false);

let renderer;
try { renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
catch { $('go').textContent = '이 브라우저에서는 3D를 볼 수 없습니다'; read(true); throw new Error('WebGL2 unavailable'); }
await Promise.race([Promise.all([document.fonts.load('40px "Do Hyeon"', '가0'), document.fonts.load('15px "Pretendard J"')]).catch(() => {}), new Promise(r => setTimeout(r, 4000))]);

renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.NeutralToneMapping;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .2, 1000), world = build(scene);
world.sun.shadow.mapSize.setScalar(touch ? 1024 : 2048);
let ratio = Math.min(devicePixelRatio, touch ? 1.4 : 1.75);
function resize() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 62 : 50; drawMap(); }

/* 장소 */
let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const spots = STOPS.map((s, i) => {
  const g = new T.Group(); g.position.set(s.pos.x, s.y + .06, s.pos.z); g.rotation.y = s.rot; scene.add(g);
  const p = PLACES[s.id](g), w = (x, z) => V(x, 0, z).applyAxisAngle(V(0, 1, 0), s.rot).add(s.pos), ok = !!saved[s.id];
  const sg = sign(s); sg.position.set(-7.6, -.1, 8.2); sg.rotation.y = .35; g.add(sg);
  const nodes = p.nodes.map(([x, z, h]) => { const m = new T.Mesh(new T.OctahedronGeometry(.3), new T.MeshBasicMaterial({ color: 0xffd23f, fog: false })), r = new T.Mesh(new T.RingGeometry(.62, .8, 24).rotateX(-1.5708), new T.MeshBasicMaterial({ color: 0xffd23f, fog: false, transparent: true, depthWrite: false })); r.position.set(x, .28, z); m.position.set(x, 1.9, z); g.add(m, r); return { p: w(x, z), m, r }; });
  if (ok) U.uSt.value[i].set(s.pos.x, s.pos.z, 46); else U.uSt.value[i].set(s.pos.x, s.pos.z, 0);
  return { s, i, p, g, nodes, solids: [...p.solids, [-8.6, 7.9, .3], [-6.6, 8.5, .3]].map(([x, z, r]) => ({ p: w(x, z), r })), fixed: p.nodes.map(() => ok), k: p.nodes.map(() => +ok), u: +ok, done: ok, arrive: w(0, 10.8), face: s.rot + Math.PI, fresh: true };
});

/* 여행자와 조작 */
const me = { pos: roadAt(.004), vy: 0, lift: 0, yaw: 0, v: 0, ride: 0, t: 0 }, man = traveler(scene); { const d = roadDir(.004); me.yaw = Math.atan2(d.x, d.z); }
const look = { yaw: me.yaw, pitch: .3, dist: 8.5, idle: 9 }, keys = new Set(), stick = { x: 0, y: 0, id: null }; let mode = 'intro', trip = null, tour = null, here = null, target = null, time = 0;
const MOVE = { ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
const editing = e => e.target.closest?.('button, a') || !$('read').hidden;
addEventListener('keydown', e => {
  if (e.code === 'Escape') { if (!$('read').hidden) read(false); document.body.classList.remove('mapon'); endTour(); return; }
  if (!$('read').hidden || e.ctrlKey || e.metaKey || e.altKey || mode === 'intro') return;
  if (MOVE[e.code]) { keys.add(MOVE[e.code]); trip = null; endTour(); e.preventDefault(); }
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
  if (e.pointerId === stick.id) { let x = e.clientX - stick.ox, y = e.clientY - stick.oy; const l = Math.hypot(x, y), m = Math.min(1, 46 / (l || 1)); x *= m; y *= m; stick.x = x / 46; stick.y = y / 46; if (l > 8) trip = null; $('stick').firstChild.style.transform = `translate(${x}px,${y}px)`; return; }
  const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY;
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return; }
  look.yaw -= dx * .005; look.pitch = clamp(look.pitch + dy * .004, -.05, 1.15); look.idle = 0;
});
const up = e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('stick').classList.remove('on'); } ptr.delete(e.pointerId); pinch = 0; };
view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
const zoom = f => { look.dist = clamp(look.dist * f, 4, 26); }; view.addEventListener('wheel', e => { e.preventDefault(); if (mode !== 'intro') zoom(Math.exp(clamp(e.deltaY, -80, 80) * .002)); }, { passive: false });
function jump() { if (!me.lift && !trip && !tour && me.ride < 2) me.vy = 6.2; }

/* 고치기 */
function act() { if (!target || trip || tour) return; const { spot, n } = target; spot.fixed[n] = true; snd.fix(spot.fixed.filter(Boolean).length - 1); card(spot); target = null; $('act').hidden = true; }
$('act').onclick = () => { act(); view.focus({ preventScroll: true }); };
function solveAll(spot) { spot.fixed.fill(true); snd.fix(2); card(spot); }
function finish(spot) {
  spot.done = true; saved[spot.s.id] = 1; try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} snd.done(); track('journey_fix', { place: spot.s.id }); drawMap(); if (here === spot) card(spot); list();
  if (spot.i === LAST) startTour();
}
function card(spot) {
  const c = $('card'), s = spot?.s; if (!spot) { c.hidden = true; return; } const n = spot.fixed.filter(Boolean).length, all = n === spot.fixed.length, nx = STOPS[spot.i + 1];
  c.classList.remove('min'); c.innerHTML = `<header><h2>${esc(s.name)}</h2><p>${esc(s.years)}, ${esc(s.role)}</p></header><div class="b">${s.lead ? `<p>${esc(s.lead)}</p>` : ''}${s.hard ? `<h3>어려웠던 점</h3><p>${esc(s.hard)}</p>` : ''}${all
    ? `<h3>${s.hard ? '해결한 방법' : '지금 하는 일'}</h3><p>${esc(s.solve)}</p>${s.also ? `<p class="meta">함께 한 일: ${esc(s.also)}</p>` : ''}<p class="meta">쓴 기술: ${esc(s.tech)}</p>${nx ? `<button class="next" type="button" data-go="${spot.i + 1}">다음 장소로: ${esc(nx.name)}</button>` : '<button class="next" type="button" data-tour>걸어온 길 다시 보기</button><a class="next" href="../#contact">함께 일하기</a>'}`
    : `<div class="task">${esc(s.task)}<span>${spot.fixed.map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span></div><button class="skip" type="button" data-solve>${s.hard ? '고치지 않고 해결한 방법 보기' : '바로 보기'}</button>`}</div>`;
  if (c.hidden) { c.hidden = false; } c.scrollTop = 0;
}
$('card').onclick = e => { const b = e.target.closest('button'); if (!b) { if (e.target.closest('header')) $('card').classList.toggle('min'); return; } if (b.dataset.go) go(+b.dataset.go); else if ('solve' in b.dataset) solveAll(here); else if ('tour' in b.dataset) startTour(); view.focus({ preventScroll: true }); };

/* 이동: 지도는 길을 따라서, 목록은 바로 */
function start() { if (mode === 'intro') { mode = 'play'; document.body.classList.remove('intro'); snd.start(); track('journey_start'); view.focus({ preventScroll: true }); } }
function go(i, t) {
  endTour(); document.body.classList.remove('mapon'); const s = spots[i], to = s ? s.s.t : t; if (calm) return s ? warp(i) : warpTo(roadAt(t), look.yaw);
  const from = nearRoad(me.pos.x, me.pos.z).t, len = Math.abs(to - from) * roadLen; trip = { from, to, end: s ? s.arrive : roadAt(to), face: s?.face, a: me.pos.clone(), f: 0, dur: clamp(len / 42, 1.6, 9) };
}
function warpTo(p, yaw) { trip = null; endTour(); document.body.classList.remove('mapon'); const run = () => { me.pos.copy(p); me.yaw = look.yaw = yaw; look.pitch = .3; me.v = me.lift = me.vy = 0; focus = null; }; if (calm) return run(); $('fade').classList.add('on'); setTimeout(() => { run(); $('fade').classList.remove('on'); }, 300); }
const warp = i => { warpTo(spots[i].arrive, spots[i].face); track('journey_jump', { place: STOPS[i].id }); };

function startTour() { if (calm) { U.uCol.value = 1; toast('걸어온 길의 색이 모두 돌아왔습니다'); return; } trip = null; tour = { f: 0, col: U.uCol.value, from: cam.position.clone(), q: cam.quaternion.clone() }; $('card').hidden = true; toast('화면을 누르면 멈춥니다'); }
function endTour() { if (!tour) return; tour = null; focus = null; if (here) card(here); }

let toastT; function toast(s) { const e = $('toast'); e.textContent = s; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2600); }

/* 지도: 위쪽이 지금이다 */
const MX = 118, MZ0 = -186, MZ1 = 196, base = (() => { const w = 118, h = 191, d = new ImageData(w, h), c = new T.Color(); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = -MX + i * 2, z = MZ0 + j * 2, y = ground(x, z), k = (j * w + i) * 4; if (y < .1) continue; const sl = ground(x + 2, z) - y; landColor(x, z, y, Math.abs(sl) / 2, c); c.convertLinearToSRGB(); const f = 1.12 + clamp(sl, -1, 1) * .16; d.data.set([c.r * 255 * f, c.g * 255 * f, c.b * 255 * f, 255], k); } return d; })();
let mr = null;
function drawMap() {
  const box = $('mapBox').getBoundingClientRect(); if (!box.width) return; const sc = Math.min(box.width / (MX * 2), box.height / (MZ1 - MZ0)), w = MX * 2 * sc, h = (MZ1 - MZ0) * sc, c = $('mapC'), pr = Math.min(2, devicePixelRatio);
  mr = { x: (box.width - w) / 2, y: (box.height - h) / 2, sc }; c.width = w * pr; c.height = h * pr; Object.assign(c.style, { width: w + 'px', height: h + 'px', left: mr.x + 'px', top: mr.y + 'px' });
  const d = new ImageData(new Uint8ClampedArray(base.data), base.width, base.height); for (let k = 0; k < d.data.length; k += 4) { const i = k / 4, x = -MX + (i % base.width) * 2, z = MZ0 + Math.floor(i / base.width) * 2; let s = lerp(.1, .5, prog(z)); for (const q of spots) if (q.done) s = Math.max(s, 1 - smooth(30, 46, Math.hypot(x - q.s.pos.x, z - q.s.pos.z))); const l = d.data[k] * .3 + d.data[k + 1] * .59 + d.data[k + 2] * .11; for (let n = 0; n < 3; n++) d.data[k + n] = lerp(l, d.data[k + n], s); }
  const o = document.createElement('canvas'); o.width = base.width; o.height = base.height; o.getContext('2d').putImageData(d, 0, 0); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(o, 0, 0, c.width, c.height);
  x.beginPath(); for (let i = 0; i <= 160; i++) { const p = roadAt(i / 160); x.lineTo((p.x + MX) * sc * pr, (p.z - MZ0) * sc * pr); } x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#fff'; x.lineWidth = 5 * pr; x.stroke(); x.strokeStyle = '#6f7a75'; x.lineWidth = 2 * pr; x.stroke();
  [...$('pins').children].forEach((b, i) => { const q = at(STOPS[i].pos); b.style.left = q[0] + 'px'; b.style.top = q[1] + 'px'; });
}
const at = p => [mr.x + (p.x + MX) * mr.sc, mr.y + (p.z - MZ0) * mr.sc];
$('pins').innerHTML = STOPS.map((s, i) => `<button type="button" data-i="${i}" title="${esc(s.name)}" aria-label="길 따라가기: ${esc(s.name)}">${i + 1}</button>`).join('');
$('list').innerHTML = STOPS.map((s, i) => `<li><button type="button" data-i="${i}" aria-label="바로 가기: ${esc(s.name)}"><b>${i + 1}</b>${esc(s.name)}<small>${esc(s.years)}</small></button></li>`).join('');
function list() { for (const box of ['pins', 'list']) $(box).querySelectorAll('button').forEach((b, i) => { b.classList.toggle('done', spots[i].done); b.classList.toggle('here', spots[i] === here); }); }
$('mapBox').onclick = e => { const b = e.target.closest('button'); if (b) return go(+b.dataset.i); const r = $('mapBox').getBoundingClientRect(), x = (e.clientX - r.left - mr.x) / mr.sc - MX, z = (e.clientY - r.top - mr.y) / mr.sc + MZ0; go(-1, clamp(nearRoad(x, z).t, .004, .998)); };
$('list').onclick = e => { const b = e.target.closest('button'); if (b) { warp(+b.dataset.i); view.focus({ preventScroll: true }); } };
$('mapOpen').onclick = () => { document.body.classList.add('mapon'); drawMap(); }; $('mapClose').onclick = () => document.body.classList.remove('mapon');
$('btnSound').onclick = e => { const v = snd.toggle(); e.currentTarget.textContent = v ? '소리 켜짐' : '소리 꺼짐'; e.currentTarget.setAttribute('aria-pressed', v); };

/* 매 프레임 */
let focus = null, lift = 0, side = 0; const SPEED = [4.6, 9, 12, 16, 21], tmp = V();
function rideAt(t) { let i = 0; while (i <= LAST && t > STOPS[i].t) i++; return STOPS[Math.min(i, LAST)].ride; }
function step(dt) {
  time += dt; const nr = nearRoad(me.pos.x, me.pos.z); me.t = nr.t; let speed = 0;
  let near = null, nd = 1e9; for (const q of spots) { const d = Math.hypot(me.pos.x - q.s.pos.x, me.pos.z - q.s.pos.z); if (d < nd) { nd = d; near = q; } }
  // 장소에 들어서면 내려서 걷는다
  const want = mode === 'intro' || (nd < 13.5 && !trip) || (trip && trip.f * trip.dur > trip.dur - .7 && trip.face !== undefined) ? 0 : rideAt(nr.t);
  if (want !== me.ride || time === dt) { if (want > me.ride && want > (me.best || 0)) { me.best = want; toast(`${RIDES[want]}를 얻었습니다`); } me.ride = want; man.set(want); }

  if (trip) {
    const a = trip; a.f = Math.min(1, a.f + dt / a.dur); const e = smooth(0, 1, a.f), t = lerp(a.from, a.to, e), sec = a.f * a.dur, p = roadAt(t), old = me.pos.clone();
    p.lerp(a.a, 1 - smooth(0, .8, sec)); p.lerp(a.end, smooth(a.dur - .9, a.dur, sec)); me.pos.copy(p); const mv = tmp.copy(p).sub(old); mv.y = 0; speed = mv.length() / dt;
    if (speed > .5) { me.yaw += angleTo(me.yaw, Math.atan2(mv.x, mv.z)) * (1 - Math.exp(-9 * dt)); look.yaw += angleTo(look.yaw, me.yaw) * (1 - Math.exp(-3.2 * dt)); look.pitch = damp(look.pitch, .3, 2, dt); }
    if (a.f >= 1) { trip = null; if (a.face !== undefined) { me.yaw = a.face; me.turn = a.face; } }
  } else if (mode === 'play' && !tour) {
    let x = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0) + stick.x, y = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0) - stick.y; const m = Math.min(1, Math.hypot(x, y));
    if (m > .12) {
      me.turn = undefined; const h = look.yaw + Math.atan2(-x, y); me.yaw += angleTo(me.yaw, h) * (1 - Math.exp(-(me.ride > 2 ? 5 : 11) * dt)); let top = SPEED[me.ride] * m * (keys.has('run') ? (me.ride ? 1.35 : 1.7) : 1); if (me.ride && nr.d > 6) top *= .5;
      me.v = damp(me.v, top, me.ride ? 2.4 : 9, dt); if (look.idle > .8) look.yaw += angleTo(look.yaw, me.yaw) * (1 - Math.exp(-(me.ride ? 1.7 : .8) * dt)) * (y < -.3 ? 0 : 1);
    } else me.v = damp(me.v, 0, me.ride ? 4 : 12, dt);
    if (me.turn !== undefined) { look.yaw += angleTo(look.yaw, me.turn) * (1 - Math.exp(-4 * dt)); if (Math.abs(angleTo(look.yaw, me.turn)) < .01) me.turn = undefined; }
    speed = me.v; const nx = me.pos.x + Math.sin(me.yaw) * me.v * dt, nz = me.pos.z + Math.cos(me.yaw) * me.v * dt, g0 = ground(me.pos.x, me.pos.z), ok = (a, b) => { const g = ground(a, b); return g > .15 && g - g0 < .12 + 1.5 * me.v * dt; };
    if (ok(nx, nz)) { me.pos.x = nx; me.pos.z = nz; } else if (ok(nx, me.pos.z)) me.pos.x = nx; else if (ok(me.pos.x, nz)) me.pos.z = nz; else me.v = 0;
    if (nd < 22) for (const c of near.solids) { const dx = me.pos.x - c.p.x, dz = me.pos.z - c.p.z, d = Math.hypot(dx, dz), r = c.r + .4; if (d < r && d > .001) { me.pos.x = c.p.x + dx / d * r; me.pos.z = c.p.z + dz / d * r; } }
  }
  if (me.vy || me.lift) { me.vy -= 17 * dt; me.lift = Math.max(0, me.lift + me.vy * dt); if (!me.lift) me.vy = 0; }
  look.idle += dt; me.pos.y = ground(me.pos.x, me.pos.z) + (nd < 9 ? .12 : .1) + me.lift; man.root.position.copy(me.pos); man.root.rotation.y = me.yaw;
  if (me.ride > 0) { const L = 1.1, fy = ground(me.pos.x + Math.sin(me.yaw) * L, me.pos.z + Math.cos(me.yaw) * L), by = ground(me.pos.x - Math.sin(me.yaw) * L, me.pos.z - Math.cos(me.yaw) * L); man.root.rotation.x = damp(man.root.rotation.x, Math.atan2(by - fy, 2 * L), 10, dt); } else man.root.rotation.x = 0; man.root.rotation.order = 'YXZ';
  man.animate(speed, dt, me.lift > .05); U.uMe.value.copy(me.pos).y += .9;

  // 장소
  const now = mode === 'play' && !trip && nd < 14 ? near : (here && nd < 17 && near === here && !trip ? here : null); if (now !== here) { here = now; tour || card(here); list(); if (here) track('journey_visit', { place: here.s.id }); }
  for (const q of spots) {
    q.k.forEach((v, i) => { if (q.fixed[i] && v < 1) { q.k[i] = Math.min(1, v + dt / 1.1); q.fresh = true; } });
    if (!q.done && q.k.every(v => v >= 1)) finish(q);
    if (q.done && q.u < 1) { q.u = Math.min(1, q.u + dt / 2.4); U.uSt.value[q.i].z = 46 * smooth(0, 1, q.u); q.fresh = true; }
    if (q.fresh || q.g.position.distanceToSquared(cam.position) < 9000) { q.p.update(q.k, q.u, time, dt); q.fresh = false; }
    q.nodes.forEach((n, i) => { n.m.visible = n.r.visible = !q.fixed[i] && mode === 'play'; n.m.rotation.y = time * 2; n.m.position.y = 1.9 + Math.sin(time * 2.6 + i) * .14; n.r.material.opacity = .55 + Math.sin(time * 3) * .25; });
  }
  target = null; if (here && !tour) { let b = 2.7; here.nodes.forEach((n, i) => { if (here.fixed[i]) return; const d = Math.hypot(n.p.x - me.pos.x, n.p.z - me.pos.z); if (d < b) { b = d; target = { spot: here, n: i, node: n }; } }); }

  // 카메라
  const hall = spots.find(q => q.s.id === 'hall'); snd.update(1 - smooth(.1, .24, prog(cam.position.z)), 1 - smooth(16, 42, Math.hypot(cam.position.x - hall.s.pos.x, cam.position.z - hall.s.pos.z)), hall.k);
  if (tour) {
    tour.f += dt / 17; const e = tour.f, back = e < .8 ? smooth(0, 1, e / .8) : 1 - smooth(0, 1, (e - .8) / .2), t = lerp(.985, .03, back), p = roadAt(t), q = roadAt(clamp(t - .09)); U.uCol.value = Math.max(U.uCol.value, back);
    const w = e < .8 ? 1 : 1 - smooth(.8, .97, e), eye = V(p.x * .55 * w + (1 - w) * p.x + 6 * w, ground(p.x, p.z) + 21, p.z + 4), aim = V(q.x * .7, ground(q.x, q.z), q.z + 16); if (e > .8) aim.lerp(V(0, 14, 30), smooth(.8, .9, e));
    const k = smooth(0, .07, e); cam.position.copy(tour.from).lerp(eye, k); cam.lookAt(aim); if (k < 1) cam.quaternion.copy(tour.q.clone().slerp(cam.quaternion.clone(), k)); if (e >= 1) { endTour(); toast('걸어온 길의 색이 모두 돌아왔습니다'); }
  } else {
    if (mode === 'intro') { const s = spots[0], a = s.s.rot + .5 + Math.sin(time * .12) * .22, tall = innerHeight > innerWidth; tmp.set(s.s.pos.x, s.s.y + (tall ? -1.5 : 1.6), s.s.pos.z); cam.position.set(tmp.x + Math.sin(a) * (tall ? 19 : 15), s.s.y + 4.4, tmp.z + Math.cos(a) * (tall ? 19 : 15)); const R = V(Math.cos(a), 0, -Math.sin(a)); cam.lookAt(tmp.addScaledVector(R, tall ? 0 : -4)); }
    else {
      const big = me.ride > 2 ? 1.25 : 1; tmp.copy(me.pos); tmp.y += 1.5 - me.lift * .6; if (!focus) focus = tmp.clone(); else { focus.x = tmp.x; focus.z = tmp.z; focus.y = damp(focus.y, tmp.y, 9, dt); }
      const d = look.dist * big * (cam.aspect < 1 ? 1.25 : 1), c = Math.cos(look.pitch); cam.position.set(focus.x - Math.sin(look.yaw) * d * c, focus.y + Math.sin(look.pitch) * d, focus.z - Math.cos(look.yaw) * d * c); cam.position.y = Math.max(cam.position.y, ground(cam.position.x, cam.position.z) + .9); cam.lookAt(focus.x, focus.y + .5, focus.z);
    }
  }
  // 휴대폰에서는 카드에 가리지 않게 화면을 위로 올린다
  const c = $('card'), sheet = innerWidth <= 860 && innerHeight > 520 && !c.hidden && !c.classList.contains('min'); lift = damp(lift, sheet ? c.offsetHeight / 2 : 0, 6, dt); side = damp(side, innerWidth > 860 && !tour && mode === 'play' ? (c.hidden ? 124 : -54) : 0, 4, dt); cam.setViewOffset(innerWidth, innerHeight, side, lift, innerWidth, innerHeight);
  world.update(tour ? Math.max(prog(cam.position.z), .5) : prog(mode === 'intro' ? spots[0].s.pos.z : me.pos.z), tour ? tmp.set(cam.position.x, ground(cam.position.x, cam.position.z), cam.position.z) : me.pos, cam, dt);
  hud();
}
function hud() {
  const a = $('act'); if (target) { const t = `${esc(target.spot.s.fix[target.n])}`; if (a.dataset.t !== t) { a.dataset.t = t; a.innerHTML = `<kbd>E</kbd>${t}`; } cam.updateMatrixWorld(); tmp.copy(target.node.p).setY(target.spot.s.y + 2.5).project(cam); a.style.left = clamp((tmp.x + 1) / 2 * innerWidth, 90, innerWidth - 90) + 'px'; a.style.top = clamp((1 - tmp.y) / 2 * innerHeight, 110, innerHeight - 70) + 'px'; a.hidden = tmp.z > 1; } else a.hidden = true;
  if (mr) { const p = at(me.pos), e = $('me'); e.style.left = p[0] + 'px'; e.style.top = p[1] + 'px'; e.style.transform = `rotate(${Math.PI - me.yaw}rad)`; }
}

resize(); addEventListener('resize', resize); new ResizeObserver(drawMap).observe($('mapBox')); list();
$('go').textContent = '길 떠나기'; $('go').disabled = false; $('go').onclick = start;
document.addEventListener('visibilitychange', () => snd.pause(document.hidden));
let last = performance.now(), slow = 0; const manual = new URLSearchParams(location.search).has('test');
function frame(t) {
  const ms = t - last; last = t; if ($('read').hidden && !document.hidden) { step(clamp(ms / 1000, .001, .05)); renderer.render(scene, cam); if (ms > 28 && ms < 300) slow++; else slow = Math.max(0, slow - 1); if (slow > 60 && ratio > .7) { ratio *= .85; slow = 0; resize(); } }
  requestAnimationFrame(frame);
}
if (manual) window.J = { step, me, look, spots, warp, go, start, solveAll, startTour, keys, act, snap: () => renderer.render(scene, cam), info: renderer.info, get here() { return here; }, get trip() { return trip; }, get tour() { return tour; }, get target() { return target; } }; else requestAnimationFrame(frame);

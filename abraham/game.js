import { Run, STORIES, GROUND } from './core.js';

const $ = id => document.getElementById(id);
const cv = $('c'), g = cv.getContext('2d');
const KEY = 'abraham.v1';
const TIMES = ['낮', '해질녘', '밤', '새벽'];
const GUARD = 600;   // 부딪히거나 이야기가 열린 직후의 연타를 무시하는 시간(ms)

/* 저장 */
const save = { best: [], music: true, sfx: true };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* 저장을 못 쓰는 브라우저 */ }
if (!Array.isArray(save.best)) save.best = [];
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 위와 같음 */ } };

/* 그림 */
const IMG = {};
for (const n of ['run', 'slide', 'bush', 'sheep', 'rock', 'cactus', 'tent', 'crow']) {
  IMG[n] = new Image();
  IMG[n].src = `img/${n}.webp`;
}
const pic = (im, ...a) => { if (im.complete && im.naturalWidth) g.drawImage(im, ...a); };

/* 소리 */
const bgm = new Audio();
bgm.loop = true; bgm.volume = .3; bgm.preload = 'none'; bgm.src = 'snd/bgm.mp3';
let ac = null;
const buf = {};
function wake() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    const make = (sec, f) => {
      const b = ac.createBuffer(1, sec * ac.sampleRate, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = f(i / ac.sampleRate);
      return b;
    };
    const sin = (f, t) => Math.sin(2 * Math.PI * f * t);
    buf.start = make(.5, t => (sin(440 * 2 ** (2 * t), t) + sin(330 * 2 ** (2 * t), t)) * .3 * Math.exp(-3 * t));
    buf.jump = make(.2, t => .4 * sin(440 + 1100 * t, t) * Math.exp(-8 * t));
    buf.hit = make(.3, t => (sin(200 - 150 * t, t) + (Math.random() - .5) * .3) * .5 * Math.exp(-5 * t));
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
}
const VOL = { start: .3, jump: .2, hit: .4 };
function sfx(n) {
  if (!save.sfx || !ac) return;
  const s = ac.createBufferSource(), v = ac.createGain();
  s.buffer = buf[n]; v.gain.value = VOL[n];
  s.connect(v).connect(ac.destination); s.start();
}
function music() {
  if (save.music && state === 'run') bgm.play().catch(() => {});
  else bgm.pause();
}

/* 진행: title, run, pause, story, over */
let state = 'title', run = new Run(), since = -GUARD, back = null;
const PANELS = ['title', 'pause', 'story', 'over', 'records'];

function show(next) {
  if (next === 'over' && state === 'run' || next === 'story') since = performance.now();
  state = next;
  for (const n of PANELS) $(n).hidden = n !== next;
  $('hud').hidden = next === 'title';
  $('bpause').hidden = next !== 'run';
  document.body.classList.toggle('playing', next === 'run');
  if (next !== 'run') slide(false);
  music();
  // 단추를 바로 잡으면 누르고 있던 스페이스바가 단추를 눌러 버린다
  const b = $(next)?.querySelector?.('.big');
  if (b && matchMedia('(pointer: fine)').matches) setTimeout(() => { if (state === next) b.focus({ preventScroll: true }); }, early() ? GUARD : 0);
  else document.activeElement?.blur?.();
}
const early = () => performance.now() - since < GUARD;

function start() {
  wake();
  run = new Run();
  bgm.currentTime = 0;
  show('run');
  sfx('start');
}
function jump() {
  if (state === 'run' && run.jump()) { wake(); sfx('jump'); }
}
function slide(on) {
  run.p.slide = on && state === 'run';
  $('bslide').classList.toggle('on', run.p.slide);
}
function pause() { if (state === 'run') show('pause'); }
function resume() { wake(); show('run'); }
function tell(s) {
  $('storyBox').dataset.tone = s.tone;
  $('sm').textContent = `${s.m}m 달성!`;
  $('st').textContent = s.title;
  $('sx').textContent = s.text;
  show('story');
}
function over() {
  sfx('hit');
  const m = run.m, old = save.best[0]?.m || 0;
  if (m > 0) {
    save.best.push({ m, at: Date.now() });
    save.best.sort((a, b) => b.m - a.m);
    save.best.length = Math.min(save.best.length, 10);
    keep();
  }
  $('om').textContent = `총 ${m}m를 여행했습니다!`;
  $('ob').textContent = m > old ? '새로운 최고 기록이에요!' : `최고 기록 ${old}m`;
  show('over');
}
function records() {
  back = state;
  const ol = $('rl');
  ol.replaceChildren(...save.best.map(r => {
    const li = document.createElement('li'), b = document.createElement('b'), t = document.createElement('span');
    b.textContent = `${r.m}m`;
    t.textContent = new Date(r.at).toLocaleDateString('ko-KR');
    li.append(b, t);
    return li;
  }));
  $('rn').hidden = save.best.length > 0;
  show('records');
}

/* 입력 */
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.code;
  if (state === 'run') {
    if (k === 'Space' || k === 'ArrowUp') { e.preventDefault(); if (!e.repeat) jump(); }
    else if (k === 'ArrowDown') { e.preventDefault(); slide(true); }
    else if ((k === 'Escape' || k === 'KeyP') && !e.repeat) pause();
    return;
  }
  if (k === 'Escape' && state === 'records') { show(back); return; }
  if (k !== 'Space' || e.target.closest?.('button')) return;   // 단추 위의 스페이스바는 브라우저가 눌러 준다
  e.preventDefault();
  if (e.repeat || early()) return;
  if (state === 'title' || state === 'over') start();
  else if (state === 'pause') resume();
  else if (state === 'story') { run.go(); resume(); }
});
addEventListener('keyup', e => { if (e.code === 'ArrowDown') slide(false); });

cv.addEventListener('pointerdown', e => { if (e.button === 0) { e.preventDefault(); jump(); } });
$('bjump').addEventListener('pointerdown', e => { e.preventDefault(); jump(); });
const bs = $('bslide');
bs.addEventListener('pointerdown', e => { e.preventDefault(); bs.setPointerCapture(e.pointerId); slide(true); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) bs.addEventListener(t, () => slide(false));
addEventListener('contextmenu', e => { if (e.target.closest('#pad, #c')) e.preventDefault(); });

const click = (id, f, guard) => $(id).addEventListener('click', () => { if (!guard || !early()) f(); });
click('go', start);
click('again', start, true);
click('resume', resume);
click('next', () => { run.go(); resume(); }, true);
click('bpause', pause);
click('rec1', records);
click('rec2', records, true);
click('rclose', () => show(back));

function toggles() {
  for (const [id, k, name] of [['bmusic', 'music', '배경음악'], ['bsfx', 'sfx', '효과음']]) {
    $(id).setAttribute('aria-pressed', save[k]);
    $(id).title = `${name} ${save[k] ? '끄기' : '켜기'}`;
  }
}
for (const [id, k] of [['bmusic', 'music'], ['bsfx', 'sfx']]) {
  click(id, () => { save[k] = !save[k]; keep(); toggles(); music(); if (state === 'run') $(id).blur(); });
}
toggles();

addEventListener('blur', pause);
addEventListener('pagehide', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

/* 화면. 세계 좌표는 땅이 y=240이고, 창 크기에 따라 보이는 너비 W와 하늘 높이만 달라진다 */
let W = 800, top = 0, bottom = 300, S = 1;
function fit() {
  const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
  cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
  const s = r.height > r.width * .8 ? r.width / 560 : Math.min(r.width / 800, r.height / 300);
  W = r.width / s;
  const H = r.height / s;
  bottom = GROUND + Math.max(60, H * .22);
  top = bottom - H;
  S = s * d;
  draw();
}
new ResizeObserver(fit).observe(cv);

const mix = (a, b, k) => a + (b - a) * k;
const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
function scene(time, s) {
  switch (time) {
    case 1: return { sky: [hsl(220 - 40 * s, 60, 70 - 20 * s), hsl(30 + 20 * s, 80, 80 - 30 * s)], land: [hsl(30, 50, 70 - 20 * s), hsl(25, 60, 50 - 15 * s)], cloud: hsl(20 + 10 * s, 70, 90 - 20 * s), hill: hsl(30, 40, 50 - 20 * s), sun: 1 };
    case 2: return { sky: ['#0B1426', '#1a237e'], land: ['#2C1810', '#1A0F08'], cloud: '#4A5568', hill: '#2D3748', stars: 1, moon: 1 };
    case 3: return { sky: [hsl(220 + 20 * s, 40 + 20 * s, 20 + 50 * s), hsl(280 - 50 * s, 60 + 20 * s, 30 + 50 * s)], land: [hsl(30, 40 + 10 * s, 40 + 30 * s), hsl(25, 50 + 10 * s, 30 + 20 * s)], cloud: hsl(300 - 80 * s, 50 + 20 * s, 70 + 20 * s), hill: hsl(30, 30 + 10 * s, 30 + 20 * s), stars: s < .7, moon: s < .5, sun: s > .3 };
    default: return { sky: ['#87CEEB', '#E0F7FF'], land: ['#DEB887', '#CD853F'], cloud: '#FFFFFF', hill: '#A98B6F', sun: 1 };
  }
}
const disc = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const grad = (y0, y1, [a, b]) => { const k = g.createLinearGradient(0, y0, 0, y1); k.addColorStop(0, a); k.addColorStop(1, b); return k; };
const CLOUDS = [[100, 50, 60, 20], [300, 30, 80, 25], [500, 60, 50, 15], [700, 40, 70, 20], [900, 70, 55, 18]];
const loop = (x, n) => ((x % n) + n) % n;
const clock = () => Math.floor(run.frame / 1000) % 4;

function backdrop(f, sc) {
  const time = clock(), s = f % 1000 / 1000, k = scene(time, s);
  const sky = (GROUND - top) / 240, at = y => top + y * sky;    // 하늘 높이에 맞춘 y
  g.fillStyle = grad(top, GROUND, k.sky); g.fillRect(0, top, W, GROUND - top);
  if (k.stars) {
    for (let i = 0; i < 50; i++) {
      g.globalAlpha = .3 * Math.sin(.1 * f + i) + .7;
      disc(137 * i % W, at(73 * i % 190), .5 + (i * 37 % 20) / 10, '#FFFFFF');
    }
    g.globalAlpha = 1;
  }
  if (k.moon) {
    const x = W - 150, y = at(75);
    disc(x, y, 25, '#F7F7F7'); disc(x - 8, y - 5, 4, '#E0E0E0'); disc(x + 6, y + 8, 3, '#E0E0E0'); disc(x + 2, y - 10, 2, '#E0E0E0');
  }
  if (k.sun) {
    const dusk = time === 1, x = W - 120, y = at(dusk ? 80 + 40 * s : 70), r = g.createRadialGradient(x, y, 0, x, y, 60);
    for (const [o, c] of dusk ? [[0, '255,200,100,.8'], [.5, '255,150,50,.4'], [1, '255,100,0,0']] : [[0, '255,255,100,.6'], [.5, '255,200,50,.3'], [1, '255,255,0,0']]) r.addColorStop(o, `rgba(${c})`);
    g.fillStyle = r; g.fillRect(x - 60, y - 60, 120, 120);
    disc(x, y, 30, dusk ? '#FF8C00' : '#FFD700');
  }
  const span = Math.max(1000, W + 200);
  g.fillStyle = k.cloud;
  for (const [x0, y0, w, h] of CLOUDS) {
    const x = loop(x0 - sc * .2, span) - 100, y = at(y0);
    g.beginPath();
    for (const [dx, dy, r] of [[.3, .5, .5], [.7, .5, .6], [.5, .3, .7], [.5, .6, .45]]) { g.moveTo(x + dx * w + r * h, y + dy * h); g.arc(x + dx * w, y + dy * h, r * h, 0, 7); }
    g.fill();
  }
  // 산 너머로 나무 끝이 보이고, 3000프레임부터는 숲이 짙어진다
  const wood = f >= 3000;
  for (let i = 0; i < (wood ? 12 : 5); i++) {
    const x = loop(173 * i - sc * .3, W + 100) - 50, h = wood ? 30 + 15 * Math.sin(2.7 * i) : 20 + 10 * Math.sin(2.7 * i), t = h / 5;
    g.fillStyle = '#8B4513'; g.fillRect(x - t / 2, 235 - h / 2, t, h / 2);
    g.fillStyle = wood ? '#006400' : '#228B22';
    for (let j = 0; j < (wood ? 3 : 2); j++) {
      const a = t * (4 - .8 * j), b = h * (.6 - .1 * j), y = 235 - h / 2 - j * b * .7;
      g.beginPath(); g.moveTo(x, y - b); g.lineTo(x - a, y); g.lineTo(x + a, y); g.fill();
    }
  }
  for (let x = -loop(sc * .1, 400) - 100; x < W + 100; x += 400) {
    g.fillStyle = k.hill; g.beginPath(); g.moveTo(x, GROUND); g.lineTo(x + 250, 160); g.lineTo(x + 500, GROUND); g.fill();
    if (time !== 2) { g.fillStyle = '#FFFFFF'; g.beginPath(); g.moveTo(x + 203, 175); g.lineTo(x + 250, 160); g.lineTo(x + 297, 175); g.fill(); }
  }
  g.fillStyle = grad(GROUND, GROUND + 560, k.land); g.fillRect(0, GROUND, W, bottom - GROUND + 1);
  g.fillStyle = k.land[1];
  for (let x = -loop(sc, 40); x < W; x += 40) { g.fillRect(x, 250, 4, 2); g.fillRect(x + 20, 255, 3, 2); }
}

let idle = 0, hudKey = '';
function draw() {
  const title = state === 'title' || state === 'records' && back === 'title';
  const f = run.frame, sc = title ? idle * 2 : run.scroll, p = run.p;
  g.setTransform(S, 0, 0, S, 0, -top * S);
  g.imageSmoothingQuality = 'high';
  backdrop(f, sc);
  g.fillStyle = 'rgba(0,0,0,.2)';
  g.beginPath(); g.ellipse(p.x + 30, GROUND, 20, 5, 0, 0, 7); g.fill();
  for (const o of run.obs) {
    if (o.type === 'crow') {     // 그림은 오른쪽을 보고 있어 뒤집는다
      g.save(); g.translate(o.x + o.w, o.y + 3 * Math.sin(.2 * f)); g.scale(-1, 1); pic(IMG.crow, 0, 0, o.w, o.h); g.restore();
    } else pic(IMG[o.type], o.x, o.y, o.w + 10, o.h + 10);
  }
  const y = p.y - 20;
  if (p.slide) pic(IMG.slide, p.x, y + 18, 60, 42);
  else pic(IMG.run, Math.floor((title ? idle : f) / 4.75) % 8 * 180, 0, 180, 180, p.x, y, 60, 60);

  const key = `${run.m}|${run.speed}|${clock()}|${run.seen}`;
  if (key !== hudKey) {
    hudKey = key;
    $('hm').textContent = `${run.m}m`;
    $('hs').textContent = `${run.speed.toFixed(1)}x`;
    $('hs').dataset.fast = Math.min(3, run.speed - 4);
    $('ht').textContent = TIMES[clock()];
    [...$('marks').children].forEach((e, i) => e.classList.toggle('got', i < run.seen));
  }
}

function tick() {
  if (state === 'title') { idle++; return; }
  if (state !== 'run') return;
  const r = run.step();
  if (r === 'hit') over();
  else if (r) tell(r);
}
let prev = 0, acc = 0;
function frame(t) {
  acc += Math.min(100, t - prev); prev = t;
  while (acc >= 1000 / 60) { acc -= 1000 / 60; tick(); }
  draw();
  requestAnimationFrame(frame);
}

$('marks').replaceChildren(...STORIES.map(s => { const e = document.createElement('li'); e.textContent = `${s.m}m`; return e; }));
show('title');
if (new URLSearchParams(location.search).has('test')) window.A = { get run() { return run; }, get state() { return state; }, step(n = 1) { while (n--) tick(); draw(); } };
else requestAnimationFrame(t => { prev = t; frame(t); });

// 음악은 assets/mus, 효과음과 배경 소리, 목소리는 assets/snd의 파일을 쓴다. 음악과 효과음은 파일을 받지 못했을 때만 코드로 만든 소리로 낸다
import { G, clamp, rand, dist2 } from './state.js';
import { camera } from './engine.js';
import { streamX, streamZ } from './world.js';
import { PSALM23 } from './lore.js';

let ctx, master, music, duck, sfx, wet, noiseBuf, harpBuf, wind, windGain;
const hz = m => 440 * 2 ** ((m - 69) / 12);
export function startAudio() {
  if (ctx) { ctx.resume?.(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(ctx.destination);
  master = ctx.createGain(); master.connect(comp); music = ctx.createGain(); sfx = ctx.createGain(); duck = ctx.createGain(); music.connect(duck).connect(master); sfx.connect(master);
  const sr = ctx.sampleRate; noiseBuf = ctx.createBuffer(1, sr * 2, sr); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const ir = ctx.createBuffer(2, sr * 3.4, sr); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; lp += ((Math.random() * 2 - 1) - lp) * (.65 - t * .5); d[i] = lp * (1 - t) ** 2.6; } }
  const conv = ctx.createConvolver(); conv.buffer = ir; wet = ctx.createGain(); wet.gain.value = .55; wet.connect(conv); conv.connect(master);
  // 현을 뜯는 소리: Karplus-Strong 합성을 미리 구워 음높이만 바꿔 쓴다
  const len = sr * 3, per = Math.round(sr / 220); harpBuf = ctx.createBuffer(1, len, sr); const h = harpBuf.getChannelData(0); let prev = 0;
  for (let i = 0; i < per; i++) { prev += ((Math.random() * 2 - 1) - prev) * .5; h[i] = prev; } for (let i = per; i < len; i++) h[i] = (h[i - per] + h[i - per + 1]) * .4985; harpBuf.rate = 220 / (sr / (per - .5));
  wind = ctx.createBufferSource(); wind.buffer = noiseBuf; wind.loop = true; const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 420; wf.Q.value = .7; windGain = ctx.createGain(); windGain.gain.value = .05; const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = .13; lg.gain.value = 220; lfo.connect(lg).connect(wf.frequency); lfo.start(); wind.connect(wf).connect(windGain).connect(sfx); wind.start();
  setVolumes(); openDecks(); setInterval(schedule, 60); setInterval(ambience, 200); loadSounds();
}
export function setVolumes() { if (!ctx) return; music.gain.setTargetAtTime(G.save.music * .8, ctx.currentTime, .05); sfx.gain.setTargetAtTime(G.save.sfx, ctx.currentTime, .05); }
export const suspendAudio = v => { if (!ctx) return; v ? ctx.suspend() : ctx.resume(); const d = decks[deck]; if (v) decks.forEach(x => x.el.pause()); else if (d?.name && d.el.paused) d.el.play().catch(() => {}); };

const env = (t, a, peak, d, bus, send = .3) => { const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(bus); if (send) { const s = ctx.createGain(); s.gain.value = send; g.connect(s).connect(wet); s.gain.value *= bus === music ? G.save.music : G.save.sfx; } return g; };
const osc = (type, f, t, d, out, det = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; o.connect(out); o.start(t); o.stop(t + d + .1); return o; };
const filt = (type, f, q, out) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(out); return b; };
const noise = (t, d, out, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = rate; s.connect(out); s.start(t, Math.random()); s.stop(t + d + .05); return s; };

/* 악기 */
const I = {
  harp(m, t, v = .5, bus = music) { const s = ctx.createBufferSource(); s.buffer = harpBuf; s.playbackRate.value = hz(m) / 220 * harpBuf.rate; s.connect(filt('lowpass', 2600 + v * 2600, .4, env(t, .003, v * .8, 2.4, bus, .4))); s.start(t); s.stop(t + 2.7); },
  flute(m, t, d, v = .12) { const g = env(t, .09, v, d * 1.15, music, .6), o = osc('triangle', hz(m), t, d * 1.3, g); osc('sine', hz(m) * 2, t, d * 1.3, filt('lowpass', 1600, .1, g)); const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(hz(m) * .009, t + d * .6); l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + d * 1.4); noise(t, d, filt('bandpass', hz(m) * 2, 3, env(t, .04, v * .13, d, music, .3))); },
  pad(m, t, d, v = .05, cut = 900) { const g = env(t, d * .35, v, d * .95, music, .5), f = filt('lowpass', cut, .5, g); for (const x of [-8, 0, 9]) osc('sawtooth', hz(m), t, d * 1.4, f, x); },
  choir(m, t, d, v = .05) { const g = env(t, d * .3, v, d, music, .8); for (const [f, q, a] of [[640, 6, 1], [1080, 9, .6], [2500, 10, .25]]) { const x = ctx.createGain(); x.gain.value = a * 2.4; x.connect(g); const b = filt('bandpass', f, q, x); for (const e of [-11, 10]) osc('sawtooth', hz(m), t, d * 1.4, b, e); } },
  low(m, t, d, v = .16) { const f = filt('lowpass', 620, 1.5, env(t, .015, v, d, music, .15)); osc('sawtooth', hz(m), t, d, f, -5); osc('sawtooth', hz(m), t, d, f, 6); },
  horn(m, t, d, v = .1) { const g = env(t, .07, v, d * 1.1, music, .7), f = filt('lowpass', 300, .8, g); f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(1700, t + .14); f.frequency.exponentialRampToValueAtTime(520, t + d); for (const x of [-6, 5]) osc('sawtooth', hz(m), t, d * 1.2, f, x); },
  drum(t, v = .5, f = 95, bus = music) { const o = osc('sine', f * 1.9, t, .5, env(t, .002, v, .42, bus, .22)); o.frequency.exponentialRampToValueAtTime(f * .62, t + .16); noise(t, .06, filt('lowpass', 1500, .5, env(t, .001, v * .4, .06, bus, .1))); },
  tek(t, v = .16) { noise(t, .05, filt('bandpass', 3400, 2, env(t, .001, v, .06, music, .15))); },
};

/* 음악: 한 마디 6스텝(8분음표), 코드는 [근음, 구성음...] */
const mel = (...a) => { const o = {}; let p = 0; for (const [m, d] of a) { if (m) o[p] = [m, d]; p += d; } return Object.assign(o, { len: p }); };
const PAST = mel([74, 3], [78, 2], [76, 1], [74, 3], [71, 3], [69, 2], [71, 1], [74, 3], [76, 6], [78, 3], [81, 2], [78, 1], [76, 3], [74, 3], [71, 2], [74, 1], [76, 2], [73, 1], [74, 6], [0, 48]);
const HYMN = mel([69, 3], [74, 3], [78, 3], [76, 2], [74, 1], [79, 3], [78, 3], [76, 6], [78, 3], [81, 3], [83, 3], [81, 2], [78, 1], [79, 3], [76, 3], [74, 6]);
const WAR = mel([62, 4], [63, 2], [66, 4], [67, 2], [69, 6], [70, 3], [69, 3], [67, 2], [66, 2], [63, 2], [62, 6], [0, 12]);
const MOODS = {
  pasture: { bpm: 92, chords: [[50, 62, 66, 69], [47, 59, 62, 66], [43, 59, 62, 67], [45, 61, 64, 69]], bar(c, t, st, s, n) { if (s === 0) { I.pad(c[1], t, st * 6, .02, 700); I.pad(c[2], t, st * 6, .016, 700); I.harp(c[0], t, .42); } else I.harp(c[1 + [0, 0, 1, 2, 1, 2][s]] + (s === 3 && n % 2 ? 12 : 0), t, .2 + rand(.08)); m(PAST, n * 6 + s, st, t, (a, d) => I.flute(a, t, d * st, .085)); } },
  dusk: { bpm: 70, chords: [[47, 59, 62, 66], [43, 55, 59, 62], [40, 59, 64, 67], [42, 58, 61, 66]], bar(c, t, st, s) { if (!s) { I.pad(c[1], t, st * 6, .028, 600); I.pad(c[2], t, st * 6, .022, 600); I.harp(c[0], t, .4); } if (s === 2 || s === 4) I.harp(c[s === 2 ? 2 : 3], t, .22); } },
  night: { bpm: 56, chords: [[38, 50, 57], [38, 50, 58], [36, 51, 55], [38, 50, 57]], bar(c, t, st, s, n) { if (!s) { I.pad(c[0], t, st * 7, .055, 260); I.pad(c[2], t, st * 6, .014, 420); if (n % 2) I.choir(c[1] + 12, t, st * 6, .012); } if (Math.random() < .2) I.harp([62, 63, 65, 69, 70, 74][Math.random() * 6 | 0], t, .16); if (s === 0 && n % 2 === 0) I.drum(t, .16, 48); } },
  battle: { bpm: 208, chords: [[38], [38], [39], [38], [38], [43], [39], [38]], bar(c, t, st, s, n) { I.low(c[0] + (s === 3 ? 12 : s === 5 ? 7 : 0), t, st * .85, s % 3 ? .1 : .17); if (s === 0) I.drum(t, .6, 80); if (s === 3 || (s === 5 && n % 2)) I.drum(t, .36, 120); if (s % 3) I.tek(t, .1); m(WAR, n * 6 + s, st, t, (a, d) => n % 16 > 7 && I.horn(a, t, d * st * .95, .06)); } },
  boss: { bpm: 216, chords: [[38], [38], [39], [39], [36], [36], [39], [38]], bar(c, t, st, s, n) { I.low(c[0] + [0, 0, 12, 0, 13, 7][s], t, st * .85, s % 3 ? .13 : .2); if (s === 0 || s === 3) I.drum(t, .78, s ? 100 : 66); if (s === 2 || s === 5) I.drum(t, .28, 150); I.tek(t, s % 2 ? .06 : .13); if (!s && n % 2 === 0) { I.choir(c[0] + 24, t, st * 11, .032); I.choir(c[0] + 31, t, st * 11, .022); } m(WAR, n * 6 + s, st, t, (a, d) => { I.horn(a, t, d * st, .085); I.horn(a - 12, t, d * st, .06); }); } },
  hush: { bpm: 60, chords: [[38]], bar() {} },
  tense: { bpm: 60, chords: [[38, 50]], bar(c, t, st, s) { if (!s) { I.pad(c[0], t, st * 6, .07, 220); I.pad(c[0] + 1, t, st * 6, .012, 500); } if (s === 0 || s === 1) I.drum(t, s ? .22 : .36, 50); } },
  glory: { bpm: 88, chords: [[50, 62, 66, 69], [43, 62, 67, 71], [45, 61, 64, 69], [47, 62, 66, 71], [43, 59, 62, 67], [45, 61, 64, 69], [50, 62, 66, 69], [50, 62, 66, 69]], bar(c, t, st, s, n) { if (!s) { for (const x of c.slice(1)) { I.choir(x, t, st * 6, .026); I.pad(x, t, st * 6, .022, 1300); } I.low(c[0] - 12, t, st * 5, .1); I.drum(t, .22, 60); } I.harp(c[1 + s % 3] + (s > 2 ? 12 : 0), t, .24); m(HYMN, n * 6 + s, st, t, (a, d) => { I.horn(a - 12, t, d * st, .035); I.flute(a, t, d * st, .075); }); } },
};
function m(line, step, st, t, fn) { const n = line[step % line.len]; n && fn(n[0], n[1]); }
let mood = null, step = 0, next = 0;
export function setMusic(name) { if (mood === name) return; mood = name; step = 0; if (!ctx) return; if (army && name !== 'glory') { army.g.gain.setTargetAtTime(0, ctx.currentTime, .5); army = null; } next = ctx.currentTime + .25; bad.delete(name); cue(name, spot[name] || 0, FIGHT.has(name) ? .5 : 1.8); }
// 음악 파일은 재생기 두 개를 번갈아 써서 곡이 바뀔 때와 끝에서 처음으로 돌아갈 때 겹쳐 잇는다. 싸움 음악은 늘 처음부터, 나머지는 멈춘 곳부터 이어진다
const TRACKS = new Set(['pasture', 'dusk', 'night', 'battle', 'boss', 'tense', 'glory']), FIGHT = new Set(['battle', 'boss', 'tense', 'glory']), JOIN = 3, decks = [], bad = new Set(), spot = {};
let deck = 0;
const SILENT = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';
function openDecks() { for (let i = 0; i < 2; i++) { const el = new Audio(SILENT), g = ctx.createGain(); g.gain.value = 0; ctx.createMediaElementSource(el).connect(g).connect(music); el.play().catch(() => {}); decks.push({ el, g, name: null }); } cue(mood); }
function cue(name, from = 0, fade = 1.8) {
  const old = decks[deck], t = ctx.currentTime; if (old.name) { if (!FIGHT.has(old.name) && old.name !== name) spot[old.name] = old.el.currentTime; old.name = null; old.g.gain.setTargetAtTime(0, t, fade / 3); setTimeout(() => { if (!old.name) old.el.pause(); }, fade * 1500); }
  if (!TRACKS.has(name)) return; const d = decks[deck ^= 1], el = d.el, fail = () => { if (d.name === name) { bad.add(name); d.name = null; } }; d.name = name; d.g.gain.cancelScheduledValues(t); d.g.gain.setValueAtTime(0, t); d.g.gain.setTargetAtTime(1, t, fade / 3);
  el.onerror = fail; el.src = new URL(`../assets/mus/${name}.mp3`, import.meta.url).href; if (from) el.onloadedmetadata = () => { el.onloadedmetadata = null; if (from < el.duration - JOIN * 2) el.currentTime = from; }; else el.onloadedmetadata = null; el.play().catch(e => { if (e.name !== 'AbortError') fail(); });
}
function schedule() {
  if (!mood || !ctx || ctx.state !== 'running') return;
  if (TRACKS.has(mood) && !bad.has(mood)) { const d = decks[deck]; if (d.name === mood && d.el.currentTime > d.el.duration - JOIN) cue(mood, 0, JOIN); next = ctx.currentTime; return; }
  const M = MOODS[mood], st = 60 / M.bpm / (M.bpm > 150 ? 1 : 1.4); if (next < ctx.currentTime) next = ctx.currentTime + .05;
  while (next < ctx.currentTime + .22) { const n = step / 6 | 0; M.bar(M.chords[n % M.chords.length], next, st, step % 6, n); next += st; step++; }
}

/* 효과음 */
const vol = p => { if (!p || !G.player) return 1; const d = Math.hypot(p.x - G.player.pos.x, p.z - G.player.pos.z); return clamp(1.25 - d / 42, 0, 1); };
const voice = (t, f0, f1, d, v, forms, trem = 0, send = .4) => { const g = env(t, d * .12, v, d, sfx, send), tr = ctx.createGain(); tr.connect(g); if (trem) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = trem; lg.gain.value = .45; l.connect(lg).connect(tr.gain); l.start(t); l.stop(t + d + .3); } for (const [f, q, a] of forms) { const x = ctx.createGain(); x.gain.value = a; x.connect(tr); const b = filt('bandpass', f, q, x), o = osc('sawtooth', f0, t, d * 1.1, b); o.frequency.linearRampToValueAtTime(f1, t + d); } };
const S = {
  step: (t, v) => noise(t, .06, filt('bandpass', rand(500, 900), .8, env(t, .004, .07 * v, .07, sfx, 0))), splash: (t, v) => noise(t, .2, filt('bandpass', rand(900, 1700), 1, env(t, .01, .16 * v, .2, sfx, .15))),
  whirl: t => { const f = filt('bandpass', 300, 3, env(t, .05, .17, .2, sfx, .1)); f.frequency.linearRampToValueAtTime(900, t + .12); noise(t, .25, f); },
  throw: t => { const f = filt('bandpass', 2600, 1.4, env(t, .004, .5, .26, sfx, .2)); f.frequency.exponentialRampToValueAtTime(380, t + .24); noise(t, .3, f); },
  perfect: t => [81, 86, 93].forEach((n, i) => I.harp(n, t + i * .035, .34, sfx)),
  hit: (t, v) => { I.drum(t, .5 * v, 150, sfx); noise(t, .08, filt('bandpass', 1300, 1, env(t, .001, .5 * v, .09, sfx, .2))); }, stone: (t, v) => noise(t, .05, filt('bandpass', 2400, 4, env(t, .001, .5 * v, .06, sfx, .3))),
  clang: (t, v) => { for (const f of [523, 811, 1240, 1893, 2710]) osc('square', f * rand(.98, 1.02), t, .8, filt('bandpass', f, 14, env(t, .001, .13 * v, .7, sfx, .5))); noise(t, .04, filt('highpass', 3000, 1, env(t, .001, .25 * v, .05, sfx, .2))); },
  glint: (t, v) => { osc('sine', 2200, t, .16, env(t, .004, .07 * v, .16, sfx, .4)); osc('sine', 3300, t, .12, env(t, .004, .04 * v, .12, sfx, .4)); },
  parry: t => { noise(t, .05, filt('bandpass', 1500, 1.2, env(t, .001, .8, .07, sfx, .2))); I.drum(t, .8, 190, sfx); for (const f of [660, 990, 1480, 2230]) osc('triangle', f, t, .9, env(t, .001, .09, .85, sfx, .7)); },
  unlock: t => [74, 78, 81, 86, 90].forEach((n, i) => I.harp(n, t + i * .09, .45, sfx)), miss: t => I.harp(45, t, .16, sfx),
  jump: t => { const f = filt('bandpass', 420, .9, env(t, .02, .2, .16, sfx, .05)); f.frequency.linearRampToValueAtTime(820, t + .14); noise(t, .2, f); },
  land: (t, v) => { I.drum(t, .28 * v, 78, sfx); noise(t, .1, filt('lowpass', 620, .8, env(t, .003, .3 * v, .11, sfx, .05))); },
  jar: (t, v) => { for (let i = 0; i < 6; i++) { const u = t + rand(.12); osc('triangle', rand(900, 2600), u, .1, env(u, .001, .11 * v, .12, sfx, .2)); } noise(t, .1, filt('bandpass', 1800, 1, env(t, .001, .4 * v, .13, sfx, .2))); },
  swing: t => { const f = filt('bandpass', 500, 1.5, env(t, .03, .28, .16, sfx, .1)); f.frequency.linearRampToValueAtTime(1300, t + .1); noise(t, .2, f); }, dodge: t => noise(t, .2, filt('bandpass', 700, .7, env(t, .03, .24, .2, sfx, .1))),
  hurt: t => { I.drum(t, .7, 70, sfx); voice(t, 190, 120, .22, .4, [[600, 5, 1], [1100, 6, .6]]); }, slow: t => { const o = osc('sine', 330, t, .8, env(t, .02, .15, .8, sfx, .7)); o.frequency.exponentialRampToValueAtTime(82, t + .7); },
  baa: (t, v) => { const f = rand(290, 380); voice(t, f, f * .86, rand(.55, .85), .42 * v, [[820, 6, 1], [1500, 7, .8], [2600, 8, .3]], 8.5); }, lamb: (t, v) => voice(t, 560, 480, .6, .38 * v, [[1000, 6, 1], [1900, 7, .8]], 9.5),
  call: t => [74, 78, 81, 86].forEach((n, i) => I.harp(n, t + i * .075, .42, sfx)), growl: (t, v) => voice(t, 72, 58, .9, .7 * v, [[260, 3, 1], [620, 4, .5]], 27, .2), bark: (t, v) => voice(t, 210, 110, .17, .7 * v, [[520, 3, 1], [1200, 4, .5]]),
  howl: (t, v) => { const g = env(t, .4, .1 * v, 2.2, sfx, .95), o = osc('triangle', 300, t, 2.6, g); o.frequency.linearRampToValueAtTime(560, t + .6); o.frequency.setValueAtTime(560, t + 1.5); o.frequency.linearRampToValueAtTime(330, t + 2.6); },
  roar: (t, v) => { voice(t, 98, 46, 1.7, 1.5 * v, [[240, 2, 1], [560, 2.5, .8], [1150, 3, .35]], 31, .7); const f = filt('lowpass', 900, 1, env(t, .12, .55 * v, 1.5, sfx, .6)); noise(t, 1.7, f, .5); }, shout: (t, v) => { voice(t, 118, 76, 1, 1.2 * v, [[480, 4, 1], [880, 5, .8], [2300, 6, .3]], 0, .8); },
  slam: (t, v) => { I.drum(t, 1 * v, 44, sfx); I.drum(t + .02, .6 * v, 70, sfx); noise(t, .5, filt('lowpass', 380, .7, env(t, .003, .9 * v, .5, sfx, .4))); },
  grace: t => { [62, 66, 69, 74, 78, 81, 86, 90].forEach((n, i) => I.harp(n, t + i * .06, .42, sfx)); for (const n of [62, 69, 74, 78]) I.choir(n, t, 1.8, .035); }, pick: t => [86, 90, 93].forEach((n, i) => I.harp(n, t + i * .07, .4, sfx)), fire: t => noise(t, .8, filt('lowpass', 900, .6, env(t, .1, .5, .9, sfx, .3))),
  shofar: t => { for (const [m, d, u] of [[57, .5, 0], [64, 1.7, .42]]) { const g = env(t + u, .06, .16, d, sfx, .9), f = filt('bandpass', 900, 1.1, g); for (const x of [-7, 6]) osc('sawtooth', hz(m), t + u, d * 1.2, f, x); } }, cheer: t => { for (let i = 0; i < 16; i++) { const u = t + rand(1); voice(u, rand(130, 280), rand(150, 300), rand(1, 2.2), .1, [[rand(600, 900), 4, 1], [rand(1000, 1500), 5, .7]], 0, .8); } noise(t, 3, filt('bandpass', 1100, .5, env(t, .6, .22, 3, sfx, .7))); }, ui: t => I.harp(81, t, .18, sfx),
};
export const audioNames = { moods: Object.keys(MOODS), get sounds() { return [...new Set([...Object.keys(S), ...Object.keys(REC)])]; } };

/* 효과음 파일: n 파일 개수, v 크기, r 재생 속도 범위(낮을수록 굵은 소리), f 다른 이름의 파일, s 파일이 없을 때 쓸 합성음, send 울림, mix 합성음도 함께 */
const REC = {
  step: { n: 5, v: 0.11, r: [.9, 1.12], send: 0 }, splash: { n: 4, v: 0.2, r: [.9, 1.15] }, land: { n: 3, v: 0.75, r: [.9, 1.05] }, jump: { f: 'cloth', n: 3, v: 0.18, r: [1.05, 1.2] }, dodge: { f: 'cloth', n: 3, v: 0.26, r: [.75, .9] },
  whirl: { n: 2, v: .11, r: [1.1, 1.25] }, throw: { f: 'loose', n: 3, v: .6, r: [.94, 1.06] }, swing: { n: 4, v: .2, r: [.94, 1.08] }, heavy: { f: 'swing', s: 'swing', n: 4, v: .4, r: [.6, .7] }, hit: { n: 2, v: 1.6, r: [.9, 1.1] }, stone: { n: 5, v: 0.26, r: [1.1, 1.35] }, clang: { n: 3, v: 0.85, r: [.85, 1] }, parry: { f: 'block', n: 3, v: 1.7, r: [.92, 1.02] },
  slam: { n: 3, v: 2.2, r: [.85, 1] }, jar: { n: 3, v: .7, r: [.8, 1] }, fire: { f: 'ignite', n: 2, v: 1.3, r: [.95, 1.05] }, pebble: { s: 'stone', n: 3, v: .6, r: [.94, 1.08] }, pick: { n: 1, v: .5, r: [1, 1.1], mix: true }, ui: { n: 1, v: 0.2, r: [1, 1.05] },
  hurt: { n: 6, v: 1.2, r: [.96, 1.03] }, shout: { n: 3, v: 1.3, r: [.95, 1.04], send: .5 }, grunt: { s: 'growl', n: 3, v: 1.1, r: [.94, 1.05] }, gfall: { s: 'shout', n: 1, v: 1.5, r: [1, 1], send: .7 }, victory: { s: 'cheer', n: 1, v: 1.55, r: [1, 1], send: .3 }, cheer: { n: 2, v: .45, r: [.97, 1.03], send: .1 }, shofar: { n: 2, v: .35, r: [.7, .74], send: .6 },
  baa: { n: 4, v: .4, r: [.94, 1.06] }, lamb: { n: 3, v: .35, r: [.95, 1.06] }, howl: { n: 3, v: .4, r: [.94, 1.04], send: .6 },
  wolfgrowl: { s: 'growl', n: 4, v: .7, r: [.95, 1.06] }, wolfsnarl: { s: 'bark', n: 4, v: .65, r: [.95, 1.06] }, wolfyelp: { s: 'bark', n: 3, v: .6, r: [.94, 1.05] },
  beargrowl: { s: 'growl', n: 3, v: .8, r: [.92, 1.03] }, bearroar: { s: 'roar', n: 3, v: 1.8, r: [.92, 1.02], send: .35 }, liongrowl: { s: 'growl', n: 3, v: .8, r: [.94, 1.04] }, lionroar: { s: 'roar', n: 3, v: 2, r: [.94, 1.03], send: .45 },
};
let army = null; // 골리앗이 쓰러진 뒤 울려 퍼지는 함성. 다윗이 말하는 동안에는 작아진다
const BEDS = ['birds', 'crickets', 'wind', 'fire', 'water', 'crowd'], buf = {}, bed = {};
const fetchSound = async (file, key = file) => { try { const r = await fetch(new URL(`../assets/snd/${file}.mp3`, import.meta.url)); if (r.ok) buf[key] = await ctx.decodeAudioData(await r.arrayBuffer()); } catch { /* 합성음으로 대신한다 */ } };
async function loadSounds() {
  for (const f of new Set([...Object.values(VOICE), ...Object.values(BARK).flatMap(b => b.f)])) fetchSound('voice/' + f);
  const files = new Set(['heart0', 'owl0']); for (const k in REC) for (let i = 0; i < REC[k].n; i++) files.add((REC[k].f || k) + i);
  await Promise.all([...files].map(f => fetchSound(f))); ready = true;
  for (const k of BEDS) { await fetchSound(k); if (!buf[k]) continue; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = loopable(buf[k]); s.loop = true; g.gain.value = 0; s.connect(g).connect(sfx); s.start(); bed[k] = g; }
}
// 끝부분을 앞부분에 겹쳐 이음매가 들리지 않는 반복 음원으로 만든다
function loopable(b) {
  const x = Math.floor(Math.min(1.2, b.duration / 4) * b.sampleRate), n = b.length - x, o = ctx.createBuffer(b.numberOfChannels, n, b.sampleRate);
  for (let c = 0; c < b.numberOfChannels; c++) { const a = b.getChannelData(c), d = o.getChannelData(c); d.set(a.subarray(0, n)); for (let i = 0; i < x; i++) { const t = i / x * Math.PI / 2; d[i] = a[i] * Math.sin(t) + a[n + i] * Math.cos(t); } }
  return o;
}
let ready = false; const last = {};
function sample(name, v, at, who) {
  const R = REC[name]; if (!R) return false; let i = Math.floor(rand(R.n)); if (R.n > 1 && i === last[name]) i = (i + 1) % R.n; last[name] = i;
  const b = buf[(R.f || name) + i]; if (!b) return false; const s = one(b, R.v * v, rand(...R.r) * (who?.kind === 'alpha' ? .88 : 1), at, R.send ?? .18); if (who) { hush(who); who.cry = s; } if (name === 'victory') { army = s; army.v = R.v * v; duck.gain.setTargetAtTime(.4, ctx.currentTime, .15); duck.gain.setTargetAtTime(1, ctx.currentTime + 7, 1.5); s.s.onended = () => { if (army === s) army = null; }; } return true;
}
function one(b, v, rate = 1, at = null, send = .2, out = sfx) {
  const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner?.(), w = ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = v; w.gain.value = send * (out === sfx ? G.save.sfx : 1); const d = at && G.player ? Math.hypot(at.x - G.player.pos.x, at.z - G.player.pos.z) : 0; s.connect(d > 6 ? filt('lowpass', 15000 * Math.exp((6 - d) / 16) + 900, .3, g) : g); g.connect(w).connect(wet);
  if (p) { p.pan.value = side(at); g.connect(p).connect(out); } else g.connect(out); s.start(); return { s, g };
}
// 한 마리가 새로 울면 먼저 내던 울음은 끊는다
function hush(who) { const c = who.cry; if (!c) return; c.g.gain.setTargetAtTime(0, ctx.currentTime, .04); c.s.stop(ctx.currentTime + .3); who.cry = null; }
// 화면을 기준으로 소리가 왼쪽에서 나는지 오른쪽에서 나는지
function side(at) { if (!at) return 0; const e = camera.matrixWorld.elements, x = at.x - e[12], z = at.z - e[14], d = Math.hypot(x, z) || 1; return clamp((x * e[0] + z * e[2]) / d * Math.min(1, d / 6) * .75, -.75, .75); }

// 장소와 시간에 맞는 배경 소리: 낮에는 새, 밤에는 풀벌레, 가까이 가면 들리는 냇물과 모닥불
let beat = 0, owl = 25, cheer = 0;
function ambience() {
  if (ctx.state !== 'running' || !G.player) return; const p = G.player.pos, n = G.chapter, dark = n === 2 || G.night, dusk = mood === 'dusk', fight = mood === 'battle' || mood === 'boss' ? .45 : 1, near = (d, r) => clamp(1 - d / r) ** 2;
  const fire = Math.min(99, ...(G.fires || []).filter(f => f.lit).map(f => dist2(f.pos, p))), water = n === 1 ? Math.abs(p.x - streamX(p.z)) : n === 3 ? Math.abs(p.z - streamZ(p.x)) : 99;
  const to = { birds: n === 1 && !dark ? (dusk ? .1 : .32) : 0, crickets: dark ? .2 : dusk ? .1 : 0, wind: [0, .1, .3, .22][n] || 0, fire: near(fire, 13) * .8, water: near(water, 24) * .5, crowd: n !== 3 ? 0 : cheer > 0 ? .9 : G.over ? 0 : .1 }; cheer -= .2;
  for (const k in bed) bed[k].gain.setTargetAtTime(to[k] * (k === 'fire' || k === 'crowd' ? 1 : fight), ctx.currentTime, k === 'crowd' && cheer > 0 ? .25 : .8); if (bed.wind) windGain.gain.setTargetAtTime(.012, ctx.currentTime, 1);
  if (G.mode !== 'play') return;
  if (G.player.hp > 0 && G.player.hp < G.player.max * .3) { if ((beat -= .2) <= 0 && buf.heart0) { beat = .95; one(buf.heart0, .8, 1, null, 0); } } else beat = 0;
  if (dark && fight === 1 && (owl -= .2) <= 0 && buf.owl0) { owl = rand(24, 50); one(buf.owl0, .16, rand(.92, 1.04), { x: p.x + rand(-20, 20), z: p.z + rand(-20, 20) }, .5); }
}
export function play(name, at, who) { if (!ctx || ctx.state !== 'running') return; const v = vol(at); if (v <= .02) return; if (name === 'cheer') cheer = 2.6; if (sample(name, v, at, who) && !REC[name].mix) return; if (REC[name] && !ready) return; S[REC[name]?.s || name](ctx.currentTime + .005, v); }
// 짐승 울음: 종류마다 으르렁(growl), 달려들기(bite), 아픔(hurt), 포효(roar) 소리가 따로 있다
const CRY = { wolf: { growl: 'wolfgrowl', bite: 'wolfsnarl', hurt: 'wolfyelp', roar: 'howl' }, bear: { growl: 'beargrowl', bite: 'bearroar', hurt: 'beargrowl', roar: 'bearroar' }, lion: { growl: 'liongrowl', bite: 'lionroar', hurt: 'liongrowl', roar: 'lionroar' } }; CRY.alpha = CRY.wolf;
export const cry = (what, who) => play(CRY[who.kind][what], who.pos, who);

// 대사 목소리: 자막 글과 똑같은 글로 찾으므로 대사를 고치면 목소리도 다시 만들어야 한다. 길이를 돌려주어 자막과 컷이 말보다 먼저 끝나지 않게 한다
const VOICE = {
  '저기 있다. 다치지 않았구나.': 'safe',
  '이제 괜찮아. 집으로 가자.': 'home',
  '저 거인이 사십 일이나 우리를 모욕하는데, 나설 사람이 아무도 없다니.': 'soldier',
  '막대기를 들고 나오다니, 네가 나를 개로 여기느냐!': 'goliath',
  '방울아, 여기 있었구나. 같이 가자.': 'found0',
  '그래, 착하지. 겁낼 것 없어.': 'found1',
  '또 덤불에 들어갔구나. 다친 데는 없니?': 'found2',
  '이제 괜찮아. 아무도 너를 해치지 못해.': 'found3',
  '잘 잤니? 해가 지기 전에 돌아가야지.': 'found4',
  '이렇게 멀리까지 오다니. 정말 못 말리겠구나.': 'found5',
  '간밤 천둥에 놀라 여섯 마리가 흩어졌구나. 해가 지기 전에 모두 데려와야 해.': 'scatter',
  '나가기 전에 물매부터 손에 익혀 두자.': 'sling',
  '좋아. 이번에는 더 먼 것을.': 'farther',
  '양은 목자의 음성을 알아듣지. 다음 양을 찾으러 가자.': 'voice',
  '이제 하나만 더.': 'onemore',
  '늑대다! 먹보에게서 떨어져!': 'wolves',
  '저렇게 큰 늑대는 처음 봐…': 'bigwolf',
  '물러갔나… 아니, 해가 지면 다시 오겠지.': 'gone',
  '모두 놀랐을 테니, 노래를 들려줄게.': 'song',
  '다들 편안히 누웠구나. 참 좋은 저녁이야.': 'evening',
  '이제 좀 편안해 보이는구나.': 'calmer',
  '불을 피워 두면 늑대들도 쉽게 다가오지 못해.': 'fires',
  '온다…': 'coming',
  '잠시 숨을 고르자. 아직 끝나지 않았어.': 'breath',
  '이번엔 더 많이 올 거야.': 'more',
  '역시 너였구나.': 'itsyou',
  '하나, 둘, 셋… 여섯. 막내 어린양이 없어!': 'count',
  '저 울음소리… 골짜기 쪽이야. 혼자 둘 수는 없어.': 'valley',
  '늑대 울음소리… 가까워.': 'near',
  '곰이다…! 물러서지 않겠어.': 'bear',
  '조금만 기다려. 내가 갈게.': 'wait',
  '그 어린양은 내줄 수 없다!': 'mine',
  '매끄러운 돌 다섯. 이거면 충분해.': 'five',
  '내가 사망의 음침한 골짜기로 다닐찌라도 해를 두려워하지 않을 것은 주께서 나와 함께 하심이라': 'shadow',
  '내가 따라가서 그것을 치고 그 입에서 새끼를 건져내었고': 'rescued',
  '여호와께서 나를 사자의 발톱과 곰의 발톱에서 건져내셨은즉 나를 이 블레셋 사람의 손에서도 건져내시리이다': 'claws',
  '너는 칼과 창과 단창으로 내게 오거니와 나는 만군의 여호와의 이름으로… 네게 가노라': 'name',
  '여호와의 구원하심이 칼과 창에 있지 아니함을 이 무리로 알게 하리라': 'notsword',
  '전쟁은 여호와께 속한 것인즉 그가 너희를 우리 손에 붙이시리라': 'lords',
  [PSALM23[0]]: 'ps0', [PSALM23[1]]: 'ps1', [PSALM23[2]]: 'ps2', [PSALM23[3]]: 'ps3', [PSALM23[4]]: 'ps4', [PSALM23[5]]: 'ps5',
};
let talk = null;
export function speak(text) {
  if (!ctx) return 0; const t = ctx.currentTime; if (talk) { talk.g.gain.setTargetAtTime(0, t, .03); talk.s.stop(t + .2); talk = null; duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(1, t, .3); }
  if (VOICE[text]) for (const who in mouth) shutUp(who);
  const b = buf['voice/' + VOICE[text]]; if (!b || ctx.state !== 'running') return 0; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = 1.6 * G.save.voice; s.connect(g).connect(master); s.start(); talk = { s, g }; s.onended = () => { if (talk?.s === s) talk = null; };
  duck.gain.cancelScheduledValues(t); if (G.save.voice) { duck.gain.setTargetAtTime(.45, t, .08); duck.gain.setTargetAtTime(1, t + b.duration, .4); if (army) { army.g.gain.setTargetAtTime(army.v * .3, t, .15); army.g.gain.setTargetAtTime(army.v, t + b.duration, .5); } } return b.duration;
}

// 싸우는 중의 외침: 자막 없이 내고, 자막 대사가 나오는 동안에는 쉰다. 같은 사람이 겹쳐 말하지 않으며 gap초 안에는 같은 종류를 되풀이하지 않는다
const BARK = {
  kiai: { who: 'david', f: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => 'd_kiai' + i), v: 1.4, gap: .3 },
  take: { who: 'david', f: ['d_take'], v: 1.3, gap: 7 }, got: { who: 'david', f: ['d_got'], v: 1.2, gap: 6 }, nope: { who: 'david', f: ['d_never'], v: 1.3, gap: 4 },
  drive: { who: 'david', f: ['d_back', 'd_away'], v: 1.3, gap: 7 }, flock: { who: 'david', f: ['d_flock', 'd_back', 'd_away'], v: 1.3, gap: 7 }, still: { who: 'david', f: ['d_still'], v: 1.4, gap: 25, cut: true },
  threat: { who: 'goliath', f: ['g_die', 'g_come', 'g_birds', 'g_run'], v: 1.9, gap: 3.5 }, gloat: { who: 'goliath', f: ['g_laugh0', 'g_laugh1', 'g_only'], v: 1.8, gap: 4 },
  shield: { who: 'goliath', f: ['g_worm'], v: 2, gap: 0, cut: true }, spear: { who: 'goliath', f: ['g_sword'], v: 2, gap: 0, cut: true }, helm: { who: 'goliath', f: ['g_dare'], v: 1.9, gap: 0, cut: true },
};
const mouth = {};
export function bark(kind, at = null, chance = 1) {
  if (!ctx || ctx.state !== 'running' || talk || !G.save.voice || Math.random() > chance) return false; const B = BARK[kind], t = ctx.currentTime, m = mouth[B.who] ||= { end: 0 }; if ((!B.cut && t < m.end) || t < (B.next || 0)) return false;
  let i = Math.floor(rand(B.f.length)); if (B.f.length > 1 && i === B.was) i = (i + 1) % B.f.length; const b = buf['voice/' + B.f[i]], v = vol(at); if (!b || v <= .02) return false; B.was = i; shutUp(B.who); const r = B.who === 'david' ? rand(.98, 1.03) : rand(.97, 1.01);
  m.on = one(b, B.v * v * G.save.voice, r, at, B.who === 'david' ? .12 : .4, master); m.end = t + b.duration / r; B.next = m.end + B.gap; return true;
}
function shutUp(who) { const m = mouth[who]; if (!m?.on || ctx.currentTime > m.end) return; m.on.g.gain.setTargetAtTime(0, ctx.currentTime, .03); m.end = 0; }

// 수금 연주 놀이에서 직접 뜯는 소리
export function pluck(m, v = .6) { if (ctx?.state === 'running') I.harp(m, ctx.currentTime + .002, v, sfx); }
export function chord(root, secs) { if (ctx?.state !== 'running') return; const t = ctx.currentTime + .002; I.harp(root, t, .34); for (const x of [root + 12, root + 19]) I.pad(x, t, secs, .022, 650); }

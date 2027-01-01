// 음악과 효과음. 파일을 못 불러와도 게임은 그대로 돌아간다
const SFX = ['put0', 'put1', 'put2', 'peg', 'saw', 'tree', 'page'], buf = {}; let ctx, out, tune, want = '', musicOn = true, soundOn = true;
export function wake() { // 첫 입력이 들어온 뒤에 불러야 소리가 난다
  if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { ctx = new A(); out = ctx.createGain(); out.gain.value = soundOn ? .8 : 0; out.connect(ctx.destination); } catch { return; } for (const n of SFX) fetch(`snd/${n}.mp3`).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(b => { buf[n] = b; }).catch(() => {}); }
  if (ctx.state === 'suspended') ctx.resume(); if (want && !tune) music(want);
}
export function sfx(n, { vol = 1, rate = 1 } = {}) { if (!ctx || !buf[n] || !soundOn) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[n]; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(out); s.start(); }
export const knock = (big = 0) => sfx('put' + (Math.random() * 3 | 0), { rate: 1.12 - big * .05 + Math.random() * .08 });
function fade(a, to, ms, end) { const from = a.volume, t0 = performance.now(); clearInterval(a.f); a.f = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); a.volume = from + (to - from) * k; if (k === 1) { clearInterval(a.f); end?.(); } }, 50); }
export function music(n) {
  want = n; if (!ctx || tune?.n === n && !tune.paused) return; if (tune) { const old = tune; fade(old, 0, 1200, () => old.pause()); tune = null; } if (!n || !musicOn) return;
  const a = new Audio(`snd/${n}.mp3`); a.n = n; a.loop = true; a.volume = 0; tune = a; a.play().then(() => { if (tune === a) fade(a, .42, 1800); }).catch(() => { if (tune === a) tune = null; });
}
export function setMusic(on) { musicOn = on; if (!on && tune) { const a = tune; tune = null; fade(a, 0, 400, () => a.pause()); } else if (on && want) music(want); }
export function setSound(on) { soundOn = on; if (out) out.gain.value = on ? .8 : 0; }
document.addEventListener('visibilitychange', () => { if (!tune) return; if (document.hidden) tune.pause(); else tune.play().catch(() => {}); });

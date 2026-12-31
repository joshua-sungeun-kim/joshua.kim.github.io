// 소리는 모두 코드로 만든다: 빗소리, 고칠 때 나는 종소리, 음악당의 네 구역 음악
let ac, out, rainG, hallG, zones = [], on = true, step = 0, next = 0;
export function start() {
  if (ac) { ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  out = ac.createGain(); out.gain.value = on ? .5 : 0; out.connect(ac.destination);
  const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = .4; rainG = ac.createGain(); rainG.gain.value = 0; s.connect(f).connect(rainG).connect(out); s.start();
  hallG = ac.createGain(); hallG.gain.value = 0; hallG.connect(out); zones = [0, 1, 2, 3].map(() => { const g = ac.createGain(); g.gain.value = 0; g.connect(hallG); return g; }); next = ac.currentTime;
}
export function toggle() { on = !on; if (ac) out.gain.setTargetAtTime(on ? .5 : 0, ac.currentTime, .05); return on; }
export function pause(v) { if (ac) v ? ac.suspend() : ac.resume(); }
function note(hz, at, len, vol, type, to) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = hz; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + .012); g.gain.exponentialRampToValueAtTime(.0001, at + len); o.connect(g).connect(to); o.start(at); o.stop(at + len + .05); }
const SC = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
export function fix(i) { if (ac) { note(SC[i % 6], ac.currentTime, .9, .22, 'sine', out); note(SC[i % 6] * 2, ac.currentTime + .03, .5, .07, 'triangle', out); } }
export function done() { if (ac) [0, 2, 3, 5].forEach((n, i) => note(SC[n], ac.currentTime + i * .11, 1.4, .18, 'sine', out)); }
const CH = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], hz = n => 130.81 * 2 ** (n / 12);
export function update(rain, near, k) {
  if (!ac || ac.state !== 'running') return; const t = ac.currentTime;
  rainG.gain.setTargetAtTime(rain * .13, t, .4); hallG.gain.setTargetAtTime(near, t, .3); zones.forEach((g, i) => g.gain.setTargetAtTime(k[i], t, .2));
  if (next < t) next = t; if (near < .02) return;
  while (next < t + .25) { // 구역마다 다른 악기: 베이스, 화음, 가락, 리듬
    const c = CH[Math.floor(step / 8) % 4], s = step % 8;
    if (s % 4 === 0) note(hz(c[0] - 12), next, .7, .3, 'triangle', zones[0]);
    if (s % 4 === 2) c.forEach(n => note(hz(n + 12), next, .45, .07, 'sawtooth', zones[1]));
    note(hz(c[[0, 1, 2, 1, 2, 0, 1, 2][s]] + 24), next, .3, .12, 'sine', zones[2]);
    if (s % 2) note(6200, next, .04, .05, 'square', zones[3]); else if (s % 4 === 0) note(70, next, .18, .5, 'sine', zones[3]);
    step++; next += .25;
  }
}

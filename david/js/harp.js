// 수금 연주: 네 줄로 흘러오는 음을 박자에 맞춰 뜯는다. 놓쳐도 곡은 끝까지 이어진다
import { G, until, clamp } from './state.js';
import { I } from './input.js';
import { pluck, chord, play } from './audio.js';

// 선율 [음, 길이(8분음표)]
const PSALM = [[69, 3], [74, 3], [78, 3], [76, 2], [74, 1], [79, 3], [78, 3], [76, 6], [78, 3], [81, 3], [83, 3], [81, 2], [78, 1], [79, 3], [76, 3], [74, 6]], LULL = [[74, 2], [78, 2], [81, 2], [78, 2], [76, 2], [79, 2], [81, 4], [78, 2], [76, 2], [74, 4]];
const LANE = m => m < 75 ? 0 : m < 78 ? 1 : m < 81 ? 2 : 3, ROOT = [38, 43, 45, 38, 35, 43, 45, 38];
const KEYS = { KeyA: 0, KeyS: 1, KeyD: 2, KeyF: 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 }, PADS = { 14: 0, 13: 1, 12: 2, 15: 3, 2: 0, 0: 1, 3: 2, 1: 3 }, LABEL = ['A', 'S', 'D', 'F'];
const cv = document.getElementById('harp'), x = cv.getContext('2d'); let S = null;

function hit(lane) {
  if (!S || G.mode !== 'harp') return; S.glow[lane] = 1; let best = null; for (const n of S.notes) if (!n.done && n.lane === lane && Math.abs(n.t - S.t) < .24 && (!best || n.t < best.t)) best = n;
  if (!best) { play('miss'); return; } const e = Math.abs(best.t - S.t); best.done = e < .11 ? 2 : 1; S.combo++; S.score += best.done; S.max = Math.max(S.max, S.combo); pluck(best.m, best.done > 1 ? .75 : .5); if (best.done > 1 && S.second) pluck(best.m - 12, .3); S.pop.push({ lane, t: 0, k: best.done }); S.word = best.done > 1 ? '아름답습니다' : '좋습니다'; S.wordT = .5;
}
addEventListener('keydown', e => { if (!e.repeat && e.code in KEYS) hit(KEYS[e.code]); });
cv.addEventListener('pointerdown', e => { e.preventDefault(); const w = Math.min(innerWidth * .9, 520), l = Math.floor((e.clientX - (innerWidth - w) / 2) / w * 4); hit(clamp(l, 0, 3)); });

function draw() {
  const r = Math.min(devicePixelRatio, 2), W = innerWidth, H = innerHeight; if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); } x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, W, H);
  const w = Math.min(W * .9, 520), x0 = (W - w) / 2, y0 = H * .14, y1 = H * .8, px = l => x0 + w * (l + .5) / 4; const fade = clamp(S.t + 2, 0, 1) * clamp((S.end - S.t) / .8, 0, 1); x.globalAlpha = fade;
  const g = x.createLinearGradient(0, y0, 0, H); g.addColorStop(0, '#1a0f0700'); g.addColorStop(.3, '#1a0f0799'); g.addColorStop(1, '#1a0f07cc'); x.fillStyle = g; const k0 = x.globalAlpha; x.globalAlpha = k0 * .13; for (let i = 0; i < 14; i++) { const o = 80 - i * 9; x.fillRect(x0 - o, y0, w + o * 2, H - y0); } x.globalAlpha = k0;
  for (let l = 0; l < 4; l++) { // 현은 뜯으면 떨린다
    const a = S.glow[l]; x.strokeStyle = `rgba(255,${215 + a * 30},${150 + a * 80},${.45 + a * .55})`; x.lineWidth = 1.5 + a * 1.5 + (3 - l) * .4; x.beginPath(); for (let y = y0; y <= y1 + 34; y += 8) { const u = (y - y0) / (y1 + 34 - y0), o = Math.sin(u * 3.14) * Math.sin(S.t * 90 + l) * a * 7; y === y0 ? x.moveTo(px(l) + o, y) : x.lineTo(px(l) + o, y); } x.stroke();
    x.beginPath(); x.arc(px(l), y1, 25 + a * 5, 0, 7); x.fillStyle = `rgba(255,207,122,${.08 + a * .4})`; x.fill(); x.lineWidth = 2; x.strokeStyle = '#ffe2ac'; x.stroke(); if (!I.touch) { x.fillStyle = '#fff4dc'; x.font = '700 17px "Gowun Batang",serif'; x.textAlign = 'center'; x.fillText(LABEL[l], px(l), y1 + 58); }
  }
  for (const n of S.notes) { const d = n.t - S.t; if (n.done || d > S.lead || d < -.3) continue; const y = y1 - (y1 - y0) * d / S.lead, al = clamp((S.lead - d) * 3) * (d < -.12 ? .35 : 1), R = n.len > 3 ? 19 : 15; const q = x.createRadialGradient(px(n.lane), y, 0, px(n.lane), y, R * 1.9); q.addColorStop(0, `rgba(255,250,230,${al})`); q.addColorStop(.42, `rgba(255,201,104,${al})`); q.addColorStop(.55, `rgba(214,130,46,${al * .5})`); q.addColorStop(1, 'rgba(214,130,46,0)'); x.fillStyle = q; x.beginPath(); x.arc(px(n.lane), y, R * 1.9, 0, 7); x.fill(); }
  for (const p of S.pop) { x.strokeStyle = `rgba(255,226,172,${(1 - p.t) * (p.k > 1 ? 1 : .5)})`; x.lineWidth = 3; x.beginPath(); x.arc(px(p.lane), y1, 26 + p.t * (p.k > 1 ? 60 : 34), 0, 7); x.stroke(); }
  x.textAlign = 'center'; if (S.wordT > 0) { x.globalAlpha = fade * clamp(S.wordT * 4); x.fillStyle = '#ffcf7a'; x.font = '400 26px "Song Myung",serif'; x.fillText(S.word, W / 2, y1 - 62); } x.globalAlpha = fade; if (S.combo > 3) { x.fillStyle = '#fff4dc'; x.font = '400 19px "Gowun Batang",serif'; x.fillText(`${S.combo}번 이어짐`, W / 2, y0 + 30); }
}
const pad = {}; function pollPad() { const p = navigator.getGamepads?.()?.[0]; if (!p) return; for (const i in PADS) { const d = !!p.buttons[i]?.pressed; if (d && !pad[i]) hit(PADS[i]); pad[i] = d; } }

// 곡이 끝나면 맞힌 비율(0~1)을 돌려준다
export async function performHarp({ short = false } = {}) {
  const st = short ? .3 : .34, notes = []; let t = 0; const song = short ? LULL : PSALM, rounds = short ? 1 : 2; for (let k = 0; k < rounds; k++) for (const [m, d] of song) { notes.push({ t: t * st, m, lane: LANE(m), len: d }); if (k && d >= 3) notes.push({ t: (t + (d > 3 ? 3 : 1.5)) * st, m: m + (m > 78 ? -5 : 7), lane: LANE(m + (m > 78 ? -5 : 7)), len: 1 }); t += d; }
  S = { t: -2, notes, lead: G.save.level === 'easy' ? 2.3 : 1.8, glow: [0, 0, 0, 0], pop: [], combo: 0, max: 0, score: 0, bar: -1, word: '', wordT: 0, end: t * st + .9 }; G.mode = 'harp'; cv.classList.add('on'); const s = S;
  await until(() => {
    if (S !== s) return true; const dt = G.realDt || .016; S.t += dt; pollPad(); S.second = S.t > S.end / 2; const b = Math.floor(S.t / (st * 6)); if (S.t >= 0 && b > S.bar && S.t < S.end - 1.2) { S.bar = b; chord(ROOT[b % 8], st * 6); }
    for (const n of S.notes) if (!n.done && S.t - n.t > .24) { n.done = -1; S.combo = 0; } for (let i = 0; i < 4; i++) S.glow[i] *= Math.exp(-6 * dt); for (const p of S.pop) p.t += dt * 2.6; S.pop = S.pop.filter(p => p.t < 1); S.wordT -= dt; draw(); return S.t > S.end;
  });
  cv.classList.remove('on'); if (S === s) S = null; return clamp(s.score / (notes.length * 2));
}
export const stopHarp = () => { S = null; cv.classList.remove('on'); };

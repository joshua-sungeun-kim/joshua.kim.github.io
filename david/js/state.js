// 게임 전역 상태와 공용 수학 함수
import * as T from '../vendor/three.min.js';
export { T };

export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const angleTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const dampAngle = (a, b, k, dt) => a + angleTo(a, b) * (1 - Math.exp(-k * dt));
export const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// 시드 고정 난수: 지형과 소품 배치가 매번 같게 나온다
export function seeded(s) {
  return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
export function fbm(x, y, o = 4) { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17; y = y * 2.03 + 9; a *= .5; } return s; }

const saved = (() => { try { return JSON.parse(localStorage.getItem('david.save')) || {}; } catch { return {}; } })();
export const G = {
  mode: 'loading',           // loading | title | play | cine | dead | pause | end
  chapter: 0, time: 0, slow: 1, slowT: 0,
  enemies: [], sheep: [], stones: [], updaters: [], obstacles: [],
  marker: null, prompt: null, checkpoint: V(), checkYaw: Math.PI,
  stats: { time: 0, hits: 0, throws: 0, falls: 0 },
  save: Object.assign({ unlocked: 1, music: .7, sfx: .8, voice: .9, sens: 1, quality: 'auto', look: 'paint', stage: 0, skills: [], verses: [], level: 'normal' }, saved),
};
let saved_ = null; export const onPersist = fn => { saved_ = fn; };
export const persist = () => { saved_?.(); try { localStorage.setItem('david.save', JSON.stringify(G.save)); } catch { /* 저장소를 쓸 수 없는 환경 */ } };

// 스토리 스크립트용 비동기 도구. 장을 다시 불러오면 tasks를 비우므로 이전 스크립트는 그대로 멈춘다
export const tasks = new Set();
export const until = fn => new Promise(done => { const t = { tick: dt => { if (fn(dt)) { tasks.delete(t); done(); } } }; tasks.add(t); });
export const wait = s => { let t = 0; return until(dt => (t += dt) >= s); };
// 방문 통계에 진행 상황을 남긴다. 통계가 꺼진 곳에서는 아무 데도 보내지 않는다
export const track = name => window.gtag?.('event', name);

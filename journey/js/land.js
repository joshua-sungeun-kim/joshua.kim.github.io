// 수학 도우미, 길, 땅의 높이, 색이 돌아오는 효과. 남쪽(z가 큰 쪽)이 2009년, 북쪽 언덕이 지금이다
import * as T from '../../david/vendor/three.min.js';
import { STOPS } from './data.js';
export { T };

export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angleTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export function seeded(s) {
  return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
export const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 17, y * 2.1 + 9) * .3 + noise(x * 4.3 + 5, y * 4.3 + 31) * .15;

/* 색이 돌아오는 효과: 문제를 푼 곳(uSt.z = 반지름)과 여행자 둘레만 제 색을 찾는다.
   모든 재질의 안개 코드에 끼워 넣어 전체에 한 번에 적용한다. 안개를 끈 재질은 영향을 받지 않는다 */
const SK = T.ShaderChunk, NS = STOPS.length;
export const U = { uSt: { value: STOPS.map(() => V()) }, uMe: { value: V() }, uTime: { value: 0 }, uCol: { value: 0 }, uSunV: { value: V() }, uFogSun: { value: new T.Color(0) }, uSunC: { value: new T.Color(0) }, uWind: { value: 1 }, uWet: { value: 0 }, uField: { value: V() } };
SK.fog_pars_vertex = `#ifdef USE_FOG
varying float vFogDepth; varying vec3 vWP; varying vec3 vFogV;
#endif`;
SK.fog_vertex = `#ifdef USE_FOG
vFogDepth = -mvPosition.z; vFogV = mvPosition.xyz; vWP = (vec4(mvPosition.xyz - viewMatrix[3].xyz, 0.) * viewMatrix).xyz;
#endif`;
SK.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor, uSunV, uFogSun, uSunC; uniform float fogDensity; uniform vec3 uSt[${NS}]; uniform vec3 uMe; uniform float uCol; varying float vFogDepth; varying vec3 vWP; varying vec3 vFogV;
#endif`;
SK.fog_fragment = `#ifdef USE_FOG
{ float sat = mix(.42, .85, smoothstep(140., -90., vWP.z)); float edge = 0.;
for (int i = 0; i < ${NS}; i++) { float r = uSt[i].z; if (r > .1) { float d = distance(vWP.xz, uSt[i].xy); sat = max(sat, 1. - smoothstep(r - 9., r, d)); edge += smoothstep(r - 4., r - 1.5, d) * (1. - smoothstep(r - 1.5, r, d)) * step(r, 44.); } }
sat = max(sat, 1. - smoothstep(2.2, 6., distance(vWP, uMe))); sat = max(sat, uCol);
float lum = dot(gl_FragColor.rgb, vec3(.3, .59, .11));
gl_FragColor.rgb = mix(vec3(lum) * vec3(.95, 1., 1.05), gl_FragColor.rgb, sat); gl_FragColor.rgb *= 1. + edge * .9; gl_FragColor.rgb += edge * vec3(.1, .08, .03);
float sunAmt = pow(max(dot(normalize(vFogV), uSunV), 0.), 5.);
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + uFogSun * sunAmt, 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth)); }
#endif`;
export function mat(m, patch) { m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); patch?.(sh); }; if (patch) m.customProgramCacheKey = () => patch.toString(); return m; }

/* 길 */
const P = [[-14, 152], [-46, 128], [-40, 100], [8, 90], [54, 76], [50, 48], [0, 38], [-54, 24], [-56, -8], [-4, -18], [50, -32], [50, -64], [0, -76], [-44, -92], [-34, -122], [10, -136]];
export const curve = new T.CatmullRomCurve3(P.map(([x, z]) => V(x, 0, z)), false, 'catmullrom', .5);
const N = 700; export const road = curve.getSpacedPoints(N);
export const roadLen = curve.getLength();
export function nearRoad(x, z) { let b = 1e9, k = 0; for (let i = 0; i <= N; i++) { const p = road[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < b) { b = d; k = i; } } return { d: Math.sqrt(b), t: k / N }; }
export function roadAt(t) { const f = clamp(t) * N, i = Math.min(N - 1, Math.floor(f)); return road[i].clone().lerp(road[i + 1], f - i); }
export function roadDir(t) { const i = clamp(Math.round(t * N), 1, N - 1); return road[i + 1].clone().sub(road[i - 1]).normalize(); }
export const roadW = t => lerp(1.5, 3.4, smooth(.05, .6, t));
// 길 옆으로 얼마나 떨어졌는지(부호 있음)와 길을 따라간 거리. 땅 셰이더가 차선을 그릴 때 쓴다
export function roadUV(x, z) {
  const n = nearRoad(x, z), k = Math.round(n.t * N); let best = 1e9, lat = 0, arc = 0;
  for (const i of [Math.max(0, k - 1), Math.min(N - 1, k)]) { const a = road[i], b = road[i + 1], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), u = clamp(((x - a.x) * dx + (z - a.z) * dz) / L / L), px = a.x + dx * u, pz = a.z + dz * u, d = Math.hypot(x - px, z - pz); if (d < best) { best = d; lat = Math.sign((x - a.x) * dz - (z - a.z) * dx) * d; arc = (i + u) / N; } }
  return [lat, arc];
}

export const OFF = 15, PLOT = 9.5;
for (const s of STOPS) {
  const p = roadAt(s.t), d = roadDir(s.t); s.pos = V(p.x - d.z * s.side * OFF, 0, p.z + d.x * s.side * OFF);
  s.rot = Math.atan2(p.x - s.pos.x, p.z - s.pos.z);            // 앞면(+z)이 길을 본다
}
export const prog = z => clamp((146 - z) / 280);
const ramp = z => { const p = prog(z); return 1.4 + 30 * (p * .55 + p * p * .45); };
for (const s of STOPS) s.y = ramp(s.pos.z) + .25;
export function height(x, z, d = nearRoad(x, z).d) {
  let h = ramp(z); const wild = smooth(5, 26, d);
  h += (fbm(x * .035 + 40, z * .035) - .42) * 17 * wild + (fbm(x * .12, z * .12) - .5) * 1.8 * smooth(3, 9, d) + (noise(x * .55, z * .55) - .5) * .22 * smooth(3.4, 6, d);
  for (const s of STOPS) { const q = Math.hypot(x - s.pos.x, z - s.pos.z); if (q < 18) h = lerp(s.y, h, smooth(PLOT + .5, 18, q)); }
  const e = Math.hypot(x / 104, (z - 8) / 178) + (fbm(x * .03 + 9, z * .03 + 70) - .5) * .22;
  let keep = 0; for (const s of STOPS) keep = Math.max(keep, 1 - smooth(11.5, 21, Math.hypot(x - s.pos.x, z - s.pos.z)));   // 바닷가 장소는 바다로 내민 언덕이 된다
  return lerp(h, -9, smooth(.86, 1.04, e) * (1 - keep));
}
// 매 프레임 묻는 높이는 격자에 미리 계산해 둔다. 화면에 그리는 땅과 같은 격자다
export const GX = 220, GZ = 340, CS = 1.2, X0 = -GX * CS / 2, Z0 = 8 - GZ * CS / 2, grid = new Float32Array((GX + 1) * (GZ + 1)), rgrid = new Float32Array((GX + 1) * (GZ + 1) * 2);
for (let j = 0, k = 0; j <= GZ; j++) for (let i = 0; i <= GX; i++, k++) { const x = X0 + i * CS, z = Z0 + j * CS, r = roadUV(x, z); rgrid[k * 2] = r[0]; rgrid[k * 2 + 1] = r[1]; grid[k] = height(x, z, Math.abs(r[0])); }
export function ground(x, z) {
  const fx = clamp((x - X0) / CS, 0, GX - .001), fz = clamp((z - Z0) / CS, 0, GZ - .001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, w = GX + 1, k = j * w + i;
  const a = grid[k], b = grid[k + 1], c = grid[k + w], d = grid[k + w + 1];
  return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);   // 땅 삼각형과 같은 면
}
// 지도에 쓰는 땅 색
const ERA = [[0, 0x6d6252], [.22, 0x8c7f55], [.45, 0x7f8c45], [.7, 0x5f8f42], [1, 0x4c9048]].map(([p, c]) => [p, new T.Color(c)]);
export function landColor(x, z, h, slope, out) {
  const p = prog(z); let i = 0; while (i < ERA.length - 2 && p > ERA[i + 1][0]) i++; out.copy(ERA[i][1]).lerp(ERA[i + 1][1], clamp((p - ERA[i][0]) / (ERA[i + 1][0] - ERA[i][0]))).multiplyScalar(.78 + fbm(x * .09, z * .09) * .46);
  if (h < 1.1) out.lerp(new T.Color(0xc9b68a), smooth(1.1, .1, h) * .9); return out.lerp(new T.Color(0x857d72), smooth(.6, 1.1, slope) * .8);
}

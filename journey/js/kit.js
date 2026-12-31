// 건물과 소품을 재질별로 모아 합치는 도구. 재질 무늬는 실제 크기(미터)에 맞춰 입힌다
import { onLang } from './lang.js';
import { T, V, mat, seeded } from './land.js';
import { M_ } from './assets.js';

export const grp = (parent, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; };
// 무늬 한 장이 덮는 크기(미터)
const SIZE = { brick: 1.6, iron: 2, conc: 2.4, render: 2, plank: 1.6, oldplank: 1.8, oak: 1.5, cedar: 1.8, slate: 1.7, marble: 2.2, canvas: .35 };
export function rbox(w, h, d, r = .02) { // 모서리를 살짝 깎은 상자
  r = Math.min(r, w / 2.01, h / 2.01, d / 2.01); const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal, H = [w / 2, h / 2, d / 2], v = V(), c = V();
  for (let i = 0; i < p.count; i++) { const a = [p.getX(i), p.getY(i), p.getZ(i)].map((x, k) => Math.abs(x) > .4 ? Math.sign(x) * H[k] : Math.sign(x) * (H[k] - r)); c.set(...a.map((x, k) => Math.max(-(H[k] - r), Math.min(H[k] - r, x)))); v.set(...a).sub(c); if (v.lengthSq() > 1e-12) { v.normalize(); n.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r); } } return g;
}
const e = new T.Euler(), q = new T.Quaternion(), m4 = new T.Matrix4(), one = V(1, 1, 1), col = new T.Color();
export class Kit {
  constructor() { this.by = {}; }
  // rot: 무늬 방향을 90도 돌린다
  add(m, geo, hex = 0xffffff, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, rot = false) {
    geo = geo.index ? geo.toNonIndexed() : geo; const p = geo.attributes.position, n = p.count, s = SIZE[m];
    if (s) { const uv = new Float32Array(n * 2), a = V(), b = V(), c = V(); for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c); const X = Math.abs(b.x), Y = Math.abs(b.y), Z = Math.abs(b.z), k = X > Y && X > Z ? [2, 1] : Y > Z ? [0, 2] : [0, 1]; for (let j = i; j < i + 3; j++) { const w = [p.getX(j), p.getY(j), p.getZ(j)]; let u = w[k[0]] / s, v = w[k[1]] / s; if (rot) [u, v] = [v, u]; uv.set([u + x * .37, v + (rot ? 0 : z * .21)], j * 2); } } geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); } else geo.deleteAttribute('uv');
    if (!geo.attributes.normal) geo.computeVertexNormals(); for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    const ca = new Float32Array(n * 3); col.set(hex); for (let i = 0; i < n; i++) ca.set([col.r, col.g, col.b], i * 3); geo.setAttribute('color', new T.BufferAttribute(ca, 3)); geo.applyMatrix4(m4.compose(V(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), one)); (this.by[m] ||= []).push(geo); return this;
  }
  box(m, w, h, d, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, hex = 0xffffff, rot = false, r) { return this.add(m, rbox(w, h, d, r ?? Math.min(.03, Math.min(w, h, d) * .22)), hex, x, y, z, ry, rx, rz, rot); }
  cyl(m, r0, r1, h, x = 0, y = 0, z = 0, hex = 0xffffff, seg = 24, rx = 0, rz = 0, rot = false) { return this.add(m, new T.CylinderGeometry(r0, r1, h, seg), hex, x, y, z, 0, rx, rz, rot); }
  lathe(m, pts, x = 0, y = 0, z = 0, hex = 0xffffff, seg = 28) { return this.add(m, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), seg), hex, x, y, z); }
  ball(m, r, x, y, z, hex = 0xffffff, sy = 1) { return this.add(m, new T.SphereGeometry(r, 18, 12).scale(1, sy, 1), hex, x, y, z); }
  tube(m, pts, r, hex = 0xffffff, seg = 30, k = 10) { return this.add(m, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => V(...p)), false, 'catmullrom', .35), seg, r, k), hex); }
  rod(m, a, b, r, hex = 0xffffff, seg = 10) { const s = V(...a), d = V(...b).sub(s), L = d.length(); const g = new T.CylinderGeometry(r, r, L, seg).translate(0, L / 2, 0); if (SIZE[m]) { /* 결을 길이 방향으로 */ } g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1), d.normalize())); return this.add(m, g, hex, ...a); }
  mesh(parent) { const g = new T.Group(); for (const [m, L] of Object.entries(this.by)) { const o = new T.Mesh(T.mergeGeometries(L), M_(m)); o.castShadow = m !== 'glass'; o.receiveShadow = true; if (m === 'glass') o.renderOrder = 3; g.add(o); } parent?.add(g); return g; }
}
// 빛나는 재질. 켜고 끌 수 있게 하나씩 따로 만든다
export const glow = (parent, geo, hex, x = 0, y = 0, z = 0, base = 0x222222) => { const m = new T.Mesh(geo, mat(new T.MeshStandardMaterial({ color: base, emissive: hex, emissiveIntensity: 0, roughness: .35 }))); m.position.set(x, y, z); parent.add(m); return m; };
// 캔버스에 그린 그림을 붙인 면
export function panel(parent, w, h, pw, ph, draw, x = 0, y = 0, z = 0, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); let now = draw; const put = () => { g.clearRect(0, 0, w, h); g.save(); now(g, w, h); g.restore(); }; put(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  const m = new T.Mesh(new T.PlaneGeometry(pw, ph), mat(new T.MeshStandardMaterial({ map: t, roughness: o.rough ?? .6, ...(o.emit ? { emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0 } : {}), ...(o.alpha ? { transparent: true, alphaTest: .02 } : {}) }))); m.position.set(x, y, z); m.receiveShadow = true; m.userData.redraw = f => { now = f; put(); t.needsUpdate = true; }; onLang(() => { put(); t.needsUpdate = true; }); parent?.add(m); return m;
}
export const back = x => { const c = 1.7; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };   // 살짝 넘쳤다 돌아오는 움직임
/* 연기, 불꽃, 물방울: 부드러운 알갱이. each(i, t)가 [x, y, z, 크기, r, g, b, 투명도]를 돌려준다 */
export function puffs(parent, n, each, add = false) {
  const g = new T.BufferGeometry(), p = new Float32Array(n * 3), c = new Float32Array(n * 4), s = new Float32Array(n); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('col', new T.BufferAttribute(c, 4)); g.setAttribute('siz', new T.BufferAttribute(s, 1));
  const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, vertexShader: 'attribute vec4 col; attribute float siz; varying vec4 c; void main(){ c=col; vec4 q=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=siz*projectionMatrix[1][1]*400./max(.3,-q.z); }', fragmentShader: 'varying vec4 c; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.0,d); gl_FragColor=vec4(c.rgb,c.a*a*a); }' })); m.frustumCulled = false; m.renderOrder = 5; parent.add(m);
  return (on, t) => { m.visible = on > .02; if (!m.visible) return; for (let i = 0; i < n; i++) { const a = each(i, t); p.set([a[0], a[1], a[2]], i * 3); s[i] = a[3]; c.set([a[4], a[5], a[6], a[7] * on], i * 4); } for (const k of ['position', 'col', 'siz']) g.attributes[k].needsUpdate = true; };
}
export const smoke = (parent, x, y, z, k = 1, hue = [.78, .78, .8]) => { const R = seeded(x * 31 + z * 7 | 0), S = Array.from({ length: 16 }, () => [R(), R(), R()]); return puffs(parent, 16, (i, t) => { const f = (t * .16 + S[i][0]) % 1, w = S[i][1] * 6; return [x + Math.sin(f * 3 + w) * .3 * f + f * f * 1.6 * k, y + f * 3.4 * k, z + Math.cos(f * 4 + w) * .25 * f, (.35 + f * 1.5) * k, ...hue, (1 - f) * smoothIn(f) * .34]; }); };
const smoothIn = f => Math.min(1, f * 8);
export const flame = (parent, x, y, z, k = 1) => { const R = seeded(x * 13 + z * 3 | 0), S = Array.from({ length: 34 }, () => [R(), R(), R(), R()]); return puffs(parent, 34, (i, t) => { const [a, b, c, d] = S[i], sp = i > 27, f = (t * (sp ? .55 : 1.5 + b * .6) + a) % 1, r = (1 - f) * .22 * k; return [x + Math.cos(b * 6.3 + t * 2) * r + (sp ? Math.sin(t * 3 + c * 9) * .25 * f : 0), y + f * (sp ? 2.2 : .95) * k, z + Math.sin(b * 6.3 + t * 1.7) * r, (sp ? .035 : (.52 - f * .34)) * k, 1.6, lerpN(.75, .2, f), .08, sp ? 1.4 * (1 - f) : (1 - f) * .5]; }, true); };
const lerpN = (a, b, t) => a + (b - a) * t;

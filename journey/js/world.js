// 섬의 땅, 길, 하늘, 날씨, 나무. 남쪽(z가 큰 쪽)이 2009년, 북쪽 언덕이 지금이다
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
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 17, y * 2.1 + 9) * .3 + noise(x * 4.3 + 5, y * 4.3 + 31) * .15;

/* 색이 돌아오는 효과: 문제를 푼 곳(uSt.z = 반지름)과 여행자 둘레만 제 색을 찾는다.
   모든 재질의 안개 코드에 끼워 넣어 전체에 한 번에 적용한다. 안개를 끈 재질은 영향을 받지 않는다 */
const SK = T.ShaderChunk;
export const U = { uSt: { value: STOPS.map(() => V()) }, uMe: { value: V() }, uTime: { value: 0 }, uCol: { value: 0 } };
SK.fog_pars_vertex = `#ifdef USE_FOG
varying float vFogDepth; varying vec3 vWP;
#endif`;
SK.fog_vertex = `#ifdef USE_FOG
vFogDepth = -mvPosition.z; vec4 wp4 = vec4(transformed, 1.);
#ifdef USE_INSTANCING
wp4 = instanceMatrix * wp4;
#endif
vWP = (modelMatrix * wp4).xyz;
#endif`;
SK.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor; uniform float fogDensity; uniform vec3 uSt[${STOPS.length}]; uniform vec3 uMe; uniform float uCol; varying float vFogDepth; varying vec3 vWP;
#endif`;
SK.fog_fragment = `#ifdef USE_FOG
float sat = mix(.1, .62, smoothstep(140., -130., vWP.z)); float edge = 0.;
for (int i = 0; i < ${STOPS.length}; i++) { float d = distance(vWP.xz, uSt[i].xy); float r = uSt[i].z; if (r > .1) { sat = max(sat, 1. - smoothstep(r - 9., r, d)); edge += smoothstep(r - 5., r - 2., d) * (1. - smoothstep(r - 2., r, d)) * step(r, 44.); } }
sat = max(sat, 1. - smoothstep(2.2, 5.5, distance(vWP, uMe))); sat = max(sat, uCol);
float lum = dot(gl_FragColor.rgb, vec3(.3, .59, .11));
gl_FragColor.rgb = mix(vec3(lum) * vec3(.97, 1., 1.03), gl_FragColor.rgb, sat) + edge * .16;
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth));
#endif`;
export function mat(m) { m.onBeforeCompile = sh => { sh.uniforms.uSt = U.uSt; sh.uniforms.uMe = U.uMe; sh.uniforms.uCol = U.uCol; }; return m; }

/* 길 */
const P = [[-14, 152], [-46, 128], [-40, 100], [8, 90], [54, 76], [50, 48], [0, 38], [-54, 24], [-56, -8], [-4, -18], [50, -32], [50, -64], [0, -76], [-44, -92], [-34, -122], [10, -136]];
export const curve = new T.CatmullRomCurve3(P.map(([x, z]) => V(x, 0, z)), false, 'catmullrom', .5);
const N = 700; export const road = curve.getSpacedPoints(N);
export const roadLen = curve.getLength();
export function nearRoad(x, z) { let b = 1e9, k = 0; for (let i = 0; i <= N; i++) { const p = road[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < b) { b = d; k = i; } } return { d: Math.sqrt(b), t: k / N }; }
export function roadAt(t) { const f = clamp(t) * N, i = Math.min(N - 1, Math.floor(f)); return road[i].clone().lerp(road[i + 1], f - i); }
export function roadDir(t) { const i = clamp(Math.round(t * N), 1, N - 1); return road[i + 1].clone().sub(road[i - 1]).normalize(); }

export const OFF = 15, PLOT = 9.5;
for (const s of STOPS) {
  const p = roadAt(s.t), d = roadDir(s.t); s.pos = V(p.x - d.z * s.side * OFF, 0, p.z + d.x * s.side * OFF);
  s.rot = Math.atan2(p.x - s.pos.x, p.z - s.pos.z);            // 앞면(+z)이 길을 본다
}
export const prog = z => clamp((146 - z) / 280);
const ramp = z => { const p = prog(z); return 1.4 + 30 * (p * .55 + p * p * .45); };
for (const s of STOPS) s.y = ramp(s.pos.z) + .25;
export function height(x, z) {
  let h = ramp(z); const n = nearRoad(x, z), wild = smooth(5, 26, n.d);
  h += (fbm(x * .035 + 40, z * .035) - .42) * 17 * wild + (fbm(x * .12, z * .12) - .5) * 1.6 * smooth(3, 9, n.d);
  for (const s of STOPS) { const d = Math.hypot(x - s.pos.x, z - s.pos.z); if (d < 18) h = lerp(s.y, h, smooth(PLOT + .5, 18, d)); }
  const e = Math.hypot(x / 104, (z - 8) / 178) + (fbm(x * .03 + 9, z * .03 + 70) - .5) * .22;
  return lerp(h, -9, smooth(.86, 1.04, e));
}
// 매 프레임 묻는 높이는 격자에 미리 계산해 둔다
const GX = 130, GZ = 198, CS = 2, grid = new Float32Array((GX + 1) * (GZ + 1)), X0 = -GX, Z0 = 8 - GZ;
for (let j = 0; j <= GZ; j++) for (let i = 0; i <= GX; i++) grid[j * (GX + 1) + i] = height(X0 + i * CS, Z0 + j * CS);
export function ground(x, z) {
  const fx = clamp((x - X0) / CS, 0, GX - .001), fz = clamp((z - Z0) / CS, 0, GZ - .001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, w = GX + 1, k = j * w + i;
  const a = grid[k], b = grid[k + 1], c = grid[k + w], d = grid[k + w + 1];
  return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);   // 땅 삼각형과 같은 면
}

const ERA = [[0, 0x6d6252], [.22, 0x8c7f55], [.45, 0x8b9a4c], [.7, 0x6fa24a], [1, 0x57ab55]].map(([p, c]) => [p, new T.Color(c)]);
const ROAD = [[0, 0x5a4c3f], [.3, 0xa58a62], [.55, 0x9a968c], [.8, 0x5d636b], [1, 0x4c535d]].map(([p, c]) => [p, new T.Color(c)]);
function pick(tab, p, out) { let i = 0; while (i < tab.length - 2 && p > tab[i + 1][0]) i++; return out.copy(tab[i][1]).lerp(tab[i + 1][1], clamp((p - tab[i][0]) / (tab[i + 1][0] - tab[i][0]))); }
export function landColor(x, z, h, slope, out) {
  const p = prog(z), n = nearRoad(x, z); pick(ERA, p, out); out.multiplyScalar(.86 + fbm(x * .09, z * .09) * .32);
  if (h < 1.1) out.lerp(new T.Color(0xc9b68a), smooth(1.1, .1, h) * .9);
  out.lerp(new T.Color(p < .4 ? 0x6b6157 : 0x8d867c), smooth(.75, 1.25, slope));
  for (const s of STOPS) { const d = Math.hypot(x - s.pos.x, z - s.pos.z); if (d < 13) out.lerp(pick(ROAD, p, new T.Color()).multiplyScalar(1.18), .5 * (1 - smooth(8.5, 12, d))); }
  return out;
}

export function build(scene) {
  // 땅
  const g = new T.BufferGeometry(), pos = [], col = [], idx = [], c = new T.Color();
  for (let j = 0; j <= GZ; j++) for (let i = 0; i <= GX; i++) {
    const x = X0 + i * CS, z = Z0 + j * CS, k = j * (GX + 1) + i, h = grid[k]; pos.push(x, h, z);
    const sl = Math.hypot((grid[k + 1] ?? h) - h, (grid[k + GX + 1] ?? h) - h) / CS; landColor(x, z, h, sl, c); col.push(c.r, c.g, c.b);
    if (i < GX && j < GZ) idx.push(k, k + GX + 1, k + 1, k + 1, k + GX + 1, k + GX + 2);
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const land = new T.Mesh(g, mat(new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }))); land.receiveShadow = true; scene.add(land);

  // 길: 초반은 좁은 흙길, 뒤로 갈수록 넓은 포장도로가 되고 차선이 생긴다
  const strip = (w0, w1, lift, colr, from = 0, dash = 0) => {
    const a = [], cc = [], ii = []; let n = 0;
    for (let i = 0; i < N; i++) {
      const t = i / N; if (t < from || (dash && Math.floor(i / dash) % 2)) continue;
      for (const k of [i, i + 1]) {
        const q = road[k], d = roadDir(k / N), w = lerp(w0, w1, k / N) * (1 + (noise(k * .35, 3) - .5) * .5 * (1 - smooth(.35, .55, k / N)));
        for (const s of w > 1 ? [-1, -.33, .33, 1] : [-1, 1]) { const x = q.x - d.z * w * s, z = q.z + d.x * w * s; a.push(x, ground(x, z) + lift, z); colr(k / N, c); cc.push(c.r, c.g, c.b); }
      }
      const m = lerp(w0, w1, t) > 1 ? 4 : 2; for (let s = 0; s < m - 1; s++) ii.push(n + s, n + s + 1, n + m + s, n + s + 1, n + m + s + 1, n + m + s); n += m * 2;
    }
    const r = new T.BufferGeometry(); r.setAttribute('position', new T.Float32BufferAttribute(a, 3)); r.setAttribute('color', new T.Float32BufferAttribute(cc, 3)); r.setIndex(ii); r.computeVertexNormals();
    const me = new T.Mesh(r, mat(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -lift * 20, polygonOffsetUnits: -4 }))); me.receiveShadow = true; scene.add(me);
  };
  strip(1.5, 3.3, .1, (t, o) => pick(ROAD, t, o));
  strip(.09, .11, .15, (t, o) => o.set(0xf4e9c8), .52, 4);

  // 바다
  const sea = new T.Mesh(new T.CircleGeometry(900, 48).rotateX(-Math.PI / 2), mat(new T.MeshStandardMaterial({ color: 0x2f7f93, roughness: .35, metalness: .1 }))); sea.position.y = -.4; scene.add(sea);

  /* 나무와 돌, 풀 */
  const R = seeded(82), dummy = new T.Object3D();
  const paint = (geo, hex) => { geo = geo.index ? geo.toNonIndexed() : geo; const k = new T.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); geo.setAttribute('color', new T.BufferAttribute(a, 3)); geo.deleteAttribute('uv'); return geo; };
  const cyl = (r0, r1, h, x, y, z, hex, rx = 0, rz = 0) => paint(new T.CylinderGeometry(r0, r1, h, 5).rotateX(rx).rotateZ(rz).translate(x, y, z), hex);
  const ico = (r, x, y, z, hex, sy = 1) => paint(new T.IcosahedronGeometry(r, 1).scale(1, sy, 1).translate(x, y, z), hex);
  const cone = (r, h, y, hex) => paint(new T.ConeGeometry(r, h, 7).translate(0, y, 0), hex);
  const kinds = {
    dead: [[cyl(.09, .2, 3, 0, 1.5, 0, 0x4d4238), cyl(.04, .09, 1.5, .5, 2.7, 0, 0x4d4238, 0, -.8), cyl(.04, .08, 1.3, -.4, 2.2, .2, 0x4d4238, .3, .8), cyl(.03, .06, 1, .05, 3.3, -.3, 0x4d4238, -.7, .1)], 90, p => 1 - smooth(.12, .34, p)],
    pine: [[cyl(.14, .2, 1.2, 0, .6, 0, 0x5b4331), cone(1.35, 2, 1.9, 0x3f6b4a), cone(1.05, 1.8, 3, 0x497a54), cone(.7, 1.5, 4.1, 0x57895f)], 210, p => smooth(.12, .4, p) * (1 - smooth(.75, 1, p) * .7)],
    round: [[cyl(.14, .22, 1.8, 0, .9, 0, 0x6d4f38), ico(1.35, 0, 2.7, 0, 0x6ea64b, .9), ico(.95, .85, 2.3, .3, 0x7db557), ico(.85, -.7, 2.5, -.4, 0x5f9843)], 210, p => smooth(.4, .75, p)],
    bloom: [[cyl(.1, .17, 1.6, 0, .8, 0, 0x5f4638), ico(1.05, 0, 2.2, 0, 0xf0a9b8, .85), ico(.7, .7, 2, .2, 0xf7c3cc), ico(.6, -.6, 2.1, -.2, 0xe894a8)], 70, p => smooth(.62, .9, p)],
    rock: [[paint(new T.DodecahedronGeometry(.8, 0).scale(1.2, .75, 1), 0x8a8379)], 150, p => 1 - p * .6],
    tuft: [[0, 1, 2, 3].map(i => paint(new T.ConeGeometry(.07, .7, 3).rotateX(.35).translate(0, .3, .1).rotateY(i * 1.6), 0xffffff)), 1500, p => .25 + p * .75].map((v, i) => i ? v : v.flat()),
    flower: [[cyl(.02, .02, .45, 0, .22, 0, 0x5d8f45), paint(new T.OctahedronGeometry(.13).translate(0, .5, 0), 0xffffff)], 600, p => smooth(.5, .85, p)],
  };
  const FL = [0xffd34d, 0xff8b6b, 0xffffff, 0xc79bf2], m = mat(new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  for (const [name, [parts, count, want]] of Object.entries(kinds)) {
    const im = new T.InstancedMesh(T.mergeGeometries(parts), m, count), small = name === 'tuft' || name === 'flower'; let n = 0;
    for (let tries = 0; n < count && tries < count * 30; tries++) {
      const x = (R() - .5) * 210, z = 8 + (R() - .5) * 350, h = ground(x, z); if (h < 1.3) continue;
      if (R() > want(prog(z))) continue; if (!small && fbm(x * .05 + 3, z * .05) < .42 && R() > .25) continue;
      if (nearRoad(x, z).d < (small ? 3.8 : 6.5)) continue;
      if (STOPS.some(s => Math.hypot(x - s.pos.x, z - s.pos.z) < (small ? 10 : 13.5))) continue;
      const k = (name === 'rock' ? .3 + R() * 1.3 : .75 + R() * .6); dummy.position.set(x, h - .08, z); dummy.rotation.set(0, R() * 6.3, 0); dummy.scale.set(k, k * (.9 + R() * .25), k); dummy.updateMatrix(); im.setMatrixAt(n, dummy.matrix);
      if (name === 'tuft') im.setColorAt(n, pick(ERA, prog(z), c).multiplyScalar(1.12)); else if (name === 'flower') im.setColorAt(n, c.set(FL[Math.floor(R() * 4)])); else im.setColorAt(n, c.setScalar(.88 + R() * .22)); n++;
    }
    im.count = n; im.castShadow = !small; im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
  }

  /* 하늘과 날씨: 비 오는 새벽에서 맑은 한낮으로 */
  const skyU = { top: { value: new T.Color() }, hz: { value: new T.Color() }, sun: { value: V() }, glow: { value: new T.Color() }, cl: { value: 0 }, uTime: U.uTime };
  const sky = new T.Mesh(new T.SphereGeometry(800, 32, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 top,hz,glow,sun; uniform float cl,uTime;
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 v=normalize(d); vec3 c=mix(hz,top,smoothstep(0.,.55,v.y)); float s=max(dot(v,sun),0.); c+=glow*(pow(s,6.)*.35+pow(s,900.)*2.);
        if(v.y>.02){ vec2 q=v.xz/(v.y+.18)*1.3+uTime*.006; float f=n(q)*.55+n(q*2.1)*.3+n(q*4.3)*.15; float k=smoothstep(mix(.62,.3,cl),mix(.72,.75,cl),f)*smoothstep(.02,.2,v.y); c=mix(c,mix(vec3(1.),hz*.82,cl),k*.8); }
        gl_FragColor=vec4(c,1.); }` }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  scene.fog = new T.FogExp2(0xffffff, .008);
  const sun = new T.DirectionalLight(0xffffff, 3), hemi = new T.HemisphereLight(0xffffff, 0x555555, 1); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .06; scene.add(sun, sun.target, hemi);
  // [진행도, 하늘 위, 지평선, 햇빛, 세기, 환경광, 안개, 해 높이, 구름]
  const S = [[0, 0x5d6b78, 0x98a3a8, 0xc6d2dc, 1.1, 1.9, .0125, .5, 1], [.28, 0x7f93a6, 0xe0c9b4, 0xffd0a0, 2.4, 1.5, .0085, .34, .55], [.6, 0x5b9bd0, 0xcfe3ea, 0xfff0d2, 3.1, 1.45, .0052, .62, .15], [1, 0x3f8fd8, 0xd9eef5, 0xfff3da, 3.4, 1.5, .0036, .95, 0]].map(r => r.map((v, i) => i > 0 && i < 4 ? [new T.Color(v), new T.Color().setHex(v, T.LinearSRGBColorSpace)] : v));
  const A = new T.Color(), B = new T.Color();
  const RN = 420, rp = new Float32Array(RN * 6), rs = Array.from({ length: RN }, () => [R() * 40 - 20, R() * 22, R() * 40 - 20]), rg = new T.BufferGeometry(); rg.setAttribute('position', new T.BufferAttribute(rp, 3));
  const rain = new T.LineSegments(rg, new T.LineBasicMaterial({ color: 0xdfe8ee, transparent: true, opacity: .35, fog: false })); rain.frustumCulled = false; scene.add(rain);
  return {
    sun,
    update(p, focus, cam, dt) {
      U.uTime.value += dt; let i = 0; while (i < S.length - 2 && p > S[i + 1][0]) i++; const a = S[i], b = S[i + 1], k = smooth(0, 1, (p - a[0]) / (b[0] - a[0])), L = n => lerp(a[n], b[n], k), C = (n, s, o) => o.copy(a[n][s]).lerp(b[n][s], k);
      C(1, 1, skyU.top.value); C(2, 1, skyU.hz.value); C(2, 0, A); scene.fog.color.copy(A); scene.fog.density = L(6);
      C(3, 0, sun.color); sun.intensity = L(4) * 1.15; C(2, 0, B); hemi.color.copy(B).lerp(new T.Color(0xffffff), .4); hemi.groundColor.set(0x8f8878); hemi.intensity = L(5) * 1.9;
      const d = V(.62, L(7), .38).normalize(); skyU.sun.value.copy(d); C(3, 1, skyU.glow.value); skyU.cl.value = L(8);
      const t = 34 / 1024; sun.target.position.set(Math.round(focus.x / t) * t, focus.y, Math.round(focus.z / t) * t); sun.position.copy(sun.target.position).addScaledVector(d, 80);
      sky.position.copy(cam.position);
      const wet = 1 - smooth(.1, .24, p); rain.visible = wet > .02; rain.material.opacity = .4 * wet;
      if (rain.visible) { rs.forEach((r, n) => { r[1] -= dt * 20; if (r[1] < 0) r[1] += 22; const x = cam.position.x + r[0], y = cam.position.y - 9 + r[1], z = cam.position.z + r[2]; rp.set([x, y, z, x + .06, y + .6, z], n * 6); }); rg.attributes.position.needsUpdate = true; }
    },
  };
}

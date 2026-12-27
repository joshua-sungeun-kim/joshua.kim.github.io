// 지형, 풀, 나무, 물, 소품. 장마다 높이 함수와 배치가 다르다
import { T, G, V, clamp, lerp, smooth, noise, fbm, seeded, rand } from './state.js';
import { U, fx, scene, quality, setSky, puff } from './engine.js';
import { MAT, mesh, part, humanoid } from './models.js';

const SIZE = 256, N = SIZE + 1, H = new Float32Array(N * N), D = new Float32Array(N * N);
export function ground(x, z) {
  const u = clamp(x + SIZE / 2, 0, SIZE - .001), v = clamp(z + SIZE / 2, 0, SIZE - .001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i;
  return lerp(lerp(H[k], H[k + 1], a), lerp(H[k + N], H[k + N + 1], a), b);
}
export const onGround = (x, z, dy = 0) => V(x, ground(x, z) + dy, z);

const NOISE = `float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
// 텍스처 파일 없이 노이즈로 흙, 풀, 지층 바위를 그린다
const groundMat = fx(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: .3 }), sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN2;').replace('#include <project_vertex>', '#include <project_vertex>\n vW=(modelMatrix*vec4(transformed,1.)).xyz; vN2=objectNormal;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN2;' + NOISE)
    .replace('#include <color_fragment>', `#include <color_fragment>
      float steep=smoothstep(.86,.62,normalize(vN2).y); float a1=n3(vW*.35),a2=n3(vW*2.3),a3=n3(vW*9.);
      diffuseColor.rgb*=.62+a1*.34+a2*.26+a3*.2;
      float band=n3(vec3(vW.x*.12,vW.y*1.5+a1*2.2,vW.z*.12));
      vec3 rock=mix(vec3(.30,.205,.135),vec3(.60,.44,.29),band)*(.62+a2*.42+a3*.24);
      diffuseColor.rgb=mix(diffuseColor.rgb,rock,steep);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float s=mix(.13,.2,steep); vec3 q=vW*3.2; float e=.12; float b0=n3(q)+n3(q*3.)*.4;
        vec3 g=vec3(n3(q+vec3(e,0,0))+n3((q+vec3(e,0,0))*3.)*.4-b0, n3(q+vec3(0,e,0))+n3((q+vec3(0,e,0))*3.)*.4-b0, n3(q+vec3(0,0,e))+n3((q+vec3(0,0,e))*3.)*.4-b0)/e;
        normal=normalize(normal-(viewMatrix*vec4(g,0.)).xyz*s*exp(-vFogDepth*.02)); }`);
});

function buildTerrain(def, group) {
  const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), idx = [], c = new T.Color();
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const x = i - SIZE / 2, z = j - SIZE / 2; H[k] = def.height(x, z); pos.set([x, H[k], z], k * 3); }
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
    const x = i - SIZE / 2, z = j - SIZE / 2, sl = Math.hypot(ground(x + 1, z) - ground(x - 1, z), ground(x, z + 1) - ground(x, z - 1)) / 2;
    D[k] = clamp(def.grass(x, z) * smooth(1, .5, sl)); def.color(c, x, z, H[k], D[k]); col.set([c.r, c.g, c.b], k * 3);
    if (i < SIZE && j < SIZE) idx.push(k, k + N, k + 1, k + 1, k + N, k + N + 1);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new T.Mesh(g, groundMat); m.receiveShadow = true; m.castShadow = true; group.add(m);
  // 지형 바깥 능선. 지평선이 끊겨 보이지 않게 한다
  for (let r = 0; r < 3; r++) {
    const R = 190 + r * 110, seg = 120, p = [], ix = [], cc = [];
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, h = (def.ridge ?? 26) * (1 + r * .75) * (.35 + fbm(Math.cos(a) * 4 + r * 9 + 20, Math.sin(a) * 4 + 20, 5) * 1.3); p.push(Math.cos(a) * R, -20, Math.sin(a) * R, Math.cos(a) * (R + 40), h, Math.sin(a) * (R + 40)); cc.push(.3, .27, .2, .36, .33, .25); if (i < seg) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(p, 3)); rg.setAttribute('color', new T.Float32BufferAttribute(cc, 3)); rg.setIndex(ix); rg.computeVertexNormals();
    group.add(new T.Mesh(rg, MAT.ridge));
  }
}

/* 풀: 플레이어 주변 타일을 감싸 돌려 써서 개수는 그대로, 들판은 끝없이 보인다 */
function buildGrass(def, group) {
  const data = new Uint16Array(N * N * 4), hf = T.DataUtils.toHalfFloat;
  for (let k = 0; k < N * N; k++) { data[k * 4] = hf(H[k]); data[k * 4 + 1] = hf(D[k]); data[k * 4 + 3] = hf(1); }
  const tex = new T.DataTexture(data, N, N, T.RGBAFormat, T.HalfFloatType); tex.minFilter = tex.magFilter = T.LinearFilter; tex.needsUpdate = true;
  const count = quality.tier.grass, g = new T.InstancedBufferGeometry(), v = [], ix = [];
  for (let i = 0; i < 4; i++) { const y = i / 4, w = 1 - y * y * .8; v.push(-w, y, 0, w, y, 0); if (i < 3) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  v.push(0, 1, 0); ix.push(6, 7, 8);
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(v.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix);
  const off = new Float32Array(count * 4); for (let i = 0; i < off.length; i++) off[i] = Math.random();
  g.setAttribute('off', new T.InstancedBufferAttribute(off, 4)); g.instanceCount = count;
  const own = { hTex: { value: tex }, gA: { value: new T.Color(def.grassA) }, gB: { value: new T.Color(def.grassB) }, gH: { value: def.grassH ?? .55 }, flo: { value: def.flowers ?? 0 }, area: { value: count > 100000 ? 74 : count > 50000 ? 56 : 38 } };
  const mat = new T.MeshLambertMaterial({ side: T.DoubleSide });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, own);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 off; uniform sampler2D hTex; uniform float uTime,uWind,gH,flo,area; uniform vec3 uPlayer,gA,gB; varying vec3 vG;
      float hs(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.54); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <begin_vertex>', `
      vec2 w=(off.xy-.5)*area; vec2 c=uPlayer.xz; w+=floor((c-w)/area+.5)*area;
      vec4 hd=texture2D(hTex,(w+128.5)/257.); float edge=1.-smoothstep(area*.34,area*.5,distance(w,c));
      float keep=step(off.w,hd.g)*edge; float isF=step(1.-flo,off.z)*step(.35,vn(w*.09));
      float hh=gH*(.5+off.z*.7)*(.55+vn(w*.13)*.9)*keep*(1.+isF*.25); float yaw=off.w*50.;
      float wd=(isF>.5?.012+.075*smoothstep(.78,.86,position.y):.017+.010*area/74.)*keep; vec2 sd=vec2(cos(yaw),sin(yaw));
      float gust=vn(w*.07-uTime*vec2(.75,.4)*uWind); float t=position.y*position.y;
      vec2 bend=vec2(.8,.45)*(gust*1.05*uWind+sin(uTime*2.6+w.x*.9+w.y)*.09)+sd.yx*(off.z-.5)*.7;
      vec2 away=w-c; float pd=length(away); bend+=away/max(pd,.05)*smoothstep(1.15,.15,pd)*1.7*step(abs(uPlayer.y-hd.r),1.2);
      vec3 transformed=vec3(w.x+sd.x*position.x*wd+bend.x*t*hh, hd.r+hh*position.y*(1.-dot(bend,bend)*.16*t)-.03, w.y+sd.y*position.x*wd+bend.y*t*hh);
      vG=mix(gA*.42,mix(gA,gB,.25+off.z*.5+gust*.35),position.y); vG*=.8+vn(w*.05)*.4;
      if(isF>.5&&position.y>.74) vG=off.x>.55?vec3(.78,.07,.05):off.x>.25?vec3(.95,.9,.78):vec3(.88,.62,.12);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <color_fragment>', 'diffuseColor.rgb=vG;').replace('#include <normal_fragment_maps>', 'normal=normalize(vNormal);');
  };
  const m = new T.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; group.add(m);
}

/* 물 */
function buildWater(def, group) {
  if (!def.water) return;
  const { w, h, x, z, y } = def.water, g = new T.PlaneGeometry(w, h, 80, 80).rotateX(-Math.PI / 2).translate(x, y, z);
  const depth = new Float32Array(g.attributes.position.count); for (let i = 0; i < depth.length; i++) depth[i] = y - ground(g.attributes.position.getX(i), g.attributes.position.getZ(i)); g.setAttribute('dep', new T.BufferAttribute(depth, 1));
  const flow = def.water.flow, mat = new T.MeshStandardMaterial({ color: 0x1f5560, roughness: .06, metalness: .1, transparent: true, envMapIntensity: 3 });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, { flow: { value: new T.Vector2(...flow) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float dep; varying float vD; varying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvD=dep; vW=transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vD; varying vec3 vW; uniform vec2 flow; uniform float uTime;' + NOISE)
      .replace('#include <color_fragment>', `vec3 wp=vec3(vW.xz-flow*uTime,uTime*.35); float f1=n3(wp*vec3(2.2,2.2,1.)); float foam=smoothstep(.34,.02,vD-f1*.2)+smoothstep(.86,.95,n3(wp*vec3(1.1,1.1,1.)))*.22*exp(-vFogDepth*.05);
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.-clamp(vD,0.,1.)*.45),vec3(.86,.9,.88),clamp(foam,0.,1.)*.75); diffuseColor.a=clamp(vD*1.6+foam*.5,0.,.93);`)
      .replace('#include <normal_fragment_maps>', `{ float e=.08; vec3 q=wp*vec3(3.,3.,1.5); float b=n3(q)+n3(q*2.7)*.5; vec2 gr=vec2(n3(q+vec3(e,0,0))+n3((q+vec3(e,0,0))*2.7)*.5-b,n3(q+vec3(0,e,0))+n3((q+vec3(0,e,0))*2.7)*.5-b)/e; normal=normalize(normal-(viewMatrix*vec4(gr.x,0.,gr.y,0.)).xyz*.13*exp(-vFogDepth*.035)); }`);
  };
  const m = new T.Mesh(g, mat); m.receiveShadow = true; group.add(m);
}

/* 인스턴스 소품 */
const dm = new T.Object3D();
function scatter(group, geo, mat, list, shadow = true) {
  if (!list.length) return; const m = new T.InstancedMesh(geo, mat, list.length), c = new T.Color();
  list.forEach((o, i) => { dm.position.set(o.x, ground(o.x, o.z) + (o.dy || 0), o.z); dm.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); dm.scale.set(o.s * (o.sx || 1), o.s * (o.sy || 1), o.s * (o.sx || 1)); dm.updateMatrix(); m.setMatrixAt(i, dm.matrix); m.setColorAt(i, c.setScalar(o.tint ?? 1)); });
  m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); return m;
}
function rockGeo(seed) {
  const g = new T.IcosahedronGeometry(1, 3), p = g.attributes.position, v = V();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = .62 + fbm(v.x * 1.6 + seed, v.y * 1.6 + v.z * 1.3 + seed * 3, 3) * .85; v.multiplyScalar(k); v.y = Math.max(v.y * .8, -.35); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
function treeGeo(seed, o) { // 줄기와 잎 뭉치. 법선을 구형으로 잡아 잎이 부드럽게 빛을 받는다
  const r = seeded(seed), trunk = [], blobs = [], up = V(0, 1, 0);
  const limb = (a, b, ra, rb) => { const d = b.clone().sub(a), g = new T.CylinderGeometry(rb, ra, d.length(), 7, 3); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = 1 + (r() - .5) * .22; p.setX(i, p.getX(i) * n); p.setZ(i, p.getZ(i) * n); } g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, d.normalize())); const m = a.clone().add(b).multiplyScalar(.5); g.translate(m.x, m.y, m.z); trunk.push(part(g, 0x6b5844)); };
  const base = V(0, -.4, 0), mid = V((r() - .5) * .8, o.trunk, (r() - .5) * .8); limb(base, mid, .34 * o.fat, .2 * o.fat);
  for (let i = 0; i < o.n; i++) { const a = i / o.n * 6.28 + r(), e = V(Math.cos(a) * o.w * (.55 + r() * .5), o.trunk + o.h * (.35 + r() * .65), Math.sin(a) * o.w * (.55 + r() * .5)); limb(mid, e, .15 * o.fat, .05); blobs.push([e, o.blob * (.75 + r() * .5)]); }
  blobs.push([V(mid.x, o.trunk + o.h * 1.05, mid.z), o.blob * 1.2]);
  const pos = [], nor = [], col = [], cA = new T.Color(o.a), cB = new T.Color(o.b), c = new T.Color(), ctr = V(0, o.trunk + o.h * .4, 0);
  for (const [e, s] of blobs) for (let i = 0; i < o.leaves; i++) {
    const d = V(r() - .5, r() - .5, r() - .5).normalize(), q = d.clone().multiplyScalar(s * (.55 + r() * .5)); q.y *= .68; q.add(e);
    const t = V(r() - .5, r() - .5, r() - .5).normalize(), b = t.clone().cross(d).normalize(), l = o.leaf * (.7 + r() * .7); t.multiplyScalar(l); b.multiplyScalar(l * .42);
    const n = q.clone().sub(ctr).normalize().lerp(d, .5).normalize(); c.lerpColors(cA, cB, clamp(.5 + d.y * .4 + (r() - .5) * .5));
    const A = q.clone().sub(t), B = q.clone().add(b), C = q.clone().add(t), E = q.clone().sub(b);
    for (const k of [A, B, C, A, C, E]) { pos.push(k.x, k.y, k.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); }
  }
  const L = new T.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) L.setAttribute(k, new T.Float32BufferAttribute(a, 3));
  return { trunk: mesh(trunk).geometry, leaves: L };
}
function plant(group, geo, list) { scatter(group, geo.trunk, MAT.cloth, list); scatter(group, geo.leaves, MAT.leaf, list); for (const t of list) if (!t.free) G.obstacles.push({ x: t.x, z: t.z, r: .55 * t.s }); }
const TREES = {
  olive: { trunk: 1.7, h: 2, w: 1.9, blob: 1.25, n: 6, fat: 1.15, leaves: 210, leaf: .2, a: 0x3f4d2c, b: 0x93a066 },
  oak: { trunk: 2.4, h: 3, w: 2.7, blob: 1.75, n: 7, fat: 1.4, leaves: 260, leaf: .25, a: 0x33451c, b: 0x82983c },
  cypress: { trunk: 1, h: 4.4, w: .35, blob: 1.05, n: 6, fat: .7, leaves: 230, leaf: .2, a: 0x1d3320, b: 0x49663a },
};
function spots(r, n, test, make) { const a = []; for (let i = 0; i < n * 14 && a.length < n; i++) { const x = (r() - .5) * 236, z = (r() - .5) * 236; if (test(x, z)) a.push({ x, z, ry: r() * 6.28, ...make(r) }); } return a; }
function rocks(group, r, n, test, sMin, sMax, solid = true) {
  const g = [rockGeo(3.1), rockGeo(8.7)], L = spots(r, n, test, r => ({ s: sMin + r() * r() * (sMax - sMin), sy: .7 + r() * .6, tint: .75 + r() * .4 }));
  g.forEach((e, k) => scatter(group, e, MAT.rock, L.filter((_, i) => i % 2 === k)));
  if (solid) for (const o of L) if (o.s > .6) G.obstacles.push({ x: o.x, z: o.z, r: o.s * .8 });
}

export function addFire(group, x, z, lit = false) {
  const g = new T.Group(); g.position.copy(onGround(x, z)); const ps = [];
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; ps.push(part(new T.DodecahedronGeometry(.24, 0), i % 2 ? 0x7d7264 : 0x655b50, [Math.cos(a) * .72, .1, Math.sin(a) * .72], [a, a * 2, 0])); }
  for (let i = 0; i < 5; i++) ps.push(part(new T.CylinderGeometry(.07, .09, 1.05, 6), 0x46301d, [Math.cos(i * 1.26) * .2, .32, Math.sin(i * 1.26) * .2], [Math.cos(i * 1.26 + 1.5) * .7, 0, Math.sin(i * 1.26 + 1.5) * .7]));
  g.add(mesh(ps)); const light = new T.PointLight(0xffa256, 0, 26, 1.7); light.position.y = 1.3; g.add(light); group.add(g);
  const f = { g, light, lit, pos: g.position, acc: 0 }; G.obstacles.push({ x, z, r: .9 });
  G.updaters.push(dt => {
    light.intensity = lerp(light.intensity, f.lit ? 34 + Math.sin(G.time * 13) * 4 + Math.sin(G.time * 29) * 3 : 0, .15); if (!f.lit) return;
    f.acc += dt * 34; while (f.acc > 1) { f.acc--; const p = f.pos.clone(); p.y += .3; puff(p, 1, { color: Math.random() < .5 ? 0xff7a1c : 0xffb347, size: .55, life: .75, speed: .3, up: 2.6, add: 1, alpha: .5, spread: .22, grow: .2 }); if (Math.random() < .12) puff(p, 1, { color: 0xffa040, size: .07, life: 1.8, speed: .9, up: 3.4, add: 1, alpha: 1 }); }
  });
  return f;
}
function tent(x, z, ry, c) { const g = new T.Group(); g.add(mesh([part(new T.ConeGeometry(2.6, 2.7, 4, 1, true), c, [0, 1.35, 0], [0, .78, 0], [1.25, 1, .9]), part(new T.CylinderGeometry(.05, .05, 3.3, 5), 0x59422b, [0, 1.6, 0])], MAT.clothD)); g.position.copy(onGround(x, z)); g.rotation.y = ry; return g; }

/* 양쪽 진영의 군대: 인스턴싱으로 한 번에 그리고 셰이더로 흔든다 */
function army(group, r, zMin, zMax, face, cloth, metal, banner) {
  const h = humanoid('soldier', { cloth, metal }); h.root.updateMatrixWorld(true); const gs = [];
  h.root.traverse(o => { if (o.isMesh) gs.push(o.geometry.clone().applyMatrix4(o.matrixWorld)); });
  const geo = T.mergeGeometries(gs), list = [];
  const rows = quality.name === 'low' ? 3 : 5; for (let row = 0; row < rows; row++) for (let i = 0; i < 44; i++) { const x = (i - 21.5) * 2.05 + (r() - .5) * .8, z = lerp(zMin, zMax, row / 4) + (r() - .5) * .9; list.push({ x, z, s: .95 + r() * .13, ry: face + (r() - .5) * .3, tint: .7 + r() * .5 }); }
  scatter(group, geo, MAT.crowd, list, zMin > 0); // 블레셋 진영은 그림자 범위 밖이다
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 13, z = (zMin + zMax) / 2, p = mesh([part(new T.CylinderGeometry(.05, .06, 6, 6), 0x5b452c, [0, 3, 0])]); p.position.copy(onGround(x, z));
    const f = new T.Mesh(new T.PlaneGeometry(1.7, 2.2, 8, 8).translate(.88, 0, 0), MAT.flag(banner)); f.position.y = 4.7; f.castShadow = true; p.add(f); group.add(p);
  }
  for (let i = 0; i < 9; i++) group.add(tent((i - 4) * 12 + r() * 4, zMax + (zMax > 0 ? 9 : -9) + r() * 6, r() * 3, i % 2 ? 0x9a7f58 : 0x7c5e44));
}

const c1 = new T.Color(), C = h => new T.Color(h);
const streamX = z => -38 + Math.sin(z * .06) * 6, pathX = z => Math.sin(z * .045) * 15, streamZ = x => 42 + Math.sin(x * .07) * 3.5;
export { pathX, streamZ };
const canyonW = z => 7.5 + 8 * (Math.exp(-(((z - 42) / 13) ** 2)) + Math.exp(-(((z + 4) / 13) ** 2)) + Math.exp(-(((z + 40) / 11) ** 2))) + 13 * Math.exp(-(((z + 80) / 14) ** 2));

export const LEVELS = {
  1: {
    sky: 'morning', start: [3, 34, Math.PI], ridge: 30, grassA: 0x55702a, grassB: 0xb9c05a, grassH: .52, flowers: .035, wind: 1,
    height(x, z) {
      const r = Math.hypot(x, z), d = Math.abs(x - streamX(z)); let h = (fbm(x * .018 + 5, z * .018 + 5) - .42) * 17;
      h = lerp(h, .3, smooth(34, 12, r)); h = lerp(h, .2, smooth(24, 9, d)); h = lerp(h, -1.7, smooth(6.5, 2, d));
      h = lerp(h, 0, smooth(12, 5, Math.abs(x)) * smooth(-40, -75, z)); const rim = smooth(86, 128, r) * (1 - smooth(16, 7, Math.abs(x)) * smooth(-50, -80, z));
      return h + rim * (17 + fbm(x * .05, z * .05) * 26);
    },
    grass: (x, z) => smooth(9, 13, Math.hypot(x, z)) * smooth(3.5, 8, Math.abs(x - streamX(z))) * (.35 + fbm(x * .06, z * .06) * 1.2) * (1 - .8 * smooth(3.4, 1.2, Math.abs(x - Math.sin(z * .08) * 3)) * smooth(8, 0, z)),
    color(c, x, z, h, d) { c.copy(C(0x9a7c50)).lerp(c1.set(0x6d7a34), d); if (Math.abs(x - streamX(z)) < 5) c.lerp(c1.set(0x8f8268), .7); },
    water: { x: -38, z: 0, w: 30, h: 250, y: -.55, flow: [0, 1.1] },
    clamp(p) { const r = Math.hypot(p.x, p.z); if (r > 86) { p.x *= 86 / r; p.z *= 86 / r; } const lim = streamX(p.z) + 4.4; if (p.x < lim) p.x = lim; },
    build(g, r) {
      const far = (x, z) => Math.hypot(x, z) > 17 && Math.abs(x - streamX(z)) > 7 && Math.hypot(x, z) < 124 && !(Math.abs(x) < 9 && (z < -20 || (z > 5 && z < 45)));
      plant(g, treeGeo(11, TREES.olive), spots(r, 34, far, r => ({ s: .85 + r() * .6 }))); plant(g, treeGeo(23, TREES.oak), spots(r, 18, far, r => ({ s: .85 + r() * .6 })));
      plant(g, treeGeo(31, TREES.cypress), spots(r, 18, (x, z) => far(x, z) && x > 8, r => ({ s: .9 + r() * .6 })));
      rocks(g, r, 80, far, .25, 2.3); rocks(g, r, 60, (x, z) => { const d = Math.abs(x - streamX(z)); return d > 2.6 && d < 6; }, .2, .9, false);
      // 돌담 양 우리. 남쪽(+z)이 입구다
      const wall = []; for (let i = 0; i < 120; i++) { const a = i / 120 * 6.283; if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < .3) continue; for (let y = 0; y < 3; y++) wall.push({ x: Math.cos(a) * (8 + (r() - .5) * .25), z: Math.sin(a) * (8 + (r() - .5) * .25), dy: .18 + y * .34, s: .37 + r() * .1, sy: .75, ry: r() * 6, tint: .85 + r() * .4 }); if (i % 4 === 0) G.obstacles.push({ x: Math.cos(a) * 8, z: Math.sin(a) * 8, r: 1 }); }
      scatter(g, rockGeo(5), MAT.rock, wall); g.add(tent(13, -4, .4, 0x8a6a48)); G.obstacles.push({ x: 13, z: -4, r: 2.4 });
    },
  },
  2: {
    sky: 'night', start: [pathX(94), 94, Math.PI], ridge: 60, grassA: 0x3c4a3a, grassB: 0x76806a, grassH: .42, wind: .6,
    height(x, z) {
      const w = canyonW(z), d = Math.abs(x - pathX(z)) + (fbm(x * .09, z * .09) - .45) * 5; let wall = smooth(w, w + 7, d); wall = Math.max(wall, smooth(101, 107, z), smooth(-95, -102, z) * smooth(2.5, 7, Math.abs(x - pathX(z))));
      return (fbm(x * .08, z * .08) - .45) * 1.8 * (1 - wall) + wall * (15 + fbm(x * .04 + 3, z * .04) * 24 + d * .06);
    },
    grass: (x, z) => clamp((fbm(x * .12, z * .12) - .46) * 3) * smooth(1.5, 4, Math.abs(x - pathX(z))), color(c, x, z, h, d) { c.copy(C(0x7a6853)).lerp(c1.set(0x56573f), d); },
    clamp(p) { const m = canyonW(p.z) - 1.6, c = pathX(p.z); p.x = clamp(p.x, c - m, c + m); p.z = clamp(p.z, -93, 97); if (G.gate != null) p.z = Math.max(p.z, G.gate); },
    build(g, r) {
      const inside = (x, z) => { const d = Math.abs(x - pathX(z)), w = canyonW(z); return d > w - 4.5 && d < w + 1 && z < 96 && z > -90 && Math.abs(ground(x + 1, z) - ground(x - 1, z)) < 1 && ground(x, z) < 2; };
      rocks(g, r, 120, inside, .4, 2.4); rocks(g, r, 120, (x, z) => Math.abs(x - pathX(z)) < canyonW(z) - 1 && Math.abs(z) < 96, .08, .4, false);
      const dead = treeGeo(41, { ...TREES.olive, leaves: 0 }); plant(g, dead, spots(r, 16, (x, z) => { const d = Math.abs(x - pathX(z)), w = canyonW(z); return d > w - 2.4 && d < w && Math.abs(z) < 90; }, r => ({ s: .8 + r() * .6 })));
      G.fill = new T.PointLight(0x86aef0, 90, 24, 1.5); G.fill.position.copy(onGround(pathX(-44), -44, 7)); g.add(G.fill); // 맹수를 비추는 달빛
      G.fires = [86, 52, 8, -28, -60].map((z, i) => addFire(g, pathX(z) + (i ? 3.4 : -2.5), z, i === 0));
    },
  },
  3: {
    sky: 'elah', start: [0, 61, Math.PI], ridge: 34, grassA: 0x877838, grassB: 0xdcc478, grassH: .5, flowers: .012, wind: 1.35,
    height(x, z) {
      const d = Math.abs(z - streamZ(x)); let h = (fbm(x * .03 + 8, z * .03) - .45) * 4; h = lerp(h, 0, smooth(34, 22, Math.hypot(x, z + 4))); h = lerp(h, .1, smooth(14, 6, d)); h = lerp(h, -1.1, smooth(4.6, 1.6, d));
      const s = Math.max(smooth(63, 110, z), smooth(-46, -100, z)); return h + s * (19 + fbm(x * .04, z * .04) * 8) + smooth(62, 120, Math.abs(x)) * (14 + fbm(x * .05, z * .05) * 26);
    },
    grass: (x, z) => (.25 + fbm(x * .07, z * .07) * .95) * smooth(2.6, 6, Math.abs(z - streamZ(x))) * lerp(.12, 1, smooth(16, 28, Math.hypot(x, z + 4))), color(c, x, z, h, d) { c.copy(C(0xa98c5c)).lerp(c1.set(0x8f8142), d); if (Math.abs(z - streamZ(x)) < 4) c.lerp(c1.set(0x8b8172), .8); },
    water: { x: 0, z: 42, w: 250, h: 22, y: -.42, flow: [.9, 0] },
    clamp(p) { p.x = clamp(p.x, -34, 34); p.z = clamp(p.z, -32, 63); if (G.arena) { const dx = p.x, dz = p.z + 4, r = Math.hypot(dx, dz); if (r > 27) { p.x = dx * 27 / r; p.z = dz * 27 / r - 4; } } },
    build(g, r) {
      const out = (x, z) => Math.hypot(x, z + 4) > 31 && Math.abs(z - streamZ(x)) > 5 && !(Math.abs(x) < 48 && Math.abs(z) > 58) && !(Math.abs(x) < 6 && z > 0);
      plant(g, treeGeo(23, TREES.oak), spots(r, 30, out, r => ({ s: .9 + r() * .7 }))); plant(g, treeGeo(11, TREES.olive), spots(r, 18, out, r => ({ s: .8 + r() * .5 })));
      rocks(g, r, 70, out, .3, 2); rocks(g, r, 90, (x, z) => { const d = Math.abs(z - streamZ(x)); return d > 1.6 && d < 4.4 && Math.abs(x) > 1.5; }, .15, .5, false);
      army(g, r, 70, 80, Math.PI, 0x8f7b5c, 0x8c7048, 0x2c4a7c); army(g, r, -52, -63, 0, 0x6e2f26, 0xa8742c, 0x7a1d16);
    },
  },
};

export function loadLevel(n) {
  if (G.level) { scene.remove(G.level); G.level.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
  const def = LEVELS[n], group = new T.Group(); Object.assign(G, { level: group, def, enemies: [], sheep: [], stones: [], updaters: [], obstacles: [], fires: [], gate: null, arena: false, marker: null, prompt: null, boss: null });
  U.uWind.value = def.wind; setSky(def.sky); buildTerrain(def, group); buildWater(def, group); def.build(group, seeded(n * 991)); buildGrass(def, group); scene.add(group);
  let acc = 0; G.updaters.push(dt => { // 공기 중에 떠다니는 꽃가루, 밤에는 반딧불
    acc += dt * 9; while (acc > 1) { acc--; const p = V(U.uPlayer.value.x + rand(-16, 16), 0, U.uPlayer.value.z + rand(-16, 16)); p.y = ground(p.x, p.z) + rand(.3, 4); puff(p, 1, n === 2 ? { color: 0x9fd0ff, size: .06, life: 4, speed: .4, up: .3, add: 1, alpha: .7 } : { color: 0xffe9b8, size: .055, life: 4, speed: .7, up: .25, add: 1, alpha: .5 }); }
  });
}
export function collide(p, r = .4) {
  for (const o of G.obstacles) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + r; if (d < m && d > .001) { p.x = o.x + dx / d * m; p.z = o.z + dz / d * m; } }
  G.def.clamp(p);
}

// 여행자와 탈것, 장소에 나오는 사람들
import { T, V, mat, clamp, lerp, damp, smooth } from './land.js';
import { A, M_ } from './assets.js';
import { Rig, loadClips } from './rig.js';
import { Kit, grp } from './kit.js';

/* 장소에 나오는 사람들(p0~p3) */
const flat = (c, r, o) => mat(new T.MeshStandardMaterial({ color: c, roughness: r, ...o }));
const skinFx = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '{ float rim=pow(1.-max(dot(normalize(vViewPosition),normal),0.),3.); outgoingLight+=diffuseColor.rgb*vec3(1.,.35,.22)*rim*.12; }\n#include <opaque_fragment>'); };
const LOOK = { skin: [.55, 1], eyes: [.12, 1], brow: [.9, .8], hair: [.55, .75], shoe: [.7, .9], glasses: [.2, 1], cloth: [.92, 1] }, mats = {};
export class Person {
  constructor(parent, id, tint) {
    const src = A.mdl.folk; this.root = T.cloneSkinned(src.getObjectByName(id)); parent.add(this.root); const B = {};
    this.root.traverse(o => {
      if (o.isBone) B[o.name.replace(/_\d+$/, '')] = o; if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; const n = o.material.name, k = o.material.uuid + (n === 'cloth' ? tint || '' : '');
      if (!mats[k]) { const m = mats[k] = o.material.clone(), [r, c] = LOOK[n]; m.roughness = r; m.color.multiplyScalar(c); if (n === 'cloth' && tint) m.color.multiply(new T.Color(tint)); if (n === 'hair') { m.alphaTest = .32; m.transparent = false; m.side = T.DoubleSide; } if (n === 'brow') { m.alphaTest = 0; m.transparent = true; m.depthWrite = false; } mat(m, n === 'skin' ? skinFx : undefined); } o.material = mats[k];
    });
    B.base = B.hips.position.y; this.B = B; this.rig = new Rig(B, {}); this.vel = V();
  }
}
/* 여행자: 한 벌 안에 든 조각을 단계에 따라 켜고 끈다. 재질은 하나이고 색, 거칠기, 금속, 빛, 결은 정점에 들어 있다 */
export const LEVELS = 5; const PIECE = { shoe: [0, 0], hands: [0, 0], sack: [0, 1], boot: [1, 4], glove: [1, 4], belt: [1, 4], vest: [2, 4], gog: [2, 4], rig: [3, 4], pack: [4, 4] };
const kitFx = s => sh => { // s는 압축하면서 줄인 좌표를 미터로 되돌리는 배율
  sh.uniforms.uGrain = { value: M_('grain') }; sh.uniforms.uS = { value: s };
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _mr; uniform float uS; varying vec4 vMr; varying vec3 vRest,vRestN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMr=_mr; vRest=position*uS; vRestN=abs(normal);');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    varying vec4 vMr; varying vec3 vRest,vRestN; uniform sampler2D uGrain;
    vec2 face(vec3 p){ return vRestN.x>vRestN.y&&vRestN.x>vRestN.z?p.zy:vRestN.y>vRestN.z?p.xz:p.xy; }
    float grainAt(vec2 p){ return vMr.w<.25?0.:vMr.w<.75?texture2D(uGrain,p*15.).r*.0005:texture2D(uGrain,p*13.).g*.0007; }`)
    .replace('#include <color_fragment>', '#include <color_fragment>\n{ float w=texture2D(uGrain,face(vRest)*2.3).b,g=vMr.w<.25?.5:vMr.w<.75?texture2D(uGrain,face(vRest)*15.).r:texture2D(uGrain,face(vRest)*13.).g; diffuseColor.rgb*=mix(.8,1.18,w)*mix(vMr.w>.75?.94:.82,vMr.w>.75?1.03:1.1,g); }')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vMr.x*mix(.85,1.15,texture2D(uGrain,face(vRest)*2.3).b),.05,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMr.y;')
    .replace('#include <normal_fragment_maps>', `{ vec2 u=face(vRest); vec3 X=dFdx(-vViewPosition),Y=dFdy(-vViewPosition); float h=grainAt(u),hx=grainAt(u+dFdx(u))-h,hy=grainAt(u+dFdy(u))-h; vec3 R1=cross(Y,normal),R2=cross(normal,X); float D=dot(X,R1); normal=normalize(abs(D)*normal-sign(D)*(hx*R1+hy*R2)); }`)
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vMr.z*1.7;');
};
class Hero {
  constructor(parent) {
    this.root = T.cloneSkinned(A.mdl.hero.getObjectByName('hero')); parent.add(this.root); const B = {}, P = this.parts = {};
    this.root.traverse(o => { if (o.isBone) B[o.name.replace(/_\d+$/, '')] = o; });
    for (const o of [...this.root.children]) { if (o.isBone) continue; const n = o.name.replace(/_\d+$/, ''); P[n] = o; o.traverse(m => { if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; const k = m.material.name, q = m.material = m.material.clone();
      if (k === 'kit') { q.roughness = 1; q.vertexColors = true; if (n === 'hair') q.side = T.DoubleSide; mat(q, kitFx(V().setFromMatrixScale(m.skeleton.boneInverses[0]).x)); } else { const [r, c] = LOOK[k]; q.roughness = r; q.color.multiplyScalar(c); if (k === 'skin') q.color.multiply(new T.Color(1, .93, .86)); if (k === 'brow') { q.alphaTest = 0; q.transparent = true; q.depthWrite = false; } mat(q, k === 'skin' ? skinFx : undefined); } }); }
    B.base = B.hips.position.y; this.B = B; this.rig = new Rig(B, {}); this.wear(0);
  }
  wear(v) { this.level = v; for (const [n, [a, b]] of Object.entries(PIECE)) this.parts[n].visible = v >= a && v <= b; }
}
export const initClips = () => loadClips(A.anim);

/* 자전거와 스쿠터는 곡선 파이프와 다듬은 면으로 만든다 */
const tube = (pts, r, seg = 24) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => V(...p)), false, 'catmullrom', .3), seg, r, 10);
const straight = (a, b, r) => { const A_ = V(...a), d = V(...b).sub(A_), g = new T.CylinderGeometry(r, r, d.length(), 12).translate(0, d.length() / 2, 0); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1), d.clone().normalize())); return g.translate(...a); };
function wheel(parent, z, r, w, spokes, x = 0) {
  const g = grp(parent, x, r, z), k = new Kit(); k.add('rubber', new T.TorusGeometry(r - w, w, 12, 40).rotateY(Math.PI / 2)).add('steel', new T.TorusGeometry(r - w * 2.1, w * .42, 8, 40).rotateY(Math.PI / 2)).add('steel', new T.CylinderGeometry(w * .9, w * .9, .09, 14).rotateZ(Math.PI / 2));
  if (spokes) for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832, b = a + (i % 2 ? .5 : -.5); k.add('steel', straight([(i % 4 < 2 ? .035 : -.035), Math.cos(b) * .03, Math.sin(b) * .03], [0, Math.cos(a) * (r - w * 2), Math.sin(a) * (r - w * 2)], .0022)); }
  else { k.add('steel', new T.CylinderGeometry(r * .55, r * .55, w * 1.1, 28).rotateZ(Math.PI / 2)); k.add('black', new T.CylinderGeometry(r * .22, r * .22, w * 1.3, 20).rotateZ(Math.PI / 2)); } k.mesh(g); return g;
}
function bicycle(p) {
  const F = 0x2f5e7a, k = new Kit(), t = (a, b, r = .016) => k.add('gloss', straight(a, b, r), F), bb = [0, .29, -.08], st = [0, .78, -.24], hd = [0, .8, .36], h2 = [0, .66, .4], ax = [0, .335, -.52], fx = [0, .335, .57];
  t(bb, st, .017); t(st, hd, .016); t(bb, h2, .019); t([0, .84, .345], [0, .62, .41], .021); for (const x of [-.055, .055]) { t([x * .5, .29, -.1], [x, .335, -.52], .009); t([x * .4, .76, -.24], [x, .335, -.52], .008); k.add('gloss', tube([[x * .7, .62, .41], [x, .5, .46], [x, .335, .57]], .011), F); }
  k.add('steel', straight([0, .78, -.24], [0, .9, -.275], .013)).add('steel', straight([0, .84, .345], [0, .96, .315], .014)).add('steel', tube([[-.29, .98, .16], [-.27, .995, .24], [-.16, .97, .33], [0, .96, .335], [.16, .97, .33], [.27, .995, .24], [.29, .98, .16]], .011, 40)); for (const x of [-.29, .29]) k.add('black', straight([x * 1.0, .98, .17], [x * 1.02, .975, .06], .016));
  k.add('black', new T.SphereGeometry(1, 20, 12).scale(.075, .035, .13).translate(0, .925, -.29)).add('black', new T.SphereGeometry(1, 16, 10).scale(.03, .025, .1).translate(0, .925, -.16));
  for (const [z, r] of [[-.52, .36], [.57, .36]]) k.add('steel', new T.TorusGeometry(r, .014, 6, 30, 2.2).rotateY(Math.PI / 2).rotateX(z < 0 ? -.55 : -.1).scale(2.2, 1, 1).translate(0, .335, z));
  k.add('steel', tube([[-.06, .335, -.52], [-.06, .72, -.6], [-.06, .74, -.34]], .006)).add('steel', tube([[.06, .335, -.52], [.06, .72, -.6], [.06, .74, -.34]], .006)).box('oldplank', .2, .02, .34, 0, .75, -.5); k.box('oak', .32, .2, .26, 0, .86, .62).box('black', .27, .02, .21, 0, .962, .62); k.add('gloss', new T.SphereGeometry(.04, 14, 10).scale(1, 1, .7).translate(0, .74, .52), 0xfff2cc); k.mesh(p);
  const cr = grp(p, 0, .29, -.08), c = new Kit().add('steel', new T.TorusGeometry(.085, .008, 6, 30).rotateY(Math.PI / 2).translate(.045, 0, 0)); for (const s of [1, -1]) c.box('steel', .014, .17, .022, .06 * s, -.085 * s, 0).box('black', .1, .02, .07, .11 * s, -.17 * s, 0); c.mesh(cr);
  return { wheels: [wheel(p, .57, .335, .02, 1), wheel(p, -.52, .335, .02, 1)], r: .335, crank: cr };
}
function scooter(p) {
  const C = 0xb8452f, I = 0xf0e6d2, k = new Kit(), S = (geo, c = C) => k.add('gloss', geo, c);
  const shell = (pts, w, y = 1) => { const s = new T.CatmullRomCurve3(pts.map(q => V(0, q[1], q[0])), false, 'catmullrom', .4), n = 26, m = 12, v = [], ix = []; for (let i = 0; i <= n; i++) { const c = s.getPoint(i / n), W = w(i / n); for (let j = 0; j <= m; j++) { const a = (j / m - .5) * Math.PI; v.push(Math.sin(a) * W[0], c.y - (1 - Math.cos(a)) * W[1] * y, c.z - (1 - Math.cos(a)) * (W[2] || 0)); if (i < n && j < m) { const q = i * (m + 1) + j; ix.push(q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1); } } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  const two = g => { const a = g.clone(), ix = [...a.index.array]; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; a.setIndex(ix); a.computeVertexNormals(); return a; };
  for (const g of [shell([[-1.02, .5], [-.98, .74], [-.7, .83], [-.35, .8], [-.14, .66], [-.12, .4]], t => [lerp(.13, .2, Math.sin(t * 3.14)), (.34 * Math.sin(Math.min(1, t * 2.4) * 1.57) + .06) * (1 - .72 * smooth(.62, 1, t))]), shell([[.5, 1.0], [.56, .8], [.52, .55], [.42, .36]], t => [lerp(.16, .23, Math.sin(t * 3.14)), .02, .16]), shell([[1.0, .42], [.88, .56], [.7, .59], [.52, .5]], t => [.085, .13])]) { S(g); S(two(g)); }
  k.box('gloss', .34, .05, .62, 0, .3, .16, 0, 0, 0, C).box('black', .3, .012, .56, 0, .33, .16); S(tube([[0, .32, .46], [0, .7, .52], [0, 1.02, .44]], .075), C); S(new T.SphereGeometry(1, 24, 16).scale(.17, .09, .12).translate(0, 1.06, .44)); S(new T.SphereGeometry(.075, 20, 14).scale(1, 1, .6).translate(0, 1.07, .53), 0xfff4d6); k.add('steel', new T.TorusGeometry(.078, .009, 8, 26).translate(0, 1.07, .55));
  k.add('steel', tube([[-.34, 1.08, .3], [-.2, 1.1, .4], [0, 1.09, .42], [.2, 1.1, .4], [.34, 1.08, .3]], .012, 30)); for (const x of [-1, 1]) { k.add('black', straight([.33 * x, 1.08, .31], [.4 * x, 1.07, .24], .018)).add('steel', straight([.24 * x, 1.1, .38], [.3 * x, 1.3, .4], .005)).add('gloss', new T.SphereGeometry(.055, 16, 10).scale(1, .75, .25).translate(.31 * x, 1.33, .4), 0x30363a); }
  k.add('black', new T.SphereGeometry(1, 26, 14).scale(.15, .07, .36).translate(0, .86, -.42)); k.add('steel', straight([.17, .3, -.3], [.19, .26, -1.05], .035)).add('gloss', new T.SphereGeometry(.05, 14, 10).scale(1.3, .8, .5).translate(0, .66, -1.02), 0x9b1512); k.box('gloss', .36, .3, .32, 0, 1.0, -.98, 0, 0, 0, I); k.box('steel', .16, .1, .01, 0, .52, -1.08);
  k.mesh(p); return { wheels: [wheel(p, .74, .235, .058, 0), wheel(p, -.66, .235, .058, 0)], r: .235 };
}
const carMat = {}; export function car(parent, kind, color, color2 = 0x111214) {
  const get = (n, c) => carMat[n + c] ||= { paint: () => mat(new T.MeshPhysicalMaterial({ color: c, metalness: .55, roughness: .36, clearcoat: 1, clearcoatRoughness: .28 })), paint2: () => mat(new T.MeshPhysicalMaterial({ color: c, metalness: .4, roughness: .4, clearcoat: .8, clearcoatRoughness: .1 })), glass: () => mat(new T.MeshStandardMaterial({ color: 0x0b1114, roughness: .04, metalness: .2, transparent: true, opacity: .72, envMapIntensity: 1.5 })), dark: () => flat(0x0c0d0f, .6), chrome: () => flat(0xa4a8ac, .34, { metalness: 1 }), seat: () => flat(0x4a2f22, .6), head: () => flat(0xffffff, .3, { emissive: 0xf2f7ff, emissiveIntensity: .9 }), tail: () => flat(0x5a0505, .3, { emissive: 0xff1a12, emissiveIntensity: 1.4 }), tyre: () => flat(0x0e0e0f, .85), rim: () => flat(0x74787d, .3, { metalness: 1 }) }[n]();
  const wheels = [], g = grp(parent); for (const n of ['body', 'w0', 'w1', 'w2', 'w3']) { const src = A.mdl.cars.getObjectByName(`${kind}_${n}`), o = src.clone(); o.traverse(m => { if (!m.isMesh) return; const k = m.material.name; m.material = get(k, k === 'paint' ? color : k === 'paint2' ? color2 : 0); m.castShadow = k !== 'glass'; m.receiveShadow = true; if (k === 'glass') m.renderOrder = 2; }); g.add(o); if (n !== 'body') wheels.push(o); }
  return { g, wheels, r: kind === 'ev' ? .384 : .315 };
}

const SEAT = { // 탈것마다 앉은 자세: 골반 위치, 뼈 각도, 손과 발의 자리
  1: { hip: [1.0, -.27], tilt: .32, arms: [[-.95, 0, .12], [-.35, 0, 0]] }, 2: { hip: [.99, -.38], tilt: .02, arms: [[-.72, 0, .16], [-.62, 0, 0]] },
};
export function traveler(scene) {
  const root = new T.Group(); root.rotation.order = 'YXZ'; scene.add(root); const rides = [null, ...[1, 2, 3, 4].map(() => grp(root))], parts = [null, bicycle(rides[1]), scooter(rides[2]), car(rides[3], 'jack', 0xd9a02e), car(rides[4], 'ev', 0xe9edf0, 0x15181c)];
  const man = new Hero(scene); let cur = 0, ped = 0, ly = 0, on = true; const show = () => man.root.visible = on && cur < 3; const vel = V(), tgt = V(), pole = V(0, .2, 1);
  return {
    root, man, get ride() { return cur; }, set(r) { cur = r; rides.forEach((g, i) => { if (g) g.visible = i === r; }); show(); man.rig.reset(); },
    dress(i) { if (man.level !== i) man.wear(i); }, vis(v) { on = root.visible = v; show(); },
    get stepped() { return cur === 0 && man.rig.steps; },
    animate(speed, dt, air, pos, yaw, vy) {
      const P = parts[cur]; if (P) { P.wheels.forEach(w => { w.rotation.x += speed * dt / P.r; }); }
      const turn = Math.atan2(Math.sin(yaw - ly), Math.cos(yaw - ly)) / Math.max(dt, .001); ly = yaw; if (cur === 1 || cur === 2) root.rotation.z = damp(root.rotation.z, clamp(-turn * speed * .022, -.32, .32), 6, dt); else root.rotation.z = 0;
      if (cur > 2) return; man.root.position.copy(pos); man.root.rotation.set(0, yaw, 0); vel.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed);
      if (!cur) { const lift = air ? { legL: [-.75, 0, .05, .8], shinL: [1.0, 0, 0, .8], legR: [.1, 0, -.05, .8], shinR: [.7, 0, 0, .8], armL: [-.5, 0, .55, .7], armR: [-.4, 0, -.55, .7] } : undefined; man.rig.update(dt, { pos, yaw, vel, air, ov: lift, k: 14 }); return; }
      const s = SEAT[cur], [a, f] = s.arms; if (P.crank) { ped += speed * dt / .335 * .45; P.crank.rotation.x = ped; }
      man.root.rotation.copy(root.rotation); man.root.rotation.order = 'YXZ'; const L = man.rig; const ov = { hips: [s.tilt, 0, 0], torso: [s.tilt * .4, 0, 0], head: [-s.tilt * 1.3, 0, 0], armL: a, foreL: f, handL: [-.1, 0, 0], armR: [a[0], -a[1], -a[2]], foreR: f, handR: [-.1, 0, 0], legL: [-1.2, 0, .06], shinL: [1.3, 0, 0], footL: [0, 0, 0], legR: [-1.2, 0, -.06], shinR: [1.3, 0, 0], footR: [0, 0, 0] };
      L.update(dt, { pos, yaw, vel: tgt.set(0, 0, 0), air: true, hipAt: s.hip, ov, k: 30, lean: 0 });
      // 발은 페달이나 발판에, 손은 손잡이에 붙인다
      for (const [i, x, ph] of [[9, 1, 0], [12, -1, Math.PI]]) { L.W[i + 2].setFromAxisAngle(V(1), cur === 1 ? Math.sin(ped + ph) * .25 : 0); cur === 1 ? tgt.set(.105 * x, .37 - Math.cos(ped + ph) * .17, -.1 - Math.sin(ped + ph) * .17) : tgt.set(.11 * x, .4, .16); L.ik(i, tgt.clone(), V(.12 * x, .3, 1)); }
      for (const [i, x] of [[3, 1], [6, -1]]) L.ik(i, cur === 1 ? V(.29 * x, 1.06, .05) : V(.36 * x, 1.13, .13), V(.7 * x, -.8, -.4)); for (const [n, i] of Object.entries({ legL: 9, shinL: 10, footL: 11, legR: 12, shinR: 13, footR: 14, armL: 3, foreL: 4, handL: 5, armR: 6, foreR: 7, handR: 8 })) L.B[n].quaternion.copy(L.cur[i]);
    },
  };
}

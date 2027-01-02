// 공사장의 3D 사람들. 몸은 mdl/*.json(tools/folk에서 만든다), 움직임은 모션캡처(mdl/move.json)다
// 그림 속 인물처럼 보이도록 옷 주름과 얼굴 주름, 머리 타래에 먹선과 칼자국을 셰이더로 새긴다. +z가 앞, 왼팔이 +x
import * as T from '../../david/vendor/three.min.js';
import { INK } from './ink.js';
// prop 손에 든 것, hand 든 손, bend 굽은 허리, child 모델의 키(어른 1)
export const LOOK = {
  noah: { prop: 'adze' }, wife: { prop: 'cord', hand: 'L' }, methu: { prop: 'staff', bend: .2 }, lamech: { prop: 'hoe', bend: .07 }, geret: { prop: 'saw' },
  nahal: { prop: 'mallet' }, japheth: { hips: 1 }, shem: { prop: 'cord', hand: 'L' }, ham: { prop: 'mallet' },
};
const NAMES = ['hips', 'torso', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'], PAR = [-1, 0, 1, 1, 3, 4, 1, 6, 7, 0, 9, 10, 0, 12, 13], N = 15, ID = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const V3 = T.Vector3, Q = T.Quaternion, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = x => x * x * (3 - 2 * x);
const q1 = new Q(), q2 = new Q(), e1 = new T.Euler(), v1 = new V3(), v2 = new V3(), m1 = new T.Matrix4();

/* 파일 */
const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
const jobs = {}, get = n => jobs[n] ||= fetch(new URL(`../mdl/${n}.json`, import.meta.url)).then(r => { if (!r.ok) throw new Error(n + ' ' + r.status); return r.json(); }).catch(e => { delete jobs[n]; throw e; });
let CLIP; const clips = () => get('move').then(j => CLIP ||= Object.fromEntries(Object.entries(j.clips).map(([k, c]) => { const d = new Int16Array(bytes(c.q).buffer), q = new Float32Array(d.length); for (let i = 0; i < d.length; i++) q[i] = d[i] / 32767; return [k, { ...c, q }]; })));

/* 재질 */
const PX = { value: .001 }; export const lineScale = (fov, h) => { PX.value = 2 * Math.tan(fov * Math.PI / 360) / h; }; // 거리 1에서 1픽셀의 크기
const HEAD = 'attribute vec4 aK;attribute vec2 aS;', VARY = 'varying vec4 vK;varying vec3 vP,vR,vC;varying vec2 vS;';
const GRAIN = `float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float cut(float s,float d){float w=fwidth(s)*.9+.02;return smoothstep(-w,w,d-s);}`;
// 칼자국: 어두울수록 굵어지는 선. 화면에서 선 간격이 늘 비슷하도록 촘촘함을 거리에 맞춘다
const CARVE = `float k=floor(vK.w+.5), L=dot(outgoingLight,vec3(.333))/max(.001,dot(diffuseColor.rgb,vec3(.333)));
float px=max(length(fwidth(vP)),1e-5), lf=clamp(log2(.2/px),2.6,6.4), l0=floor(lf), lt=smoothstep(.25,.75,lf-l0), f0=exp2(l0), f1=f0*2.;
vec3 ink=vec3(.122,.094,.075), base=diffuseColor.rgb, oc; float cv=vK.x, shade=1.-smoothstep(.40,.44,L), deep=1.-smoothstep(.40,1.05,L), D, S, near=smoothstep(.022,.006,px);
if(k<.5){ // 살
  vec3 a=vec3(vP.x*.16,1.,vP.z*.16); S=mix(n3(vP*a*f0*1.15),n3(vP*a*f1*1.15),lt); D=smoothstep(.16,.62,cv)*.85+deep*.33-.02; oc=mix(base,base*vec3(.80,.70,.66),shade);
}else if(k<1.5){ // 머리카락
  float w=n3(vec3(vS.x*3.,vS.y*2.,vP.y*30.))*.5, t=abs(fract(vS.y*1.5+w)-.5)*2.; S=mix(t,n3(vP*f0),.18); float dark=1.-smoothstep(.25,.8,dot(base,vec3(.333))); D=mix(.20,.50,dark)+shade*.22-(1.-smoothstep(0.,.3,vS.x))*-.12; oc=mix(base,base*.72,shade);
}else if(k<2.5){ // 옷
  vec3 a=vec3(1.,.11,1.); float s0=n3(vP*a*f0),s1=n3(vP*a*f1); S=mix(s0,s1,lt); D=smoothstep(.10,.55,cv)*.72+deep*.36-.03; oc=mix(base,base*vec3(.74,.72,.74),shade);
  vec3 g=vP*vec3(1.,.55,1.); float c=mix(n3(g*f0*.9+7.),n3(g*f1*.9+7.),lt); oc=mix(oc,mix(vec3(.97,.92,.80),oc,.35),cut(c,.215)*(1.-shade*.6)*.8);
}else if(k<4.5){ oc=base; S=1.; D=0.; }
else{ S=mix(n3(vP*vec3(.3,1.,.3)*f0),n3(vP*vec3(.3,1.,.3)*f1),lt); D=.22+shade*.25; oc=mix(base*1.15,base*.72,shade); }
oc=mix(oc,ink,cut(S,D)*.94);`;
let MAT, LINE;
function mats() {
  if (MAT) return; MAT = new T.MeshLambertMaterial({ vertexColors: true });
  MAT.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD + VARY).replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=vec4(aK.x*2.-1.,0.,0.,aK.w);vP=position;vS=aS;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + VARY + GRAIN).replace('#include <opaque_fragment>', CARVE + 'outgoingLight=oc;\n#include <opaque_fragment>');
  }; MAT.customProgramCacheKey = () => 'noah-folk';
  LINE = new T.MeshBasicMaterial({ color: INK, side: T.BackSide }); LINE.onBeforeCompile = s => { s.uniforms.uPx = PX; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uPx;').replace('#include <begin_vertex>', 'float far_=-(modelViewMatrix*vec4(position,1.)).z,sc_=length(modelMatrix[0].xyz);vec3 transformed=position+normal*clamp(uPx*far_*1.5/sc_,.0016,.013);'); }; LINE.customProgramCacheKey = () => 'noah-folk-line';
}
// 그림에서 만든 사람: 먹선과 칼자국은 텍스처에 있고, 명암만 두 단으로 끊는다
const pic = n => new T.TextureLoader().loadAsync(new URL(`../mdl/${n}`, import.meta.url).href).then(t => { t.anisotropy = 4; const m = new T.MeshLambertMaterial({ map: t }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float L=dot(outgoingLight,vec3(.333))/max(.001,dot(diffuseColor.rgb,vec3(.333))),e=fwidth(L)+.015; outgoingLight=diffuseColor.rgb*mix(vec3(.60,.56,.60),vec3(1.),smoothstep(.42-e,.42+e,L));\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'noah-pic'; return m; });
function geometry(j) {
  const g = new T.BufferGeometry(), p = new Int16Array(bytes(j.pos).buffer), pos = new Float32Array(p.length), nk = new Int8Array(bytes(j.nor).buffer), c = j.col && bytes(j.col), nor = new Float32Array(j.n * 3), col = new Float32Array(j.n * 3), k = new Float32Array(j.n * 4); for (let i = 0; i < p.length; i++) pos[i] = p[i] / 16000;
  for (let i = 0; i < j.n; i++) { for (let a = 0; a < 3; a++) { nor[i * 3 + a] = nk[i * 4 + a] / 127; if (c) col[i * 3 + a] = c[i * 4 + a] / 255; } k[i * 4] = c ? c[i * 4 + 3] / 255 : .5; k[i * 4 + 3] = nk[i * 4 + 3]; }
  const set = (n, a, s, z) => g.setAttribute(n, new T.BufferAttribute(a, s, z)); set('position', pos, 3); set('normal', nor, 3); if (j.uv) set('uv', new Uint16Array(bytes(j.uv).buffer), 2, true); else { set('color', col, 3); set('aK', k, 4); set('aS', bytes(j.st), 2, true); } set('skinIndex', bytes(j.ji), 4); set('skinWeight', bytes(j.jw), 4, true); g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(j.ix).buffer), 1)); return g;
}

/* 손에 드는 것. 자루는 +y로 뻗고 쥔 자리가 원점이다 */
const WOODC = '#a8733a', IRON = '#8f8b7e', col = new T.Color();
function dye(g, css, kind = 5) { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new Float32Array(n * 4); col.set(css); for (let i = 0; i < n; i++) { a.set([col.r, col.g, col.b], i * 3); k.set([.5, 0, 0, kind], i * 4); } g.setAttribute('color', new T.BufferAttribute(a, 3)); g.setAttribute('aK', new T.BufferAttribute(k, 4)); g.setAttribute('aS', new T.BufferAttribute(new Float32Array(n * 2), 2)); g.deleteAttribute('uv'); return g; }
function rod(css, a, b, r0, r1 = r0) { const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A), g = new T.CylinderGeometry(r1, r0, d.length(), 9, 1); g.applyQuaternion(new Q().setFromUnitVectors(new V3(0, 1, 0), d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return dye(g, css); }
const box = (css, [x, y, z], [a, b, c], rx = 0) => { const g = new T.BoxGeometry(a, b, c); g.rotateX(rx); g.translate(x, y, z); return dye(g, css); };
function wedge(css, z0, z1, h0, h1, w0, w1, y) { const g = new T.BoxGeometry(1, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getZ(i) > 0 ? 1 : 0; p.setXYZ(i, p.getX(i) * (t ? w1 : w0), y + p.getY(i) * (t ? h1 : h0) - t * .03, t ? z1 : z0); } return dye(g, css); }
function prop(n) {
  const l = []; if (n === 'adze') l.push(rod(WOODC, [0, -.1, 0], [0, .42, 0], .016, .019), wedge(IRON, -.05, .15, .05, .085, .05, .012, .4)); if (n === 'mallet') l.push(rod(WOODC, [0, -.1, 0], [0, .28, 0], .016), box('#8a5a34', [0, .31, 0], [.11, .11, .2]));
  if (n === 'saw') l.push(rod(WOODC, [0, -.1, 0], [0, .34, 0], .014), rod(WOODC, [0, -.1, .5], [0, .34, .5], .014), rod(WOODC, [0, .12, 0], [0, .12, .5], .012), box(IRON, [0, -.08, .25], [.005, .045, .5]), rod('#d2b47c', [0, .32, 0], [0, .32, .5], .006));
  if (n === 'staff') { let a = [0, -1, 0]; for (const [x, y, z, r] of [[.012, -.55, .01, .019], [-.012, -.1, 0, .021], [.014, .3, .012, .021], [-.004, .62, 0, .023]]) { l.push(rod('#7a5138', a, [x, y, z], r * .95, r)); a = [x, y, z]; } const g = new T.IcosahedronGeometry(.042, 1); g.scale(1, 1.2, 1); g.translate(0, .65, 0); l.push(dye(g, '#7a5138')); }
  if (n === 'hoe') l.push(rod(WOODC, [0, -.95, 0], [0, .55, 0], .017), wedge(IRON, -.02, .2, .04, .03, .09, .17, .53)); if (n === 'cord') for (let i = 0; i < 5; i++) { const g = new T.TorusGeometry(.115 + i * .006, .0095, 7, 26); g.scale(.72, 1.2, 1); g.rotateY((i - 2) * .09); g.translate(0, -.14, (i - 2) * .016); l.push(dye(g, '#cfae72')); }
  const g = T.mergeGeometries(l), o = new T.Group(), m = new T.Mesh(g, MAT); m.castShadow = true; o.add(m, new T.Mesh(g, LINE)); return o;
}

const SWAY = ['idle', 'walk'];
export class Person {
  constructor(name, ready) {
    mats(); this.k = LOOK[name]; this.name = name; this.o = new T.Group(); this.seed = [...name].reduce((n, c) => n * 31 + c.charCodeAt(0) | 0, 7) % 97; this.act = null; this.s = 1; this.big = 1; this.yaw = 0; this.w = 0; this.ph = 0; this.mirror = this.seed % 2;
    Promise.all([get(name).then(async j => [j, j.map ? await pic(j.map) : MAT]), clips()]).then(([[j, m]]) => { this.build(j, m); ready?.(); }).catch(() => { this.fail = true; }); // 못 받으면 사람 없이 그대로 진행한다
  }
  build(j, mat) {
    const R = j.R.map(r => new Q().setFromRotationMatrix(m1.set(r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, 0, 0, 0, 1))), P = j.J.map(a => new V3(...a)), B = this.B = NAMES.map(() => new T.Bone());
    for (let i = 0; i < N; i++) { const p = PAR[i]; if (p >= 0) { B[i].position.copy(P[i]).sub(P[p]).applyQuaternion(q1.copy(R[p]).invert()); B[p].add(B[i]); } else B[i].position.copy(P[i]); }
    const inv = P.map((p, i) => new T.Matrix4().compose(p, R[i], new V3(1, 1, 1)).invert()), sk = new T.Skeleton(B, inv), g = geometry(j); g.boundingSphere = new T.Sphere(new V3(0, .9, 0), 1.6);
    const m = this.mesh = new T.SkinnedMesh(g, mat), gl = new T.BufferGeometry(); for (const n of ['position', 'normal', 'skinIndex', 'skinWeight']) gl.setAttribute(n, g.attributes[n]); gl.setIndex(g.index); gl.setDrawRange(0, j.cut); gl.boundingSphere = g.boundingSphere; const ln = new T.SkinnedMesh(gl, LINE);
    m.castShadow = true; m.add(B[0]); m.bind(sk, new T.Matrix4()); ln.bind(sk, new T.Matrix4()); this.o.add(m, ln); this.H = j.H; this.hip = P[0].y; this.leg = -B[10].position.y - B[11].position.y; this.ank = P[11].y; this.cur = NAMES.map(() => new Q());
    if (this.k.prop) { const s = this.k.hand || 'R', [at, ax, pn] = j.grip[s], p = this.prop = prop(this.k.prop), y = new V3(...ax), z = new V3(...pn); z.addScaledVector(y, -z.dot(y)).normalize(); p.position.set(...at); p.userData.q = new Q().setFromRotationMatrix(m1.makeBasis(v1.crossVectors(y, z), y, z)); p.quaternion.copy(p.userData.q); B[ID['hand' + s]].add(p); }
    this.grow(this.s, this.big); this.pose(this.t || 0);
  }
  grow(s, big = 1) { this.s = s; this.big = big; if (!this.B) return; const kid = ['ham', 'shem', 'japheth'].includes(this.name), h = kid ? 1.9 * s / this.H : 1.06; this.o.scale.setScalar(h * big); this.B[2].scale.setScalar(kid ? 1 + clamp(this.H / 1.79 - s) * .8 : 1); } // 어린아이는 머리가 크다
  do(act, t) { this.act = { n: act, t }; }
  go(x, y, z, yaw) { // 새 자리로 걸어간다. 멀면 가까이에서부터 걷는다
    const o = this.o, dx = x - o.position.x, dz = z - o.position.z, d = Math.hypot(dx, dz); this.y = y; this.yaw = yaw; if (!this.B || !this.placed || d < .25) { o.position.set(x, y, z); this.to = null; if (!this.placed) o.rotation.y = yaw; this.placed = true; return; }
    const f = Math.min(d, 4.5); o.position.set(x - dx / d * f, y, z - dz / d * f); this.to = [x, z]; o.rotation.y = Math.atan2(dx, dz);
  }
  sample(c, t, w) { // 클립을 지금 자세에 w만큼 섞는다. 좌우를 뒤집어 사람마다 다르게 선다
    const n = c.n, f = (t - Math.floor(t)) * n, i = Math.floor(f) % n, j = (i + 1) % n, a = f - Math.floor(f), q = c.q, mi = this.mirror, M = [0, 1, 2, 6, 7, 8, 3, 4, 5, 12, 13, 14, 9, 10, 11], s = mi ? -1 : 1;
    for (let b = 0; b < N; b++) { const u = (i * N + b) * 4, v = (j * N + b) * 4; q1.set(q[u], q[u + 1] * s, q[u + 2] * s, q[u + 3]); q2.set(q[v], q[v + 1] * s, q[v + 2] * s, q[v + 3]); q1.slerp(q2, a); const o = this.cur[mi ? M[b] : b]; w >= 1 ? o.copy(q1) : o.slerp(q1, w); }
    for (let k = 0; k < 3; k++) { const p = (c.p[i * 3 + k] * (1 - a) + c.p[j * 3 + k] * a) * (k ? 1 : s); this.hp[k] = w >= 1 ? p : this.hp[k] + (p - this.hp[k]) * w; }
  }
  turn(b, x, y, z, w = 1) { this.cur[ID[b]].slerp(q1.setFromEuler(e1.set(x, y, z)), w); }
  pose(t) {
    const dt = clamp(t - (this.t ?? t), 0, .2); this.t = t; if (!this.B) return; const k = this.k, o = this.o; this.hp = [0, 0, 0];
    if (this.to) { const [x, z] = this.to, dx = x - o.position.x, dz = z - o.position.z, d = Math.hypot(dx, dz), v = 1.75 * o.scale.x, go = Math.min(d, v * dt); if (d < .04) this.to = null; else { o.position.x += dx / d * go; o.position.z += dz / d * go; this.ph += go / (1.46 * o.scale.x); } }
    this.w += ((this.to ? 1 : 0) - this.w) * (1 - Math.exp(-dt * 9)); const I = CLIP.idle; this.sample(I, t / I.dur + this.seed * .37, 1); if (this.w > .01) this.sample(CLIP.walk, this.ph, this.w); const still = 1 - this.w;
    // 물건을 든 팔과 굽은 허리
    const s = k.hand || 'R', sg = s === 'R' ? -1 : 1, br = Math.sin(t * 1.5 + this.seed); if (k.bend) { this.cur[1].premultiply(q1.setFromEuler(e1.set(k.bend, 0, 0))); this.cur[2].premultiply(q1.setFromEuler(e1.set(-k.bend * .7, 0, 0))); }
    if (k.prop === 'staff' || k.prop === 'hoe') { this.turn('arm' + s, -.42 - (k.bend || 0) + br * .012, 0, sg * .3); this.turn('fore' + s, -1.28, sg * .1, 0); } else if (k.prop === 'cord') { this.turn('arm' + s, -.18, 0, sg * .16, .8); this.turn('fore' + s, -.72 + br * .03, 0, 0, .9); } else if (k.prop) { this.turn('arm' + s, .02, 0, sg * .17, .6 * still + .2); this.turn('fore' + s, -.48 + br * .02, 0, 0, .7); }
    if (k.hips && still > .01) for (const [a, g] of [['L', 1], ['R', -1]]) { this.turn('arm' + a, .38, 0, g * .78, still); this.turn('fore' + a, -.5, 0, g * -1.55, still); this.turn('hand' + a, 0, 0, g * .5, still); }
    if (this.up) this.cur[2].premultiply(q1.setFromEuler(e1.set(-this.up * .55, 0, 0)));
    let jump = 0; const a = this.act; if (a) { const q = t - a.t, D = { nod: 1, hammer: 1.5, cheer: 1.9 }[a.n]; if (q >= D || q < 0) this.act = null; else {
      const e = ease(clamp(Math.min(q, D - q) / .28)), long = k.prop === 'staff' || k.prop === 'hoe', free = long || k.prop === 'cord' ? s === 'R' ? ['L'] : ['R'] : [s];
      if (a.n === 'nod') this.cur[2].premultiply(q1.setFromEuler(e1.set(Math.abs(Math.sin(q * Math.PI * 2)) * .26 * e, 0, 0)));
      if (a.n === 'hammer') { const u = q / D * 2 % 1, h = u < .55 ? ease(u / .55) : u < .7 ? 1 - ((u - .55) / .15) ** 2 : .0; if (long || k.prop === 'cord') this.cur[2].premultiply(q1.setFromEuler(e1.set(.18 * e, 0, 0))); else { const f = free[0], g = f === 'R' ? -1 : 1; this.turn('arm' + f, -.75 - h * 1.35, 0, g * .22, e); this.turn('fore' + f, -.55 - h * 1.15, 0, 0, e); this.turn('hand' + f, .25 - h * .5, 0, 0, e); this.cur[1].premultiply(q1.setFromEuler(e1.set((.2 - h * .16) * e, g * (.12 + h * .1) * e, 0))); } }
      if (a.n === 'cheer') { const c = Math.abs(Math.sin(q * Math.PI * 1.55)); for (const f of long || k.prop === 'cord' ? free : ['L', 'R']) { const g = f === 'R' ? -1 : 1; this.turn('arm' + f, -2.55 - c * .2, 0, g * .42, e); this.turn('fore' + f, -.55 + c * .3, 0, g * -.15, e); } this.cur[2].premultiply(q1.setFromEuler(e1.set(-.2 * e, 0, 0))); if (this.s < .8 || this.name === 'geret' || this.name === 'japheth') jump = c * .16 * e; }
    } }
    // 골반 높이는 더 낮은 발이 땅에 닿게 맞춘다
    const C = this.cur; let low = 1e9; for (const l of [9, 12]) { q1.copy(C[0]); v1.copy(this.B[l].position).applyQuaternion(q1); q1.multiply(C[l]); v1.add(v2.copy(this.B[l + 1].position).applyQuaternion(q1)); q1.multiply(C[l + 1]); v1.add(v2.copy(this.B[l + 2].position).applyQuaternion(q1)); low = Math.min(low, v1.y); q1.multiply(C[l + 2]).invert(); }
    for (let i = 0; i < N; i++) this.B[i].quaternion.copy(C[i]); this.B[0].position.set(this.hp[0] * .6, this.ank - low + jump, 0);
    o.position.y = this.y || 0; if (this.prop) { const p = this.prop; if (k.prop === 'staff' || k.prop === 'hoe' || k.prop === 'cord') { q1.identity(); for (const b of [0, 1, ID['arm' + s], ID['fore' + s], ID['hand' + s]]) q1.multiply(C[b]); p.quaternion.copy(q1.invert()).multiply(q2.setFromEuler(e1.set(k.prop === 'cord' ? 0 : .05, k.prop === 'cord' ? 1.2 : 0, sg * (k.prop === 'cord' ? 0 : -.06)))); } else p.quaternion.copy(p.userData.q); }
  }
}

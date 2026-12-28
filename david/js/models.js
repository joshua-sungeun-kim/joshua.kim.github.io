// 절차적으로 만드는 캐릭터 모델과 뼈대 애니메이션
import { T, V, G, clamp, lerp, noise, seeded } from './state.js';
import { U, fx, quality } from './engine.js';
import { A, prop } from './assets.js';

const rim = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;').replace('#include <opaque_fragment>', 'outgoingLight+=uRim*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.)*(.35+max(normal.y,0.));\n#include <opaque_fragment>'); };
const sway = `#include <common>
uniform float uTime,uWind;`;
// 카메라 바로 앞을 가리는 바위와 나뭇잎은 점묘식으로 투명하게 만든다
const fade = `{ float nf=smoothstep(1.2,4.2,vFogDepth); if(nf<fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453)) discard; }`;
const nearFade = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + fade); };
const flagSh = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', sway).replace('#include <begin_vertex>', `#include <begin_vertex>
  transformed.z+=sin(uTime*4.-position.x*3.+position.y)*.22*position.x;`); };

const std = o => new T.MeshStandardMaterial({ vertexColors: true, roughness: .88, envMapIntensity: .5, ...o });
export const MAT = {
  cloth: fx(std(), rim), clothD: fx(std({ side: T.DoubleSide })), flag: c => fx(new T.MeshStandardMaterial({ color: c, roughness: .9, side: T.DoubleSide }), flagSh),
};
export { surface, oneSided, cut, nearFade, fade };

const E = new T.Euler(), Q = new T.Quaternion(), M4 = new T.Matrix4(), col = new T.Color();
export function part(g, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  if (g.index) g = g.toNonIndexed(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.applyMatrix4(M4.compose(V(...p), Q.setFromEuler(E.set(...r)), V(...s))); const n = g.attributes.position.count, c = new Float32Array(n * 3); col.set(color);
  for (let i = 0; i < n; i++) { const k = .88 + noise(g.attributes.position.getX(i) * 9 + 50, g.attributes.position.getY(i) * 9 + g.attributes.position.getZ(i) * 7 + 50) * .24; c.set([col.r * k, col.g * k, col.b * k], i * 3); }
  g.setAttribute('color', new T.BufferAttribute(c, 3)); return g;
}
export function mesh(parts, mat = MAT.cloth) { const m = new T.Mesh(T.mergeGeometries(parts), mat); m.castShadow = m.receiveShadow = true; return m; }

const bone = (parent, x, y, z) => { const b = new T.Group(); b.position.set(x, y, z); parent.add(b); return b; };

/* 스캔 모델 재질 다듬기 */
const oneSided = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };
const cut = (m, a = .42) => { m.transparent = false; m.depthWrite = true; m.alphaTest = a; m.alphaToCoverage = quality.tier.msaa > 0; m.side = T.DoubleSide; };
const SURF = { skin: [.58, .9], eyes: [.12, 1.2], hair: [.5, .8], hair2: [.55, .8], beard: [.7, .6], brow: [.8, .5], lash: [.8, .5], tunic: [.94, .9], cape: [.95, .9], leather: [.62, 1], wood: [.8, .9], clay: [.88, .9], crest: [.9, .9], metalBronze: [.34, 1.25], metalPlate: [.38, 1.2], metalScale: [.4, 1.2], metalIron: [.3, 1.2], body: [.92, .85], face: [.8, .85], eye: [.15, 1.2], furcard: [.95, .8] };
const done = new WeakSet();
function surface(m, o = {}) { // 재질은 한 번만 손본다
  if (done.has(m)) return m; done.add(m); const s = SURF[m.name]; if (s) { m.roughness = s[0]; m.envMapIntensity = s[1]; } m.metalness = m.name.startsWith('metal') ? 1 : 0;
  if (m.transparent || m.alphaTest > 0) cut(m); if (o.patch) fx(m, o.patch); else fx(m, rim); return m;
}
// 다윗의 겉옷: 빠르게 달릴수록 뒤로 들린다
const lift = { value: 0, rotation: { get x() { return lift.value; }, set x(v) { lift.value = v; }, y: 0, z: 0 } };
const capeFx = sh => { rim(sh); sh.uniforms.uLift = lift; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind,uLift;').replace('#include <skinning_vertex>', `#include <skinning_vertex>
  { float cd=clamp((1.-uv.y)/3.6,0.,1.); cd*=cd; transformed.z-=cd*(uLift*.62+.03+(sin(uTime*5.2+uv.y*2.2)*.05+sin(uTime*2.3+uv.x*1.9)*.045)*(.35+uLift)); transformed.y+=cd*uLift*.22; }`); };

const HUMAN = ['hips', 'torso', 'head', 'armL', 'foreL', 'handL', 'faL', 'fbL', 'thL', 'armR', 'foreR', 'handR', 'faR', 'fbR', 'thR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'];
/* 사람. 앞은 +z. 뼈의 회전이 0이면 똑바로 서서 팔을 내린 자세다 */
export function humanoid(kind) {
  const root = new T.Group(), sk = T.cloneSkinned(A.mdl[kind]), B = { root }; root.add(sk);
  sk.traverse(o => { if (o.isMesh) { o.castShadow = !/lash|brow|eyes/.test(o.name); o.receiveShadow = true; o.frustumCulled = false; surface(o.material, o.material.name === 'cape' ? { patch: capeFx } : {}); } });
  for (const n of HUMAN) { B[n] = sk.getObjectByName(n); B[n].rotation.set(0, 0, 0); }
  for (const [s, k] of [['L', -1], ['R', 1]]) { B['fa' + s].rotation.z = 1.2 * k; B['fb' + s].rotation.z = 1.35 * k; B['th' + s].rotation.z = .45 * k; }
  B.base = B.hips.position.y; const gear = (name, p, x, y, z) => { const g = prop('gear', '^' + name + '$'); g.traverse(o => o.material && surface(o.material)); g.position.set(x, y, z); p.add(g); return g; };
  if (kind === 'david') { B.cape = lift; B.staff = gear('staff', B.handL, -.028, -.088, .0); B.sling = gear('sling', B.handR, .025, -.09, 0); }
  else { B.helm = gear('helm', B.head, 0, .022, 0); B.shield = gear('shield', B.foreL, .09, -.15, .05); B.shield.rotation.x = Math.PI / 2; B.spear = gear('spear', B.handR, .03, -.09, 0); B.sword = gear('sword', B.handR, .03, -.09, 0); B.sword.visible = false; }
  return B;
}

// 목표 자세로 부드럽게 보간한다. 지정하지 않은 뼈는 기본 자세로 돌아간다
const BONES = ['hips', 'torso', 'head', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'legR', 'shinR'];
export function pose(B, tgt, k, dt) { const e = 1 - Math.exp(-k * dt); for (const n of BONES) { const t = tgt[n] || [0, 0, 0], r = B[n].rotation; r.x += (t[0] - r.x) * e; r.y += (t[1] - r.y) * e; r.z += (t[2] - r.z) * e; } }
export function walkPose(ph, sp, run) { const a = clamp(sp) * (.5 + run * .4), s = Math.sin(ph), c = Math.cos(ph); return { hips: [run * .05, s * .08 * a, 0], torso: [.04 + run * .22, -s * .14 * a, 0], head: [-.04 - run * .16, 0, 0], legL: [-s * a, 0, 0], legR: [s * a, 0, 0], shinL: [Math.max(0, c) * a * 1.5 + .05, 0, 0], shinR: [Math.max(0, -c) * a * 1.5 + .05, 0, 0], armL: [s * a * .75, 0, .1], armR: [-s * a * .75, 0, -.1], foreL: [-.25 - run * .8, 0, 0], foreR: [-.25 - run * .8, 0, 0] }; }

/* 네발짐승 */
const BEASTS = { sheep: { m: 'b_sheep', s: 1, hs: .8, r: [.4, .2] }, lamb: { m: 'b_sheep', s: .56, hs: .5, r: [.3, .15] }, wolf: { m: 'b_wolf', s: 1, hs: 1, r: [.46, .28], eye: [.052, .035, .125, .05] }, bear: { m: 'b_bear', s: 1.12, hs: 1.75, r: [.85, .46], eye: [.085, -.02, .2, .06] }, lion: { m: 'b_lion', s: 1.12, hs: 1.55, r: [.74, .45], eye: [.062, .012, .17, .06] } };
let spark; const sparkTex = () => { if (spark) return spark; const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(.3, '#ffb84a'); g.addColorStop(1, '#0000'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return spark = new T.CanvasTexture(c); };
export function beast(kind) {
  const c = BEASTS[kind], root = new T.Group(), sk = T.cloneSkinned(A.mdl[c.m]), n = k => sk.getObjectByName(k); root.add(sk); root.scale.setScalar(c.s);
  sk.traverse(o => { if (o.isMesh) { o.castShadow = o.material.name !== 'eye'; o.receiveShadow = true; o.frustumCulled = false; surface(o.material); if (kind === 'lion' && o.material.name === 'body') o.material.color.setRGB(1.3, .92, .58); } }); // 사자는 갈기의 회색기를 걷어낸다
  const b = { root, body: n('body'), neck: n('neck'), head: n('head'), jaw: n('jaw'), tail: n('tail'), legs: [0, 1, 2, 3].map(i => ({ u: n('u' + i), l: n('l' + i) })), eyes: [], kind, hs: c.hs, r: c.r }; b.base = b.body.position.y;
  if (c.eye) for (const s of [-1, 1]) { const g = bone(b.head, s * c.eye[0], c.eye[1], c.eye[2]), e = new T.Sprite(new T.SpriteMaterial({ map: sparkTex(), color: 0xffa030, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: .8 })); e.scale.setScalar(c.eye[3]); g.add(e); b.eyes.push(g); } // 어둠 속에서 번뜩이는 눈. 공격 직전에 커진다
  return b;
}
export function animBeast(b, ph, sp, o = {}) { // sp 0 정지, 1 걷기, 2 질주
  const run = clamp(sp - 1), a = clamp(sp) * (.42 + run * .5), off = [0, Math.PI * (1 - run * .75), Math.PI * (1 - run * .1), run * Math.PI * .8];
  b.legs.forEach((l, i) => { const p = ph + off[i]; l.u.rotation.x = lerp(l.u.rotation.x, Math.sin(p) * a + (o.crouch || 0) * (i < 2 ? -.5 : .5) + (i < 2 ? (o.reach || 0) * -1.2 : (o.reach || 0) * 1), .4); l.l.rotation.x = lerp(l.l.rotation.x, Math.max(0, Math.cos(p)) * a * 1.1 + (o.crouch || 0) * (i < 2 ? .8 : -.8), .4); });
  b.body.position.y = lerp(b.body.position.y, b.base + Math.abs(Math.sin(ph)) * a * .07 - (o.crouch || 0) * .15 + Math.sin(G.time * 2) * .006, .4);
  b.body.rotation.x = lerp(b.body.rotation.x, Math.sin(ph) * run * .14 + (o.pitch || 0), .3); b.body.rotation.z = lerp(b.body.rotation.z, o.roll || 0, .12);
  b.neck.rotation.x = lerp(b.neck.rotation.x, (o.neck || 0) + Math.sin(ph) * .05, .15); b.neck.rotation.y = lerp(b.neck.rotation.y, o.look || 0, .12); b.jaw.rotation.x = lerp(b.jaw.rotation.x, (o.jaw || 0) * .42, .25); b.tail.rotation.x = -.2 - run * .8 + Math.sin(ph * .5) * .1; b.tail.rotation.z = Math.sin(G.time * 3 + ph) * .22;
}

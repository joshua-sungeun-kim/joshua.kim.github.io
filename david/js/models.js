// 캐릭터 모델 조립과 재질 (움직임은 motion.js)
import { T, V, G, clamp, lerp, noise, seeded } from './state.js';
import { U, fx, quality } from './engine.js';
import { A, prop } from './assets.js';

const rim = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;').replace('#include <opaque_fragment>', 'float rf=clamp(dot(normal,normalize(vViewPosition)),0.,1.); outgoingLight+=uRim*pow(1.-rf,3.)*smoothstep(0.,.2,rf)*(.35+max(normal.y,0.));\n#include <opaque_fragment>'); };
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
const SURF = { skin: [.58, .9], eyes: [.12, 1.2], hair: [.5, .8], hair2: [.55, .8], band: [.85, .9], trim: [.88, .9], capeTrim: [.88, .9], cowl: [.95, .9], beard: [.7, .6], brow: [.8, .5], lash: [.8, .5], tunic: [.94, .9], cape: [.95, .9], leather: [.62, 1], wood: [.8, .9], clay: [.88, .9], crest: [.9, .9], metalBronze: [.38, 1.1], metalPlate: [.42, 1.05], metalDark: [.5, .95], fur: [.9, .7], horn: [.45, .8], metalScale: [.4, 1.2], metalIron: [.3, 1.2], body: [.92, .85], face: [.8, .85], eye: [.15, 1.2], furcard: [.95, .8] };
const done = new WeakSet();
function surface(m, o = {}) { // 재질은 한 번만 손본다
  if (done.has(m)) return m; done.add(m); const s = SURF[m.name]; if (s) { m.roughness = s[0]; m.envMapIntensity = s[1]; } m.metalness = m.name.startsWith('metal') ? 1 : 0;
  if (m.transparent || m.alphaTest > 0) cut(m); if (o.patch) fx(m, o.patch); else fx(m, rim); return m;
}
// 다윗의 겉옷: 빠르게 달릴수록 뒤로 들린다
const mkLift = () => ({ value: 0, rotation: { get x() { return lift.value; }, set x(v) { lift.value = v; }, y: 0, z: 0 } }), lift = mkLift();
const capeFx = (trim, lift) => sh => { rim(sh); sh.uniforms.uLift = lift; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind,uLift;').replace('#include <skinning_vertex>', `#include <skinning_vertex>
  { vec2 cu=${trim ? 'vec2(uv.x*.8,.74+uv.y*.26)' : 'uv'}; float cd=clamp((cu.y+2.5)/3.5,0.,1.); cd*=cd; transformed.z-=cd*(uLift*1.05+.03+(sin(uTime*5.2+cu.y*2.2)*.05+sin(uTime*2.3+cu.x*1.9)*.045)*(.35+uLift)); transformed.y+=cd*uLift*.4; }`); };

const HUMAN = ['hips', 'torso', 'head', 'armL', 'foreL', 'handL', 'faL', 'fbL', 'thL', 'armR', 'foreR', 'handR', 'faR', 'fbR', 'thR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'];
/* 사람. 앞은 +z. 뼈의 회전이 0이면 똑바로 서서 팔을 내린 자세다 */
export function humanoid(kind) {
  const root = new T.Group(), sk = T.cloneSkinned(A.mdl[kind]), B = { root, cape: kind === 'david' ? lift : mkLift() }; root.add(sk);
  sk.traverse(o => { if (o.isMesh) { o.castShadow = !/lash|brow|eyes/.test(o.name); o.receiveShadow = true; o.frustumCulled = false; surface(o.material, /^cape/.test(o.material.name) ? { patch: capeFx(o.material.name !== 'cape', B.cape) } : {}); } });
  for (const n of HUMAN) { B[n] = sk.getObjectByName(n); B[n].rotation.set(0, 0, 0); }
  for (const [s, k] of [['L', -1], ['R', 1]]) { B['fa' + s].rotation.z = 1.2 * k; B['fb' + s].rotation.z = 1.35 * k; B['th' + s].rotation.z = .45 * k; }
  B.base = B.hips.position.y; const gear = (name, p, x, y, z) => { const g = prop('gear', '^' + name + '$'); g.traverse(o => o.material && surface(o.material)); g.position.set(x, y, z); p.add(g); return g; };
  if (kind === 'david') { B.staff = gear('staff', B.handL, -.028, -.088, .0); B.sling = gear('sling', B.handR, .025, -.09, 0); }
  else { B.helm = gear('helm', B.head, 0, .022, 0); B.shield = gear('shield', B.foreL, .09, -.15, .05); B.shield.rotation.x = Math.PI / 2; B.spear = gear('spear', B.handR, .03, -.09, 0); B.sword = gear('sword', B.handR, .03, -.09, 0); B.sword.visible = false; B.hairTop = sk.getObjectByName('hairTop'); }
  return B;
}

/* 네발짐승 */
const BEASTS = { sheep: { m: 'b_sheep', s: 1, hs: .8, r: [.4, .2] }, lamb: { m: 'b_sheep', s: .56, hs: .5, r: [.3, .15] }, wolf: { m: 'b_wolf', s: 1, hs: 1, r: [.46, .28], eye: [.052, .035, .125, .05] }, alpha: { m: 'b_wolf', s: 1.42, hs: 1, r: [.6, .36], eye: [.052, .035, .125, .075] }, bear: { m: 'b_bear', s: 1.12, hs: 1.75, r: [.85, .46], eye: [.085, -.02, .2, .06] }, lion: { m: 'b_lion', s: 1.12, hs: 1.55, r: [.74, .45], eye: [.062, .012, .17, .06] } };
let spark; const sparkTex = () => { if (spark) return spark; const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(.3, '#ffb84a'); g.addColorStop(1, '#0000'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return spark = new T.CanvasTexture(c); };
// 다리를 크게 뻗어도 배 가죽이 딸려 가지 않게, 몸통 가운데의 다리 가중치를 몸통으로 옮긴다
const mended = new WeakSet(), pv = new T.Vector3(), step = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
function mendLegs(o, b) {
  const g = o.geometry, S = o.skeleton, W = g.attributes.skinWeight, J = g.attributes.skinIndex; if (mended.has(g) || !W) return; mended.add(g); const id = n => S.bones.findIndex(x => x.name === n), body = id('body'), legs = [0, 1, 2, 3].map(i => [id('u' + i), id('l' + i)]), H = b.base, zf = b.legs[0].u.position.z, zh = b.legs[2].u.position.z, top = H + b.legs[0].u.position.y, M = S.boneInverses[body].clone().multiply(o.bindMatrix), w = new Float32Array(W.count * 4), ix = new Uint8Array(W.count * 4);
  // 좌우 다리의 경계는 높이별로 두 다리 사이의 가장 넓은 틈에서 찾는다. 스캔 원본의 다리가 가운데에서 치우쳐 있기 때문이다
  const N = 7, xs = [0, 1].map(() => Array.from({ length: N }, () => [])), P = g.attributes.position; for (let i = 0; i < W.count; i++) { pv.fromBufferAttribute(P, i).applyMatrix4(M); const y = (pv.y + H) / (top * .6), e = pv.z > (zf + zh) / 2 ? 0 : 1; if (y < 1 && y > -.2 && Math.abs(pv.z - (e ? zh : zf)) < .42 * H) xs[e][Math.max(0, Math.min(N - 1, Math.floor(y * N)))].push(pv.x); }
  const split = xs.map(B => { const out = []; let last = 0; for (let n = N - 1; n >= 0; n--) { const L = B[n].sort((a, b) => a - b); let best = .012 * H; for (let i = 1; i < L.length; i++) if (L[i] - L[i - 1] > best && Math.abs((L[i] + L[i - 1]) / 2 - last) < .13 * H) { best = L[i] - L[i - 1]; out[n] = (L[i] + L[i - 1]) / 2; } out[n] ??= last; last = out[n]; } return out; });
  for (let i = 0; i < W.count; i++) {
    pv.fromBufferAttribute(g.attributes.position, i).applyMatrix4(M); const y = pv.y + H, keepF = step(zf - .3 * H, zf - .12 * H, pv.z), keepH = 1 - step(zh + .14 * H, zh + .32 * H, pv.z), low = 1 - step(top - .42 * H, top - .25 * H, y), acc = new Map(), add = (k, v) => v > 0 && acc.set(k, (acc.get(k) || 0) + v);
    for (let c = 0; c < 4; c++) { const j = J.getComponent(i, c), v = W.getComponent(i, c), l = legs.findIndex(q => q.includes(j)); if (l < 0) { add(j, v); continue; } const k = Math.max(low * (y < top * .22 ? 1 : 1 - step(.22 * H, .3 * H, Math.abs(pv.z - (l < 2 ? zf : zh)))), l < 2 ? keepF : keepH), mid = split[l < 2 ? 0 : 1][Math.max(0, Math.min(N - 1, Math.floor(y / (top * .6) * N)))], own = pv.x >= mid ? l & ~1 : l | 1, t = own === l ? 0 : low; add(j, v * k * (1 - t)); add(legs[own][legs[l].indexOf(j)], v * k * t); add(body, v * (1 - k)); }
    const L = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = L.reduce((a, q) => a + q[1], 0) || 1; L.forEach((q, c) => { ix[i * 4 + c] = q[0]; w[i * 4 + c] = q[1] / sum; });
  }
  g.setAttribute('skinWeight', new T.BufferAttribute(w, 4)); g.setAttribute('skinIndex', new T.BufferAttribute(ix, 4));
}
export function beast(kind) {
  const c = BEASTS[kind], root = new T.Group(), sk = T.cloneSkinned(A.mdl[c.m]), n = k => sk.getObjectByName(k); root.add(sk); root.scale.setScalar(c.s);
  sk.traverse(o => { if (o.isMesh) { o.castShadow = o.material.name !== 'eye'; o.receiveShadow = true; o.frustumCulled = false; surface(o.material); if (kind === 'alpha' && !/eye/.test(o.material.name)) { o.material = o.material.clone(); surface(o.material); o.material.color.setRGB(.17, .155, .165); } if (kind === 'lion' && o.material.name === 'body') o.material.color.setRGB(1.3, .92, .58); } }); // 사자는 갈기의 회색기를 걷어낸다
  const b = { root, body: n('body'), neck: n('neck'), head: n('head'), jaw: n('jaw'), tail: n('tail'), legs: [0, 1, 2, 3].map(i => ({ u: n('u' + i), l: n('l' + i) })), eyes: [], kind, hs: c.hs, r: c.r }; b.base = b.body.position.y; sk.traverse(o => o.isSkinnedMesh && mendLegs(o, b));
  if (c.eye) for (const s of [-1, 1]) { const g = bone(b.head, s * c.eye[0], c.eye[1], c.eye[2]), e = new T.Sprite(new T.SpriteMaterial({ map: sparkTex(), color: 0xffa030, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: .8 })); e.scale.setScalar(c.eye[3]); g.add(e); b.eyes.push(g); } // 어둠 속에서 번뜩이는 눈. 공격 직전에 커진다
  return b;
}

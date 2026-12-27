// 절차적으로 만드는 캐릭터 모델과 뼈대 애니메이션
import { T, V, G, clamp, lerp, noise, seeded } from './state.js';
import { U, fx } from './engine.js';

const rim = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;').replace('#include <opaque_fragment>', 'outgoingLight+=uRim*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.)*(.35+max(normal.y,0.));\n#include <opaque_fragment>'); };
const sway = `#include <common>
uniform float uTime,uWind;`;
const crowdSh = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', sway).replace('#include <begin_vertex>', `#include <begin_vertex>
  float ph=instanceMatrix[3][0]*1.7+instanceMatrix[3][2]; transformed.x+=sin(uTime*1.6+ph)*.035*position.y; transformed.y+=abs(sin(uTime*3.1+ph))*.05*step(.5,fract(ph*3.7));`); };
const leafSh = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', sway).replace('#include <begin_vertex>', `#include <begin_vertex>
  float ph=instanceMatrix[3][0]+instanceMatrix[3][2]; transformed+=vec3(sin(uTime*1.3+ph+position.y*.6)*.07+sin(uTime*4.+position.x*5.+ph)*.022,sin(uTime*3.4+position.z*6.)*.018,cos(uTime*1.1+ph)*.05)*uWind;`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', 'normal=normalize(vNormal);').replace('#include <color_fragment>', '#include <color_fragment>\n' + fade);
};
const capeSh = sh => { rim(sh); sh.vertexShader = sh.vertexShader.replace('#include <common>', sway).replace('#include <begin_vertex>', `#include <begin_vertex>
  float cd=clamp(-position.y,0.,1.4); transformed.z-=(sin(uTime*5.+position.y*5.)*.05+sin(uTime*2.3+position.x*4.)*.04)*cd;`); };
// 카메라 바로 앞을 가리는 바위와 나뭇잎은 점묘식으로 투명하게 만든다
const fade = `{ float nf=smoothstep(1.2,4.2,vFogDepth); if(nf<fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453)) discard; }`;
const nearFade = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + fade); };
const flagSh = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', sway).replace('#include <begin_vertex>', `#include <begin_vertex>
  transformed.z+=sin(uTime*4.-position.x*3.+position.y)*.22*position.x;`); };

const furSh = sh => { rim(sh); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying vec3 vOx, vOy, vOz;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vOx=normalMatrix[0]; vOy=normalMatrix[1]; vOz=normalMatrix[2];');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO; varying vec3 vOx,vOy,vOz; float hf(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float nf(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hf(i),hf(i+vec3(1,0,0)),f.x),mix(hf(i+vec3(0,1,0)),hf(i+vec3(1,1,0)),f.x),f.y),mix(mix(hf(i+vec3(0,0,1)),hf(i+vec3(1,0,1)),f.x),mix(hf(i+vec3(0,1,1)),hf(i+vec3(1,1,1)),f.x),f.y),f.z); }
float ft(vec3 p){ p.y+=p.z*.35; return nf(p*vec3(95.,70.,17.)+40.)*.6+nf(p*vec3(38.,30.,9.)+20.)*.6; }`)
  .replace('#include <color_fragment>', '#include <color_fragment>\nfloat f0=ft(vO); diffuseColor.rgb*=.55+f0*.78;')
  .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float e=.004; vec3 g=vec3(ft(vO+vec3(e,0,0))-f0,ft(vO+vec3(0,e,0))-f0,ft(vO+vec3(0,0,e))-f0)/e; normal=normalize(normal-(vOx*g.x+vOy*g.y+vOz*g.z)*.011*exp(-vFogDepth*.09)); }'); };

const std = o => new T.MeshStandardMaterial({ vertexColors: true, roughness: .88, envMapIntensity: .5, ...o });
export const MAT = {
  cloth: fx(std(), rim), clothD: fx(std({ side: T.DoubleSide })), metal: fx(std({ metalness: .85, roughness: .34, envMapIntensity: 2.6 }), rim),
  rock: fx(std({ color: 0x8f8069, vertexColors: false, roughness: 1, flatShading: true }), nearFade), leaf: fx(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), leafSh),
  crowd: fx(new T.MeshLambertMaterial({ vertexColors: true }), crowdSh), ridge: fx(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })), cape: fx(std({ side: T.DoubleSide }), capeSh),
  eye: new T.MeshBasicMaterial({ color: 0xffb02e }), darkEye: new T.MeshStandardMaterial({ color: 0x0d0906, roughness: .15 }), fur: fx(std({ roughness: .95 }), furSh), flag: c => fx(new T.MeshLambertMaterial({ color: c, side: T.DoubleSide }), flagSh),
};

const E = new T.Euler(), Q = new T.Quaternion(), M4 = new T.Matrix4(), col = new T.Color();
export function part(g, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  if (g.index) g = g.toNonIndexed(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.applyMatrix4(M4.compose(V(...p), Q.setFromEuler(E.set(...r)), V(...s))); const n = g.attributes.position.count, c = new Float32Array(n * 3); col.set(color);
  for (let i = 0; i < n; i++) { const k = .88 + noise(g.attributes.position.getX(i) * 9 + 50, g.attributes.position.getY(i) * 9 + g.attributes.position.getZ(i) * 7 + 50) * .24; c.set([col.r * k, col.g * k, col.b * k], i * 3); }
  g.setAttribute('color', new T.BufferAttribute(c, 3)); return g;
}
export function mesh(parts, mat = MAT.cloth) { const m = new T.Mesh(T.mergeGeometries(parts), mat); m.castShadow = m.receiveShadow = true; return m; }
let Q3 = 1; const seg = (n, min) => Math.max(min, Math.round(n * Q3));
const sph = (r, d = 14) => new T.SphereGeometry(r, seg(d, 5), seg(d * .7, 4)), cap = (r, l) => new T.CapsuleGeometry(r, l, seg(6, 1), seg(18, 5)), cyl = (a, b, h, n = 12) => new T.CylinderGeometry(a, b, h, seg(n, 4)), tor = (r, t, a, b, arc) => new T.TorusGeometry(r, t, seg(a, 3), seg(b, 7), arc), box = (x, y, z) => new T.BoxGeometry(x, y, z);
const lathe = (pts, n = 72) => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n);
const bone = (parent, x, y, z) => { const b = new T.Group(); b.position.set(x, y, z); parent.add(b); return b; };

// 얼굴: 촘촘한 구를 눈두덩, 코, 광대, 입술, 턱 모양으로 밀고 당겨 조각한다
const gs = (v, s) => Math.exp(-(v * v) / (s * s)), st = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
function faceGeo(skin, hair, o = {}) {
  const w = o.wide || 1, S = new T.Color(skin), Hc = new T.Color(hair), L = S.clone().lerp(new T.Color(0x8c3a30), .5), R = S.clone().lerp(new T.Color(0xb04a35), .3), k = new T.Color();
  const smoothG = new T.SphereGeometry(1, 128, 96), q = smoothG.attributes.position, cc = new Float32Array(q.count * 3);
  for (let i = 0; i < q.count; i++) {
    let x = q.getX(i) * .085 * w, y = q.getY(i) * .122, z = q.getZ(i) * .102; const f = st(.1, .6, q.getZ(i)), a = Math.abs(x);
    x *= 1 - .3 * st(.0, -.115, y); if (z < 0) z *= 1 + .08 * st(-.03, .05, y); z -= (1 - f) * st(-.02, -.11, y) * .01;
    const nl = st(.034, -.02, y) * st(-.037, -.026, y), brow = y - .037 + (a - .032) ** 2 * 6;
    z += f * (.012 * gs(x, .024) * gs(y + .1, .019) + .026 * nl * gs(x, .0085 + .005 * nl) + .007 * gs(a - .0115, .007) * gs(y + .025, .009) - .012 * gs(a - .034, .019) * gs(y - .011, .014) + .0065 * gs(a - .03, .026) * gs(y - .033, .009) + .005 * gs(a - .044, .02) * gs(y + .024, .022)
      + .0055 * gs(x, .021) * gs(y + .052, .0052) + .0065 * gs(x, .017) * gs(y + .064, .0058) - .005 * gs(x, .025) * gs(y + .0578, .0026) - .003 * gs(x, .02) * gs(y + .077, .007));
    q.setXYZ(i, x, y + .125, z); k.copy(S).multiplyScalar(.97 + noise(x * 90 + 9, y * 90 + 9) * .07);
    k.lerp(R, f * (.55 * gs(a - .043, .022) * gs(y + .02, .02) + .4 * gs(x, .013) * gs(y + .022, .012))); k.lerp(L, f * Math.min(1, 1.25 * gs(x, .0235) * (gs(y + .0525, .0055) + gs(y + .0635, .0058)))); k.lerp(Hc, f * .7 * gs(x, .024) * gs(y + .058, .0016));
    k.lerp(Hc, f * .92 * st(.0085, .004, Math.abs(brow) * (1 + Math.max(0, a - .03) * 26)) * st(.01, .017, a) * st(.06, .052, a)); k.multiplyScalar(1 - f * .3 * gs(a - .034, .02) * gs(y - .014, .011));
    cc.set([k.r, k.g, k.b], i * 3);
  }
  smoothG.computeVertexNormals(); smoothG.setAttribute('color', new T.BufferAttribute(cc, 3)); smoothG.deleteAttribute('uv'); return smoothG.toNonIndexed();
}
function folds(g, n, amp, y0, y1) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x), k = 1 + (Math.sin(a * n) * .6 + Math.sin(a * (n * 2 - 3) + 1.3) * .4) * amp * st(y0, y1, y); p.setX(i, x * k); p.setZ(i, z * k); } g.computeVertexNormals(); return g; }

/* 사람. 키 1.75m 기준, 앞은 +z */
export function humanoid(kind, o = {}) {
  Q3 = kind === 'soldier' ? .34 : 1; // 멀리 보이는 병사는 면 수를 크게 줄인다
  const root = new T.Group(), hips = bone(root, 0, .95, 0), torso = bone(hips, 0, .05, 0), head = bone(torso, 0, .58, 0);
  const armL = bone(torso, .235, .44, 0), foreL = bone(armL, 0, -.29, 0), armR = bone(torso, -.235, .44, 0), foreR = bone(armR, 0, -.29, 0);
  const legL = bone(hips, .1, -.03, 0), shinL = bone(legL, 0, -.43, 0), legR = bone(hips, -.1, -.03, 0), shinR = bone(legR, 0, -.43, 0);
  const B = { root, hips, torso, head, armL, foreL, armR, foreR, legL, shinL, legR, shinR };
  const giant = kind === 'goliath', david = kind === 'david', skin = giant ? 0xa07452 : 0xc08d68, metal = o.metal ?? 0xb07a30, cloth = david ? 0xd8c49c : giant ? 0x5e1f18 : o.cloth, hair = david ? 0x47230f : 0x1f1712;
  const w = giant ? 1.22 : 1;
  torso.add(mesh([part(folds(lathe([[.001, -.06], [.165, -.05], [.156, .03], [.15, .1], [.17, .2], [.19, .32], [.185, .44], [.09, .53], [.065, .56]], kind === 'soldier' ? 12 : 72), 13, giant ? 0 : .035, .42, .02), giant || !david ? 0x6b4a30 : cloth, [0, 0, 0], [0, 0, 0], [w * 1.1, 1, .78 * w]), part(cyl(.06, .075, .14), skin, [0, .56, 0], [0, 0, 0], [w, 1, w])]));
  hips.add(mesh([part(folds(lathe([[.17, .06], [.185, -.05], [.205, -.15], [.225, -.25], [.245, -.38], [.262, david ? -.5 : -.42]], kind === 'soldier' ? 14 : 96), 11, .075, .05, -.35), cloth, [0, 0, 0], [0, 0, 0], [1.08 * w, 1, .92 * w]), part(tor(.168, .034, 8, 24), david ? 0x7c2f22 : 0x3a2616, [0, .06, 0], [Math.PI / 2, 0, 0], [1.1 * w, .82 * w, 1.5])], MAT.clothD));
  const lod = kind === 'soldier', face = lod ? [part(sph(.108, 10), skin, [0, .125, .008], [0, 0, 0], [.85, 1.12, 1])] : [faceGeo(skin, hair, { wide: giant ? 1.08 : 1 })];
  if (!lod) for (const s of [-1, 1]) {
    const lid = new T.SphereGeometry(.0158, 24, 12, 0, 6.283, 0, 1.3), low = new T.SphereGeometry(.0154, 24, 12, 0, 6.283, 0, .95), X = s * .034;
    face.push(part(sph(.0138, 22), 0xe9e2d4, [X, .137, .0755]), part(sph(.0068, 16), 0x5a3214, [X * .985, .1365, .0835]), part(sph(.0041, 12), 0x0c0705, [X * .985, .1365, .0871]), part(sph(.0014, 8), 0xffffff, [X * .985 + .002, .139, .0905]),
      part(lid, skin, [X, .137, .0755], [giant ? .4 : .1, 0, s * (giant ? -.24 : .1)]), part(tor(.0155, .0011, 6, 28, Math.PI), hair, [X, .1385, .0762], [giant ? -.2 : -.05, 0, s * (giant ? -.24 : .06)], [1, .32, 1]), part(low, skin, [X, .137, .0752], [Math.PI - .16, 0, 0]));
    face.push(part(tor(.016, .0065, 10, 20), skin, [s * .087, .122, -.004], [0, s * 1.25, 0], [.8, 1.3, 1]), part(sph(.013, 10), skin, [s * .083, .12, -.002], [0, 0, 0], [.6, 1.2, 1]));
  }
  const r = seeded(7);
  if (david) { for (let i = 0; i < 190; i++) { const a = r() * 6.283, y = r() * 1.25 - .25, q = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y))); const z = Math.sin(a) * q; if ((z > .28 && y < .6 + Math.abs(Math.cos(a)) * -.12) || (z > -.05 && y < -.05) || (Math.abs(Math.cos(a) * q) > .8 && Math.abs(z) < .3 && y < .12)) continue; face.push(part(sph(.017 + r() * .014, 10), r() > .5 ? hair : 0x552b14, [Math.cos(a) * q * .092, .143 + y * .112, z * .106 - .008])); } face.push(part(tor(.0985, .008, 10, 48), 0x8a3626, [0, .19, -.002], [Math.PI / 2 + .12, 0, 0], [.9, 1.08, 1.3])); }
  else { for (let i = 0; i < (lod ? 9 : 120); i++) { const a = (lod ? i / 8 - .5 : r() - .5) * 2.7, d = lod ? .5 : r(), fr = Math.cos(a); face.push(part(sph(lod ? .034 : .013 + r() * .009, lod ? 5 : 8), i % 3 ? hair : 0x33241a, [Math.sin(a) * (.082 - d * .022), .06 - fr * .012 - d * (giant ? .1 : .05), fr * (.083 - d * .006) + .004], [.15, 0, 0], [1, giant ? 2.2 : 1.4, 1])); } }
  head.add(mesh(face));
  for (const [a, f, s] of [[armL, foreL, 1], [armR, foreR, -1]]) {
    a.add(mesh([part(cap(.056 * w, .2), david ? cloth : skin, [0, -.13, 0]), part(sph(.078 * w), david ? cloth : skin, [0, -.02, 0])]));
    f.add(mesh([part(cap(.042 * w, .19), skin, [0, -.13, 0]), part(sph(.046 * w, 10), skin, [0, -.29, .008], [0, 0, 0], [.85, 1.15, 1]), part(cyl(.047 * w, .043 * w, david ? .05 : .15), david ? 0x6b4526 : metal, [0, -.17, 0])], david ? MAT.cloth : MAT.cloth));
  }
  for (const [a, f] of [[legL, shinL], [legR, shinR]]) {
    a.add(mesh([part(cap(.072 * w, .28), skin, [0, -.2, 0])]));
    f.add(mesh([part(cap(.05 * w, .28), skin, [0, -.2, 0]), part(box(.088 * w, .05, .22), 0x5b3a20, [0, -.445, .04]), part(tor(.054 * w, .008, 5, 14), 0x5b3a20, [0, -.32, 0], [1.57, 0, 0]), part(tor(.05 * w, .008, 5, 14), 0x5b3a20, [0, -.38, 0], [1.57, 0, 0])]));
    if (!david) f.add(mesh([part(cyl(.066 * w, .056 * w, .3), metal, [0, -.17, .006])], MAT.metal));
  }
  if (david) {
    const cape = bone(torso, 0, .38, -.12), g = new T.PlaneGeometry(.48, .86, 8, 10).translate(0, -.43, 0), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = -p.getY(i), x = p.getX(i) * (.75 + y * .5); p.setX(i, x); p.setZ(i, -.06 + x * x * 1.1 - y * .1 + Math.cos(x * 34) * .014 * y); } g.computeVertexNormals(); cape.add(mesh([part(g, 0x3b4f5e)], MAT.cape)); B.cape = cape;
    torso.add(mesh([part(folds(lathe([[.215, .33], [.238, .335], [.236, .4], [.205, .47], [.155, .515], [.108, .545], [.088, .562], [.066, .55]], 96), 12, .05, .53, .38), 0x43596a, [0, 0, 0], [0, 0, 0], [1.24, 1, .9]), part(box(.03, .46, .015), 0x5b3a20, [.085, .085, .152], [.02, .25, .62]), part(sph(.095, 12), 0x7a522e, [.23, -.12, .03], [0, 0, 0], [.6, 1, 1])]));
    const staff = bone(foreL, 0, -.29, .03), pts = [V(0, -.9, 0), V(0, .75, 0), V(0, .95, .02), V(0, 1.08, .12), V(0, 1.05, .25), V(0, .92, .26)]; staff.add(mesh([part(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, .018, 7), 0x6e4d2c)])); B.staff = staff;
    const sling = bone(foreR, 0, -.3, .02); sling.add(mesh([part(cyl(.006, .006, .52, 5), 0xb39768, [.014, -.26, 0], [0, 0, .035]), part(cyl(.006, .006, .52, 5), 0xb39768, [-.014, -.26, 0], [0, 0, -.035]), part(sph(.045, 9), 0x6b4526, [0, -.53, 0], [0, 0, 0], [1, .7, 1.25])])); B.sling = sling;
  } else {
    const scales = []; for (let y = 0; y < 8; y++) for (let i = 0; i < 18; i++) { const a = (i + (y % 2) * .5) / 18 * 6.283, R = .185 + (y > 3 ? .012 : 0) - (y < 2 ? .01 : 0); if (kind === 'soldier' && (y % 4 || i % 3)) continue; scales.push(part(sph(.042, kind === 'soldier' ? 6 : 8), metal, [Math.sin(a) * R * 1.13 * w, .02 + y * .055, Math.cos(a) * R * .82 * w], [0, a, 0], [.95, 1.05, .35])); }
    torso.add(mesh(scales, giant ? MAT.metal : MAT.cloth));
    const helm = bone(head, 0, .15, 0), hp = [part(new T.SphereGeometry(.128, seg(20, 8), seg(10, 4), 0, 6.283, 0, 1.62), metal, [0, .0, 0], [0, 0, 0], [.98, 1.18, 1.05]), part(tor(.127, .014, 6, 24), 0x7c5320, [0, .0, 0], [1.57, 0, 0], [1, 1.06, 1])];
    if (giant) { hp.push(part(box(.024, .11, .02), metal, [0, -.05, .132]), part(box(.02, .13, .09), metal, [.112, -.07, .05]), part(box(.02, .13, .09), metal, [-.112, -.07, .05])); for (let i = 0; i < 15; i++) hp.push(part(box(.03, .13, .045), 0x8c1f16, [0, .2 - Math.abs(i - 6) * .006, .14 - i * .028], [-(i - 5) * .09, 0, 0])); }
    helm.add(mesh(hp, MAT.metal)); B.helm = helm;
    const shield = bone(foreL, .05, -.18, .06), q = giant ? .5 : .3; shield.add(mesh([part(lathe([[.001, q * .38], [q * .3, q * .355], [q * .6, q * .27], [q * .85, q * .13], [q * .985, .02], [q * .97, -.01], [q * .82, q * .09], [.001, q * .32]], giant ? 48 : 14), giant ? 0x8a5326 : o.cloth, [0, 0, 0]), part(tor(q * .98, .025, 8, 32), metal, [0, .04, 0], [1.57, 0, 0]), part(sph(.09, 14), metal, [0, q * .37, 0], [0, 0, 0], [1, .6, 1]), ...(giant ? [.42, .68].map(k => part(tor(q * k, .012, 6, 48), metal, [0, q * (.4 - k * k * .4), 0], [1.57, 0, 0])) : [])], giant ? MAT.metal : MAT.cloth)); shield.rotation.set(1.5, 0, -.5); B.shield = shield;
    const spear = bone(foreR, 0, -.29, .02); spear.add(mesh([part(cyl(giant ? .028 : .016, giant ? .028 : .016, 2.3, 8), 0x5c3f24, [0, .35, 0])]), mesh([part(new T.ConeGeometry(giant ? .075 : .04, giant ? .42 : .24, 4), 0xc9ccd0, [0, 1.65, 0], [0, 0, 0], [1, 1, .4])], MAT.metal)); B.spear = spear;
    if (giant) {
      torso.add(mesh([part(sph(.125), metal, [.27, .46, 0], [0, 0, 0], [1, .72, 1.05]), part(sph(.125), metal, [-.27, .46, 0], [0, 0, 0], [1, .72, 1.05])], MAT.metal));
      const sword = bone(foreR, 0, -.29, .02); sword.add(mesh([part(box(.07, 1.05, .016), 0xc9ccd0, [0, .66, 0]), part(box(.24, .04, .05), metal, [0, .12, 0]), part(cyl(.02, .02, .2, 8), 0x3a2616, [0, 0, 0])], MAT.metal)); sword.visible = false; B.sword = sword;
    }
  }
  Q3 = 1; return B;
}

// 목표 자세로 부드럽게 보간한다. 지정하지 않은 뼈는 기본 자세로 돌아간다
const BONES = ['hips', 'torso', 'head', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'legR', 'shinR'];
export function pose(B, tgt, k, dt) { const e = 1 - Math.exp(-k * dt); for (const n of BONES) { const t = tgt[n] || [0, 0, 0], r = B[n].rotation; r.x += (t[0] - r.x) * e; r.y += (t[1] - r.y) * e; r.z += (t[2] - r.z) * e; } }
export function walkPose(ph, sp, run) { const a = clamp(sp) * (.5 + run * .4), s = Math.sin(ph), c = Math.cos(ph); return { hips: [run * .05, s * .08 * a, 0], torso: [.04 + run * .22, -s * .14 * a, 0], head: [-.04 - run * .16, 0, 0], legL: [-s * a, 0, 0], legR: [s * a, 0, 0], shinL: [Math.max(0, c) * a * 1.5 + .05, 0, 0], shinR: [Math.max(0, -c) * a * 1.5 + .05, 0, 0], armL: [s * a * .75, 0, .1], armR: [-s * a * .75, 0, -.1], foreL: [-.25 - run * .8, 0, 0], foreR: [-.25 - run * .8, 0, 0] }; }

/* 네발짐승: 척추를 따라 단면을 이어 붙인 몸통에 털 질감을 입힌다 */
function loft(rows, n = 26, seg = 30) { // rows: [z, y, 가로 반지름, 세로 반지름]
  const cv = [0, 1, 2, 3].map(k => new T.CatmullRomCurve3(rows.map((r, i) => V(r[k], i, 0)))), pos = [], ix = [];
  for (let i = 0; i <= seg; i++) { const [z, y, a, b] = cv.map(c => c.getPoint(i / seg).x); for (let k = 0; k <= n; k++) { const t = k / n * 6.28318; pos.push(Math.sin(t) * Math.max(a, .001), y + Math.cos(t) * Math.max(b, .001), z); if (i < seg && k < n) { const q = i * (n + 1) + k; ix.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i <= seg; i++) { const a = i * (n + 1), b = a + n; N.setXYZ(b, N.getX(a), N.getY(a), N.getZ(a)); } return g;
}
const limb = (rows, color, z = 0) => part(loft(rows.map(([y, r, d = 0]) => [y, -d, r, r * 1.15]).reverse(), 14, 14).rotateX(-Math.PI / 2), color, [0, 0, z]);
const BEASTS = {
  sheep: { s: .8, leg: .46, len: .5, fat: .26, body: 0xe9dfc8, face: 0x3d2f27, snout: .1, ears: 'drop', tail: .12, lw: .034, neck: [.12, .2], head: .1 },
  lamb: { s: .5, leg: .5, len: .42, fat: .22, body: 0xf7f0de, face: 0xe5d3bb, snout: .08, ears: 'drop', tail: .12, lw: .036, neck: [.14, .16], head: .115 },
  wolf: { s: 1, leg: .52, len: .62, fat: .2, body: 0x55555c, face: 0x3b3b42, belly: 0x8d8982, snout: .19, ears: 'point', tail: .5, lw: .04, neck: [.12, .26], head: .1, spine: [[-.56, .0, .02, .02], [-.5, .02, .12, .13], [-.34, .03, .165, .19], [-.08, .0, .145, .165], [.18, -.02, .175, .225], [.36, .02, .16, .23], [.5, .07, .1, .15], [.56, .09, .02, .03]] },
  bear: { s: 1.75, leg: .42, len: .62, fat: .33, body: 0x4a3322, face: 0x6b4d33, belly: 0x3a271a, snout: .1, muz: 1.28, ears: 'round', tail: .06, lw: .088, neck: [.06, .26], head: .15, spine: [[-.66, -.02, .03, .03], [-.58, .0, .22, .24], [-.36, .05, .31, .33], [-.05, .03, .3, .32], [.2, .1, .31, .37], [.42, .1, .27, .32], [.58, .06, .17, .2], [.66, .04, .03, .03]] },
  lion: { s: 1.55, leg: .52, len: .68, fat: .23, body: 0xa9824e, face: 0xb58f5a, belly: 0xcdb285, snout: .075, muz: 1.42, ears: 'round', tail: .68, lw: .058, neck: [.14, .24], head: .125, mane: 0x4b2a14, spine: [[-.6, .02, .02, .02], [-.54, .03, .13, .15], [-.38, .04, .175, .2], [-.08, .0, .155, .175], [.2, -.01, .19, .235], [.4, .03, .18, .24], [.54, .07, .11, .15], [.6, .08, .02, .02]] },
};
const cache = {}; // 전투 중에 맹수가 나타날 때 끊기지 않도록 메시를 재사용한다
const cached = (key, make, mat) => { const m = new T.Mesh(cache[key] ||= make(), mat); m.castShadow = m.receiveShadow = true; return m; };
export function beast(kind) {
  const c = BEASTS[kind], root = new T.Group(), body = bone(root, 0, c.leg + c.fat * .62, 0), woolly = kind === 'sheep' || kind === 'lamb', h = c.head, merge = ps => T.mergeGeometries(ps); root.scale.setScalar(c.s);
  body.add(cached(kind + 'B', () => {
    const r = seeded(kind.length * 31), ps = [];
    if (woolly) for (let i = 0; i < 190; i++) { const a = r() * 6.283, b = Math.acos(r() * 2 - 1), d = .06 + r() * .045; ps.push(part(sph(d, 9), r() > .5 ? c.body : 0xd8ccb0, [Math.sin(b) * Math.cos(a) * c.fat * .92, Math.cos(b) * c.fat * .88, Math.sin(b) * Math.sin(a) * c.len * .86])); }
    else { const g = part(loft(c.spine, 30, 44), c.body), p = g.attributes.position, q = g.attributes.color, lo = new T.Color(c.belly), k = new T.Color(); for (let i = 0; i < p.count; i++) { k.fromBufferAttribute(q, i).lerp(lo, st(.02, -c.fat * .85, p.getY(i)) * .8); q.setXYZ(i, k.r, k.g, k.b); } ps.push(g);
      const n = { wolf: 170, bear: 200, lion: 0 }[kind]; for (let i = 0; i < n; i++) { const z = (r() - .42) * c.len * 1.5, a = (r() - .5) * 2, w = c.fat * (kind === 'bear' ? 1.0 : .92); ps.push(part(new T.ConeGeometry(.022, kind === 'bear' ? .15 : .16, 4), r() > .5 ? c.body : c.face, [Math.sin(a) * w * .82, Math.cos(a) * w * (kind === 'bear' ? 1.05 : 1) + (z > .1 ? .04 : 0), z - .05], [-1.85, 0, -a * .5])); } }
    return merge(ps);
  }, woolly ? MAT.cloth : MAT.fur));
  const neck = bone(body, 0, c.neck[0], c.len * .66), hd = bone(neck, 0, c.neck[1] * .62, c.neck[1] * .8), w = c.fat * (woolly ? .42 : kind === 'bear' ? .62 : .56);
  neck.add(cached(kind + 'N', () => merge([part(loft([[-.12, -.03, w * .9, w * 1.15], [0, 0, w, w * 1.2], [c.neck[1] * .6, .02, w * .82, w * .95], [c.neck[1] * 1.1, .03, w * .5, w * .55], [c.neck[1] * 1.2, .03, .01, .01]], 20, 16), c.body, [0, 0, 0], [-.62, 0, 0])]), woolly ? MAT.cloth : MAT.fur));
  hd.add(cached(kind + 'H', () => {
    const r = seeded(77), sn = c.snout, z = c.muz || 1, f = [part(loft([[-h * 1.05, h * .1, .005, .005], [-h * .85, h * .1, h * .62, h * .66], [-h * .2, h * .1, h * .96, h * .98], [h * .45, h * .02, h * .82, h * .8], [h * .9, -h * .14, h * .5 * z, h * .5 * z], [h + sn * .5, -h * .24, h * .42 * z, h * .38 * z], [h + sn * .92, -h * .25, h * .34 * z, h * .3 * z], [h + sn * 1.05, -h * .25, .005, .005]], 24, 34), c.face), part(sph(h * .2, 12), 0x120d0b, [0, -h * .25 + h * .2 * z, h + sn * .97], [0, 0, 0], [1.25 * z, .8, .7])];
    for (const s of [-1, 1]) { f.push(c.ears === 'point' ? part(new T.ConeGeometry(h * .38, h * 1.1, 10), c.face, [s * h * .55, h * 1.15, -h * .3], [-.15, 0, -s * .22], [1, 1, .45]) : c.ears === 'round' ? part(sph(h * .36, 14), c.face, [s * h * .72, h * .86, -h * .3], [0, 0, 0], [1, 1, .45]) : part(sph(h * .5, 12), c.face, [s * h * 1.15, h * .15, -h * .2], [0, 0, s * -.45], [1.2, .4, .6])); if (!woolly) f.push(part(sph(h * .3, 12), c.face, [s * h * .46, h * .46, h * .52], [.5, 0, s * -.35], [1.1, .42, .9])); }
    if (c.mane) for (let i = 0; i < 380; i++) { // 뒤로 흘러내리는 갈기
      const a = r() * 6.283, k = r(), q = h * (.82 + k * .62), d = V(Math.cos(a) * .55, Math.sin(a) * .5 - .45, -.75 + r() * .3).normalize(), e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d));
      f.push(part(sph(1, 6), r() > .45 ? c.mane : r() > .5 ? 0x744520 : 0x2e190d, [Math.cos(a) * q, Math.sin(a) * q * 1.08 - k * .05, -h * .05 - k * .3], [e.x, e.y, e.z], [.034, .13 + r() * .07, .03]));
    }
    return merge(f);
  }, woolly ? MAT.cloth : MAT.fur));
  const eyes = []; for (const s of [-1, 1]) { const e = new T.Mesh(cache.eye ||= sph(1, 10), woolly ? MAT.darkEye : MAT.eye), g = bone(hd, s * h * (woolly ? .66 : .5), h * .3, h * (woolly ? .6 : .72)); e.scale.setScalar(h * (woolly ? .15 : .115)); g.add(e); eyes.push(g); }
  const jaw = bone(hd, 0, -h * .5, h * .6); jaw.add(cached(kind + 'J', () => merge([part(loft([[-h * .3, 0, .005, .005], [-h * .1, 0, h * .4, h * .2], [c.snout * .6, -h * .02, h * .3, h * .15], [c.snout * 1.05, 0, h * .2, h * .1], [c.snout * 1.15, 0, .005, .005]], 14, 14), c.face), ...(woolly ? [] : [-1, 1].map(s => part(new T.ConeGeometry(h * .06, h * .3, 6), 0xeee6d0, [s * h * .2, h * .16, c.snout * .9])))]), woolly ? MAT.cloth : MAT.fur));
  const tail = bone(body, 0, .08, woolly ? -c.len * .5 - c.fat * .9 : c.spine[1][0]); tail.add(cached(kind + 'T', () => { const t = c.tail, q = kind === 'wolf' ? .062 : c.lw * .42; return merge([limb([[0, q * .7], [-t * .3, q * 1.05, -t * .12], [-t * .7, q * .95, -t * .22], [-t, .008, -t * .26]], c.body), ...(c.mane ? [part(sph(.055, 10), c.mane, [0, -t, -t * .26], [0, 0, 0], [1, 1.7, 1])] : [])]); }, woolly ? MAT.cloth : MAT.fur));
  const legs = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sz]) => {
    const u = bone(body, sx * c.fat * .56, -c.fat * .2, sz * c.len * (woolly ? .52 : .5)), L = c.leg + c.fat * .4, l = bone(u, 0, -L * .5, 0), dark = woolly ? c.face : c.body, lw = c.lw, th = sz > 0 ? 1 : 1.25, back = sz > 0 ? 0 : lw * .5;
    u.add(cached(kind + 'U' + sz, () => merge([limb([[L * .14, .01], [L * .08, lw * 1.9 * th], [-L * .1, lw * 2.1 * th], [-L * .32, lw * 1.45 * th], [-L * .5, lw * 1.05], [-L * .56, .01]], c.body)]), woolly ? MAT.cloth : MAT.fur));
    l.add(cached(kind + 'L' + sz, () => merge([limb([[L * .06, .01], [0, lw * 1.08], [-L * .16, lw * .92, back], [-L * .34, lw * .8, back * .6], [-L * .44, lw * .95], [-L * .49, .01]], dark), part(loft([[-lw * 1.1, 0, .005, .005], [-lw * .8, .004, lw * .95, lw * .7], [lw * .6, .004, lw * 1.2, lw * .72], [lw * 1.7, -lw * .12, lw * .95, lw * .48], [lw * 2, -lw * .2, .005, .005]], 16, 14), woolly ? 0x1d1512 : dark, [0, -L * .465, 0])]), woolly ? MAT.cloth : MAT.fur)); return { u, l };
  });
  return { root, body, neck, head: hd, jaw, tail, legs, eyes, base: body.position.y, kind };
}
export function animBeast(b, ph, sp, o = {}) { // sp 0 정지, 1 걷기, 2 질주
  const run = clamp(sp - 1), a = clamp(sp) * (.42 + run * .5), off = [0, Math.PI * (1 - run * .75), Math.PI * (1 - run * .1), run * Math.PI * .8];
  b.legs.forEach((l, i) => { const p = ph + off[i]; l.u.rotation.x = lerp(l.u.rotation.x, Math.sin(p) * a + (o.crouch || 0) * (i < 2 ? -.5 : .5) + (i < 2 ? (o.reach || 0) * -1.2 : (o.reach || 0) * 1), .4); l.l.rotation.x = lerp(l.l.rotation.x, Math.max(0, Math.cos(p)) * a * 1.1 + (o.crouch || 0) * (i < 2 ? .8 : -.8), .4); });
  b.body.position.y = lerp(b.body.position.y, b.base + Math.abs(Math.sin(ph)) * a * .1 - (o.crouch || 0) * .13 + Math.sin(G.time * 2) * .006, .4);
  b.body.rotation.x = lerp(b.body.rotation.x, Math.sin(ph) * run * .14 + (o.pitch || 0), .3); b.body.rotation.z = lerp(b.body.rotation.z, o.roll || 0, .12);
  b.neck.rotation.x = lerp(b.neck.rotation.x, (o.neck || 0) + Math.sin(ph) * .05, .15); b.neck.rotation.y = lerp(b.neck.rotation.y, o.look || 0, .12); b.jaw.rotation.x = lerp(b.jaw.rotation.x, o.jaw || 0, .25); b.tail.rotation.x = -.2 - run * .8 + Math.sin(ph * .5) * .1; b.tail.rotation.z = Math.sin(G.time * 3 + ph) * .22;
}

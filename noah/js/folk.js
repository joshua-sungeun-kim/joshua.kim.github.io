// 공사장에 서 있는 3D 사람들. 모델 파일 없이 코드로 빚는다. 생김새는 img/face-*.webp의 인물 그림을 따른다
// 키 1을 기준으로 만들고 Person이 나이에 맞춰 키운다. +z가 앞, 왼팔은 -x
import * as T from '../../david/vendor/three.min.js';
import { INK, NOISE, TONE } from './ink.js';
const PI = Math.PI, SKIN = '#cf8f5a', LEATHER = '#5d3a28', CLOTH = '#efe3c4', BLUE = '#46688c', OCHRE = '#d9a441', RED = '#b04a33', WHITE = '#ece5d3', DARK = '#33241b', GREY = '#a79c8a', WOODC = '#a8733a';
// tunic 옷, hem 치맛단 높이, sleeve 소매 길이(0~1), build 몸집, bend 굽은 허리, hair·beard 색, style 머리 모양, prop 손에 든 것
export const LOOK = {
  noah: { tunic: BLUE, hem: .27, sleeve: .55, build: 1.12, hair: DARK, style: 'curl', beard: ['short', '#4a382b'], belt: LEATHER, prop: 'adze' },
  wife: { tunic: CLOTH, hem: .07, sleeve: .9, build: .94, hair: DARK, style: 'shawl', shawl: RED, belt: OCHRE, prop: 'cord', lash: 1 },
  methu: { tunic: WHITE, hem: .05, sleeve: 1, build: .9, bend: .3, hair: WHITE, style: 'long', beard: ['long', WHITE], belt: '#8a7656', prop: 'staff', size: .97 },
  lamech: { tunic: OCHRE, hem: .2, sleeve: .6, build: 1.2, bend: .1, hair: GREY, style: 'thin', beard: ['full', '#c4baa6'], belt: LEATHER, prop: 'hoe' },
  geret: { tunic: CLOTH, hem: .18, sleeve: .5, build: 1, hair: '#2a1c15', style: 'curl', belt: LEATHER, apron: '#6a442e', prop: 'saw', grin: 1 },
  nahal: { tunic: OCHRE, hem: .27, sleeve: .45, build: .98, hair: '#241a15', style: 'crop', belt: '#c8ab74', patch: '#8a5a34', stubble: 1, prop: 'mallet' },
  japheth: { tunic: BLUE, hem: .27, sleeve: 0, build: 1.02, hair: '#6b4426', style: 'wave', belt: '#c8ab74', grin: 1 },
  shem: { tunic: CLOTH, hem: .27, sleeve: .5, build: .95, hair: '#2e2018', style: 'crop', belt: '#c8ab74', prop: 'cord' },
  ham: { tunic: RED, hem: .3, sleeve: .4, build: .95, hair: '#241a15', style: 'curl', belt: '#c8ab74', grin: 1, prop: 'mallet' },
};
let MAT, LINE;
function mats() {
  if (MAT) return; MAT = new T.MeshLambertMaterial({ vertexColors: true });
  MAT.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz*2.6;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;' + NOISE).replace('#include <opaque_fragment>', TONE + 'outgoingLight=oc;\n#include <opaque_fragment>');
  }; MAT.customProgramCacheKey = () => 'noah-folk';
  LINE = new T.MeshBasicMaterial({ color: INK, side: T.BackSide }); LINE.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position+normal*.0085;'); }; LINE.customProgramCacheKey = () => 'noah-folk-line';
}
/* 모양 만들기 */
const col = new T.Color();
function dye(g, css) { const n = g.attributes.position.count, a = new Float32Array(n * 3); col.set(css); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; }
const ball = (css, [x, y, z], [a, b = a, c = a], rot = 0, seg = 12) => { const g = new T.SphereGeometry(1, seg, seg * .7 | 0); g.scale(a, b, c); if (rot) g.rotateZ(rot); g.translate(x, y, z); return dye(g, css); };
function rod(css, a, b, r0, r1 = r0, seg = 9) { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), g = new T.CylinderGeometry(r1, r0, d.length(), seg, 1); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return dye(g, css); }
const box = (css, [x, y, z], [a, b, c], rx = 0, rz = 0) => { const g = new T.BoxGeometry(a, b, c); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); return dye(g, css); };
function turned(css, pts, { sx = 1, sz = 1, fold = 0, n = 9, seg = 28, from = 0, len = PI * 2 } = {}) { // 돌려 깎은 모양. fold는 아래로 갈수록 깊어지는 옷주름
  const g = new T.LatheGeometry(pts.map(p => new T.Vector2(Math.max(.0001, p[0]), p[1])), seg, from, len), p = g.attributes.position, y0 = Math.max(...pts.map(q => q[1])), y1 = Math.min(...pts.map(q => q[1]));
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + fold * Math.sin(Math.atan2(x, z) * n + 1) * (y0 - y) / (y0 - y1 || 1); p.setXYZ(i, x * sx * k, y, z * sz * k); } g.computeVertexNormals(); return dye(g, css);
}
function mesh(list, shade = true) { const g = T.mergeGeometries(list), o = new T.Group(), m = new T.Mesh(g, MAT); m.castShadow = shade; m.receiveShadow = false; o.add(m, new T.Mesh(g, LINE)); return o; }
const at = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };

function head(k) {
  const l = [ball(SKIN, [0, .083, 0], [.073, .088, .077], 0, 18), ball(SKIN, [0, .035, .018], [.052, .038, .05]), ball(SKIN, [0, .071, .077], [.0095, .017, .013], 0, 8), ball(SKIN, [-.074, .075, 0], [.012, .02, .014], 0, 8), ball(SKIN, [.074, .075, 0], [.012, .02, .014], 0, 8)], h = k.hair, brow = k.style === 'long' || k.style === 'thin' ? GREY : DARK;
  for (const s of [-1, 1]) { l.push(ball('#fbf3df', [s * .029, .092, .0665], [.0145, .0105, .007], 0, 8), ball('#1c1410', [s * .028, .092, .0722], [.0072, .0088, .0045], 0, 8), rod(brow, [s * .046, .111 - (k.grin ? -.002 : .004), .062], [s * .014, .112, .074], .0042, .0055, 6)); }
  const lip = '#7c3a28'; if (k.grin) { l.push(ball(lip, [0, .037, .066], [.022, .0085, .007], 0, 8), ball('#fbf3df', [0, .0395, .0695], [.0165, .0042, .005], 0, 8)); } else l.push(ball(lip, [0, .036, .0665], [.017, .0045, .006], 0, 8));
  const curls = (n, r, seed, test) => { for (let i = 0; i < n; i++) { const y = 1 - (i + .5) / n * 1.25, a = i * 2.39996 + seed, q = Math.sqrt(Math.max(0, 1 - y * y)), x = Math.cos(a) * q, z = Math.sin(a) * q; if (z > .35 && y < .5 || z > -.1 && y < .12 || test && !test(x, y, z)) continue; l.push(ball(h, [x * .078, .09 + y * .09, z * .08 - .006], [r * (1 + .25 * Math.sin(i * 5)), r, r], 0, 7)); } };
  const cap = (rx, ry, rz, z = -.012, y = .1) => l.push(ball(h, [0, y, z], [rx, ry, rz], 0, 16));
  if (k.style === 'curl') { cap(.077, .082, .076, -.016, .104); curls(64, .021, 0); } else if (k.style === 'wave') { cap(.078, .084, .077, -.016, .104); curls(46, .024, 1); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) l.push(ball(h, [s * (.07 - i * .004), .07 - i * .024, -.02 - i * .006], [.018, .022, .024], 0, 7)); } else if (k.style === 'crop') { cap(.077, .083, .078, -.014, .103); curls(50, .016, 2); } else if (k.style === 'thin') { cap(.075, .06, .075, -.02, .09); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) l.push(ball(h, [s * .07, .1 - i * .018, -.012 - i * .012], [.016, .018, .024], 0, 7)); }
  else if (k.style === 'long') { cap(.077, .078, .078, -.016, .102); for (let i = 0; i < 9; i++) { const a = PI * (.06 + i / 8 * .88), x = -Math.cos(a) * .072, z = -Math.sin(a) * .07; l.push(rod(h, [x, .12, z], [x * 1.25, -.09 - (i % 3) * .015, z * 1.2 - .008], .024, .01, 7)); } }
  else if (k.style === 'shawl') { cap(.074, .08, .07, -.008, .1); l.push(turned(k.shawl, [[.125, -.045], [.1, 0], [.092, .05], [.094, .11], [.083, .165], [.05, .198], [.001, .205]], { sz: 1.02, from: .62, len: PI * 2 - 1.24, seg: 30 })); l.push(ball(k.shawl, [0, .172, .03], [.066, .026, .05], 0, 12)); for (let i = 0; i < 6; i++) l.push(ball(h, [.062 + (i % 2) * .006, .03 - i * .028, .058 + i * .006], [.014, .018, .014], 0, 7)); }
  const b = k.beard; if (b) { const [kind, c] = b, drop = { short: 1, full: 1.7, long: 1 }[kind]; for (let i = 0; i < 15; i++) { const a = (i / 14 - .5) * 2.7, s = Math.sin(a), q = Math.cos(a); l.push(ball(c, [s * .066, .045 - q * .03, .012 + q * .055], [.019, .022 * drop, .018], 0, 7)); } l.push(rod(c, [-.026, .046, .066], [0, .055, .077], .007, .008, 6), rod(c, [.026, .046, .066], [0, .055, .077], .007, .008, 6)); if (kind === 'full') l.push(ball(c, [0, -.018, .052], [.046, .05, .03])); if (kind === 'long') for (let i = -3; i <= 3; i++) l.push(rod(c, [i * .016, .025, .058 - Math.abs(i) * .006], [i * .011, -.25 + Math.abs(i) * .03, .088], .019, .006, 7)); }
  if (k.stubble) l.push(ball('#8d6343', [0, .03, .0205], [.053, .034, .0495]));
  const e = mesh(l); return e;
}
function prop(n) {
  const l = []; if (n === 'adze') l.push(rod(WOODC, [0, -.09, 0], [0, .2, 0], .009), box('#b98a3e', [.0, .19, .04], [.032, .016, .1], .35)); if (n === 'mallet') l.push(rod(WOODC, [0, -.05, 0], [0, .16, 0], .01), box('#8a5a34', [0, .17, 0], [.06, .06, .12]));
  if (n === 'saw') l.push(rod(WOODC, [-.1, .1, 0], [.1, .1, 0], .009), rod(WOODC, [-.1, -.03, 0], [-.09, .17, 0], .01), rod(WOODC, [.1, -.03, 0], [.09, .17, 0], .01), box('#cfd0c6', [0, -.03, 0], [.2, .018, .004]));
  if (n === 'staff') l.push(rod('#7a5138', [0, -.5, 0], [0, .42, 0], .012, .015), ball('#7a5138', [0, .43, 0], [.026, .03, .026], 0, 8), ball('#7a5138', [.006, .2, 0], [.019, .014, .019], 0, 8)); if (n === 'hoe') l.push(rod(WOODC, [0, -.42, 0], [0, .44, 0], .011), box('#8d8b80', [0, .43, .05], [.08, .016, .1], .5));
  if (n === 'cord') for (let i = 0; i < 4; i++) { const g = new T.TorusGeometry(.042 + i * .006, .007, 6, 18); g.scale(.75, 1.2, 1); g.translate(0, -.05 - i * .003, (i - 1.5) * .011); l.push(dye(g, '#d2b47c')); }
  return mesh(l);
}
export class Person {
  constructor(name) {
    mats(); const k = this.k = LOOK[name], b = k.build, o = this.o = new T.Group(), robe = k.hem < .15; this.seed = [...name].reduce((n, c) => n * 31 + c.charCodeAt(0) | 0, 7) % 97; this.act = null; this.name = name;
    // 몸통: 허리에서 굽힐 수 있게 위아래를 나눈다
    const hips = this.hips = at(new T.Group(), 0, .5), H = k.hem - .5, low = [turned(k.tunic, [[.001, H + .004], [(robe ? .125 : .135) * b, H], [(robe ? .12 : .128) * b, H + .05], [.105 * b, .0], [.084 * b, .085], [.001, .087]], { sz: .82, fold: .1, n: 8 })];
    if (k.apron) low.push(turned(k.apron, [[.137 * b, H + .03], [.112 * b, .0], [.09 * b, .09]], { sz: .9, from: -.95, len: 1.9, seg: 14 })); hips.add(mesh(low)); o.add(hips);
    const t = this.torso = at(new T.Group(), 0, .08); hips.add(t); const up = [turned(k.tunic, [[.001, -.012], [.084 * b, -.01], [.092 * b, .06], [.108 * b, .14], [.1 * b, .195], [.055, .232], [.034, .24], [.001, .241]], { sz: .72, fold: .02, n: 6 }), rod(SKIN, [0, .2, 0], [0, .275, .004], .034, .03), turned(k.belt, [[.088 * b, -.014], [.094 * b, -.004], [.094 * b, .014], [.088 * b, .022]], { sz: .8 }), ball(k.belt, [.03, .002, .074 * b], [.014, .017, .012], 0, 8), rod(k.belt, [.03, 0, .078 * b], [.036, -.1, .1 * b], .007, .009, 6)];
    up.push(ball(SKIN, [0, .214, .034], [.03, .02, .025], 0, 8)); if (k.apron) up.push(turned(k.apron, [[.1 * b, .0], [.104 * b, .08], [.1 * b, .15]], { sz: .8, from: -.62, len: 1.24, seg: 10 }), rod(k.apron, [-.05, .15, .068], [-.045, .225, .02], .008), rod(k.apron, [.05, .15, .068], [.045, .225, .02], .008)); if (k.shawl) up.push(turned(k.shawl, [[.118, .08], [.126, .13], [.112, .19], [.06, .235], [.04, .25]], { sz: .8, fold: .05, n: 7 }), rod(k.shawl, [.04, .15, .09], [-.05, .0, .1], .03, .012)); t.add(mesh(up));
    this.head = at(new T.Group(), 0, .252, .006); this.head.add(head(k)); t.add(this.head);
    this.arm = [-1, 1].map(s => { // 어깨, 팔꿈치
      const a = at(new T.Group(), s * .1 * b, .19), r = .029 * b, L = .15, sl = Math.min(1, k.sleeve / .55), l = [rod(SKIN, [0, 0, 0], [0, -L, 0], r * .86, r * .95), ball(k.sleeve ? k.tunic : SKIN, [0, 0, 0], [r * 1.18, r * 1.2, r * 1.15]), ball(SKIN, [0, -L, 0], [r * .84])]; if (k.sleeve) l.push(rod(k.tunic, [0, .004, 0], [0, -L * sl, 0], r * 1.12, r * 1.36)); if (k.patch && s < 0) l.push(ball(k.patch, [s * .006, -.008, .012], [r * 1.16, r * 1.02, r * 1.1])); if (k.shawl) l.push(ball(k.shawl, [0, -.01, 0], [r * 1.5, r * 1.9, r * 1.5])); a.add(mesh(l));
      const f = at(new T.Group(), 0, -L), q = [rod(SKIN, [0, 0, 0], [0, -.13, 0], r * .8, r * .55), ball(SKIN, [0, -.152, .004], [r * .78, r * .98, r * .72], 0, 9), rod(SKIN, [-s * .012, -.142, .012], [-s * .016, -.162, .026], r * .28, r * .24, 6)]; if (k.sleeve > .8) q.push(rod(k.tunic, [0, 0, 0], [0, -.13 * (k.sleeve - .3), 0], r * 1.1, r * 1.35)); f.add(mesh(q)); a.add(f); a.f = f; t.add(a); return a;
    });
    if (k.prop) { const p = this.prop = prop(k.prop), hand = this.arm[k.prop === 'cord' ? 0 : 1].f; p.position.set(0, -.155, .012); hand.add(p); }
    this.leg = [-1, 1].map(s => { const g = at(new T.Group(), s * .052 * b, .5), r = .038; g.add(mesh([rod(SKIN, [0, 0, 0], [0, -.235, 0], r * .8, r * 1.05), ball(SKIN, [0, -.235, .004], [r * .8])])); const q = at(new T.Group(), 0, -.235); q.add(mesh([rod(SKIN, [0, 0, 0], [0, -.215, 0], r * .58, r * .86), ball(SKIN, [0, -.06, -.008], [r * .86, .05, r * .84]), ...[-.12, -.155, -.19].map(y => rod(LEATHER, [0, y - .006, 0], [0, y + .006, 0], r * .78, r * .82)), ball(SKIN, [0, -.238, .026], [.027, .02, .05]), box(LEATHER, [0, -.257, .024], [.056, .013, .115]), rod(LEATHER, [-.027, -.245, .035], [.027, -.245, .035], .012, .012, 6)])); g.add(q); g.q = q; o.add(g); return g; });
    this.grow(k.size || 1); this.pose(0);
  }
  grow(s, big = 1) { const h = 1.9 * s * big; this.o.scale.setScalar(h); this.head.scale.setScalar(1 + (1 - Math.min(1, s)) * .75); this.s = s; } // 아이는 머리가 크다
  do(act, t) { this.act = { n: act, t }; }
  pose(t) { // t초의 자세. 평소에는 숨 쉬고 둘러보다가, 시킨 동작이 있으면 그 동작을 섞는다
    const k = this.k, p = t * .9 + this.seed, sway = Math.sin(p * .6), br = Math.sin(p * 1.7), [L, R] = this.arm, bend = k.bend || 0, look = Math.sin(p * .31) * Math.sin(p * .83);
    this.hips.rotation.set(0, sway * .05, sway * .025); this.hips.position.set(sway * .008, .5, 0); this.torso.rotation.set(bend + br * .012, sway * .04, -sway * .03); this.head.rotation.set(-bend * .8 + br * .02 - (this.up || 0), look * .55, sway * .04); this.o.position.y = this.y || 0;
    L.rotation.set(.06 + br * .03, 0, -.16); L.f.rotation.set(-.3, 0, .06); R.rotation.set(.04 - br * .03, 0, .16); R.f.rotation.set(-.4, 0, -.06); this.leg[0].rotation.set(-.03, 0, -.05); this.leg[1].rotation.set(.05, 0, .05); for (const l of this.leg) l.q.rotation.x = .05;
    const w = k.prop; if (w === 'staff' || w === 'hoe') { R.rotation.set(-.5 - bend, 0, .34); R.f.rotation.set(-1.0, 0, -.1); } else if (w === 'cord') L.f.rotation.x = -1.15; else if (w === 'saw') R.f.rotation.x = -.9; else if (w === 'mallet' || w === 'adze') R.f.rotation.x = -.75; else if (this.name === 'japheth') { L.rotation.set(.3, 0, -.5); L.f.rotation.set(-1.2, 0, 1.2); }
    const a = this.act; if (a) { const q = t - a.t, D = { nod: 1, hammer: 1.1, cheer: 1.5 }[a.n]; if (q >= D || q < 0) this.act = null; else { const e = Math.sin(Math.min(1, Math.min(q, D - q) / .22) * PI / 2), c = Math.abs(Math.sin(q / D * PI * 3)), mix = (o, v) => { o.x += (v - o.x) * e; };
      if (a.n === 'nod') this.head.rotation.x += c * .28 * e; if (a.n === 'hammer') { const h = w === 'staff' || w === 'hoe' ? L : R; mix(h.rotation, -1.7 + c * 1.1); mix(h.f.rotation, -1.25 + c * .7); this.torso.rotation.x += (.1 + c * .12) * e; } if (a.n === 'cheer') { for (const h of w === 'staff' || w === 'hoe' ? [L] : [L, R]) { mix(h.rotation, -2.75 + c * .25); mix(h.f.rotation, -.35); } this.head.rotation.x -= .22 * e; this.o.position.y += this.s < .8 || this.name === 'geret' ? c * .22 * e : c * .05 * e; } } }
    if (this.prop && (w === 'staff' || w === 'hoe')) { let v = this.arm[1].rotation.x + this.arm[1].f.rotation.x + this.torso.rotation.x; this.prop.rotation.set(-v, 0, -.3); } else if (this.prop) this.prop.rotation.x = w === 'cord' ? 1.1 : w === 'saw' ? .9 : 1.35;
  }
}

// 공사장 화면. 나무와 땅을 목판화처럼 그린다. 1칸 = 1단위, 방주는 x 0~120, z 0~20에 놓인다
import * as T from '../../david/vendor/three.min.js';
import { W, BEAM } from './core.js';
import { INK, NOISE, TONE } from './ink.js';
import { Person, lineScale } from './folk.js';
const DIR = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const SIDE = [[[0, 1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1]], [[1, 0, 0], [0, 0, 1]], [[1, 0, 0], [0, 0, 1]], [[1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 1, 0]]]; // 면마다 u, v 방향
const PINE = ['#e2b55c', '#d9a748', '#e8c273', '#cf9a41', '#dfae60'], HARD = ['#6d4630', '#5d3a28', '#7a5138'], RED = ['#b85c3e', '#ad5337', '#c26846'], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// 칸 목록을 면으로 만든다. 조각의 바깥 모서리에는 셰이더가 먹선을 긋는다. list: [{ c: 칸들, at: [x, y, z], seed, skip }]
function blocks(list) {
  const pos = [], nor = [], col = [], uv = [], ed = [], co = [], gr = [], ix = [], tint = new T.Color();
  for (const { c, at = [0, 0, 0], seed = 0, color } of list) {
    const has = new Set(c.map(a => a[0] + ',' + a[1] + ',' + a[2])), on = (x, y, z) => has.has(x + ',' + y + ',' + z);
    const long = Math.max(...c.map(a => a[2])) - Math.min(...c.map(a => a[2])) > Math.max(...c.map(a => a[0])) - Math.min(...c.map(a => a[0])) ? 1 : 0;
    for (const [x, y, z, t] of c) DIR.forEach((n, k) => {
      if (on(x + n[0], y + n[1], z + n[2])) return;
      const [u, v] = SIDE[k], flat = (a, b) => { const p = [0, 1, 2].map(i => [x, y, z][i] + u[i] * a + v[i] * b); return on(...p) && !on(p[0] + n[0], p[1] + n[1], p[2] + n[2]) ? 0 : 1; };
      const e = [flat(-1, 0), flat(1, 0), flat(0, -1), flat(0, 1)], q = [flat(-1, -1), flat(1, -1), flat(1, 1), flat(-1, 1)], i0 = pos.length / 3;
      tint.set(color || (t === BEAM ? RED[seed % 3] : t === 2 ? HARD[seed % 3] : PINE[seed % 5]));
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        for (let i = 0; i < 3; i++) { pos.push([x, y, z][i] + at[i] + (n[i] > 0 ? 1 : 0) + u[i] * a + v[i] * b); nor.push(n[i]); }
        col.push(tint.r, tint.g, tint.b); uv.push(a, b); ed.push(...e); co.push(...q); gr.push(long, seed * 7.31 % 50);
      }
      const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], out = cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2] > 0;
      ix.push(...(out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(i => i + i0));
    });
  }
  const g = new T.BufferGeometry(), set = (n, a, s) => g.setAttribute(n, new T.Float32BufferAttribute(a, s));
  set('position', pos, 3); set('normal', nor, 3); set('color', col, 3); set('uv', uv, 2); set('aE', ed, 4); set('aC', co, 4); set('aG', gr, 2); g.setIndex(ix); return g;
}
function wood({ ghost = false } = {}) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, transparent: ghost, depthWrite: !ghost, opacity: 1 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.userData.u = { uTint: { value: new T.Color(1, 1, 1) }, uMix: { value: 0 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aE,aC;attribute vec2 aG;varying vec4 vE,vC;varying vec2 vG,vF;varying vec3 vP,vN,vW;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vE=aE;vC=aC;vG=aG;vF=uv;vP=position;vN=normal;vW=(modelMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vE,vC;varying vec2 vG,vF;varying vec3 vP,vN,vW;uniform vec3 uTint;uniform float uMix;${NOISE}`).replace('#include <opaque_fragment>', `
vec2 f=vF;float px=max(fwidth(f.x),fwidth(f.y));
float al=vG.x>.5?vP.z:vP.x, ac=abs(vN.y)>.5?(vG.x>.5?vP.x:vP.z):vP.y; if((vG.x>.5?abs(vN.z):abs(vN.x))>.5){al=vP.y*.3;ac=vG.x>.5?vP.x:vP.z;}
float wob=(vn(vec2(al*3.,ac*3.)+vG.y)-.5)*.022, w=max(.05+wob,px*.9);
float d=9.;if(vE.x>.5)d=min(d,f.x);if(vE.y>.5)d=min(d,1.-f.x);if(vE.z>.5)d=min(d,f.y);if(vE.w>.5)d=min(d,1.-f.y);
if(vC.x>.5)d=min(d,max(f.x,f.y));if(vC.y>.5)d=min(d,max(1.-f.x,f.y));if(vC.z>.5)d=min(d,max(1.-f.x,1.-f.y));if(vC.w>.5)d=min(d,max(f.x,1.-f.y));
float line=(1.-smoothstep(w-px,w+px,d))*clamp(.075/px,.3,1.);
${TONE}
float gn=ac*5.+vn(vec2(al*.55,ac*2.)+vG.y)*3.2+vG.y, gl=abs(fract(gn)-.5)*2., gw=fwidth(gn)*1.6;
float grain=smoothstep(.86-gw,.9+gw,gl)*step(.33,vn(vec2(al*1.3,floor(gn))+vG.y))*clamp(1.5-gw*2.,0.,1.);
oc=mix(oc,oc*.42,grain*.75);
oc=mix(oc,uTint,uMix);oc=mix(oc,inkc,line);
outgoingLight=oc;
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'noah-wood'; return m;
}
function paint(o, css, mix) { const u = o.material.userData.u; if (u) { u.uTint.value.set(css); u.uMix.value = mix; } else o.userData.want = [css, mix]; }

// 설계도: 바닥 자리는 땅에 깐 푸른 종이, 위층 자리는 비치는 상자. 들보 자리는 벽이 다 설 때까지 테두리만 그려 아래를 가리지 않는다
function plan(bay, lit) {
  const pos = [], uv = [], k = [], e = [], ix = [], n = (x, y, z) => x >= 0 && x < W && z >= 0 && z < bay.d && y >= 0 && y < bay.h && bay.need[bay.i(x, y, z)];
  const quad = (p, kind, ed) => { const i = pos.length / 3; p.forEach(v => pos.push(...v)); uv.push(0, 0, 1, 0, 1, 1, 0, 1); for (let j = 0; j < 4; j++) { k.push(...kind); e.push(...ed); } ix.push(i, i + 2, i + 1, i, i + 3, i + 2); };
  const wall = bay.need.some((v, i) => v && v !== BEAM && bay.fill[i] === -1);
  for (let y = 0; y < bay.h; y++) for (let z = 0; z < bay.d; z++) for (let x = 0; x < W; x++) {
    const t = n(x, y, z); if (!t || bay.fill[bay.i(x, y, z)] !== -1) continue;
    if (t === BEAM && wall) { quad([[x, y + 1, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]], [1, 9, lit && lit.has(x + ',' + y + ',' + z) ? 1 : 0], [n(x - 1, y, z) ? 0 : 1, n(x + 1, y, z) ? 0 : 1, n(x, y, z - 1) ? 0 : 1, n(x, y, z + 1) ? 0 : 1]); continue; }
    const kind = [y ? 1 : 0, t, lit && lit.has(x + ',' + y + ',' + z) ? 1 : 0], g = .0, top = y ? y + 1 : .03, E = [n(x - 1, y, z) ? 0 : 1, n(x + 1, y, z) ? 0 : 1, n(x, y, z - 1) ? 0 : 1, n(x, y, z + 1) ? 0 : 1];
    quad([[x, top, z], [x + 1, top, z], [x + 1, top, z + 1], [x, top, z + 1]], kind, E);
    if (y) { const s = [kind[0] + 1, kind[1], kind[2]];
      if (!n(x, y, z + 1)) quad([[x, y + 1, z + 1], [x + 1, y + 1, z + 1], [x + 1, y, z + 1], [x, y, z + 1]], s, [E[0], E[1], 1, n(x, y - 1, z) && y > 1 ? 0 : 1]);
      if (!n(x - 1, y, z)) quad([[x, y + 1, z], [x, y + 1, z + 1], [x, y, z + 1], [x, y, z]], s, [E[2], E[3], 1, 1]);
      if (!n(x + 1, y, z)) quad([[x + 1, y + 1, z + 1], [x + 1, y + 1, z], [x + 1, y, z], [x + 1, y, z + 1]], s, [E[3], E[2], 1, 1]); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('aK', new T.Float32BufferAttribute(k, 3)); g.setAttribute('aE', new T.Float32BufferAttribute(e, 4)); g.setIndex(ix); return g;
}
const planMat = () => new T.ShaderMaterial({
  transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { t: { value: 0 } },
  vertexShader: 'attribute vec3 aK;attribute vec4 aE;varying vec3 vK,vP;varying vec4 vE;varying vec2 vF;void main(){vK=aK;vE=aE;vF=uv;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float t;varying vec3 vK,vP;varying vec4 vE;varying vec2 vF;${NOISE}
void main(){vec2 f=vF;float px=max(fwidth(f.x),fwidth(f.y)),d=9.,g=min(min(f.x,1.-f.x),min(f.y,1.-f.y));
if(vE.x>.5)d=min(d,f.x);if(vE.y>.5)d=min(d,1.-f.x);if(vE.z>.5)d=min(d,f.y);if(vE.w>.5)d=min(d,1.-f.y);
float red=step(3.,vK.y),rim=step(7.,vK.y),hard=step(1.5,vK.y)*(1.-red),up=step(.5,vK.x);vec3 blue=mix(mix(vec3(.21,.33,.46),vec3(.36,.2,.13),hard),vec3(.70,.32,.21),red);blue*=.94+.12*vn(vP.xz*6.+vP.y);
float a=up>.5?(vK.x>1.5?.2:.5):1.;vec3 c=blue;
float thin=1.-smoothstep(.012,.012+px*1.4,g),thick=1.-smoothstep(.045,.045+px*1.4,d);
if(hard>.5){float x=min(abs(f.x-f.y),abs(f.x+f.y-1.));float m=(1.-smoothstep(.02,.02+px*1.5,x))*step(.22,g);c=mix(c,vec3(.92,.8,.62),m*.55);}
c=mix(c,vec3(.9,.9,.84),thin*(vK.x>1.5?0.:.42));a=max(a,thin*(vK.x>1.5?0.:.4));
c=mix(c,vec3(.96,.94,.86),thick);a=max(a,thick*.95);
if(vK.z>.5){float p=.8+.16*sin(t*4.);c=mix(c,vec3(.98,.78,.3),p);a=max(a,p);}
if(rim>.5&&vK.z<.5){c=vec3(.70,.32,.21);a=thick*.9;}
gl_FragColor=vec4(c,a);}`,
});

export class View {
  constructor(canvas) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' }); r.outputColorSpace = T.LinearSRGBColorSpace; T.ColorManagement.enabled = false;
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.NoToneMapping;
    const s = this.s = new T.Scene(); s.background = new T.Color('#efe3cb'); this.c = new T.PerspectiveCamera(30, 1, 1, 700);
    s.add(new T.AmbientLight('#fff', Math.PI * .34)); const sun = this.sun = new T.DirectionalLight('#fff', Math.PI * .78); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04; s.add(sun, sun.target);
    this.pad = { l: 0, r: 0, t: 0, b: 0 }; this.cur = { x: 3, y: 0, z: 10, d: 60, yaw: 0, pitch: 1 }; this.to = { ...this.cur }; this.user = { yaw: 0, pitch: 0, zoom: 1 }; this.time = 0; this.anim = [];
    this.old = new T.Group(); this.now = new T.Group(); s.add(this.old, this.now); this.plan = new T.Mesh(new T.BufferGeometry(), planMat()); this.plan.renderOrder = 2; this.now.add(this.plan); this.meshes = new Map();
    this.land(); this.ray = new T.Raycaster(); this.v = new T.Vector3();
  }
  land() {
    const loader = this.loader = new T.TextureLoader(), cv = document.createElement('canvas'); cv.width = cv.height = 1024; const g = cv.getContext('2d'); let sd = 7; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647;
    g.fillStyle = '#dcc79c'; g.fillRect(0, 0, 1024, 1024); g.lineCap = 'round';
    const wrap = (x, y, f) => { for (const a of [-1024, 0, 1024]) for (const b of [-1024, 0, 1024]) if (Math.abs(x + a - 512) < 620 && Math.abs(y + b - 512) < 620) { g.save(); g.translate(x + a, y + b); f(); g.restore(); } };
    for (let i = 0; i < 620; i++) { const l = 14 + R() * 50, w = 1 + R() * 2.4, k = R() - .5, c = R(); wrap(R() * 1024, R() * 1024, () => { g.strokeStyle = c > .45 ? 'rgba(150,108,58,.5)' : 'rgba(245,232,203,.75)'; g.lineWidth = w; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, k * 16, l, k * 6); g.stroke(); }); }
    for (let i = 0; i < 46; i++) { const n = 4 + R() * 5 | 0, q = Array.from({ length: n }, () => [R() - .5, 8 + R() * 13]); wrap(R() * 1024, R() * 1024, () => { g.strokeStyle = INK; g.lineWidth = 2.2; for (const [a, h] of q) { g.beginPath(); g.moveTo(a * 12, 0); g.quadraticCurveTo(a * 14, -h * .6, a * 34, -h); g.stroke(); } }); }
    for (let i = 0; i < 26; i++) { const a = 5 + R() * 9; wrap(R() * 1024, R() * 1024, () => { g.fillStyle = '#c3ad84'; g.strokeStyle = INK; g.lineWidth = 2.2; g.beginPath(); g.ellipse(0, 0, a, a * .62, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-a * .2, a * .3); g.lineTo(a * .6, a * .1); g.stroke(); }); }
    const tx = new T.CanvasTexture(cv); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(34, 34); tx.anisotropy = 8;
    const m = new T.MeshLambertMaterial({ map: tx }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;' + NOISE).replace('#include <opaque_fragment>', TONE + `float far=smoothstep(70.,210.,length(vW.xz-vec2(60.,10.)));oc=mix(oc,vec3(.80,.62,.36),far*.85);outgoingLight=oc;\n#include <opaque_fragment>`); };
    const gr = new T.Mesh(new T.PlaneGeometry(680, 680), m); gr.rotation.x = -Math.PI / 2; gr.position.set(60, 0, 10); gr.receiveShadow = true; this.s.add(gr);
    loader.load('img/hills.webp', t => { t.wrapS = T.MirroredRepeatWrapping; t.repeat.set(8, 1); const sky = new T.Mesh(new T.CylinderGeometry(250, 250, 84, 64, 1, true), new T.MeshBasicMaterial({ map: t, side: T.BackSide })); sky.position.set(60, 33, 10); this.s.add(sky); this.dirty = 1; });
    // 사이프러스. 공사장을 비워 두고 둘레에만 심는다
    const cone = new T.LatheGeometry([[0, .1], [.16, .1], [.16, .9], [.85, 1.1], [1.12, 2.4], [.95, 4.4], [.55, 6.6], [0, 8.4]].map(a => new T.Vector2(...a)), 9), tm = new T.MeshLambertMaterial({ color: '#56613d' }); tm.customProgramCacheKey = () => 'noah-tree'; tm.onBeforeCompile = s => { m.onBeforeCompile(s); s.vertexShader = s.vertexShader.replace('(modelMatrix*vec4(position,1.))', '(modelMatrix*instanceMatrix*vec4(position,1.))'); };
    const N = 190, tr = new T.InstancedMesh(cone, tm, N), o = new T.Object3D(); let n = 0;
    while (n < N) { const x = -70 + R() * 260, z = -75 + R() * 160; if (x > -12 && x < 132 && z > -9 && z < 46 || z > 24 || x < -12 && z > -6 && x > -60) continue; const k = .7 + R() * .9; o.position.set(x, 0, z); o.scale.set(k, k * (.8 + R() * .5), k); o.rotation.y = R() * 6; o.updateMatrix(); tr.setMatrixAt(n++, o.matrix); } tr.castShadow = true; this.s.add(tr);
    const im = new T.MeshBasicMaterial({ color: INK, side: T.BackSide }); im.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position+normal*.09;'); }; const ol = new T.InstancedMesh(cone, im, N); ol.instanceMatrix = tr.instanceMatrix; this.s.add(ol);
    // 다 지으면 차지할 크기를 흰 점선으로 보여 준다
    const L = [], H = 12, line = (a, b) => { const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), q = len / 1.6 | 0; for (let i = 0; i < q; i++) for (const f of [i / q, (i + .6) / q]) L.push(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f); };
    for (const y of [0.05, 4, 8, H]) { line([0, y, 0], [120, y, 0]); line([0, y, 20], [120, y, 20]); line([0, y, 0], [0, y, 20]); line([120, y, 0], [120, y, 20]); } for (const x of [0, 30, 60, 90, 120]) for (const z of [0, 20]) line([x, 0, z], [x, H, z]);
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(L, 3)); this.hull = new T.LineSegments(lg, new T.LineBasicMaterial({ color: '#35506e', transparent: true, opacity: .75 })); this.hull.visible = false; this.s.add(this.hull);
    this.folk = {};
  }
  people(list, cut) { // 공사장에 서 있는 사람들. list: [{ n: 이름, x, y, z, yaw, size: 키, big: 배율, up: 고개를 드는 각도 }]
    const was = new Set(Object.keys(this.folk).filter(n => this.folk[n].o.visible)); for (const n of was) this.folk[n].o.visible = false; // 가까운 새 자리로는 걸어서 간다
    for (const { n, x, y, z, yaw, size, big, up } of list) { const p = this.folk[n] ||= new Person(n, () => { this.dirty = 2; }); if (!p.o.parent) this.s.add(p.o); p.grow(size || p.k.size || 1, big); p.up = up || 0; const o = p.o, near = !cut && was.has(n) && !calm && Math.hypot(x - o.position.x, z - o.position.z) < 9 && Math.abs(y - o.position.y) < .5; o.visible = true; if (near) p.go(x, y, z, yaw); else { o.position.set(x, y, z); p.y = y; p.yaw = o.rotation.y = yaw; p.to = null; p.placed = true; } p.pose(this.time); } this.dirty = 1;
  }
  get here() { return Object.values(this.folk).filter(p => p.o.visible); }
  act(n) { if (!calm) this.here.forEach((p, i) => p.do(typeof n === 'function' ? n(i) : n, this.time + i * .12)); }
  look(x, z) { for (const p of this.here) p.yaw = Math.max(-1.15, Math.min(.5, Math.atan2(x - p.o.position.x, z - p.o.position.z))); } // 놓인 나무 쪽으로 돌아선다. 얼굴은 늘 보이게 한다
  tween(dur, f, end) { this.anim.push({ t: 0, dur, f, end }); }
  past(list) { // 지난 해에 쌓은 구간. list: [{ key, x, parts: blocks()에 넣을 목록을 돌려주는 함수 }]. 달라진 구간만 다시 만든다
    this.oldMat ||= wood(); const was = this.olds || new Map(), now = this.olds = new Map();
    for (const { key, x, parts } of list) { let m = was.get(key); if (m) was.delete(key); else { const l = parts(); if (!l.length) continue; m = new T.Mesh(blocks(l), this.oldMat); m.position.x = x; m.castShadow = m.receiveShadow = true; this.old.add(m); } now.set(key, m); }
    for (const m of was.values()) { this.old.remove(m); m.geometry.dispose(); } this.dirty = 1;
  }
  bay(bay, x, z, y = 0) { // 새 칸을 연다
    for (const m of this.meshes.values()) { this.now.remove(m); m.geometry.dispose(); m.material.dispose(); } this.meshes.clear(); this.hold(null); this.b = bay; this.now.position.set(x, y, z); this.sketch(null);
  }
  sketch(lit) { this.lit = lit; this.plan.geometry.dispose(); this.plan.geometry = plan(this.b, lit); this.plan.visible = !this.b.done; this.dirty = 1; }
  add(id, p, drop = true) { // 조각을 놓는다
    const m = new T.Mesh(blocks([{ c: p.c, seed: id }]), wood()); m.castShadow = m.receiveShadow = true; m.position.set(p.x, p.y, p.z); m.userData.id = id; this.now.add(m); this.meshes.set(id, m);
    if (drop) { this.tween(.16, k => { m.position.y = p.y + .8 * (1 - k * k); }, () => { m.position.y = p.y; this.dust(p); }); this.look(this.now.position.x + p.x + 1, this.now.position.z + p.z + 1); this.act(i => i % 2 === id % 2 ? 'hammer' : 'nod'); } this.sketch(null);
  }
  remove(id) { const m = this.meshes.get(id); if (m) { this.now.remove(m); m.geometry.dispose(); m.material.dispose(); this.meshes.delete(id); } this.sketch(null); }
  flash(id) { const m = this.meshes.get(id), css = this.b.put.get(id)?.c[0][3] === BEAM ? '#f6eedb' : '#a4432f'; if (m) this.tween(1.5, k => paint(m, css, Math.max(0, Math.sin(k * Math.PI * 3)) * .65), () => paint(m, css, 0)); }
  hold(h) { // 손에 든 조각. h: { key, c, x, y, z, ok }
    if (this.held && (!h || this.held.userData.key !== h.key)) { this.now.remove(this.held); this.held.geometry.dispose(); this.held.material.dispose(); this.held = null; }
    if (h) { if (!this.held) { this.held = new T.Mesh(blocks([{ c: h.c, seed: h.id }]), wood()); this.held.userData.key = h.key; this.held.castShadow = true; this.now.add(this.held); } this.held.position.set(h.x, h.y + (h.ok ? .28 : .1), h.z); this.held.userData.ok = h.ok; this.held.userData.bad = h.c[0][3] === BEAM ? '#4d4843' : '#b0392a'; } this.dirty = 1;
  }
  dust(p) {
    const n = 14, g = new T.BufferGeometry(), a = new Float32Array(n * 3), v = []; for (let i = 0; i < n; i++) { const c = p.c[i % p.c.length]; a.set([c[0] + p.x + Math.random(), c[1] + p.y + .05, c[2] + p.z + Math.random()], i * 3); v.push([(Math.random() - .5) * 2.4, .6 + Math.random(), (Math.random() - .5) * 2.4]); }
    g.setAttribute('position', new T.BufferAttribute(a, 3)); const base = a.slice(), m = new T.Points(g, new T.PointsMaterial({ color: '#f4e7c8', size: .16, transparent: true })); this.now.add(m);
    this.tween(.5, k => { for (let i = 0; i < n * 3; i++) a[i] = base[i] + v[i / 3 | 0][i % 3] * k * (i % 3 === 1 ? 1 - k : 1) * .5; g.attributes.position.needsUpdate = true; m.material.opacity = 1 - k; }, () => { this.now.remove(m); g.dispose(); m.material.dispose(); });
  }
  // 상자가 화면의 빈 곳에 꼭 차도록 맞춘다
  frame(box, { yaw = 0, pitch = 1.02, snap = false } = {}) { this.box = { ...box, yaw, pitch }; this.user = { yaw: 0, pitch: 0, zoom: 1 }; this.fit(); if (snap) this.cur = { ...this.to }; }
  fit() {
    const b = this.box; if (!b || !this.w) return; const yaw = b.yaw + this.user.yaw, pitch = Math.min(1.45, Math.max(.16, b.pitch + this.user.pitch)), w = Math.max(80, this.w - this.pad.l - this.pad.r), h = Math.max(80, this.h - this.pad.t - this.pad.b), x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2, z = (b.z0 + b.z1) / 2;
    const f = [-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], rt = [Math.cos(yaw), 0, -Math.sin(yaw)], up = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)], tan = Math.tan(this.c.fov * Math.PI / 360) / this.h; let d = 4;
    for (const X of [b.x0, b.x1]) for (const Y of [b.y0, b.y1]) for (const Z of [b.z0, b.z1]) { const p = [X - x, Y - y, Z - z], k = q => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; d = Math.max(d, Math.abs(k(rt)) / (w * tan) - k(f), Math.abs(k(up)) / (h * tan) - k(f)); }
    this.to = { x, y, z, d: Math.min(235, d * this.user.zoom), yaw, pitch }; this.dirty = 1;
  }
  orbit(dx, dy) { this.user.yaw -= dx * .006; this.user.pitch += dy * .005; if (!this.free) { this.user.yaw = Math.max(-.7, Math.min(.7, this.user.yaw)); this.user.pitch = Math.max(-.5, Math.min(.4, this.user.pitch)); } this.fit(); }
  zoom(k) { this.user.zoom = Math.max(.35, Math.min(2.2, this.user.zoom * k)); this.fit(); }
  size(w, h, pad) { this.w = w; this.h = h; this.pad = pad; this.r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); this.r.setSize(w, h, false); lineScale(this.c.fov, h); this.c.aspect = w / h; this.fit(); this.cur = { ...this.to }; }
  place() {
    const a = this.cur, c = this.c; c.position.set(a.x + Math.sin(a.yaw) * Math.cos(a.pitch) * a.d, a.y + Math.sin(a.pitch) * a.d, a.z + Math.cos(a.yaw) * Math.cos(a.pitch) * a.d); c.lookAt(a.x, a.y, a.z);
    c.setViewOffset(this.w, this.h, (this.pad.r - this.pad.l) / 2, (this.pad.b - this.pad.t) / 2, this.w, this.h); c.updateMatrixWorld();
    const r = Math.min(70, Math.max(12, a.d * .42)); if (this.sr !== r) { const s = this.sun.shadow.camera; s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = 260; s.updateProjectionMatrix(); this.sr = r; } this.sun.target.position.set(a.x, 0, a.z); this.sun.position.set(a.x - 50, 100, a.z + 42);
  }
  tick(dt) {
    this.time += dt; let move = false; const k = 1 - Math.exp(-dt * 7); for (const q in this.to) { const e = this.to[q] - this.cur[q]; if (Math.abs(e) > .0005) { this.cur[q] += e * k; move = true; } }
    for (const a of this.anim.slice()) { a.t += dt; const f = Math.min(1, a.t / a.dur); a.f(f); if (f === 1) { this.anim.splice(this.anim.indexOf(a), 1); a.end?.(); } move = true; }
    const live = !calm && this.here, idle = live && live.length && this.time - (this.posed || 0) > Math.max(.045, (this.cost || 0) * 5); // 사람만 움직일 때는 천천히, 느린 기기에서는 더 드물게 그린다
    if (live && (move || idle || live.some(p => p.to))) { const q = 1 - Math.exp(-(this.time - (this.posed || 0)) * 6); for (const p of live) { const d = (p.to ? Math.atan2(p.to[0] - p.o.position.x, p.to[1] - p.o.position.z) : p.yaw) - p.o.rotation.y; p.o.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * q; p.pose(this.time); } this.posed = this.time; move = true; }
    if (this.held) { paint(this.held, this.held.userData.ok ? '#fff3cf' : this.held.userData.bad, this.held.userData.ok ? .18 : .55); }
    if (this.lit) { this.plan.material.uniforms.t.value = this.time; move = true; }
    if (!move && !this.dirty) return; this.dirty = Math.max(0, (this.dirty === true ? 2 : this.dirty || 0) - .5); this.place(); const t0 = performance.now(); this.r.render(this.s, this.c); this.cost = Math.min(.4, (this.cost || 0) * .8 + (performance.now() - t0) / 5000);
  }
  // 칸 좌표를 화면 좌표로
  screen(x, y, z) { const v = this.v.set(x + this.now.position.x, y + this.now.position.y, z + this.now.position.z).project(this.c); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h]; }
  cell() { const a = this.screen(0, 0, this.b.d / 2), b = this.screen(W, 0, this.b.d / 2); return Math.hypot(a[0] - b[0], a[1] - b[1]) / W; }
  hit(px, py) { this.ray.setFromCamera({ x: px / this.w * 2 - 1, y: 1 - py / this.h * 2 }, this.c); const h = this.ray.intersectObjects([...this.meshes.values()], false)[0]; return h ? h.object.userData.id : null; }
}

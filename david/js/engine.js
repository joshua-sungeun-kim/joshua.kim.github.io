// 렌더러, 후처리, 하늘, 조명, 파티클
import { T, G, V, clamp, lerp, rand } from './state.js';

// 해 방향으로 안개가 물드는 산란 효과를 모든 재질에 적용한다
T.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
varying float vFogDepth; varying vec3 vFogV;
#endif`;
T.ShaderChunk.fog_vertex = `#ifdef USE_FOG
vFogDepth = -mvPosition.z; vFogV = mvPosition.xyz;
#endif`;
T.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor; uniform vec3 uSunV; uniform vec3 uFogSun; varying float vFogDepth; varying vec3 vFogV;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear; uniform float fogFar;
#endif
#endif`;
T.ShaderChunk.fog_fragment = `#ifdef USE_FOG
#ifdef FOG_EXP2
float fogFactor = 1.0 - exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
#else
float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
#endif
float sunAmt = pow(max(dot(normalize(vFogV), uSunV), 0.0), 5.0);
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + uFogSun*sunAmt, fogFactor);
#endif`;

export const U = {
  uTime: { value: 0 }, uSunV: { value: V() }, uFogSun: { value: new T.Color(0) },
  uRim: { value: new T.Color(0) }, uPlayer: { value: V() }, uWind: { value: 1 },
};
export function fx(mat, patch) {
  mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); patch && patch(sh); };
  if (patch) mat.customProgramCacheKey = () => patch.toString();
  return mat;
}

export const canvas = document.getElementById('view');
export const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping;
export const scene = new T.Scene();
scene.fog = new T.FogExp2(0xffffff, .008);
export const camera = new T.PerspectiveCamera(55, 1, .1, 900);

export const sun = new T.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 190 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .06;
export const hemi = new T.HemisphereLight(0xffffff, 0x444444, 1);
scene.add(sun, sun.target, hemi);

/* 하늘 */
const skyU = {
  uTime: U.uTime, top: { value: new T.Color() }, mid: { value: new T.Color() }, low: { value: new T.Color() },
  sunC: { value: new T.Color() }, cloudC: { value: new T.Color() }, dir: { value: V(0, 1, 0) },
  cloud: { value: .5 }, stars: { value: 0 }, disc: { value: 1 },
};
const sky = new T.Mesh(new T.SphereGeometry(700, 48, 24), new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 d; uniform vec3 top,mid,low,sunC,cloudC,dir; uniform float cloud,stars,disc,uTime;
  float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.07+3.1; a*=.5; } return s; }
  void main(){ vec3 v=normalize(d); float y=max(v.y,0.);
    vec3 c=mix(low,mid,smoothstep(0.,.22,y)); c=mix(c,top,smoothstep(.12,.75,y));
    float s=max(dot(v,normalize(dir)),0.);
    c+=sunC*(pow(s,6.)*.16+pow(s,48.)*.5);
    c+=sunC*smoothstep(.9992,.9996,s)*9.*disc;
    if(stars>0.){ vec2 q=v.xz/(v.y+.35)*70.; vec2 id=floor(q); float r=h(id); vec2 o=fract(q)-.5-(vec2(h(id+7.),h(id+3.))-.5)*.6;
      c+=vec3(.8,.9,1.)*stars*step(.86,r)*smoothstep(.09*r,0.,length(o))*(1.2+sin(uTime*2.+r*90.)*.6)*smoothstep(.03,.2,v.y); }
    vec2 p=v.xz/(v.y+.16)*1.3+uTime*.006; float f=fb(p+fb(p*1.7)*.7);
    float m=smoothstep(1.-cloud,1.-cloud+.32,f+.12)*smoothstep(.0,.16,v.y);
    float lit=clamp(1.-(fb(p+normalize(dir).xz*.18)-f)*-3.,.25,1.6);
    c=mix(c,cloudC*lit+sunC*pow(s,8.)*.7,m*.88);
    gl_FragColor=vec4(c,1.); }`,
}));
sky.frustumCulled = false; sky.renderOrder = -10;
scene.add(sky);

const P = o => Object.assign({ cloud: .5, stars: 0, disc: 1, rays: .5, exposure: 1 }, o);
export const SKIES = {
  morning: P({ sun: [.55, .34, -.76], top: 0x2f74b5, mid: 0x9cc3dc, low: 0xffd7a1, sunC: 0xffc070, cloudC: 0xfff1dc, fog: 0xc3cbb9, fogSun: 0x86602a, dens: .0052, light: 0xffd6a0, power: 3.5, hemiS: 0xa9cdf0, hemiG: 0x71803c, hemi: 1.25, rim: 0x5c4424, rays: .55 }),
  dusk: P({ sun: [-.6, .13, -.78], top: 0x27336e, mid: 0xa9738a, low: 0xff9d52, sunC: 0xff7a30, cloudC: 0xd98a86, fog: 0xa87d6c, fogSun: 0x7a3a10, dens: .007, light: 0xff9a58, power: 2.9, hemiS: 0x8a7fb8, hemiG: 0x5a4636, hemi: 1.1, rim: 0x6b3416, stars: .25, rays: .7 }),
  night: P({ sun: [.35, .72, -.5], top: 0x050b1f, mid: 0x0d1d3e, low: 0x1d3458, sunC: 0x9dbdf0, cloudC: 0x1b2a4a, fog: 0x14243f, fogSun: 0x0a1424, dens: .016, light: 0x8fb4f5, power: 1.5, hemiS: 0x4a6cae, hemiG: 0x2a2838, hemi: 1.25, rim: 0x1f3a66, stars: 1, cloud: .38, rays: .3, exposure: 1.15 }),
  elah: P({ sun: [-.86, .4, .16], top: 0x3c5f86, mid: 0x93a8ae, low: 0xf0d6a0, sunC: 0xffd48a, cloudC: 0xb9b2a6, fog: 0xbdb9a2, fogSun: 0x7a5a26, dens: .005, light: 0xffdfae, power: 3.6, hemiS: 0x9fb8cc, hemiG: 0x7c6a40, hemi: 1.1, rim: 0x4d3b1f, cloud: .62, rays: .6 }),
  glory: P({ sun: [.05, .36, -1], top: 0x4a7fb5, mid: 0xf2c58e, low: 0xffe3a8, sunC: 0xffc868, cloudC: 0xffe0b8, fog: 0xf0cf94, fogSun: 0x7a5414, dens: .0075, light: 0xffd08a, power: 3.8, hemiS: 0xf0d0b0, hemiG: 0x8a7440, hemi: 1.3, rim: 0x80602c, rays: .85 }),
};
const cur = {}; const COLS = ['top', 'mid', 'low', 'sunC', 'cloudC', 'fog', 'fogSun', 'light', 'hemiS', 'hemiG', 'rim'], NUMS = ['cloud', 'stars', 'disc', 'rays', 'exposure', 'dens', 'power', 'hemi'];
let skyTween = null;
const sunDir = V();
const pmrem = new T.PMREMGenerator(renderer); const envScene = new T.Scene(); let envRT = null;
function bakeEnv() { // 갑옷과 물에 하늘이 비치도록 환경맵을 굽는다
  const d = skyU.disc.value; skyU.disc.value = 0; envScene.add(sky);
  const rt = pmrem.fromScene(envScene, 0, .1, 1000); scene.add(sky); skyU.disc.value = d;
  scene.environment = rt.texture; scene.environmentIntensity = .35; envRT?.dispose(); envRT = rt;
}
function applySky() {
  sunDir.copy(cur.sun).normalize(); skyU.dir.value.copy(sunDir);
  for (const k of ['top', 'mid', 'low', 'sunC', 'cloudC']) skyU[k].value.copy(cur[k]);
  for (const k of ['cloud', 'stars', 'disc']) skyU[k].value = cur[k];
  scene.fog.color.copy(cur.fog); scene.fog.density = cur.dens; U.uFogSun.value.copy(cur.fogSun); U.uRim.value.copy(cur.rim);
  sun.color.copy(cur.light); sun.intensity = cur.power; hemi.color.copy(cur.hemiS); hemi.groundColor.copy(cur.hemiG); hemi.intensity = cur.hemi;
  grade.uniforms.rays.value = cur.rays; renderer.toneMappingExposure = cur.exposure;
}
export function setSky(name, secs = 0) {
  const s = SKIES[name], to = { sun: V(...s.sun) };
  for (const k of COLS) to[k] = new T.Color(s[k]); for (const k of NUMS) to[k] = s[k];
  if (!secs || !cur.sun) { Object.assign(cur, to); skyTween = null; applySky(); bakeEnv(); return; }
  const from = { sun: cur.sun.clone() }; for (const k of COLS) from[k] = cur[k].clone(); for (const k of NUMS) from[k] = cur[k];
  skyTween = { from, to, t: 0, secs };
}

/* 후처리: 블룸, 빛내림, 색보정, 비네트 */
let composer, bloom;
const grade = new T.ShaderPass({
  uniforms: { tDiffuse: { value: null }, sunP: { value: V() }, rays: { value: .5 }, time: { value: 0 }, hurt: { value: 0 }, grace: { value: 0 }, focus: { value: 0 }, asp: { value: 1 } },
  vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 v; uniform sampler2D tDiffuse; uniform vec3 sunP; uniform float rays,time,hurt,grace,focus,asp;
  float r(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  void main(){ vec2 q=v-.5; float e=dot(q,q); vec3 c=texture2D(tDiffuse,v).rgb;
    float ca=(focus*.006+hurt*.01)*e*4.; if(ca>.0003){ c.r=texture2D(tDiffuse,v+q*ca).r; c.b=texture2D(tDiffuse,v-q*ca).b; }
    float k=rays*sunP.z;
    #ifdef RAYS
    if(k>.01){ vec2 st=(sunP.xy-v)/22.*.85; vec2 p=v+st*r(v*100.+fract(time)); float w=1.; vec3 a=vec3(0.);
      for(int i=0;i<22;i++){ vec3 s=min(texture2D(tDiffuse,p).rgb,vec3(4.)); a+=max(s-.85,0.)*w; w*=.94; p+=st; }
      c+=a*k*.055*(1.-smoothstep(.2,1.1,length((sunP.xy-v)*vec2(asp,1.)))); }
    #endif
    float l=dot(c,vec3(.299,.587,.114));
    c=mix(vec3(l),c,1.12-hurt*.6-focus*.25);
    c=mix(c*vec3(.93,.99,1.08),c*vec3(1.05,1.,.93),smoothstep(.05,.8,l));
    c*=1.-e*(1.05+focus*1.4); c+=vec3(.5,.03,.01)*hurt*e*1.6; c+=vec3(1.,.72,.28)*grace*(.12+e*.7);
    c+=(r(v+fract(time))-.5)*.018*(.3+l);
    gl_FragColor=vec4(max(c,0.),1.); }`,
});
export const post = grade.uniforms;

const TIERS = { low: { pr: .75, shadow: 1024, msaa: 0, rays: false, grass: 20000 }, medium: { pr: 1, shadow: 1536, msaa: 2, rays: true, grass: 62000 }, high: { pr: 1.5, shadow: 2048, msaa: 4, rays: true, grass: 120000 } };
export const quality = { tier: null, auto: 1 };
export function setQuality() {
  const q = G.save.quality; const coarse = matchMedia('(pointer:coarse)').matches;
  quality.name = q === 'auto' ? (coarse ? 'low' : 'medium') : q; quality.tier = TIERS[quality.name]; quality.auto = 1;
  sun.shadow.mapSize.set(quality.tier.shadow, quality.tier.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null;
  composer?.dispose();
  composer = new T.EffectComposer(renderer, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: quality.tier.msaa }));
  bloom ||= new T.UnrealBloomPass(new T.Vector2(256, 256), .42, .75, .92);
  grade.material.defines = quality.tier.rays ? { RAYS: 1 } : {}; grade.material.needsUpdate = true;
  for (const p of [new T.RenderPass(scene, camera), bloom, grade, new T.OutputPass()]) composer.addPass(p);
  resize();
}
export function resize() {
  const w = innerWidth, h = innerHeight; if (!w || !h || !composer) return;
  const pr = Math.min(devicePixelRatio, quality.tier.pr) * quality.auto;
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix(); post.asp.value = w / h;
}
addEventListener('resize', resize);

// 프레임이 떨어지면 해상도를 낮추고, 여유가 생기면 다시 올린다
let slowFrames = 0, fastFrames = 0;
export function watchFrame(ms) {
  if (G.save.quality !== 'auto' || document.hidden || ms > 400) return;
  if (ms > 24) { slowFrames++; fastFrames = 0; } else { fastFrames++; slowFrames = Math.max(0, slowFrames - .5); }
  if (slowFrames > 50 && quality.auto > .5) { quality.auto -= .125; slowFrames = 0; resize(); }
  if (fastFrames > 900 && quality.auto < 1) { quality.auto += .125; fastFrames = 0; resize(); }
}

/* 파티클 */
const N = 900, pool = Array.from({ length: N }, () => ({ life: 0 })); let head = 0;
const pg = new T.BufferGeometry(), pPos = new Float32Array(N * 3), pCol = new Float32Array(N * 4), pSize = new Float32Array(N * 2);
pg.setAttribute('position', new T.BufferAttribute(pPos, 3)); pg.setAttribute('col', new T.BufferAttribute(pCol, 4)); pg.setAttribute('siz', new T.BufferAttribute(pSize, 2));
const points = new T.Points(pg, new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { sc: { value: 1 } },
  vertexShader: 'attribute vec4 col; attribute vec2 siz; varying vec4 c; varying float a; uniform float sc; void main(){ c=col; a=siz.y; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=clamp(siz.x*sc/max(-m.z,.2),0.,260.); }',
  fragmentShader: 'varying vec4 c; varying float a; void main(){ float d=length(gl_PointCoord-.5)*2.; float m=smoothstep(1.,.1,d)*c.a; if(m<.004) discard; gl_FragColor=vec4(c.rgb*m,m*(1.-a)); }',
}));
points.frustumCulled = false; points.renderOrder = 5; scene.add(points);
const tmpC = new T.Color();
export function puff(pos, n, o = {}) {
  const { color = 0xc9b28a, size = .5, life = .8, speed = 2, up = 1, add = 0, grav = 0, alpha = .5, spread = .2, grow = 1 } = o;
  tmpC.set(color);
  for (let i = 0; i < n; i++) {
    const p = pool[head = (head + 1) % N], a = rand(6.283), s = rand(.2, 1) * speed;
    Object.assign(p, { x: pos.x + rand(-spread, spread), y: pos.y + rand(-spread, spread), z: pos.z + rand(-spread, spread), vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(.2, 1) * up, life: 1, dl: 1 / (life * rand(.6, 1.3)), size: size * rand(.6, 1.3), add, grav, alpha, grow, r: tmpC.r, g: tmpC.g, b: tmpC.b });
  }
}
function updateParticles(dt) {
  for (let i = 0; i < N; i++) {
    const p = pool[i]; if (p.life <= 0) { pSize[i * 2] = 0; continue; }
    p.life -= p.dl * dt; p.vy -= p.grav * dt; const f = Math.exp(-1.6 * dt); p.vx *= f; p.vz *= f;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const l = Math.max(p.life, 0);
    pPos.set([p.x, p.y, p.z], i * 3); pCol.set([p.r, p.g, p.b, p.alpha * Math.min(1, l * 2) * (p.add ? 1 : l)], i * 4);
    pSize[i * 2] = p.size * lerp(p.grow, 1, l); pSize[i * 2 + 1] = p.add;
  }
  for (const k in pg.attributes) pg.attributes[k].needsUpdate = true;
  points.material.uniforms.sc.value = renderer.domElement.height / Math.tan(camera.fov * Math.PI / 360) * .5;
}

/* 충격파 고리 */
const rings = Array.from({ length: 5 }, () => {
  const m = new T.Mesh(new T.RingGeometry(.86, 1, 72).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: false }));
  m.visible = false; scene.add(m); return { m, t: 0 };
}); let ringI = 0;
export function ring(pos, r, secs, color) {
  const o = rings[ringI = (ringI + 1) % rings.length]; Object.assign(o, { t: 0, r, secs }); o.m.material.color.set(color); o.m.position.set(pos.x, pos.y + .18, pos.z); o.m.visible = true;
}

export let shakeAmt = 0;
export const shake = v => { shakeAmt = Math.max(shakeAmt, v); };
const proj = V();
export function updateEngine(dt) {
  U.uTime.value += dt; post.time.value = U.uTime.value;
  if (skyTween) {
    const k = skyTween; k.t += dt; const t = clamp(k.t / k.secs), e = t * t * (3 - 2 * t);
    cur.sun.lerpVectors(k.from.sun, k.to.sun, e); for (const c of COLS) cur[c].lerpColors(k.from[c], k.to[c], e); for (const n of NUMS) cur[n] = lerp(k.from[n], k.to[n], e);
    applySky(); if (t >= 1) { skyTween = null; bakeEnv(); }
  }
  post.hurt.value = Math.max(0, post.hurt.value - dt * 1.6); post.grace.value = Math.max(0, post.grace.value - dt * .6);
  for (const o of rings) if (o.m.visible) { o.t += dt; const t = o.t / o.secs; if (t >= 1) { o.m.visible = false; continue; } o.m.scale.setScalar(Math.max(.01, o.r * t)); o.m.material.opacity = (1 - t) * .85; }
  shakeAmt = Math.max(0, shakeAmt - dt * 1.8);
  updateParticles(dt);
}
const right = V(), snap = V();
export function render(focus) {
  sky.position.copy(camera.position);
  // 그림자 카메라를 텍셀 단위로 맞춰 움직일 때 가장자리가 떨리지 않게 한다
  const step = 68 / quality.tier.shadow * 4; snap.copy(focus).divideScalar(step).round().multiplyScalar(step);
  sun.target.position.copy(snap); sun.position.copy(snap).addScaledVector(sunDir, 90);
  camera.updateMatrixWorld();
  U.uSunV.value.copy(sunDir).transformDirection(camera.matrixWorldInverse);
  proj.copy(sunDir).multiplyScalar(500).add(camera.position).project(camera);
  const facing = right.copy(sunDir).dot(camera.getWorldDirection(snap));
  post.sunP.value.set(proj.x * .5 + .5, proj.y * .5 + .5, clamp((facing - .25) * 2.2));
  composer.render();
}
export const compile = () => renderer.compile(scene, camera);

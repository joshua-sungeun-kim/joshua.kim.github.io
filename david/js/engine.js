// 렌더러, 후처리, 하늘, 조명, 파티클
import { T, G, V, clamp, lerp, rand } from './state.js';
import { A } from './assets.js';
import { PaintPass } from './paint.js';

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
  uRim: { value: new T.Color(0) }, uPlayer: { value: V() }, uField: { value: V() }, uWind: { value: 1 }, uSunC: { value: new T.Color(0) },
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
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 190 });
sun.shadow.bias = -.0003; sun.shadow.normalBias = .035; sun.shadow.radius = 1.6;
export const hemi = new T.HemisphereLight(0xffffff, 0x444444, 1);
scene.add(sun, sun.target, hemi);

/* 하늘: 실제로 촬영한 파노라마를 배경으로 쓰고, 같은 하늘로 모든 물체를 비춘다 */
const skyU = { m0: { value: null }, m1: { value: null }, r0: { value: 0 }, r1: { value: 0 }, k: { value: 0 }, g0: { value: 1 }, g1: { value: 1 }, hz: { value: new T.Color() }, stars: { value: 0 }, uTime: U.uTime };
const sky = new T.Mesh(new T.SphereGeometry(700, 48, 24), new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 d; uniform sampler2D m0,m1; uniform float r0,r1,k,g0,g1,stars,uTime; uniform vec3 hz;
  float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  vec3 s(sampler2D m,vec3 v,float r){ float y=min((.5-asin(clamp(v.y,-.12,1.))/3.14159265)/.54,.985); return textureLod(m,vec2((atan(v.z,v.x)+r)/6.2831853+.5,1.-y),0.).rgb; }
  void main(){ vec3 v=normalize(d); vec3 c=s(m0,v,r0)*g0; if(k>0.) c=mix(c,s(m1,v,r1)*g1,k);
    if(stars>0.){ vec2 q=v.xz/(v.y+.35)*80.; vec2 id=floor(q); float r=h(id); vec2 o=fract(q)-.5-(vec2(h(id+7.),h(id+3.))-.5)*.6; c+=vec3(.8,.9,1.)*stars*step(.9,r)*(1.-smoothstep(0.,.07*r,length(o)))*(1.+sin(uTime*2.+r*90.)*.5)*smoothstep(.05,.3,v.y); }
    c=mix(hz,c,smoothstep(-.015,.075,v.y)); gl_FragColor=vec4(c,1.); }`,
}));
sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

// az: 사진 속 해의 가로 위치. env: 환경광 세기. gain: 배경 밝기
const P = o => Object.assign({ stars: 0, rays: .4, exposure: 1, hemi: 0, hemiS: 0xffffff, hemiG: 0x444444, rim: 0, env: 1, gain: 1 }, o);
export const SKIES = {
  morning: P({ sun: [.55, .36, -.76], az: .6382, fog: 0xbfcdc6, fogSun: 0x5a4424, dens: .0042, light: 0xffe2b8, power: 4.6, env: 1, gain: 1.25 }),
  dusk: P({ sun: [-.6, .17, -.78], az: .605, fog: 0x8d7a6c, fogSun: 0x6a3a14, dens: .006, light: 0xffa765, power: 4, env: .8, gain: 1.1, rays: .6 }),
  night: P({ sun: [.35, .72, -.5], az: .6011, fog: 0x101a2c, fogSun: 0x050a14, dens: .015, light: 0x9dbcf5, power: 2.3, env: .3, gain: .17, stars: .7, rays: .15, hemi: .5, hemiS: 0x3c5890, hemiG: 0x1c1a26, rim: 0x0c1830, exposure: 1.15 }),
  elah: P({ sun: [-.86, .4, .16], az: .6001, fog: 0xb0a78f, fogSun: 0x5a4420, dens: .0042, light: 0xffe6bf, power: 4.6, env: .8, gain: 1.2 }),
  glory: P({ sun: [.05, .36, -1], az: .5991, fog: 0xc2b08e, fogSun: 0x7a5a20, dens: .0058, light: 0xffd9a0, power: 4.8, env: .85, gain: 1.35, rays: .6 }),
};
const cur = {}; const COLS = ['fog', 'fogSun', 'light', 'hemiS', 'hemiG', 'rim'], NUMS = ['stars', 'rays', 'exposure', 'dens', 'power', 'hemi', 'env'];
let skyTween = null;
const sunDir = V(), pmrem = new T.PMREMGenerator(renderer), envs = {};
const turn = s => (s.az - .5) * Math.PI * 2 - Math.atan2(s.sun[2], s.sun[0]);
function useEnv(name) { envs[name] ||= pmrem.fromEquirectangular(A.sky[name].env).texture; scene.environment = envs[name]; scene.environmentRotation.set(0, turn(SKIES[name]), 0); }
function applySky() {
  sunDir.copy(cur.sun).normalize(); skyU.hz.value.copy(cur.fog); skyU.stars.value = cur.stars;
  scene.fog.color.copy(cur.fog); scene.fog.density = cur.dens; U.uFogSun.value.copy(cur.fogSun); U.uRim.value.copy(cur.rim); U.uSunC.value.copy(cur.light).multiplyScalar(cur.power);
  sun.color.copy(cur.light); sun.intensity = cur.power; hemi.color.copy(cur.hemiS); hemi.groundColor.copy(cur.hemiG); hemi.intensity = cur.hemi; scene.environmentIntensity = cur.env;
  grade.uniforms.rays.value = cur.rays; renderer.toneMappingExposure = cur.exposure;
}
export function setSky(name, secs = 0) {
  const s = SKIES[name], to = { sun: V(...s.sun) }; for (const k of COLS) to[k] = new T.Color(s[k]); for (const k of NUMS) to[k] = s[k]; const m = A.sky[name].map;
  if (!secs || !cur.sun) { Object.assign(cur, to); skyTween = null; skyU.m0.value = skyU.m1.value = m; skyU.r0.value = turn(s); skyU.g0.value = s.gain; skyU.k.value = 0; applySky(); useEnv(name); return; }
  const from = { sun: cur.sun.clone() }; for (const k of COLS) from[k] = cur[k].clone(); for (const k of NUMS) from[k] = cur[k];
  skyU.m1.value = m; skyU.r1.value = turn(s); skyU.g1.value = s.gain; skyU.k.value = 0; skyTween = { from, to, t: 0, secs, name };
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
    c=mix(vec3(l),c,1.06-hurt*.6-focus*.25);
    c=mix(c*vec3(.96,1.,1.05),c*vec3(1.03,1.,.96),smoothstep(.05,.8,l));
    c*=1.-e*(.7+focus*1.6); c+=vec3(.5,.03,.01)*hurt*e*1.6; c+=vec3(1.,.72,.28)*grace*(.12+e*.7);
    c+=(r(v+fract(time))-.5)*.018*(.3+l);
    gl_FragColor=vec4(max(c,0.),1.); }`,
});
export const post = grade.uniforms;
// 깊이만으로 계산하는 접촉 그늘. 풀과 나뭇잎처럼 구멍 뚫린 면에도 그대로 쓸 수 있다
const ao = new T.ShaderPass({
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, px: { value: new T.Vector2() }, pr: { value: new T.Vector4() }, dens: { value: .005 } },
  vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 v; uniform sampler2D tDiffuse; uniform highp sampler2D tDepth; uniform vec2 px; uniform vec4 pr; uniform float dens;
  float lz(vec2 u){ float d=texture2D(tDepth,u).x*2.-1.; return 2.*pr.x*pr.y/(pr.y+pr.x-d*(pr.y-pr.x)); }
  vec3 P(vec2 u){ float z=lz(u); return vec3((u*2.-1.)*pr.zw*z,-z); }
  void main(){ vec4 c=texture2D(tDiffuse,v); if(!(c.r+c.g+c.b<1e4)) c=vec4(0.,0.,0.,1.); vec3 p=P(v); float z=-p.z;
    if(z<90.){ vec3 dx1=P(v+vec2(px.x,0.))-p,dx2=p-P(v-vec2(px.x,0.)),dy1=P(v+vec2(0.,px.y))-p,dy2=p-P(v-vec2(0.,px.y));
      vec3 n=normalize(cross(abs(dx1.z)<abs(dx2.z)?dx1:dx2,abs(dy1.z)<abs(dy2.z)?dy1:dy2));
      float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853,o=0.; float R=clamp(.55/z/pr.w*.5,px.y*3.,.12);
      for(int i=0;i<AON;i++){ float f=(float(i)+.5)/float(AON); float t=a+float(i)*2.3999632; vec2 u=v+vec2(cos(t)*pr.w/pr.z,sin(t))*R*sqrt(f); vec3 q=P(u)-p; float l=length(q); o+=max(dot(q/l,n)-.12,0.)*smoothstep(1.3,.25,l); }
      c.rgb*=mix(1.,clamp(1.-o/float(AON)*2.1,.25,1.),exp(-dens*dens*z*z)*smoothstep(90.,60.,z)); }
    gl_FragColor=c; }`,
});
const aoRender = ao.render; ao.render = function (r, w, rd, ...a) { const q = this.uniforms; q.tDepth.value = rd.depthTexture; q.px.value.set(1 / rd.width, 1 / rd.height); const h = Math.tan(camera.fov * Math.PI / 360); q.pr.value.set(camera.near, camera.far, h * camera.aspect, h); q.dens.value = scene.fog.density; aoRender.call(this, r, w, rd, ...a); };

export const paint = new PaintPass(camera);
const TIERS = { low: { pr: .8, shadow: 1024, msaa: 0, rays: false, grass: 7000, ao: 0 }, medium: { pr: 1, shadow: 2048, msaa: 4, rays: true, grass: 26000, ao: 9 }, high: { pr: 1.5, shadow: 4096, msaa: 4, rays: true, grass: 56000, ao: 16 } };
export const quality = { tier: null, auto: 1 };
export function setQuality() {
  const q = G.save.quality; const coarse = matchMedia('(pointer:coarse)').matches;
  quality.name = q === 'auto' ? (coarse ? 'low' : 'medium') : q; quality.tier = TIERS[quality.name]; quality.auto = 1;
  sun.shadow.mapSize.set(quality.tier.shadow, quality.tier.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null;
  composer?.dispose();
  composer = new T.EffectComposer(renderer, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: quality.tier.msaa, depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType) }));
  bloom ||= new T.UnrealBloomPass(new T.Vector2(256, 256), .22, .7, 1);
  grade.material.defines = quality.tier.rays ? { RAYS: 1 } : {}; grade.material.needsUpdate = true;
  ao.material.defines = { AON: quality.tier.ao || 1 }; ao.material.needsUpdate = true; ao.enabled = quality.tier.ao > 0;
  const base = new T.RenderPass(scene, camera), draw = base.render; base.render = function (r, w, rd, ...a) { draw.call(this, r, w, rd, ...a); paint.grabDepth(r, rd.depthTexture); };
  paint.enabled = G.save.look !== 'real'; paint.setDetail({ low: 2, medium: 4, high: 4 }[quality.name]);
  for (const p of [base, ao, bloom, grade, new T.OutputPass(), paint]) composer.addPass(p);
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
    skyU.k.value = e; if (e > .5 && !k.env) { k.env = true; useEnv(k.name); } applySky(); if (t >= 1) { skyU.m0.value = skyU.m1.value; skyU.r0.value = skyU.r1.value; skyU.g0.value = skyU.g1.value; skyU.k.value = 0; skyTween = null; }
  }
  post.hurt.value = Math.max(0, post.hurt.value - dt * 1.6); post.grace.value = Math.max(0, post.grace.value - dt * .6);
  for (const o of rings) if (o.m.visible) { o.t += dt; const t = o.t / o.secs; if (t >= 1) { o.m.visible = false; continue; } o.m.scale.setScalar(Math.max(.01, o.r * t)); o.m.material.opacity = (1 - t) * .85; }
  shakeAmt = Math.max(0, shakeAmt - dt * 1.8);
  updateParticles(dt);
}
const right = V(), snap = V();
export function render(focus) { camera.getWorldDirection(U.uField.value).setY(0).normalize().multiplyScalar(quality.tier.grass > 40000 ? 23 : quality.tier.grass > 20000 ? 17 : 10).add(camera.position); // 풀밭은 늘 카메라 앞쪽에 깔린다
 
  sky.position.copy(camera.position);
  // 그림자 카메라를 텍셀 단위로 맞춰 움직일 때 가장자리가 떨리지 않게 한다
  const step = 60 / quality.tier.shadow * 4; snap.copy(focus).divideScalar(step).round().multiplyScalar(step);
  sun.target.position.copy(snap); sun.position.copy(snap).addScaledVector(sunDir, 90);
  camera.updateMatrixWorld();
  U.uSunV.value.copy(sunDir).transformDirection(camera.matrixWorldInverse);
  proj.copy(sunDir).multiplyScalar(500).add(camera.position).project(camera);
  const facing = right.copy(sunDir).dot(camera.getWorldDirection(snap));
  post.sunP.value.set(proj.x * .5 + .5, proj.y * .5 + .5, clamp((facing - .25) * 2.2));
  composer.render();
}
export const compile = () => renderer.compile(scene, camera);

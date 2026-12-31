// 렌더러, 하늘, 조명, 후처리
import { T, V, U, clamp, lerp, smooth } from './land.js';
import { A } from './assets.js';

export const touch = matchMedia('(pointer: coarse)').matches;
export const renderer = new T.WebGLRenderer({ canvas: document.getElementById('view'), antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.info.autoReset = false;
export const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .15, 1100); scene.fog = new T.FogExp2(0xffffff, .008);
export const tier = touch ? { pr: 1.1, shadow: 1024, msaa: 2, ao: 0, rays: false, grass: 9000, far: .6 } : { pr: 1.25, shadow: 2048, msaa: 4, ao: 9, rays: true, grass: 34000, far: 1 };

const sun = new T.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.setScalar(tier.shadow); Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 190 }); sun.shadow.bias = -.0003; sun.shadow.normalBias = .04; sun.shadow.radius = 1.6; scene.add(sun, sun.target);

/* 하늘: 촬영한 파노라마 세 장을 비 오는 날, 해질녘, 맑은 날 순서로 겹쳐 잇는다. az는 사진 속 해의 가로 위치 */
const SKY = ['rain', 'gold', 'clear'], AZ = [.4668, .6128, .5947], WAZ = Math.atan2(-.5, -.72);
const skyU = { m0: { value: null }, m1: { value: null }, m2: { value: null }, w: { value: V(1) }, g: { value: V(.62, 1.05, 1.02) }, r: { value: V(...AZ.map(a => (a - .5) * Math.PI * 2 - WAZ)) }, hz: { value: new T.Color() }, sat: { value: 1 } };
const dome = new T.Mesh(new T.SphereGeometry(900, 48, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 d; uniform sampler2D m0,m1,m2; uniform vec3 w,g,r,hz;
    vec3 s(sampler2D m,vec3 v,float a){ float y=min((.5-asin(clamp(v.y,-.12,1.))/3.14159265)/.54,.985); return textureLod(m,vec2((atan(v.z,v.x)+a)/6.2831853+.5,1.-y),0.).rgb; }
    void main(){ vec3 v=normalize(d),c=vec3(0.); if(w.x>.003) c+=s(m0,v,r.x)*g.x*w.x; if(w.y>.003) c+=s(m1,v,r.y)*g.y*w.y; if(w.z>.003) c+=s(m2,v,r.z)*g.z*w.z; gl_FragColor=vec4(mix(hz,c,smoothstep(-.01,.14,v.y)),1.); }` }));
dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);
// 같은 하늘로 모든 물체를 비춘다. 하늘 사이를 여덟 단계로 미리 섞어 둔다
const pmrem = new T.PMREMGenerator(renderer), envs = []; let envAt = -1;
const weights = p => { const a = 1 - smooth(.13, .3, p), c = smooth(.42, .66, p); return [a, 1 - a - c, c]; };
const ENV = [.05, .19, .24, .36, .5, .54, .59, .8];
function envOf(i) {
  if (envs[i]) return envs[i]; const wt = weights(ENV[i]), w = A.sky.rain.w, h = A.sky.rain.h, d = new Uint16Array(w * h * 4), hf = T.DataUtils.toHalfFloat, base = AZ[2];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = ((h - 1 - y) * w + x) * 4; for (let c = 0; c < 3; c++) { let v = 0; for (let k = 0; k < 3; k++) if (wt[k] > .003) { const sx = ((x + Math.round((AZ[k] - base) * w)) % w + w) % w; v += A.sky[SKY[k]].env[(y * w + sx) * 3 + c] * wt[k]; } d[o + c] = hf(v); } d[o + 3] = 15360; }
  const t = new T.DataTexture(d, w, h, T.RGBAFormat, T.HalfFloatType, T.EquirectangularReflectionMapping, T.RepeatWrapping, T.ClampToEdgeWrapping, T.LinearFilter, T.LinearFilter); t.needsUpdate = true; return envs[i] = pmrem.fromEquirectangular(t).texture;
}
// [진행도, 안개색, 안개에 번지는 햇빛, 안개 농도, 햇빛색, 세기, 해 높이(라디안), 환경광, 노출, 빛내림]
const S = [[0, 0x8b979d, 0x000000, .0125, 0xc9d6e2, 1.3, 1.05, .95, 1.12, 0], [.13, 0x97a0a2, 0x0a0a08, .011, 0xd6dade, 1.4, .95, .95, 1.08, .1], [.3, 0xc7b098, 0x7a4418, .0062, 0xffbe82, 4.3, .36, .74, 1, .75], [.44, 0xc9bda6, 0x6a4a20, .005, 0xffd3a0, 4.6, .5, .8, 1, .6], [.66, 0xb9cfda, 0x3a3018, .0036, 0xfff0d8, 4.4, .8, .9, 1, .35], [1, 0xb4d0e2, 0x33301c, .0027, 0xfff3df, 4.6, .92, .95, 1.02, .35]].map(r => r.map((v, i) => i && (i < 3 || i === 4) ? new T.Color(v) : v));
const dir = V(), c0 = new T.Color();
export function light(p, focus) {
  if (!skyU.m0.value) SKY.forEach((n, i) => { skyU['m' + i].value = A.sky[n].map; });
  let i = 0; while (i < S.length - 2 && p > S[i + 1][0]) i++; const a = S[i], b = S[i + 1], k = smooth(0, 1, (p - a[0]) / (b[0] - a[0])), L = n => lerp(a[n], b[n], k);
  scene.fog.color.lerpColors(a[1], b[1], k); U.uFogSun.value.lerpColors(a[2], b[2], k); scene.fog.density = L(3); sun.color.lerpColors(a[4], b[4], k); sun.intensity = L(5); scene.environmentIntensity = L(7); renderer.toneMappingExposure = L(8); grade.uniforms.rays.value = L(9);
  const w = weights(p); skyU.w.value.set(...w); skyU.hz.value.copy(scene.fog.color); const el = L(6); dir.set(Math.cos(WAZ) * Math.cos(el), Math.sin(el), Math.sin(WAZ) * Math.cos(el));
  let e = 0; ENV.forEach((v, n) => { if (Math.abs(v - p) < Math.abs(ENV[e] - p)) e = n; }); if (e !== envAt) { envAt = e; scene.environment = envOf(e); scene.environmentRotation.set(0, skyU.r.value.z, 0); }
  const t = 60 / tier.shadow; sun.target.position.set(Math.round(focus.x / t) * t, focus.y, Math.round(focus.z / t) * t); sun.position.copy(sun.target.position).addScaledVector(dir, 90); dome.position.copy(cam.position);
  U.uSunV.value.copy(dir).transformDirection(cam.matrixWorldInverse); U.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity);
  const q = V().copy(cam.position).addScaledVector(dir, 500).project(cam); grade.uniforms.sunP.value.set((q.x + 1) / 2, (q.y + 1) / 2, q.z < 1 && Math.abs(q.x) < 1.6 && Math.abs(q.y) < 1.6 ? smooth(1.6, .8, Math.max(Math.abs(q.x), Math.abs(q.y))) : 0);
}

/* 후처리: 접촉 그늘, 번짐, 빛내림, 색보정 */
const grade = new T.ShaderPass({
  uniforms: { tDiffuse: { value: null }, sunP: { value: V() }, rays: { value: 0 }, time: U.uTime, asp: { value: 1 }, flash: { value: 0 } },
  vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 v; uniform sampler2D tDiffuse; uniform vec3 sunP; uniform float rays,time,asp,flash;
  float r(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  void main(){ vec2 q=v-.5; float e=dot(q,q); vec3 c=texture2D(tDiffuse,v).rgb; if(!(c.r+c.g+c.b<1e4)) c=vec3(0.);
    #ifdef RAYS
    float k=rays*sunP.z; if(k>.01){ vec2 st=(sunP.xy-v)/20.*.85,p=v+st*r(v*100.+fract(time)); float w=1.; vec3 a=vec3(0.); for(int i=0;i<20;i++){ a+=max(min(texture2D(tDiffuse,p).rgb,vec3(4.))-.85,0.)*w; w*=.94; p+=st; } c+=a*k*.055*(1.-smoothstep(.2,1.1,length((sunP.xy-v)*vec2(asp,1.)))); }
    #endif
    float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,1.08); c=mix(c*vec3(.95,1.,1.06),c*vec3(1.03,1.,.96),smoothstep(.04,.8,l)); c*=1.-e*.62; c+=vec3(1.,.85,.55)*flash*(.05+e*.5); c+=(r(v+fract(time))-.5)*.014*(.3+l); gl_FragColor=vec4(max(c,0.),1.); }`,
});
if (tier.rays) grade.material.defines = { RAYS: 1 }; export const flash = grade.uniforms.flash;
const ao = new T.ShaderPass({
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, px: { value: new T.Vector2() }, pr: { value: new T.Vector4() }, dens: { value: .005 } },
  vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 v; uniform sampler2D tDiffuse; uniform highp sampler2D tDepth; uniform vec2 px; uniform vec4 pr; uniform float dens;
  float lz(vec2 u){ float d=texture2D(tDepth,u).x*2.-1.; return 2.*pr.x*pr.y/(pr.y+pr.x-d*(pr.y-pr.x)); } vec3 P(vec2 u){ float z=lz(u); return vec3((u*2.-1.)*pr.zw*z,-z); }
  void main(){ vec4 c=texture2D(tDiffuse,v); vec3 p=P(v); float z=-p.z;
    if(z<90.){ vec3 dx1=P(v+vec2(px.x,0.))-p,dx2=p-P(v-vec2(px.x,0.)),dy1=P(v+vec2(0.,px.y))-p,dy2=p-P(v-vec2(0.,px.y)); vec3 n=normalize(cross(abs(dx1.z)<abs(dx2.z)?dx1:dx2,abs(dy1.z)<abs(dy2.z)?dy1:dy2));
      float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853,o=0.; float R=clamp(.6/z/pr.w*.5,px.y*3.,.12);
      for(int i=0;i<AON;i++){ float f=(float(i)+.5)/float(AON),t=a+float(i)*2.3999632; vec2 u=v+vec2(cos(t)*pr.w/pr.z,sin(t))*R*sqrt(f); vec3 q=P(u)-p; float l=length(q); o+=max(dot(q/l,n)-.12,0.)*smoothstep(1.3,.25,l); }
      c.rgb*=mix(1.,clamp(1.-o/float(AON)*2.2,.22,1.),exp(-dens*dens*z*z)*smoothstep(90.,60.,z)); } gl_FragColor=c; }`,
});
ao.material.defines = { AON: tier.ao || 1 }; ao.enabled = tier.ao > 0;
const aoR = ao.render; ao.render = function (r, w, rd, ...a) { const q = this.uniforms; q.tDepth.value = rd.depthTexture; q.px.value.set(1 / rd.width, 1 / rd.height); const h = Math.tan(cam.fov * Math.PI / 360); q.pr.value.set(cam.near, cam.far, h * cam.aspect, h); q.dens.value = scene.fog.density; aoR.call(this, r, w, rd, ...a); };
const composer = new T.EffectComposer(renderer, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: tier.msaa, depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType) }));
for (const p of [new T.RenderPass(scene, cam), ao, new T.UnrealBloomPass(new T.Vector2(256, 256), .2, .7, 1), grade, new T.OutputPass()]) composer.addPass(p);
let ratio = Math.min(devicePixelRatio, tier.pr), slow = 0, quick = 0; const top = ratio;
export function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h); cam.aspect = w / h; cam.fov = cam.aspect < 1 ? 60 : 48; grade.uniforms.asp.value = w / h; cam.updateProjectionMatrix(); }
// 프레임이 떨어지면 해상도를 낮추고, 여유가 생기면 다시 올린다
export function watch(ms) { if (ms > 300) return; if (ms > 25) { slow++; quick = 0; } else { quick++; slow = Math.max(0, slow - .5); } if (slow > 45 && ratio > .55) { ratio = Math.max(.55, ratio * .85); slow = 0; resize(); } else if (quick > 900 && ratio < top) { ratio = Math.min(top, ratio * 1.15); quick = 0; resize(); } }
export function render() { renderer.info.reset(); composer.render(); }
// 화면이 멈칫하지 않게 하늘빛을 미리 만들어 둔다
export function warm() { let i = 0; const f = () => { if (i < ENV.length) { envOf(i++); setTimeout(f, 120); } }; f(); }

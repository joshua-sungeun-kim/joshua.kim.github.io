// 지형, 풀, 나무, 물, 소품. 장마다 높이 함수와 배치가 다르다
import { T, G, V, clamp, lerp, smooth, noise, fbm, seeded, rand } from './state.js';
import { U, fx, scene, camera, quality, setSky, puff } from './engine.js';
import { MAT, mesh, part, surface, oneSided, cut, nearFade } from './models.js';
import { A, parts, prop } from './assets.js';

const SIZE = 256, N = SIZE + 1, H = new Float32Array(N * N), D = new Float32Array(N * N);
export function ground(x, z) {
  const u = clamp(x + SIZE / 2, 0, SIZE - .001), v = clamp(z + SIZE / 2, 0, SIZE - .001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i;
  return lerp(lerp(H[k], H[k + 1], a), lerp(H[k + N], H[k + N + 1], a), b);
}
export const onGround = (x, z, dy = 0) => V(x, ground(x, z) + dy, z);

const NOISE = `float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
/* 땅: 촬영한 재질 일곱 가지를 높이에 따라 섞고, 가파른 곳은 세 방향에서 절벽 무늬를 입힌다 */
const tint = { uTA: { value: new T.Color(1, 1, 1) }, uTB: { value: new T.Color(1, 1, 1) }, uCl: { value: 5 }, uWet: { value: -99 } };
let groundMat;
const makeGround = () => fx(new T.MeshStandardMaterial({ roughness: 1, envMapIntensity: 1 }), sh => {
  Object.assign(sh.uniforms, tint, { tC: { value: A.tex.color }, tN: { value: A.tex.normal } });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 spl; varying vec4 vS; varying vec3 vW; varying vec3 vN2;').replace('#include <project_vertex>', '#include <project_vertex>\n vW=(modelMatrix*vec4(transformed,1.)).xyz; vN2=objectNormal; vS=spl;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vS; varying vec3 vW; varying vec3 vN2; uniform highp sampler2DArray tC,tN; uniform vec3 uTA,uTB; uniform float uCl,uWet; vec3 gN; float gR;` + NOISE)
    .replace('#include <color_fragment>', `
      { vec3 N0=normalize(vN2); float far=smoothstep(8.,70.,vFogDepth); vec2 p=vW.xz; float m1=n3(vec3(p*.11,1.)),m2=n3(vec3(p*.6,5.));
        float w[5]; float j=(m2-.5)*.5+(m1-.5)*.45; w[0]=smoothstep(.12,.62,vS.x+j); w[2]=smoothstep(.2,.7,vS.y+j); w[3]=smoothstep(.25,.6,vS.z+j*.7); w[4]=smoothstep(.25,.7,vS.w+j*.5);
        w[4]*=1.-w[3]; w[2]*=1.-max(w[3],w[4]); w[0]*=1.-max(max(w[2]*.7,w[3]),w[4]); w[1]=max(0.,1.-w[0]-w[2]-w[3]-w[4]);
        vec3 C=vec3(0.),Nn=vec3(0.); float S=0.; vec2 q=p*.34,q2=mat2(.8,.6,-.6,.8)*p*.085; vec2 dx=dFdx(q),dy=dFdy(q),ex=dFdx(q2),ey=dFdy(q2);
        for(int i=0;i<5;i++) if(w[i]>.02){ float l=float(i); vec4 n=textureGrad(tN,vec3(q,l),dx,dy); vec3 c1=textureGrad(tC,vec3(q,l),dx,dy).rgb,c2=textureGrad(tC,vec3(q2,l),ex,ey).rgb;
          float k=pow(w[i]*(.35+n.b),3.); vec3 c=mix(c1,c2,.35+far*.35); if(i==0) c*=mix(uTA,uTB,m1); C+=c*k; Nn+=vec3((n.rg-.5)*2.,n.b)*k; S+=k; }
        C/=S; Nn/=S; vec3 T1=normalize(vec3(1.,0.,0.)-N0*N0.x),B1=cross(T1,N0); gN=normalize(N0+(T1*Nn.x+B1*Nn.y)*(1.1-far*.6)); gR=1.;
        float st=smoothstep(.80,.60,N0.y+(m2-.5)*.22);
        if(st>.01){ vec3 a=abs(N0); a=pow(a,vec3(4.)); a.y*=.35; a/=a.x+a.y+a.z; float s=.13; vec3 cc=vec3(0.),nn=vec3(0.); vec2 ux=vec2(vW.z,-vW.y)*s,uz=vec2(vW.x,-vW.y)*s,uy=p*s;
          vec4 nx=texture(tN,vec3(ux,uCl)),nz=texture(tN,vec3(uz,uCl)); cc=texture(tC,vec3(ux,uCl)).rgb*a.x+texture(tC,vec3(uz,uCl)).rgb*a.z+texture(tC,vec3(uy,uCl)).rgb*a.y;
          vec3 c3=texture(tC,vec3(ux*.31+.2,uCl)).rgb*a.x+texture(tC,vec3(uz*.31+.2,uCl)).rgb*(a.z+a.y); cc=mix(cc,c3,.4)*mix(vec3(1.),uTB,.35);
          nn=vec3(0.,(nx.g-.5),(nx.r-.5))*a.x+vec3((nz.r-.5),(nz.g-.5),0.)*a.z; C=mix(C,cc,st); gN=normalize(mix(gN,normalize(N0+nn*2.6),st)); }
        float wet=1.-smoothstep(uWet+.02,uWet+.42,vW.y+(m2-.5)*.25); wet*=smoothstep(.02,.3,vS.z); C*=1.-wet*.5; gR=mix(.95,.32,wet*(1.-w[0]));
        C*=.84+.32*n3(vec3(p*.035,9.)); diffuseColor.rgb=C; }`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
    .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);');
});

const spl = [0, 0, 0, 0]; // 풀, 자갈땅, 조약돌, 길
function buildTerrain(def, group) {
  tint.uTA.value.set(...(def.tintA || [1, 1, 1])); tint.uTB.value.set(...(def.tintB || [1, 1, 1])); tint.uCl.value = def.cliff ?? 5; tint.uWet.value = def.water?.y ?? -99; groundMat ||= makeGround();
  const pos = new Float32Array(N * N * 3), sp = new Float32Array(N * N * 4), idx = [];
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const x = i - SIZE / 2, z = j - SIZE / 2; H[k] = def.height(x, z); pos.set([x, H[k], z], k * 3); }
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
    const x = i - SIZE / 2, z = j - SIZE / 2, sl = Math.hypot(ground(x + 1, z) - ground(x - 1, z), ground(x, z + 1) - ground(x, z - 1)) / 2;
    D[k] = clamp(def.grass(x, z) * smooth(1, .5, sl)); spl[0] = D[k]; spl[1] = smooth(.25, .8, sl); spl[2] = spl[3] = 0; def.splat(spl, x, z, H[k]); sp.set(spl, k * 4);
    if (i < SIZE && j < SIZE) idx.push(k, k + N, k + 1, k + 1, k + N, k + N + 1);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('spl', new T.BufferAttribute(sp, 4)); g.setIndex(idx); g.computeVertexNormals();
  const m = new T.Mesh(g, groundMat); m.receiveShadow = true; m.castShadow = true; group.add(m);
  // 지형 바깥으로 이어지는 산등성이
  const seg = 220, ringN = 22, p = [], s2 = [], ix = [], R0 = 118, amp = def.ridge ?? 26;
  for (let r = 0; r <= ringN; r++) for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2, t = r / ringN, R = R0 + t * t * 380 + t * 60, x = Math.cos(a) * R, z = Math.sin(a) * R, e = smooth(118, 200, R);
    const h = lerp((Math.abs(x) < 128 && Math.abs(z) < 128 ? ground(x, z) - 3 : ground(x, z) - 1.5), amp * (.25 + fbm(x * .009 + 20, z * .009 + 20, 5) * 1.9) * (.55 + t * 1.5) - 6, e); p.push(x, h, z); s2.push(.55 * (1 - t * .5), .6, 0, 0); if (r < ringN && i < seg) { const k = r * (seg + 1) + i; ix.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1); }
  }
  const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(p, 3)); rg.setAttribute('spl', new T.Float32BufferAttribute(s2, 4)); rg.setIndex(ix); rg.computeVertexNormals(); group.add(new T.Mesh(rg, groundMat));
}

/* 풀: 실제 풀을 찍은 카드를 플레이어 주변에 감싸 돌려 써서 개수는 그대로, 들판은 끝없이 보인다 */
function buildGrass(def, group) {
  const data = new Uint16Array(N * N * 4), hf = T.DataUtils.toHalfFloat;
  for (let k = 0; k < N * N; k++) { data[k * 4] = hf(H[k]); data[k * 4 + 1] = hf(D[k]); data[k * 4 + 3] = hf(1); }
  const tex = new T.DataTexture(data, N, N, T.RGBAFormat, T.HalfFloatType); tex.minFilter = tex.magFilter = T.LinearFilter; tex.needsUpdate = true;
  const count = quality.tier.grass, g = new T.InstancedBufferGeometry(), v = [], ix = [], uv = [];
  for (let q = 0; q < 2; q++) for (let i = 0; i < 3; i++) { const y = i / 2; v.push(-.5, y, q, .5, y, q); uv.push(0, 1 - y, 1, 1 - y); if (i < 2) { const k = q * 6 + i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(v.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix);
  const off = new Float32Array(count * 4); for (let i = 0; i < off.length; i++) off[i] = Math.random();
  g.setAttribute('off', new T.InstancedBufferAttribute(off, 4)); g.instanceCount = count;
  const own = { hTex: { value: tex }, gA: { value: new T.Color(def.grassA ?? 0xffffff) }, gH: { value: def.grassH ?? .55 }, dry: { value: def.dry ?? .2 }, flo: { value: def.flowers ?? 0 }, area: { value: count > 40000 ? 68 : count > 20000 ? 50 : 30 } };
  const mat = new T.MeshLambertMaterial({ map: A.tex.blades }); cut(mat, .38); mat.envMapIntensity = .9;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, own);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 off; uniform sampler2D hTex; uniform float uTime,uWind,gH,flo,area,dry; uniform vec3 uPlayer,uField,gA; varying vec3 vG; varying vec2 vU; varying float vY;
      float hs(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.54); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <begin_vertex>', `
      vec2 w=(off.xy-.5)*area; vec2 c=uField.xz; w+=floor((c-w)/area+.5)*area;
      vec4 hd=texture2D(hTex,(w+128.5)/257.); float edge=1.-smoothstep(area*.36,area*.5,distance(w,c)); float patchy=vn(w*.16);
      float keep=step(off.w*.9+.06,hd.g*(.9+patchy*1.3))*step(.02,edge); float isF=step(1.-flo,off.z)*step(.45,vn(w*.09+7.)); float yaw=off.w*50.+position.z*1.57;
      float s=gH*(.62+fract(off.z*7.3)*.75)*(.6+patchy*.8)*mix(.35,1.,edge)*mix(.5,1.,smoothstep(.05,.55,hd.g))*keep; s*=smoothstep(.7,2.4,distance(vec3(w.x,hd.r+.25,w.y),cameraPosition)); float thin=step(.72,fract(off.w*31.7)); float hh=s*(isF>.5?.72:1.),wd=s*(isF>.5?.72:mix(1.25,.9,thin));
      float d1=step(fract(off.x*17.3),clamp(dry+(vn(w*.05+3.)-.5)*.5,0.,1.)); float r=fract(off.y*23.1); float cell=isF>.5?12.+floor(r*4.):thin>.5?8.+d1*2.+floor(r*2.):d1*4.+floor(r*4.);
      vU=(vec2(mod(cell,4.),floor(cell/4.))+mix(vec2(.015),vec2(.985),vec2(fract(off.x*5.)>.5?uv.x:1.-uv.x,uv.y)))/4.;
      vec2 sd=vec2(cos(yaw),sin(yaw)); float gust=vn(w*.07-uTime*vec2(.75,.4)*uWind); float t=position.y*position.y;
      vec2 bend=vec2(.8,.45)*((gust-.3)*.75*uWind+sin(uTime*2.6+w.x*.9+w.y)*.06)+sd.yx*(off.z-.5)*.45;
      vec2 away=w-uPlayer.xz; float pd=length(away); bend+=away/max(pd,.05)*smoothstep(1.,.15,pd)*1.3*step(abs(uPlayer.y-hd.r),1.2);
      vec3 transformed=vec3(w.x+sd.x*position.x*wd+bend.x*t*hh, hd.r+hh*position.y*(1.-min(dot(bend,bend)*.2*t,.6))-.03*s, w.y+sd.y*position.x*wd+bend.y*t*hh); vY=position.y;
      vG=gA*(1.25+vn(w*.05)*.7); vG*=mix(vec3(1.),vec3(.8,.95,1.35),d1*(1.-thin))*mix(vec3(1.65,1.45,1.15),vec3(1.),max(d1,thin)); if(isF>.5) vG=vec3(1.7);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG; varying vec2 vU; varying float vY; uniform vec3 uSunC;')
      .replace('#include <map_fragment>', 'vec4 gt=texture2D(map,vU); gt.a*=1.+max(0.,log2(length(fwidth(vU))*512.))*.35; diffuseColor.rgb*=gt.rgb*vG*mix(.42,1.12,smoothstep(0.,.7,vY)); diffuseColor.a=gt.a;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal+uSunV*.75); vec3 nonPerturbedNormal=normal;').replace('#include <normal_fragment_maps>', '')
      .replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*uSunC*pow(max(dot(normalize(-vViewPosition),uSunV),0.),4.)*.3*vY;\n#include <opaque_fragment>');
  };
  const m = new T.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; group.add(m);
}

/* 물 */
function buildWater(def, group) {
  if (!def.water) return;
  const { w, h, x, z, y } = def.water, g = new T.PlaneGeometry(w, h, 80, 80).rotateX(-Math.PI / 2).translate(x, y, z);
  const depth = new Float32Array(g.attributes.position.count); for (let i = 0; i < depth.length; i++) depth[i] = y - ground(g.attributes.position.getX(i), g.attributes.position.getZ(i)); g.setAttribute('dep', new T.BufferAttribute(depth, 1));
  const flow = def.water.flow, mat = new T.MeshStandardMaterial({ color: 0x24382f, roughness: .05, metalness: 0, transparent: true, envMapIntensity: .75 });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, { flow: { value: new T.Vector2(...flow) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float dep; varying float vD; varying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvD=dep; vW=transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vD; varying vec3 vW; uniform vec2 flow; uniform float uTime;' + NOISE)
      .replace('#include <color_fragment>', `vec3 wp=vec3(vW.xz-flow*uTime,uTime*.35); float f1=n3(wp*vec3(2.2,2.2,1.)); float foam=smoothstep(.34,.02,vD-f1*.2)+smoothstep(.86,.95,n3(wp*vec3(1.1,1.1,1.)))*.22*exp(-vFogDepth*.05);
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.-clamp(vD,0.,1.)*.45),vec3(.8,.84,.82),clamp(foam,0.,1.)*.3); diffuseColor.a=clamp(.18+vD*1.15+foam*.4,0.,.94)*smoothstep(0.,.05,vD);`)
      .replace('#include <normal_fragment_maps>', `{ float e=.08; vec3 q=wp*vec3(3.,3.,1.5); float b=n3(q)+n3(q*2.7)*.5; vec2 gr=vec2(n3(q+vec3(e,0,0))+n3((q+vec3(e,0,0))*2.7)*.5-b,n3(q+vec3(0,e,0))+n3((q+vec3(0,e,0))*2.7)*.5-b)/e; normal=normalize(normal-(viewMatrix*vec4(gr.x,0.,gr.y,0.)).xyz*.13*exp(-vFogDepth*.035)); }`);
  };
  const m = new T.Mesh(g, mat); m.receiveShadow = true; group.add(m);
}

/* 인스턴스 소품 */
const dm = new T.Object3D();
function scatter(group, geo, mat, list, shadow = true) {
  if (!list.length) return; const m = new T.InstancedMesh(geo, mat, list.length), c = new T.Color();
  list.forEach((o, i) => { dm.position.set(o.x, ground(o.x, o.z) + (o.dy || 0), o.z); dm.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); dm.scale.set(o.s * (o.sx || 1), o.s * (o.sy || 1), o.s * (o.sx || 1)); dm.updateMatrix(); m.setMatrixAt(i, dm.matrix); m.setColorAt(i, c.setScalar(o.tint ?? 1)); });
  m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); return m;
}
/* 스캔 모델: 가까우면 촘촘한 모델, 멀면 가벼운 모델로 바꿔 그린다 */
const LODS = []; let lodT = 0; const im = new T.Matrix4(), base = new T.Matrix4(), lc = new T.Color();
const leafFx = sh => { oneSided(sh); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind;').replace('#include <project_vertex>', `#include <project_vertex>
  { vec3 q=(instanceMatrix*vec4(transformed,1.)).xyz; float ph=instanceMatrix[3][0]+instanceMatrix[3][2]; vec3 o=vec3(sin(uTime*1.2+ph+q.y*.5)*.05+sin(uTime*3.7+q.x*3.+q.z*2.)*.02,sin(uTime*3.1+q.z*4.+q.x)*.015,cos(uTime*1.05+ph)*.035)*uWind; mvPosition.xyz+=(viewMatrix*vec4(o,0.)).xyz; gl_Position=projectionMatrix*mvPosition; }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunC;').replace('#include <color_fragment>', '#include <color_fragment>\n{ float nf=smoothstep(.9,2.6,vFogDepth); if(nf<fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453)) discard; }').replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*uSunC*pow(max(dot(normalize(-vViewPosition),uSunV),0.),3.)*.05;\n#include <opaque_fragment>'); };
const crowdFx = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `vec4 cn=texture2D(normalMap,vNormalMapUv); vec3 mapN=vec3(cn.xy*2.-1.,0.); mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy))); mapN.xy*=normalScale; normal=normalize(tbn*mapN);`)
  .replace('#include <metalnessmap_fragment>', 'float cm=smoothstep(.35,.65,texture2D(normalMap,vNormalMapUv).b); float metalnessFactor=cm; roughnessFactor=mix(.9,.4,cm);'); };
const kinds = new WeakSet();
function dress(m) { if (kinds.has(m)) return m; kinds.add(m); if (/leaf|twigs/.test(m.name)) { m.roughness = 1; m.metalness = 0; m.envMapIntensity = .8; cut(m, .36); return fx(m, leafFx); } if (/crowd/.test(m.name)) { m.metalness = 0; return fx(m, crowdFx); } m.metalness = 0; m.roughness = .95; return fx(m, nearFade); }
function lod(group, model, near, far, list, { dist = 26, shadowFar = true, solid = 0, cast = true } = {}) {
  if (!list.length) return; const trunk = p => /trunk|^island_tree_0\d$/.test(p.material.name), L0 = parts(model, near), sets = [near, far].map(f => (f === near ? L0 : [...parts(model, f).filter(p => !trunk(p)), ...L0.filter(trunk)]).map(p => { const m = new T.InstancedMesh(p.geometry, dress(p.material), list.length); m.userData.pm = p.matrix; m.frustumCulled = false; m.count = 0; m.receiveShadow = true; m.castShadow = cast && (f === near || shadowFar); m.setColorAt(0, lc.setScalar(1)); group.add(m); return m; }));
  const mats = list.map(o => { dm.position.set(o.x, ground(o.x, o.z) + (o.dy || 0), o.z); dm.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); dm.scale.set(o.s * (o.sx || 1), o.s * (o.sy || 1), o.s * (o.sx || 1)); dm.updateMatrix(); return dm.matrix.clone(); });
  LODS.push({ group, list, mats, sets, dist: dist * (quality.name === 'low' ? .55 : quality.name === 'high' ? 1.5 : 1), at: new Int8Array(list.length).fill(-1) }); if (solid) for (const o of list) if (!o.free) G.obstacles.push({ x: o.x, z: o.z, r: solid * o.s * (o.sx || 1) });
}
export function updateLod(p, dt, force) {
  if ((lodT -= dt) > 0 && !force) return; lodT = .35;
  for (const L of LODS) { let ch = force; L.list.forEach((o, i) => { const d = Math.hypot(o.x - p.x, o.z - p.z), k = L.at[i] === 0 ? +(d > L.dist * 1.12) : +(d > L.dist); if (k !== L.at[i]) { L.at[i] = k; ch = true; } }); if (!ch) continue;
    L.sets.forEach((ms, k) => ms.forEach(m => { let n = 0; L.list.forEach((o, i) => { if (L.at[i] !== k) return; m.setMatrixAt(n, im.multiplyMatrices(L.mats[i], m.userData.pm)); m.setColorAt(n++, lc.setScalar(o.tint ?? 1)); }); m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; })); }
}
const tree = (g, model, list, solid = .22) => lod(g, model, '_(leaf|wood)0', '_(leaf|wood)1', list, { dist: 24, solid });
const shrub = (g, model, list) => lod(g, model, '_(leaf|wood)0', '_(leaf|wood)1', list, { dist: 15, shadowFar: quality.name !== 'low' });
function spots(r, n, test, make) { const a = []; for (let i = 0; i < n * 14 && a.length < n; i++) { const x = (r() - .5) * 236, z = (r() - .5) * 236; if (test(x, z)) a.push({ x, z, ry: r() * 6.28, ...make(r) }); } return a; }
function rocks(group, r, n, test, sMin, sMax, solid = true) {
  const L = spots(r, n, test, r => ({ s: sMin + r() * r() * (sMax - sMin), sy: .8 + r() * .4, tint: .8 + r() * .35, dy: -.06 })), names = ['rockA', 'rockB', 'rockC', 'rockD'], size = [.72, .72, 1.5, 1.6];
  names.forEach((m, k) => lod(group, m, '_near', '_far', L.filter((_, i) => i % 4 === k).map(o => ({ ...o, s: o.s * size[k] })), { dist: 16 })); if (solid) for (const o of L) if (o.s > .5) G.obstacles.push({ x: o.x, z: o.z, r: o.s * .8 });
}
const pebbles = (group, r, n, test, a, b) => ['a', 'b', 'c', 'd'].forEach(k => lod(group, 'stones', `_${k}_near`, `_${k}_far`, spots(r, n / 4 | 0, test, r => ({ s: a + r() * r() * (b - a), tint: .75 + r() * .4, rx: r() * 6, dy: -.02 })), { dist: 9, shadowFar: false }));

export function addFire(group, x, z, lit = false) {
  const g = new T.Group(); g.position.copy(onGround(x, z)); const own = o => (o.traverse(q => q.material && surface(q.material)), o);
  for (let i = 0; i < 11; i++) { const a = i / 11 * 6.28, s = own(prop('stones', `_${'abcd'[i % 4]}_near`)); s.position.set(Math.cos(a) * .72, -.03, Math.sin(a) * .72); s.rotation.set(0, a * 3, 0); s.scale.setScalar(1.7 + (i % 3) * .25); g.add(s); }
  g.add(logs()); const light = new T.PointLight(0xffa256, 0, 26, 1.7); light.position.y = 1.3; g.add(light); group.add(g);
  const f = { g, light, lit, pos: g.position, acc: 0 }; G.obstacles.push({ x, z, r: .9 });
  G.updaters.push(dt => {
    light.intensity = lerp(light.intensity, f.lit ? 34 + Math.sin(G.time * 13) * 4 + Math.sin(G.time * 29) * 3 : 0, .15); if (!f.lit) return;
    f.acc += dt * 34; while (f.acc > 1) { f.acc--; const p = f.pos.clone(); p.y += .3; puff(p, 1, { color: Math.random() < .5 ? 0xff7a1c : 0xffb347, size: .55, life: .75, speed: .3, up: 2.6, add: 1, alpha: .5, spread: .22, grow: .2 }); if (Math.random() < .12) puff(p, 1, { color: 0xffa040, size: .07, life: 1.8, speed: .9, up: 3.4, add: 1, alpha: 1 }); }
  });
  return f;
}
let logG; function logs() { // 껍질 벗긴 나뭇가지를 서로 기대어 쌓는다
  if (!logG) { const L = []; for (let i = 0; i < 7; i++) { const a = i * .9, c = new T.CylinderGeometry(.035 + (i % 3) * .012, .055, 1.05, 9, 4), p = c.attributes.position; for (let k = 0; k < p.count; k++) p.setX(k, p.getX(k) + Math.sin(p.getY(k) * 4 + i) * .02); c.computeVertexNormals(); c.rotateZ(.75).rotateY(a).translate(Math.cos(a) * .24, .32, -Math.sin(a) * .24); L.push(c); } logG = T.mergeGeometries(L); }
  const w = parts('gear', '^staff$').find(p => p.material.name === 'wood').material.clone(); w.color.set(0x7a6656); const m = new T.Mesh(logG, w); m.castShadow = m.receiveShadow = true; return m;
}
let clothM; const goatHair = () => { if (clothM) return clothM; let m; A.mdl.david.traverse(o => { if (o.material?.name === 'tunic') m = o.material; }); clothM = m.clone(); clothM.name = 'tent'; clothM.side = T.DoubleSide; clothM.roughness = 1; return clothM; };
const tentGeo = {}; function tent(x, z, ry, c) { // 기둥 위로 늘어진 염소털 천막
  const g = new T.Group(), k = 'g'; if (!tentGeo[k]) { const W = 5.4, L = 4.2, nx = 40, nz = 30, P = new T.PlaneGeometry(1, 1, nx, nz), p = P.attributes.position, uv = P.attributes.uv; for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = p.getY(i) * 2, pole = Math.max(...[-.62, 0, .62].map(q => Math.exp(-(((u - q) / .3) ** 2)))), a = Math.abs(v); const y = 2.15 * (1 - a ** 1.25 * .82) * (.86 + pole * .14) - (1 - pole) * .16 * Math.sin(Math.min(1, a * 1.1) * 3.14) + Math.sin(u * 16 + v * 5) * .012; p.setXYZ(i, u * W / 2 * (1 + a * .06), Math.max(.02, y), v * L / 2); uv.setXY(i, u * 7, v * 6); } P.computeVertexNormals(); tentGeo[k] = P; }
  const m = goatHair().clone(); m.color.set(c); const t = new T.Mesh(tentGeo[k], m); t.castShadow = t.receiveShadow = true; g.add(t); const wood = parts('gear', '^staff$').find(p => p.material.name === 'wood').material;
  for (const [px, pz, h] of [[-1.67, 0, 2.2], [0, 0, 2.2], [1.67, 0, 2.2], [-2.6, 2, 1], [2.6, 2, 1], [-2.6, -2, 1], [2.6, -2, 1]]) { const c = new T.Mesh(poleG ||= new T.CylinderGeometry(.04, .05, 1, 8).translate(0, .5, 0), wood); c.position.set(px, 0, pz); c.scale.y = h; c.castShadow = true; g.add(c); }
  g.position.copy(onGround(x, z)); g.rotation.y = ry; return g;
} let poleG;

const flagM = c => { const m = MAT.flag(c), s = goatHair(); m.normalMap = s.normalMap; m.normalScale.copy(s.normalScale); return m; };
/* 양쪽 진영의 군대 */
function army(group, r, zMin, zMax, face, side, banner) {
  const L = [[], []], rows = quality.name === 'low' ? 3 : 5; for (let row = 0; row < rows; row++) for (let i = 0; i < 40; i++) { const x = (i - 19.5) * 2.15 + (r() - .5) * .9, z = lerp(zMin, zMax, row / 4) + (r() - .5) * 1; L[r() < .5 ? 0 : 1].push({ x, z, s: .96 + r() * .1, ry: face + (r() - .5) * .5, tint: .72 + r() * .45 }); }
  L.forEach((l, i) => lod(group, `c_${side}${i}`, 'crowd0', 'crowd1', l, { dist: 11, cast: zMin > 0 }));
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 13, z = (zMin + zMax) / 2, p = mesh([part(new T.CylinderGeometry(.04, .055, 6, 10), 0x4b3a28, [0, 3, 0]), part(new T.CylinderGeometry(.025, .025, 1.9, 8), 0x4b3a28, [.88, 5.75, 0], [0, 0, 1.57])]); p.position.copy(onGround(x, z));
    const f = new T.Mesh(new T.PlaneGeometry(1.7, 2.2, 16, 16).translate(.88, 0, 0), flagM(banner)); f.position.y = 4.65; f.castShadow = true; p.add(f); group.add(p);
  }
  for (let i = 0; i < 9; i++) group.add(tent((i - 4) * 12 + r() * 4, zMax + (zMax > 0 ? 9 : -9) + r() * 6, r() * 3, i % 2 ? 0x8d7a62 : 0x5e4a3a));
}

const streamX = z => -38 + Math.sin(z * .06) * 6, pathX = z => Math.sin(z * .045) * 15, streamZ = x => 42 + Math.sin(x * .07) * 3.5;
export { pathX, streamX, streamZ };
const canyonW = z => 7.5 + 8 * (Math.exp(-(((z - 42) / 13) ** 2)) + Math.exp(-(((z + 4) / 13) ** 2)) + Math.exp(-(((z + 40) / 11) ** 2))) + 13 * Math.exp(-(((z + 80) / 14) ** 2));

export const LEVELS = {
  1: {
    sky: 'morning', start: [3, 34, Math.PI], ridge: 30, grassA: 0xfff2bc, grassH: .42, flowers: .035, wind: 1,
    height(x, z) {
      const r = Math.hypot(x, z), d = Math.abs(x - streamX(z)); let h = (fbm(x * .018 + 5, z * .018 + 5) - .42) * 17;
      h = lerp(h, .3, smooth(34, 12, r)); h = lerp(h, .2, smooth(24, 9, d)); h = lerp(h, -1.7, smooth(6.5, 2, d));
      h = lerp(h, 0, smooth(12, 5, Math.abs(x)) * smooth(-40, -75, z)); const rim = smooth(86, 128, r) * (1 - smooth(40, 8, Math.abs(x)) * smooth(-50, -80, z));
      return h + rim * (17 + fbm(x * .05, z * .05) * 26);
    },
    grass: (x, z) => smooth(9, 13, Math.hypot(x, z)) * smooth(3.5, 8, Math.abs(x - streamX(z))) * (.35 + fbm(x * .06, z * .06) * 1.2) * (1 - .8 * smooth(3.4, 1.2, Math.abs(x - Math.sin(z * .08) * 3)) * smooth(8, 0, z)),
    splat(s, x, z, h) { const d = Math.abs(x - streamX(z)); s[2] = smooth(6.4, 3.6, d + (noise(x * .7, z * .7) - .5) * 2); s[1] = Math.max(s[1], smooth(9, 6, d) * .7, smooth(.62, .8, fbm(x * .05 + 9, z * .05))); s[3] = Math.max(smooth(3, 1.4, Math.abs(x - Math.sin(z * .08) * 3)) * smooth(8, 0, z + 0) * smooth(-90, -78, z), smooth(10.5, 8.5, Math.hypot(x, z)) * .9); },
    tintA: [.92, 1, .8], tintB: [1.12, 1.08, .82], dry: .22,
    water: { x: -38, z: 0, w: 30, h: 250, y: -.55, flow: [0, 1.1] },
    clamp(p) { const r = Math.hypot(p.x, p.z); if (r > 86) { p.x *= 86 / r; p.z *= 86 / r; } const lim = streamX(p.z) + 4.4; if (p.x < lim) p.x = lim; },
    build(g, r) {
      const far = (x, z) => Math.hypot(x, z) > 17 && Math.abs(x - streamX(z)) > 7 && Math.hypot(x, z) < 124 && !(Math.abs(x) < 9 && (z < -20 || (z > 5 && z < 45)));
      const S = (a, b) => r => ({ s: a + r() * b, tint: .82 + r() * .3, free: false }); tree(g, 'olive', spots(r, 22, far, S(.95, .5))); tree(g, 'olive2', spots(r, 16, far, S(1.15, .6))); tree(g, 'oak', spots(r, 20, far, S(1.05, .8)));
      const loose = (x, z) => Math.hypot(x, z) > 11 && Math.abs(x - streamX(z)) > 5 && Math.hypot(x, z) < 124 && !(Math.abs(x) < 4 && z < 12) && !(Math.hypot(x - 3, z - 34) < 5); shrub(g, 'bush', spots(r, 60, loose, S(.45, .5))); shrub(g, 'broom', spots(r, 150, loose, S(.7, .9))); shrub(g, 'cyp', spots(r, 40, loose, S(.5, .5)));
      rocks(g, r, 90, far, .25, 1.9); rocks(g, r, 60, (x, z) => { const d = Math.abs(x - streamX(z)); return d > 2.6 && d < 6; }, .18, .8, false); pebbles(g, r, 420, (x, z) => { const d = Math.abs(x - streamX(z)); return (d > 2 && d < 6.5) || (Math.abs(x - Math.sin(z * .08) * 3) < 3 && z < 8); }, .5, 1.7);
      // 돌담 양 우리. 남쪽(+z)이 입구다
      const wall = []; for (let i = 0; i < 74; i++) { const a = i / 74 * 6.283; if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < .3) continue; for (let y = 0; y < 3; y++) wall.push({ x: Math.cos(a + y * .04) * (8 + (r() - .5) * .2), z: Math.sin(a + y * .04) * (8 + (r() - .5) * .2), dy: -.06 + y * .33, s: .72 + r() * .42 - y * .08, sy: .8 + r() * .5, rz: (r() - .5) * .4, rx: (r() - .5) * .5, ry: r() * 6.28, tint: .85 + r() * .4 }); if (i % 3 === 0) G.obstacles.push({ x: Math.cos(a) * 8, z: Math.sin(a) * 8, r: 1.15 }); }
      lod(g, 'rockC', '_near', '_far', wall.filter((_, i) => i % 3 !== 1), { dist: 20 }); lod(g, 'rockD', '_near', '_far', wall.filter((_, i) => i % 3 === 1).map(o => ({ ...o, s: o.s * .92 })), { dist: 20 }); g.add(tent(14, -4, .4, 0x6d5844)); G.obstacles.push({ x: 14, z: -4, r: 2.6 });
    },
  },
  2: {
    sky: 'night', start: [pathX(94), 94, Math.PI], ridge: 60, grassA: 0xc8ccc0, grassH: .38, dry: .75, cliff: 6, wind: .6,
    height(x, z) {
      const w = canyonW(z), d = Math.abs(x - pathX(z)) + (fbm(x * .09, z * .09) - .45) * 5; let wall = smooth(w, w + 7, d); wall = Math.max(wall, smooth(101, 107, z), smooth(-95, -102, z) * smooth(2.5, 7, Math.abs(x - pathX(z))));
      return (fbm(x * .08, z * .08) - .45) * 1.8 * (1 - wall) + wall * (15 + fbm(x * .04 + 3, z * .04) * 24 + d * .06);
    },
    grass: (x, z) => clamp((fbm(x * .12, z * .12) - .46) * 3) * smooth(1.5, 4, Math.abs(x - pathX(z))), splat(s, x, z) { const d = Math.abs(x - pathX(z)); s[1] = Math.max(s[1], smooth(3, 7, d) * .8); s[3] = smooth(3.2, 1.6, d) * .85; },
    clamp(p) { const m = canyonW(p.z) - 1.6, c = pathX(p.z); p.x = clamp(p.x, c - m, c + m); p.z = clamp(p.z, -93, 97); if (G.gate != null) p.z = Math.max(p.z, G.gate); },
    build(g, r) {
      const inside = (x, z) => { const d = Math.abs(x - pathX(z)), w = canyonW(z); return d > w - 4.5 && d < w + 1 && z < 96 && z > -90 && Math.abs(ground(x + 1, z) - ground(x - 1, z)) < 1 && ground(x, z) < 2; };
      rocks(g, r, 110, inside, .35, 1.9); pebbles(g, r, 520, (x, z) => Math.abs(x - pathX(z)) < canyonW(z) && Math.abs(z) < 96, .6, 2.6);
      // 벽 아래에 무너져 내린 큰 바위를 쌓는다
      const F = { rockA: [], rockB: [] }; for (const sd of [-1, 1]) for (let z = 98; z > -94; z -= 3.2 + r() * 5) { const s = .7 + r() * r() * 1.3, x = pathX(z) + sd * (canyonW(z) - .4 + s * .7), y = ground(pathX(z) + sd * (canyonW(z) - 2), z); F[r() < .5 ? 'rockA' : 'rockB'].push({ x, z, s, ry: r() * 6.28, rz: (r() - .5) * .4, dy: y - ground(x, z) - .2 * s, tint: .7 + r() * .3 }); }
      for (const n in F) lod(g, n, '_near', '_far', F[n], { dist: 22 });
      shrub(g, 'broom', spots(r, 90, (x, z) => { const d = Math.abs(x - pathX(z)); return d > 2.6 && d < canyonW(z) && Math.abs(z) < 92; }, r => ({ s: .7 + r() * .8, tint: .8 })));
      lod(g, 'oak', '_wood0', '_wood1', spots(r, 14, (x, z) => { const d = Math.abs(x - pathX(z)), w = canyonW(z); return d > w - 2.4 && d < w && Math.abs(z) < 90; }, r => ({ s: .7 + r() * .4, tint: .75 })), { solid: .25 });
      G.fill = new T.PointLight(0x86aef0, 90, 24, 1.5); G.fill.position.copy(onGround(pathX(-44), -44, 7)); g.add(G.fill); // 맹수를 비추는 달빛
      G.fires = [86, 52, 8, -28, -60].map((z, i) => addFire(g, pathX(z) + (i ? 3.4 : -2.5), z, i === 0));
    },
  },
  3: {
    sky: 'elah', start: [0, 61, Math.PI], ridge: 34, grassA: 0xfff0d0, grassH: .42, dry: .88, tintA: [1.0, .9, .7], tintB: [1.18, 1.0, .74], flowers: .012, wind: 1.35,
    height(x, z) {
      const d = Math.abs(z - streamZ(x)); let h = (fbm(x * .03 + 8, z * .03) - .45) * 4; h = lerp(h, 0, smooth(34, 22, Math.hypot(x, z + 4))); h = lerp(h, .1, smooth(14, 6, d)); h = lerp(h, -1.1, smooth(4.6, 1.6, d));
      const s = Math.max(smooth(63, 110, z), smooth(-46, -100, z)); return h + s * (19 + fbm(x * .04, z * .04) * 8) + smooth(62, 120, Math.abs(x)) * (14 + fbm(x * .05, z * .05) * 26);
    },
    grass: (x, z) => (.25 + fbm(x * .07, z * .07) * .95) * smooth(2.6, 6, Math.abs(z - streamZ(x))) * lerp(.12, 1, smooth(16, 28, Math.hypot(x, z + 4))), splat(s, x, z) { const d = Math.abs(z - streamZ(x)); s[2] = smooth(5, 2.8, d + (noise(x * .7, z * .7) - .5) * 1.6); s[1] = Math.max(s[1], smooth(7, 5, d) * .6, smooth(.6, .78, fbm(x * .05 + 9, z * .05)) * .8); s[3] = smooth(24, 15, Math.hypot(x, z + 4)) * .55; },
    water: { x: 0, z: 42, w: 250, h: 22, y: -.42, flow: [.9, 0] },
    clamp(p) { p.x = clamp(p.x, -34, 34); p.z = clamp(p.z, -32, 63); if (G.arena) { const dx = p.x, dz = p.z + 4, r = Math.hypot(dx, dz); if (r > 27) { p.x = dx * 27 / r; p.z = dz * 27 / r - 4; } } },
    build(g, r) {
      const out = (x, z) => Math.hypot(x, z + 4) > 31 && Math.abs(z - streamZ(x)) > 5 && !(Math.abs(x) < 48 && Math.abs(z) > 58) && !(Math.abs(x) < 6 && z > 0);
      const S = (a, b) => r => ({ s: a + r() * b, tint: .82 + r() * .3 }); tree(g, 'oak', spots(r, 26, out, S(1.1, .9))); tree(g, 'olive', spots(r, 14, out, S(.9, .5))); shrub(g, 'bush', spots(r, 46, out, S(.45, .5))); shrub(g, 'broom', spots(r, 150, (x, z) => out(x, z) || (Math.hypot(x, z + 4) > 24 && Math.abs(z - streamZ(x)) > 5 && z < 38 && z > -40), S(.7, .8)));
      rocks(g, r, 80, out, .3, 1.8); rocks(g, r, 60, (x, z) => { const d = Math.abs(z - streamZ(x)); return d > 1.6 && d < 4.4 && Math.abs(x) > 1.5; }, .14, .42, false); pebbles(g, r, 520, (x, z) => { const d = Math.abs(z - streamZ(x)); return (d < 5 && Math.abs(x) < 60) || Math.hypot(x, z + 4) < 30; }, .5, 1.9);
      army(g, r, 70, 80, Math.PI, 'isr', 0x2c4a7c); army(g, r, -52, -63, 0, 'phi', 0x7a1d16);
    },
  },
};

export function loadLevel(n) {
  if (G.level) { scene.remove(G.level); LODS.length = 0; G.level.traverse(o => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); o.skeleton?.dispose(); }); for (const a of [G.player, ...G.sheep, ...G.enemies]) a?.root?.traverse(o => o.skeleton?.dispose()); }
  const def = LEVELS[n], group = new T.Group(); Object.assign(G, { level: group, def, enemies: [], sheep: [], stones: [], updaters: [], obstacles: [], fires: [], gate: null, arena: false, marker: null, prompt: null, boss: null });
  U.uWind.value = def.wind; setSky(def.sky); buildTerrain(def, group); buildWater(def, group); def.build(group, seeded(n * 991)); buildGrass(def, group); scene.add(group); updateLod(V(def.start[0], 0, def.start[1]), 0, true); G.updaters.push(dt => updateLod(camera.position, dt));
  let acc = 0; G.updaters.push(dt => { // 공기 중에 떠다니는 꽃가루, 밤에는 반딧불
    acc += dt * 9; while (acc > 1) { acc--; const p = V(U.uPlayer.value.x + rand(-16, 16), 0, U.uPlayer.value.z + rand(-16, 16)); p.y = ground(p.x, p.z) + rand(.3, 4); puff(p, 1, n === 2 ? { color: 0x9fd0ff, size: .06, life: 4, speed: .4, up: .3, add: 1, alpha: .7 } : { color: 0xffe9b8, size: .055, life: 4, speed: .7, up: .25, add: 1, alpha: .5 }); }
  });
}
export function collide(p, r = .4) {
  for (const o of G.obstacles) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + r; if (d < m && d > .001) { p.x = o.x + dx / d * m; p.z = o.z + dz / d * m; } }
  G.def.clamp(p);
}

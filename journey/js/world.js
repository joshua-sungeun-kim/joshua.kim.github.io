// 땅과 길, 풀, 나무, 바다, 비
import { T, V, U, mat, clamp, lerp, smooth, noise, fbm, seeded, ground, nearRoad, roadAt, roadDir, roadLen, prog, grid, rgrid, GX, GZ, CS, X0, Z0, PLOT } from './land.js';
import { STOPS } from './data.js';
import { A, parts } from './assets.js';
import { scene, tier, cam } from './engine.js';

const NOISE = `float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
/* 땅: 촬영한 재질을 높낮이에 따라 섞는다. 길은 흙길, 자갈길, 아스팔트 순서로 좋아지고 차선도 여기서 그린다
   spl: 풀, 자갈땅, 모래·조약돌, 장소 바닥. rd: 길에서 떨어진 거리, 길을 따라간 정도(0~1) */
const groundFx = sh => {
  Object.assign(sh.uniforms, { tC: { value: A.tex.color }, tN: { value: A.tex.normal } });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 spl; attribute vec2 rd; varying vec4 vS; varying vec2 vR; varying vec3 vN2;').replace('#include <project_vertex>', '#include <project_vertex>\n vN2=objectNormal; vS=spl; vR=rd;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vS; varying vec2 vR; varying vec3 vN2; uniform highp sampler2DArray tC,tN; uniform float uWet; vec3 gN; float gR;` + NOISE)
    .replace('#include <color_fragment>', `
      { vec3 N0=normalize(vN2); float far=smoothstep(8.,70.,vFogDepth); vec2 p=vWP.xz; float m1=n3(vec3(p*.11,1.)),m2=n3(vec3(p*.6,5.)),m3=n3(vec3(p*2.3,8.)); float era=smoothstep(140.,-110.,vWP.z);
        float t=vR.y,hw=mix(1.5,3.4,smoothstep(.05,.6,t)),asp=smoothstep(.44,.5,t+(m2-.5)*.05),d=abs(vR.x); float rag=(1.-asp)*.55+.06; float onR=1.-smoothstep(hw-rag,hw+rag,d+(m2-.5)*1.5*(1.-asp*.85)+(m3-.5)*.5*(1.-asp*.6));
        float pave=smoothstep(.4,.6,vS.w+(m2-.5)*.35*(1.-smoothstep(.3,.5,t))); float lay=smoothstep(.3,.32,t);
        float w[8]; float j=(m2-.5)*.5+(m1-.5)*.45; w[0]=smoothstep(.12,.62,vS.x+j); w[2]=smoothstep(.2,.7,vS.y+j); w[3]=smoothstep(.25,.6,vS.z+j*.6); w[4]=0.; w[5]=0.; w[6]=0.; w[7]=0.;
        w[2]*=1.-w[3]; w[0]*=1.-max(w[2]*.7,w[3]); w[1]=max(0.,1.-w[0]-w[2]-w[3]);
        for(int i=0;i<4;i++) w[i]*=1.-max(onR,pave); float rest=max(onR,pave); float road1=onR*asp, pv=max(0.,pave-road1); float ev=step(.8,t)*step(t,.93);
        w[6]=road1+pv*lay*ev; w[7]=pv*lay*(1.-ev); float dirt=max(0.,rest-w[6]-w[7]); float gv=smoothstep(.2,.36,t+(m2-.5)*.1); w[4]=dirt*(1.-gv*.55); w[3]+=dirt*gv*.55;
        vec3 C=vec3(0.),Nn=vec3(0.); float S=0.; vec2 q=p*.34,q2=mat2(.8,.6,-.6,.8)*p*.085; vec2 dx=dFdx(q),dy=dFdy(q),ex=dFdx(q2),ey=dFdy(q2);
        for(int i=0;i<8;i++) if(w[i]>.02&&i!=5){ float l=float(i); vec4 n=textureGrad(tN,vec3(q,l),dx,dy); vec3 c1=textureGrad(tC,vec3(q,l),dx,dy).rgb; float k=pow(w[i]*(.35+n.b),3.); vec3 c=c1;
          if(i<5){ vec3 c2=textureGrad(tC,vec3(q2,l),ex,ey).rgb; c=mix(c1,c2,.35+far*.35); } if(i==0) c*=mix(mix(vec3(.98,.93,.74),vec3(1.2,1.06,.76),m1),mix(vec3(.82,1.02,.66),vec3(1.05,1.12,.74),m1),era); if(i==6) c*=mix(.62,.86,m2)*mix(1.,.9,era); if(i==4) c*=mix(vec3(.62,.58,.54),vec3(1.),smoothstep(.02,.25,t)); if(i==1) c*=mix(vec3(.7,.66,.62),vec3(1.),smoothstep(.05,.3,t));
          C+=c*k; Nn+=vec3((n.rg-.5)*2.,n.b)*k; S+=k; }
        C/=S; Nn/=S; vec3 T1=normalize(vec3(1.,0.,0.)-N0*N0.x),B1=cross(T1,N0);
        // 바퀴 자국과 차선
        float rut=exp(-pow((d-hw*.48)/.28,2.)); C*=1.-rut*onR*(1.-asp)*.28; C*=1.-rut*onR*asp*.1; float aa=fwidth(vR.x)*.8+.004,L=${'%LEN%'}; float s=t*L; float worn=smoothstep(.12,.5,m3+m2*.35);
        float dash=smoothstep(.0,.03,abs(fract(s/7.)-.5)-.21)*1.; float line=(1.-smoothstep(.07,.07+aa,d))*(1.-dash)*smoothstep(.5,.53,t); line=max(line,(1.-smoothstep(.055,.055+aa,abs(d-hw+.32)))*smoothstep(.56,.6,t)); line*=worn*road1; C=mix(C,mix(vec3(.72),vec3(.82,.58,.12),step(d,.4)*step(.5,t)),line*.9);
        gN=normalize(N0+(T1*Nn.x+B1*Nn.y)*(1.1-far*.6)); gR=mix(.95,.78,w[6]+w[7]*.6);
        float st=smoothstep(.80,.60,N0.y+(m2-.5)*.22)*(1.-rest);
        if(st>.01){ vec3 a=abs(N0); a=pow(a,vec3(4.)); a.y*=.35; a/=a.x+a.y+a.z; float sc=.13; vec2 ux=vec2(vWP.z,-vWP.y)*sc,uz=vec2(vWP.x,-vWP.y)*sc,uy=p*sc; vec4 nx=texture(tN,vec3(ux,5.)),nz=texture(tN,vec3(uz,5.)); vec3 cc=texture(tC,vec3(ux,5.)).rgb*a.x+texture(tC,vec3(uz,5.)).rgb*a.z+texture(tC,vec3(uy,5.)).rgb*a.y;
          vec3 nn=vec3(0.,(nx.g-.5),(nx.r-.5))*a.x+vec3((nz.r-.5),(nz.g-.5),0.)*a.z; C=mix(C,cc,st); gN=normalize(mix(gN,normalize(N0+nn*2.6),st)); }
        // 비에 젖은 땅과 웅덩이, 파도에 젖은 모래
        float wet=uWet*smoothstep(60.,95.,vWP.z)*(1.-st*.5); float pud=smoothstep(.5,.62,n3(vec3(p*.42,3.))*.75+(1.-Nn.z)*.35+rest*.12)*smoothstep(.985,.998,N0.y)*wet*(1.-w[0]*.8); C*=1.-wet*.3; gR=mix(gR,.42,wet*(1.-w[0])*.8);
        if(pud>.01){ vec2 rp=p*3.; vec2 ri=vec2(0.); for(int i=0;i<2;i++){ vec2 id=floor(rp+float(i)*.5),f=fract(rp+float(i)*.5)-.5; float hh=h3(vec3(id,float(i))),tt=fract(uTimeG*1.1+hh),rr=length(f); ri+=f/max(rr,.02)*sin((rr-tt*.5)*50.)*smoothstep(.08,.0,abs(rr-tt*.5))*(1.-tt); } C*=1.-pud*.55; gN=normalize(mix(gN,normalize(vec3(ri.x*.25,1.,ri.y*.25)),pud)); gR=mix(gR,.05,pud); }
        float tide=1.-smoothstep(-.1,.5,vWP.y+(m2-.5)*.2); C*=1.-tide*.45; gR=mix(gR,.25,tide*.8);
        C*=.84+.32*n3(vec3(p*.035,9.)); diffuseColor.rgb=C; }`.replace('%LEN%', roadLen.toFixed(1)).replace('uTimeG', 'uTime'))
    .replace('uniform float uWet;', 'uniform float uWet,uTime;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);');
};
const D = new Float32Array(grid.length), W = GX + 1; // 풀이 나는 정도
function buildLand() {
  const n = grid.length, pos = new Float32Array(n * 3), spl = new Float32Array(n * 4), nor = new Float32Array(n * 3), nv = V();
  for (let j = 0, k = 0; j <= GZ; j++) for (let i = 0; i <= GX; i++, k++) {
    const x = X0 + i * CS, z = Z0 + j * CS, h = grid[k], p = prog(z), l = grid[k - (i > 0)], r = grid[k + (i < GX)], u = grid[k - (j > 0 ? W : 0)], d = grid[k + (j < GZ ? W : 0)]; pos.set([x, h, z], k * 3); nv.set(l - r, 2 * CS, u - d).normalize(); nor.set([nv.x, nv.y, nv.z], k * 3);
    let plot = 0, near = 99; for (const s of STOPS) { const q = Math.hypot(x - s.pos.x, z - s.pos.z); near = Math.min(near, q); plot = Math.max(plot, smooth(11.2, 9.2, q)); const a = roadAt(s.t), dx = a.x - s.pos.x, dz = a.z - s.pos.z, L = dx * dx + dz * dz, f = clamp(((x - s.pos.x) * dx + (z - s.pos.z) * dz) / L), e = Math.hypot(x - s.pos.x - dx * f, z - s.pos.z - dz * f); plot = Math.max(plot, smooth(3.6, 2.2, e) * (f < 1 ? 1 : 0)); }
    const sl = Math.hypot(r - l, d - u) / 2 / CS, rd = Math.abs(rgrid[k * 2]), sand = smooth(1.5, .5, h), patch = fbm(x * .06, z * .06);
    const g = clamp((.35 + patch * 1.1) * lerp(.45, 1.15, smooth(.05, .5, p)) * smooth(1, .5, sl) * (1 - sand) * smooth(2.2, 4.4, rd) * (1 - plot)); D[k] = g * smooth(9.8, 11.5, near); spl.set([g, Math.max(smooth(.25, .8, sl), smooth(.55, .8, fbm(x * .05 + 9, z * .05)) * lerp(.9, .3, p)), sand, plot], k * 4);
  }
  // 화면 밖의 땅은 그리지 않도록 조각으로 나눈다
  const share = {}; for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['spl', spl, 4], ['rd', rgrid, 2]]) share[k] = new T.BufferAttribute(a, s); const m = mat(new T.MeshStandardMaterial({ roughness: 1 }), groundFx), B = 34;
  for (let bj = 0; bj < GZ; bj += B) for (let bi = 0; bi < GX; bi += B) {
    const ix = []; let lo = 1e9, hi = -1e9; for (let j = bj; j < Math.min(GZ, bj + B); j++) for (let i = bi; i < Math.min(GX, bi + B); i++) { const k = j * W + i; lo = Math.min(lo, grid[k]); hi = Math.max(hi, grid[k], grid[k + W + 1]); ix.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); } if (hi < -3) continue;
    const g = new T.BufferGeometry(); for (const k in share) g.setAttribute(k, share[k]); g.setIndex(ix); const c = V(X0 + (bi + B / 2) * CS, (lo + hi) / 2, Z0 + (bj + B / 2) * CS); g.boundingSphere = new T.Sphere(c, Math.hypot(B * CS * .72, (hi - lo) / 2 + 1)); const me = new T.Mesh(g, m); me.receiveShadow = true; scene.add(me);
  }
}
// 바다 건너 겹겹이 보이는 섬
function buildFar() {
  const p = [], ix = [], seg = 260, m = mat(new T.MeshStandardMaterial({ color: 0x55664c, roughness: 1 })); let base = 0;
  for (const [R, amp, off] of [[330, 26, 3], [470, 58, 40], [640, 110, 90]]) { for (let r = 0; r < 6; r++) for (let i = 0; i <= seg; i++) { const a = i / seg * 6.2832, q = R + r * 22, x = Math.cos(a) * q, z = Math.sin(a) * q * 1.12, e = Math.sin(r / 5 * Math.PI); p.push(x, -6 + e * amp * Math.max(0, fbm(Math.cos(a) * 5 + off, Math.sin(a) * 5 + off) - .38) * 2.6 * (.8 + noise(i * .7, r + off) * .5), z); if (r < 5 && i < seg) { const k = base + r * (seg + 1) + i; ix.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1); } } base = p.length / 3; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); m.side = T.DoubleSide; const me = new T.Mesh(g, m); me.frustumCulled = false; scene.add(me);
}

let hTex;
function heightTex() { const d = new Uint16Array(grid.length * 4), hf = T.DataUtils.toHalfFloat; for (let k = 0; k < grid.length; k++) { d[k * 4] = hf(grid[k]); d[k * 4 + 1] = hf(D[k]); d[k * 4 + 3] = 15360; } hTex = new T.DataTexture(d, GX + 1, GZ + 1, T.RGBAFormat, T.HalfFloatType); hTex.minFilter = hTex.magFilter = T.LinearFilter; hTex.needsUpdate = true; }
const HUV = `vec2 hUv(vec2 w){ return ((w-vec2(${X0.toFixed(2)},${Z0.toFixed(2)}))/${CS.toFixed(2)}+.5)/vec2(${GX + 1}.,${GZ + 1}.); }`;

/* 풀: 실제 풀을 찍은 카드를 여행자 둘레에 감싸 돌려 써서 개수는 그대로, 들판은 끝없이 보인다 */
function buildGrass() {
  const count = tier.grass, g = new T.InstancedBufferGeometry(), v = [], ix = [], uv = [];
  for (let q = 0; q < 2; q++) for (let i = 0; i < 3; i++) { const y = i / 2; v.push(-.5, y, q, .5, y, q); uv.push(0, 1 - y, 1, 1 - y); if (i < 2) { const k = q * 6 + i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(v.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix);
  const off = new Float32Array(count * 4); for (let i = 0; i < off.length; i++) off[i] = Math.random(); g.setAttribute('off', new T.InstancedBufferAttribute(off, 4)); g.instanceCount = count;
  const m = new T.MeshLambertMaterial({ map: A.tex.blades, side: T.DoubleSide, alphaTest: .38, envMapIntensity: .9 }), area = tier.ao ? 54 : 30;
  mat(m, sh => {
    Object.assign(sh.uniforms, { hTex: { value: hTex }, area: { value: area } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 off; uniform sampler2D hTex; uniform float uTime,uWind,area; uniform vec3 uMe,uField; varying vec3 vG; varying vec2 vU; varying float vY; ${HUV}
      float hs(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.54); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <begin_vertex>', `
      vec2 w=(off.xy-.5)*area; vec2 c=uField.xz; w+=floor((c-w)/area+.5)*area; float era=smoothstep(130.,-70.,w.y); float gH=mix(.36,.5,era),dry=mix(.85,.04,smoothstep(0.,.55,era)),flo=smoothstep(.45,1.,era)*.16;
      vec4 hd=texture2D(hTex,hUv(w)); float edge=1.-smoothstep(area*.36,area*.5,distance(w,c)); float patchy=vn(w*.16);
      float keep=step(off.w*.9+.06,hd.g*(.9+patchy*1.3))*step(.02,edge); float isF=step(1.-flo,off.z)*step(.45,vn(w*.09+7.)); float yaw=off.w*50.+position.z*1.57;
      float s=gH*(.62+fract(off.z*7.3)*.75)*(.6+patchy*.8)*mix(.35,1.,edge)*mix(.5,1.,smoothstep(.05,.55,hd.g))*keep; s*=smoothstep(.7,2.4,distance(vec3(w.x,hd.r+.25,w.y),cameraPosition)); float thin=step(.72,fract(off.w*31.7)); float hh=s*(isF>.5?.72:1.),wd=s*(isF>.5?.72:mix(1.25,.9,thin));
      float d1=step(fract(off.x*17.3),clamp(dry+(vn(w*.05+3.)-.5)*.5,0.,1.)); float r=fract(off.y*23.1); float cell=isF>.5?12.+floor(r*4.):thin>.5?8.+d1*2.+floor(r*2.):d1*4.+floor(r*4.);
      vU=(vec2(mod(cell,4.),floor(cell/4.))+mix(vec2(.015),vec2(.985),vec2(fract(off.x*5.)>.5?uv.x:1.-uv.x,uv.y)))/4.;
      vec2 sd=vec2(cos(yaw),sin(yaw)); float gust=vn(w*.07-uTime*vec2(.75,.4)*uWind); float t=position.y*position.y;
      vec2 bend=vec2(.8,.45)*((gust-.3)*.75*uWind+sin(uTime*2.6+w.x*.9+w.y)*.06)+sd.yx*(off.z-.5)*.45;
      vec2 away=w-uMe.xz; float pd=length(away); bend+=away/max(pd,.05)*smoothstep(1.,.15,pd)*1.3*step(abs(uMe.y-.9-hd.r),1.2);
      vec3 transformed=vec3(w.x+sd.x*position.x*wd+bend.x*t*hh, hd.r+hh*position.y*(1.-min(dot(bend,bend)*.2*t,.6))-.03*s, w.y+sd.y*position.x*wd+bend.y*t*hh); vY=position.y;
      vG=mix(vec3(.86,.76,.62),vec3(.92,1.,.72),era)*(1.25+vn(w*.05)*.7); vG*=mix(vec3(1.),vec3(.8,.95,1.35),d1*(1.-thin))*mix(vec3(1.65,1.45,1.15),vec3(1.),max(d1,thin)); if(isF>.5) vG=vec3(1.7);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG; varying vec2 vU; varying float vY;')
      .replace('#include <map_fragment>', 'vec4 gt=texture2D(map,vU); gt.a*=1.+max(0.,log2(length(fwidth(vU))*512.))*.35; diffuseColor.rgb*=gt.rgb*vG*mix(.42,1.12,smoothstep(0.,.7,vY)); diffuseColor.a=gt.a;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal+uSunV*.75); vec3 nonPerturbedNormal=normal;').replace('#include <normal_fragment_maps>', '')
      .replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*uSunC*pow(max(dot(normalize(-vViewPosition),uSunV),0.),4.)*.3*vY;\n#include <opaque_fragment>');
  });
  const me = new T.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; scene.add(me);
}

/* 바다: 물결, 하늘 반사, 얕은 곳의 옥빛과 물가 거품 */
function buildSea() {
  const g = new T.CircleGeometry(1000, 90).rotateX(-Math.PI / 2), m = mat(new T.MeshStandardMaterial({ color: 0x0d3a45, roughness: .09, envMapIntensity: 1.1 }), sh => {
    sh.uniforms.hTex = { value: hTex };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D hTex; uniform float uTime;' + HUV + NOISE + `
      float sw(vec2 p){ return n3(vec3(p*.32,uTime*.35))*.55+n3(vec3(p*.9+7.,uTime*.6))*.28+n3(vec3(p*2.4,uTime*1.1))*.12; }`)
      .replace('#include <color_fragment>', `vec2 wp=vWP.xz; vec2 u=hUv(wp); float dep=8.; if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.) dep=vWP.y-texture2D(hTex,u).r; float sh=exp(-max(dep,0.)*.55); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.1,.42,.4),sh*.85);
        float nn=n3(vec3(wp*1.1,uTime*.4)); float wv=sin(dep*3.2+uTime*1.3+nn*3.)*.5+.5; float foam=smoothstep(.5,.05,dep-wv*.22)+smoothstep(.62,.95,wv*nn*1.7)*smoothstep(2.2,.4,dep); foam*=smoothstep(.2,.75,n3(vec3(wp*2.7,uTime*.7))+smoothstep(.35,0.,dep)*.6); foam=clamp(foam,0.,1.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.88),foam*.85);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.09,.3,smoothstep(20.,300.,vFogDepth)),.8,foam);')
      .replace('#include <normal_fragment_maps>', '{ float e=.22; float b=sw(wp); vec2 gr=vec2(sw(wp+vec2(e,0.))-b,sw(wp+vec2(0.,e))-b)/e; normal=normalize((viewMatrix*vec4(-gr.x*.5*exp(-vFogDepth*.006),1.,-gr.y*.5*exp(-vFogDepth*.006),0.)).xyz); }');
  }); const me = new T.Mesh(g, m); me.position.y = -.35; scene.add(me);
}

/* 나무, 덤불, 바위. 가까우면 촘촘한 모델, 멀면 가벼운 모델로 바꿔 그린다 */
const LODS = [], im = new T.Matrix4(), dm = new T.Object3D(), lc = new T.Color(); let lodT = 0;
const leafFx = pink => sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind;').replace('#include <project_vertex>', `#include <project_vertex>
  { vec3 q=(instanceMatrix*vec4(transformed,1.)).xyz; float ph=instanceMatrix[3][0]+instanceMatrix[3][2]; vec3 o=vec3(sin(uTime*1.2+ph+q.y*.5)*.05+sin(uTime*3.7+q.x*3.+q.z*2.)*.02,sin(uTime*3.1+q.z*4.+q.x)*.015,cos(uTime*1.05+ph)*.035)*uWind; mvPosition.xyz+=(viewMatrix*vec4(o,0.)).xyz; gl_Position=projectionMatrix*mvPosition; }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n{ float nf=smoothstep(.9,2.6,vFogDepth); if(nf<fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453)) discard; ${pink ? 'float gl=dot(diffuseColor.rgb,vec3(.3,.59,.11)); diffuseColor.rgb=mix(vec3(.84,.46,.5),vec3(1.,.87,.88),smoothstep(.02,.22,gl))*(.6+gl*2.2);' : 'diffuseColor.rgb*=vec3(1.34,1.3,1.1);'} }`).replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*uSunC*pow(max(dot(normalize(-vViewPosition),uSunV),0.),3.)*.06;\n#include <opaque_fragment>'); };
const plain = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ float nf=smoothstep(.5,1.6,vFogDepth); if(nf<fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453)) discard; }'); };
const LEAF = [leafFx(false), leafFx(true)], dressed = new Map();
function dress(m, pink) { const k = m.uuid + pink; if (dressed.has(k)) return dressed.get(k); const q = m.clone(); dressed.set(k, q); q.metalness = 0; if (/leaf|twigs/.test(m.name)) { q.roughness = 1; q.envMapIntensity = .8; q.side = T.DoubleSide; q.alphaTest = .36; q.transparent = false; mat(q, LEAF[+pink]); q.customProgramCacheKey = () => 'leaf' + pink; return q; } q.roughness = .95; return mat(q, plain); }
export function lod(model, near, far, list, { dist = 26, bare = false, pink = false, cast = true } = {}) {
  if (!list.length) return; const isLeaf = p => /leaf|twigs/.test(p.material.name), trunk = p => /trunk|^island_tree_0\d$/.test(p.material.name), L0 = parts(model, near); let sets = [L0, [...parts(model, far).filter(p => !trunk(p)), ...L0.filter(trunk)]]; if (bare) sets = sets.map(s => s.filter(p => !isLeaf(p)));
  sets = sets.map((ps, k) => ps.map(p => { const m = new T.InstancedMesh(p.geometry, dress(p.material, pink), list.length); m.userData.pm = p.matrix; m.frustumCulled = false; m.count = 0; m.receiveShadow = true; m.castShadow = cast && !k; m.setColorAt(0, lc.setScalar(1)); scene.add(m); return m; }));
  const mats = list.map(o => { dm.position.set(o.x, ground(o.x, o.z) + (o.dy || 0), o.z); dm.rotation.set(o.rx || 0, o.ry || 0, 0); dm.scale.set(o.s, o.s * (o.sy || 1), o.s); dm.updateMatrix(); return dm.matrix.clone(); }); LODS.push({ list, mats, sets, dist: dist * tier.far, at: new Int8Array(list.length).fill(-2) });
}
const fw = V(); export function updateLod(p, dt) { // 카메라 뒤쪽과 아주 먼 것은 그리지 않는다
  if ((lodT -= dt) > 0) return; lodT = .25; cam.getWorldDirection(fw);
  for (const L of LODS) { let ch = false; L.list.forEach((o, i) => { const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz), hide = d > Math.min(L.dist < 14 ? 55 : 230, 2 / scene.fog.density) * tier.far || (d > 34 && dx * fw.x + dz * fw.z < -.15 * d && fw.y > -.5), k = hide ? -1 : L.at[i] === 0 ? +(d > L.dist * 1.12) : +(d > L.dist); if (k !== L.at[i]) { L.at[i] = k; ch = true; } }); if (!ch) continue;
    L.sets.forEach((ms, k) => ms.forEach(m => { let n = 0; L.list.forEach((o, i) => { if (L.at[i] !== k) return; m.setMatrixAt(n, im.multiplyMatrices(L.mats[i], m.userData.pm)); m.setColorAt(n++, lc.setRGB(...(o.c || [1, 1, 1])).multiplyScalar(o.tint ?? 1)); }); m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; })); }
}
export const TREES = [];
function buildNature() {
  const r = seeded(82), spots = (n, want, make, road = 6.5, plot = 14) => { const a = []; for (let i = 0; i < n * 26 && a.length < n; i++) { const x = (r() - .5) * 206, z = 8 + (r() - .5) * 345, h = ground(x, z); if (h < 1.5 || r() > want(prog(z), x, z) || nearRoad(x, z).d < road || STOPS.some(s => Math.hypot(x - s.pos.x, z - s.pos.z) < plot)) continue; a.push({ x, z, ry: r() * 6.28, ...make(r, prog(z)) }); } return a; };
  const grove = (x, z) => smooth(.4, .55, fbm(x * .045 + 3, z * .045)), S = (a, b, c) => r => ({ s: a + r() * b, tint: .8 + r() * .3, c }), T_ = (...a) => { TREES.push(...a.flat()); return a.flat(); };
  const near = '_(leaf|wood)0', far = '_(leaf|wood)1';
  lod('oak', near, far, T_(spots(44, (p, x, z) => (1 - smooth(.13, .3, p)) * (.3 + grove(x, z)), S(.85, .9))), { bare: true, dist: 24 });
  lod('oak', near, far, T_(spots(105, (p, x, z) => smooth(.2, .5, p) * grove(x, z), S(1.05, .9))), { dist: 24 });
  lod('olive', near, far, T_(spots(46, (p, x, z) => smooth(.12, .3, p) * (1 - smooth(.5, .8, p) * .6) * grove(x, z), S(.95, .6))), { dist: 24 });
  lod('olive2', near, far, T_(spots(60, (p, x, z) => smooth(.34, .7, p) * (.2 + grove(x, z)), S(1.15, .7))), { dist: 24 });
  // 길가에 줄지어 선 벚나무: 경력 후반부
  const row = []; for (let t = .5; t < .99; t += .0125) for (const s of [-1, 1]) { const p = roadAt(t), d = roadDir(t), x = p.x - d.z * s * 6.6, z = p.z + d.x * s * 6.6; if (STOPS.some(q => Math.hypot(x - q.pos.x, z - q.pos.z) < 13.4) || nearRoad(x, z).d < 5.6) continue; row.push({ x, z, ry: r() * 6.28, s: 1 + r() * .3, tint: .95 + r() * .15 }); } lod('olive2', near, far, T_(row), { pink: true, dist: 24 });
  lod('bush', near, far, spots(150, p => .15 + p * .7, S(.45, .55), 4.6, 12), { dist: 14 }); lod('broom', near, far, spots(230, p => .12 + p * .8, S(.6, .8), 4.2, 12), { dist: 14 });
  const rk = spots(170, p => 1 - p * .55, r => ({ s: .3 + r() * r() * 1.9, sy: .8 + r() * .4, tint: .75 + r() * .35, dy: -.08 }), 4.6, 12.5), sz = [.72, .72, 1.5, 1.6]; ['rockA', 'rockB', 'rockC', 'rockD'].forEach((m, k) => lod(m, '_near', '_far', rk.filter((_, i) => i % 4 === k).map(o => ({ ...o, s: o.s * sz[k] })), { dist: 16 })); TREES.push(...rk.filter(o => o.s > .7).map(o => ({ ...o, s: o.s * 3.4 })));
  const peb = spots(520, (p, x, z) => { const d = nearRoad(x, z).d; return d < 7 && p < .5 ? 1 : .02; }, r => ({ s: .5 + r() * r() * 1.4, tint: .7 + r() * .4, rx: r() * 6, dy: -.02 }), 1.2, 7); ['a', 'b', 'c', 'd'].forEach((k, i) => lod('stones', `_${k}_near`, `_${k}_far`, peb.filter((_, n) => n % 4 === i), { dist: 9, cast: false }));
}
export function build() {
  buildLand(); heightTex(); buildFar(); buildSea(); buildGrass(); buildNature();
  const R = seeded(5), RN = touchy() ? 260 : 620, rp = new Float32Array(RN * 6), rs = Array.from({ length: RN }, () => [R() * 34 - 17, R() * 20, R() * 34 - 17]), rg = new T.BufferGeometry(); rg.setAttribute('position', new T.BufferAttribute(rp, 3));
  const rain = new T.LineSegments(rg, new T.LineBasicMaterial({ color: 0xcfdbe4, transparent: true, opacity: .3, fog: false, depthWrite: false })); rain.frustumCulled = false; scene.add(rain);
  return (p, focus, dt) => {
    U.uTime.value += dt; const wet = 1 - smooth(.1, .22, p); U.uWet.value = 1; U.uWind.value = lerp(1, 1.35, wet); U.uField.value.copy(focus); updateLod(focus, dt); rain.visible = wet > .02; rain.material.opacity = .3 * wet;
    if (rain.visible) { rs.forEach((r, n) => { r[1] -= dt * 22; if (r[1] < 0) r[1] += 20; const x = cam.position.x + r[0], y = cam.position.y - 9 + r[1], z = cam.position.z + r[2]; rp.set([x, y, z, x + .05, y + .55, z], n * 6); }); rg.attributes.position.needsUpdate = true; }
  };
}
const touchy = () => tier.ao === 0;

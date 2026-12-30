// 유화 렌더링. 밝기의 결을 따라 붓질 방향을 정하고(구조 텐서), 그 방향으로 길쭉한 붓자국을 놓는다(비등방 쿠와하라)
import { T } from './state.js';

const vs = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
const quad = (fragmentShader, uniforms, defines = {}) => new T.ShaderMaterial({ vertexShader: vs, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });
const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new T.Scene(), plane = new T.Mesh(new T.PlaneGeometry(2, 2)); plane.frustumCulled = false; scene.add(plane);
const blit = (r, m, target) => { plane.material = m; r.setRenderTarget(target); r.render(scene, cam); };
const rt = (type = T.HalfFloatType) => new T.WebGLRenderTarget(4, 4, { type, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter });

function bristleTex() { // 붓털 무늬에 쓸 난수
  const n = 256, d = new Uint8Array(n * n * 4); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 256; const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t;
}

export class PaintPass {
  constructor(camera) {
    this.enabled = true; this.needsSwap = true; this.clear = false; this.renderToScreen = false; this.camera = camera; this.amount = 1; this.depth = rt(); this.tA = rt(); this.tB = rt(); this.tP = rt();
    this.mDepth = quad('varying vec2 v; uniform highp sampler2D d; uniform vec2 nf; void main(){ float z=texture2D(d,v).x*2.-1.; gl_FragColor=vec4(2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x)),0.,0.,1.); }', { d: { value: null }, nf: { value: new T.Vector2() } });
    this.mTensor = quad(`varying vec2 v; uniform sampler2D t; uniform vec2 px; vec3 s(float x,float y){ return clamp(texture2D(t,v+vec2(x,y)*px).rgb,0.,1.); }
      void main(){ vec3 a=s(-1.,-1.),b=s(0.,-1.),c=s(1.,-1.),d=s(-1.,0.),e=s(1.,0.),f=s(-1.,1.),g=s(0.,1.),h=s(1.,1.); vec3 u=(c+2.*e+h-a-2.*d-f)*.25,w=(f+2.*g+h-a-2.*b-c)*.25; gl_FragColor=vec4(dot(u,u),dot(w,w),dot(u,w),1.); }`, { t: { value: null }, px: { value: new T.Vector2() } });
    this.mBlur = quad(`varying vec2 v; uniform sampler2D t; uniform vec2 px; void main(){ vec4 c=vec4(0.); float w=0.; for(int i=-4;i<=4;i++){ float k=exp(-float(i*i)/9.); c+=texture2D(t,v+px*float(i))*k; w+=k; } gl_FragColor=c/w; }`, { t: { value: null }, px: { value: new T.Vector2() } });
    this.u = { t: { value: null }, ten: { value: null }, dep: { value: null }, paint: { value: null }, noise: { value: bristleTex() }, px: { value: new T.Vector2() }, rad: { value: 4 }, amt: { value: 1 }, unit: { value: 1 } };
    this.mPaint = quad(`varying vec2 v; uniform sampler2D t,ten,dep,noise; uniform vec2 px; uniform float rad,amt,unit;
      void main(){
        vec3 g=texture2D(ten,v).xyz; float z=texture2D(dep,v).x; vec3 src=clamp(texture2D(t,v).rgb,0.,1.);
        float q=sqrt(max((g.x-g.y)*(g.x-g.y)+4.*g.z*g.z,0.)),l1=.5*(g.x+g.y+q),l2=.5*(g.x+g.y-q); vec2 dir=vec2(l1-g.x,-g.z); dir=dot(dir,dir)>1e-12?normalize(dir):vec2(.8,.6);
        float A=(l1-l2)/(l1+l2+1e-5)*smoothstep(1e-6,4e-4,l1);
        // 가까운 사람과 얼굴은 가는 붓, 먼 산과 하늘은 굵은 붓
        float R=max(1.6,rad*(mix(.5,1.,smoothstep(1.5,7.,z))+.45*smoothstep(12.,60.,z))), a=R*clamp(1.+A,1.,2.),b=R*clamp(1./(1.+A),.5,1.);
        mat2 SR=mat2(dir.x/a,-dir.y/b,dir.y/a,dir.x/b);
        vec4 m[8]; vec3 s[8]; for(int k=0;k<8;k++){ m[k]=vec4(0.); s[k]=vec3(0.); }
        float zeta=2./R*.5+.1, eta=(zeta+cos(.3927))/(sin(.3927)*sin(.3927));
        for(int j=-N;j<=N;j++) for(int i=-N;i<=N;i++){
          vec2 o=vec2(float(i),float(j))/float(N); vec2 p=o*max(a,b); vec2 w2=SR*p; float r2=dot(w2,w2); if(r2>1.) continue;
          vec3 c=clamp(texture2D(t,v+p*px).rgb,0.,1.); vec2 e=w2*2.; float sum=0.; float w[8]; float x,y; x=zeta-eta*e.x*e.x; y=zeta-eta*e.y*e.y; float h;
          h=max(0.,e.y+x); sum+=w[0]=h*h; h=max(0.,-e.x+y); sum+=w[2]=h*h; h=max(0.,-e.y+x); sum+=w[4]=h*h; h=max(0.,e.x+y); sum+=w[6]=h*h;
          e=.70710678*vec2(e.x-e.y,e.x+e.y); x=zeta-eta*e.x*e.x; y=zeta-eta*e.y*e.y;
          h=max(0.,e.y+x); sum+=w[1]=h*h; h=max(0.,-e.x+y); sum+=w[3]=h*h; h=max(0.,-e.y+x); sum+=w[5]=h*h; h=max(0.,e.x+y); sum+=w[7]=h*h;
          float gg=exp(-2.2*r2)/max(sum,1e-5); for(int k=0;k<8;k++){ float wk=w[k]*gg; m[k]+=vec4(c*wk,wk); s[k]+=c*c*wk; } }
        vec4 o=vec4(0.); for(int k=0;k<8;k++){ if(m[k].w<1e-4) continue; vec3 mc=m[k].rgb/m[k].w, sd=abs(s[k]/m[k].w-mc*mc); float w=1./(1.+pow(900.*(sd.r+sd.g+sd.b),4.)); o+=vec4(mc*w,w); }
        vec3 c=o.w>0.?o.rgb/o.w:src;
        gl_FragColor=vec4(c,1.); }`, this.u, { N: 4 });
    // 붓털과 캔버스 올은 원래 해상도로 입힌다
    this.mFinish = quad(`varying vec2 v; uniform sampler2D t,ten,dep,noise,paint; uniform vec2 px; uniform float amt,unit;
      void main(){
        vec3 g=texture2D(ten,v).xyz,src=clamp(texture2D(t,v).rgb,0.,1.),c=texture2D(paint,v).rgb; float z=texture2D(dep,v).x,q=sqrt(max((g.x-g.y)*(g.x-g.y)+4.*g.z*g.z,0.)),l1=.5*(g.x+g.y+q),l2=.5*(g.x+g.y-q); vec2 dir=vec2(l1-g.x,-g.z); dir=dot(dir,dir)>1e-12?normalize(dir):vec2(.8,.6); float A=(l1-l2)/(l1+l2+1e-5)*smoothstep(1e-6,4e-4,l1);
        // 붓털 자국: 결을 따라 난수를 문질러 물감의 두께를 만들고, 왼쪽 위에서 빛을 비춘다
        float body=mix(.16,1.,A)*mix(1.,.55,smoothstep(30.,140.,z)); vec2 uv=v/px/unit; float h0=0.,h1=0.; vec2 nrm=vec2(-dir.y,dir.x); for(int i=-5;i<=5;i++){ vec2 q2=uv+dir*float(i)*2.6; h0+=texture2D(noise,q2/256./3.2).r; h1+=texture2D(noise,(q2+nrm*2.)/256./3.2).r; } h0/=11.; h1/=11.;
        float lum=dot(c,vec3(.299,.587,.114)),thick=smoothstep(.08,.75,lum); float relief=(h0-h1)*sign(nrm.y+nrm.x*.5+1e-4)*3.2; c*=1.+relief*body*(.12+.2*thick); c+=(h0-.5)*.1*body*(.3+lum);
        // 캔버스 올
        vec2 cv=uv*.95; float weave=(sin(cv.x*2.1)*sin(cv.y*2.1)); c*=1.+weave*.018*(1.25-lum);
        // 물감 색: 그늘은 따뜻한 밤색, 밝은 곳은 금빛
        float L=dot(c,vec3(.299,.587,.114)); c=mix(vec3(L),c,1.07); c=mix(c*vec3(1.04,.98,.93)+vec3(.016,.01,.006),c*vec3(1.035,1.005,.94),smoothstep(.05,.55,L)); c=mix(c,c*c*(3.-2.*c),.28);
        gl_FragColor=vec4(mix(src,clamp(c,0.,1.),amt),1.); }`, this.u);
  }
  setSize(w, h) { const a = Math.max(2, w >> 1), b = Math.max(2, h >> 1); this.w = w; this.h = h; this.depth.setSize(a, b); this.tA.setSize(a, b); this.tB.setSize(a, b); const k = Math.min(1, 810 / h); this.pw = Math.round(w * k); this.ph = Math.round(h * k); this.tP.setSize(this.pw, this.ph); }
  setDetail(n) { this.mPaint.defines.N = n; this.mPaint.needsUpdate = true; }
  grabDepth(r, tex) { if (!this.enabled || !tex) return; this.mDepth.uniforms.d.value = tex; this.mDepth.uniforms.nf.value.set(this.camera.near, this.camera.far); blit(r, this.mDepth, this.depth); }
  render(r, write, read) {
    const { tA, tB, u } = this, px = 1 / tA.width, py = 1 / tA.height; this.mTensor.uniforms.t.value = read.texture; this.mTensor.uniforms.px.value.set(px, py); blit(r, this.mTensor, tA);
    const b = this.mBlur.uniforms; b.t.value = tA.texture; b.px.value.set(px, 0); blit(r, this.mBlur, tB); b.t.value = tB.texture; b.px.value.set(0, py); blit(r, this.mBlur, tA);
    u.t.value = read.texture; u.ten.value = tA.texture; u.dep.value = this.depth.texture; u.px.value.set(1 / this.pw, 1 / this.ph); u.unit.value = Math.max(.6, this.h / 1080); u.rad.value = Math.max(2, this.ph / 1080 * 6.2); u.amt.value = this.amount; blit(r, this.mPaint, this.tP);
    u.paint.value = this.tP.texture; u.px.value.set(1 / this.w, 1 / this.h); blit(r, this.mFinish, this.renderToScreen ? null : write);
  }
  dispose() {}
}

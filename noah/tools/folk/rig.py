# 뼈 15개를 넣고 비중을 구해 게임용 JSON으로 묶는다
import bpy,sys,json,base64,math,numpy as np; from mathutils.kdtree import KDTree; from mathutils import Vector
p,name,out,tall=sys.argv[1],sys.argv[2],sys.argv[3],float(sys.argv[4]); d=np.load(p+'_low.npz'); X=d['X'].astype('f8'); T=d['T']; UV=d['UV']; N=d['N']; RIG=json.load(open('rigs.json'))[name]
NM=['hips','torso','head','armL','foreL','handL','armR','foreR','handR','legL','shinL','footL','legR','shinR','footR']; J=np.zeros((15,3)); tip={}
def dep(x,z,r=.03): # 그 자리 몸통의 앞뒤 가운데
    m=(abs(X[:,0]-x)<r)&(abs(X[:,2]-z)<r); return (X[m,1].min()+X[m,1].max())/2 if m.any() else 0
for i,n in enumerate(NM):
    s=-1 if n[-1]=='R' and n not in('hips','torso') else 1; x,z=RIG[n[:-1] if n[-1] in 'LR' and i>2 else n][:2]; J[i]=(s*x,dep(s*x,z),z)
for s,S in (1,'L'),(-1,'R'):
    x,z=RIG['tip']; tip['hand'+S]=np.array([s*x,dep(s*x,z),z]); a=J[NM.index('foot'+S)]; J[NM.index('foot'+S),1]=J[NM.index('shin'+S),1]=J[NM.index('leg'+S),1]=dep(a[0],a[2],.02); tip['foot'+S]=a+[0,-.06,-.03]
end=lambda i:{0:J[1],1:J[2],2:J[2]+[0,0,.12],3:J[4],4:J[5],5:tip['handL'],6:J[7],7:J[8],8:tip['handR'],9:J[10],10:J[11],11:tip['footL'],12:J[13],13:J[14],14:tip['footR']}[i]
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; m=bpy.data.meshes.new('m'); m.from_pydata(X.tolist(),[],T.tolist()); o=bpy.data.objects.new('o',m); sc.collection.objects.link(o); bpy.context.view_layer.objects.active=o; o.select_set(True); r=o.modifiers.new('r','REMESH'); r.mode='VOXEL'; r.voxel_size=.0065; bpy.ops.object.modifier_apply(modifier='r')
ad=bpy.data.armatures.new('a'); ao=bpy.data.objects.new('a',ad); sc.collection.objects.link(ao); bpy.context.view_layer.objects.active=ao; bpy.ops.object.mode_set(mode='EDIT')
for i,n in enumerate(NM): b=ad.edit_bones.new(n); b.head=J[i]; b.tail=end(i)
bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(True); ao.select_set(True); bpy.ops.object.parent_set(type='ARMATURE_AUTO')
V=np.array([v.co for v in m.vertices]); W=np.zeros((len(V),15)); gi={g.index:NM.index(g.name) for g in o.vertex_groups}
for v in m.vertices:
    for g in v.groups: W[v.index,gi[g.group]]=g.weight
kd=KDTree(len(V)); [kd.insert(v,i) for i,v in enumerate(V)]; kd.balance(); w=np.zeros((len(X),15))
for i,x in enumerate(X):
    for _,j,ds in kd.find_n(x,4): w[i]+=W[j]/(ds+.002)
bad=w.sum(1)<1e-6; print('비중 없음',bad.sum()); w[bad,0]=1; w/=w.sum(1,keepdims=True)
# 치마: 두 다리를 부드럽게 따라간다
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); zb,zh=RIG['skirt']; arm=w[:,3:9].sum(1)>.5; sk=(X[:,2]<zb)&(X[:,2]>zh)&~arm; rr=np.hypot(X[:,0],X[:,1]-J[0,1]); t=ss(zb,zh,X[:,2])*.8; L=ss(-.085,.085,X[:,0]); q=np.zeros((len(X),15)); q[:,0]=1-t; q[:,9]=t*L; q[:,12]=t*(1-L); mix=(sk*ss(zh-.004,zh+.001,X[:,2]))[:,None]; w=w*(1-mix)+q*mix
rd=np.stack([X[:,0],X[:,1]-J[0,1],0*X[:,0]],1); rd/=np.linalg.norm(rd,axis=1)[:,None]+1e-9; k_=.85*((X[:,2]<zb)&(X[:,2]>zh-.016)&~arm)[:,None]*((N*rd).sum(1)>-.15)[:,None]; N=N*(1-k_)+rd*k_; N/=np.linalg.norm(N,axis=1)[:,None]+1e-9 # 치마 그늘이 주름마다 끊기지 않게
# 오른손은 연장을 쥐게 굽힌다
h=RIG.get('grip',1); S='R'; b=NM.index('handR'); wr=J[b]; ax=tip['handR']-wr; ln=np.linalg.norm(ax); ax/=ln; M=w[:,b]>.5; u=(X-wr)@ax; a_=np.cross(ax,[0,-1.,0]); a_/=np.linalg.norm(a_); fr=np.cross(a_,ax) # 손가락 줄은 앞뒤로 늘어선다
pn=np.array([1.,0,0]); pn-=ax*(pn@ax); pn/=np.linalg.norm(pn); hg=np.cross(ax,pn)
g=np.where(M)[0]; U=((X[g]-wr)@ax)/ln; mid=np.median((X[g][(U>.3)&(U<.6)]-wr)@pn); side=(X[g]-wr)@hg; r_=.30*ln; c0=.40; hg_=hg # 손가락을 반지름 r_의 원으로 만다. 엄지(손바닥 쪽으로 튀어나온 점)는 둔다
for v,u_ in zip(g,U):
    if u_<=c0: continue
    s_=(u_-c0)*ln; a_=min(s_/r_,3.4)*RIG.get('curl',1); h_=(X[v]-wr)@pn-mid; th=h_>.28*ln
    if th: continue
    c=wr+ax*c0*ln+pn*(mid+r_); dr=ax*np.sin(a_)-pn*np.cos(a_); X[v]=c+dr*(r_-h_)+hg*((X[v]-wr)@hg)
    n=N[v]; N[v]=(ax*np.cos(a_)+pn*np.sin(a_))*(n@ax)+(-ax*np.sin(a_)+pn*np.cos(a_))*(n@pn)+hg*(n@hg)
at=wr+ax*c0*ln+pn*(mid+r_)
# 게임 좌표: y가 위, z가 앞
k=tall/(X[:,2].max()-X[:,2].min()); g0=X[:,2].min(); cv=lambda a:np.stack([a[...,0],a[...,2]-g0,-a[...,1]],-1)*k; cn=lambda a:np.stack([a[...,0],a[...,2],-a[...,1]],-1)
Jg=cv(J); E={i:cv(np.asarray(end(i),float)) for i in range(15)}; R=[]
def rot(a,b): a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); v=np.cross(a,b); c=a@b; K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K+K@K/(1+c)
for i,n in enumerate(NM): R.append(np.eye(3) if i<3 or n[:4]=='foot' else rot(np.array([0,-1.,0]),E[i]-Jg[i]))
grip={}; Rh=R[b]; grip['R']=[(Rh.T@(cv(at)-Jg[b])).tolist(),(Rh.T@cn(hg*(1 if hg[1]<0 else -1))).tolist(),(Rh.T@cn(pn)).tolist()]; grip['L']=grip['R']
# 점을 uv 이음매에서 나눈다
key=np.round(UV.reshape(-1,2)*8192).astype('i8'); ky=np.column_stack([T.reshape(-1),key]); uq,fi,iv=np.unique(ky,axis=0,return_index=True,return_inverse=True); vi=ky[fi,0].astype(int); ix=iv.reshape(-1); P=cv(X)[vi]; Nn=cn(N)[vi]; Nn/=np.linalg.norm(Nn,axis=1)[:,None]; w=w[vi]; o4=np.argsort(-w,1)[:,:4]; w4=np.take_along_axis(w,o4,1); w4/=w4.sum(1,keepdims=True); wi=np.round(w4*255).astype(int); wi[:,0]+=255-wi.sum(1)
b64=lambda a:base64.b64encode(a.tobytes()).decode(); j=dict(n=len(vi),cut=len(ix),H=tall,J=Jg.round(5).tolist(),R=[r.ravel().round(6).tolist() for r in R],grip=grip,map=name+'.webp',pos=b64(np.round(P*16000).astype('<i2')),nor=b64(np.column_stack([np.round(Nn*127),np.full(len(vi),6)]).astype('i1')),uv=b64(np.round(UV.reshape(-1,2)[fi].clip(0,1)*65535).astype('<u2')),ji=b64(o4.astype('u1')),jw=b64(wi.astype('u1')),ix=b64(ix.astype('<u2')))
json.dump(j,open(out+'/'+name+'.json','w'),separators=(',',':')); print('ok',len(vi),len(ix)//3,Jg.round(2).tolist())

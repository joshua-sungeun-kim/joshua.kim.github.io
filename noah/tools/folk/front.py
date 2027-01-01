import sys,numpy as np,cv2; from ras import *; from sklearn.cluster import KMeans
p=sys.argv[1]; d=np.load(p+'_raw.npz'); q=np.load(p+'_fit.npy'); R=1536; u,z=proj(q,d['X']); zb,tid,bc=raster((u*R).astype('f8'),z.astype('f8'),d['T'],R,R); hit=tid>=0
tex=cv2.imread(p+'_tex.png')[:,:,:3]; H,W=tex.shape[:2]; uv=(d['UV'][tid]*bc[...,None]).sum(2); alb=cv2.remap(tex,(uv[...,0]*W-.5).astype('f4'),((1-uv[...,1])*H-.5).astype('f4'),cv2.INTER_LINEAR); alb[~hit]=(150,190,210)
S=cv2.resize(cv2.imread(p+'_src.png',-1),(R,R),interpolation=cv2.INTER_AREA); a=S[:,:,3:]/255.; src=(S[:,:,:3]*a+np.array([150,190,210])*(1-a)).astype('u1')
g=lambda i:cv2.createCLAHE(3,(8,8)).apply(cv2.GaussianBlur(cv2.cvtColor(i,cv2.COLOR_BGR2GRAY),(0,0),2.2))
D=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); D.setFinestScale(2); D.setPatchSize(16); F=D.calc(g(alb),g(src),None); F=np.dstack([cv2.GaussianBlur(cv2.medianBlur(F[...,i],5),(0,0),9) for i in (0,1)]); G=D.calc(cv2.GaussianBlur(g(alb),(0,0),6),cv2.GaussianBlur(g(src),(0,0),6),None); hm=cv2.GaussianBlur(hit.astype('f4'),(0,0),110)+1e-4; G=np.dstack([cv2.GaussianBlur(G[...,i]*hit,(0,0),110)/hm for i in (0,1)])
W_=np.clip((np.arange(R)/R-.60)/.0-0,0,1) if 0 else (lambda t:t*t*(3-2*t))(np.clip((np.arange(R)/R-.17)/.05,0,1)); xa=np.abs(np.arange(R)/R-.5); arm=(lambda t:t*t*(3-2*t))(np.clip((xa-.15)/.04,0,1)); foot=(lambda t:t*t*(3-2*t))(np.clip((np.arange(R)/R-.79)/.03,0,1)); w_=(W_[:,None]*(1-arm[None]*(np.arange(R)/R<.62)[:,None])*(1-foot[:,None]))[...,None]; F=F*(1-w_)+G*w_
print('flow px',np.percentile(np.hypot(*F.transpose(2,0,1))[hit],[50,90,99]).round(1))
yy,xx=np.mgrid[:R,:R].astype('f4'); war=cv2.remap(src,xx+F[...,0].astype('f4'),yy+F[...,1].astype('f4'),cv2.INTER_LINEAR); wa=cv2.remap(S[:,:,3],xx+F[...,0].astype('f4'),yy+F[...,1].astype('f4'),cv2.INTER_LINEAR)
np.savez(p+'_front.npz',F=F.astype('f4'),z=zb.astype('f4'),q=q)
# 색 맞춤: 같은 자리의 원래 그림 색을 배워 전체 텍스처에 옮긴다
m=hit&(wa>250)&(cv2.erode(hit.astype('u1'),np.ones((25,25)))>0); lab=lambda i:cv2.cvtColor(i.astype('f4')/255,cv2.COLOR_BGR2LAB)
A=lab(cv2.GaussianBlur(alb,(0,0),1))[m]; B=lab(cv2.GaussianBlur(war,(0,0),1))[m]; km=KMeans(9,n_init=2,random_state=0).fit((A*[.5,1,1])[::97]); k=km.predict(A*[.5,1,1]); C=km.cluster_centers_/[.5,1,1]; M=np.array([np.median(B[k==i],0) for i in range(9)]); sa=np.array([A[k==i][:,0].std() for i in range(9)]); sb=np.array([B[k==i][:,0].std() for i in range(9)]); r=np.clip(sb/sa,.8,1.8)
print(np.hstack([C,M,r[:,None]]).round(1))
L=lab(tex).reshape(-1,3); O=np.empty_like(L)
for i in range(0,len(L),1<<20):
    x=L[i:i+(1<<20)]; w=np.exp(-(((x[:,None]-C)*[.5,1,1])**2).sum(2)/60)+1e-9; w/=w.sum(1,keepdims=True); o=w@M; o[:,0]+=(x[:,0]-w@C[:,0])*(w@r); o[:,1:]+=(x[:,1:]-w@C[:,1:])*.6; O[i:i+(1<<20)]=o
dk=np.clip((30-O[:,0])/14,0,1)[:,None]; O[:,1:]=O[:,1:]*(1-dk)+np.array([3.,6.])*dk; O[:,0]=O[:,0].clip(0,100); out=(cv2.cvtColor(O.reshape(H,W,3).astype('f4'),cv2.COLOR_LAB2BGR).clip(0,1)*255).astype('u1'); cv2.imwrite(p+'_col.png',out)
cv2.imwrite('p.png',np.hstack([cv2.resize(i,(700,700)) for i in (alb,war,src)])); cv2.imwrite('p2.png',np.hstack([i[20:420,560:960] for i in (alb,war,src)]))

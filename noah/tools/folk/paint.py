import sys,numpy as np,cv2; from ras import *
p=sys.argv[1]; l=np.load(p+'_low.npz'); b=cv2.imread(p+'_bake.png')[:,:,:3]; S=b.shape[0]; T=l['T']; n=len(T); uv=l['UV'].reshape(-1,2)*[S,-S]+[0,S]; _,tid,bc=raster(uv.astype('f8'),np.zeros(n*3),np.arange(n*3).reshape(-1,3),S,S); ok=tid>=0
I=T[tid[ok]]; B=bc[ok]; X=(l['X'][I]*B[...,None]).sum(1); N=(l['N'][I]*B[...,None]).sum(1); N/=np.linalg.norm(N,axis=1)[:,None]; 
has=__import__('os').path.exists; o=b.astype('f4'); tot=0
for side in 'bf':
    if not has(p+side+'_view.npz'): continue
    f=np.load(p+side+'_view.npz'); q=f['q']; c,z=proj(q,X); R=f['z'].shape[0]; P=(c*R).astype('f4'); E=view(q)-X; E/=np.linalg.norm(E,axis=1)[:,None]; fa=(N*E).sum(1)
    def rs(i,m=cv2.INTER_LINEAR,x=None):
        u=(P-.5 if x is None else x).astype('f4'); n=len(u); k=-n%1024; u=np.vstack([u,np.zeros((k,2),'f4')]).reshape(-1,1024,2); r=[cv2.remap(i,u[a:a+8192],None,m) for a in range(0,len(u),8192)]; return np.concatenate(r).reshape(len(u)*1024,-1)[:n]
    zz=cv2.erode(f['z'].astype('f4'),np.ones((3,3))); vis=(z-rs(zz,cv2.INTER_NEAREST)[:,0])<.012; s=cv2.imread(p+side+'_src.png',-1); K=s.shape[0]/R; C=(P+rs(f['F']))*K-.5; a=s[:,:,3]; dt=cv2.distanceTransform((a>200).astype('u1'),cv2.DIST_L2,5); col=rs(s[:,:,:3],cv2.INTER_LINEAR,C); ed=rs(dt,cv2.INTER_LINEAR,C)[:,0]
    ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); w=ss(.18,.34,fa)*vis*ss(9,15,ed)
    w=w*(1 if side=='f' else 1-0*w); o[ok]=o[ok]*(1-w[:,None])+col*w[:,None]; tot=np.maximum(tot,w)
# 가림 경계가 거칠지 않도록 조금 다듬는다
w=tot; m=ok.astype('u1'); k=np.ones((3,3),'u1')
for _ in range(8): # 조각 가장자리 번짐
    nb_=cv2.blur(o*m[...,None],(3,3)); nw=cv2.blur(m.astype('f4'),(3,3)); g=(m==0)&(nw>0); o[g]=(nb_[g]/nw[g][:,None]); m=cv2.dilate(m,k)
cv2.imwrite(p+'_tex2.png',o.clip(0,255).astype('u1')); print('그림을 입힌 비율',round(float((w>.5).mean()),2)); cv2.imwrite(p+'_final.webp',o.clip(0,255).astype('u1'),[cv2.IMWRITE_WEBP_QUALITY,80]); import os; print(os.path.getsize(p+'_final.webp'))

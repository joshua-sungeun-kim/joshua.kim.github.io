import sys,numpy as np,cv2; from scipy.optimize import minimize
p=sys.argv[1]; side=sys.argv[3]; d=np.load(p+'_raw.npz'); X=d['X']; src=cv2.imread(sys.argv[2],-1); al=src[:,:,3]; ys,xs=np.where(al>204); # 데모가 자른 것과 같은 정사각형
c=((xs.min()+xs.max())/2,(ys.min()+ys.max())/2); s=max(xs.max()-xs.min(),ys.max()-ys.min()); x0,y0=int(c[0]-s//2),int(c[1]-s//2); pad=cv2.copyMakeBorder(src,64,64,64,64,cv2.BORDER_CONSTANT,value=(0,0,0,0)); S=pad[y0+64:y0+64+s,x0+64:x0+64+s]; cv2.imwrite(p+side+'_src.png',S); print('src',S.shape)
R=256; M=cv2.resize(S[:,:,3],(R,R),interpolation=cv2.INTER_AREA)>127
def proj(q,X):
    yaw,f,sc,tx,ty=q; f=abs(f)+.02; c,s=np.cos(yaw),np.sin(yaw); x=X[:,0]*c-X[:,1]*s; y=X[:,0]*s+X[:,1]*c; w=1/(1+f*y); return np.stack([.5+(x*sc*w)+tx,.5-(X[:,2]*sc*w)+ty],1)
K=np.ones((3,3),'u1')
def mask(q):
    a=np.zeros((R,R),'u1'); u=(proj(q,X)*R).astype(int); g=((u>=0)&(u<R)).all(1); a[u[g,1],u[g,0]]=1; return cv2.morphologyEx(a,cv2.MORPH_CLOSE,K)>0
def cost(q): m=mask(q); return 1-(m&M).sum()/(m|M).sum()
best=min((minimize(cost,[y,f,1,0,0],method='Nelder-Mead',options=dict(initial_simplex=np.array([[y,f,1,0,0]]+[[y+(i==0)*.12,f+(i==1)*.2,1+(i==2)*.03,(i==3)*.02,(i==4)*.02] for i in range(5)]),maxiter=130)) for y in np.array([-.15,0,.15])+(np.pi if side=='b' else 0) for f in (.05,.35)),key=lambda r:r.fun); print('fit',best.x.round(4),'IoU',1-best.fun); b=best.x; b[1]=abs(b[1])+.02; np.save(p+side+'_fit.npy',b)

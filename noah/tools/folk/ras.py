import numpy as np,numba as nb
@nb.njit(cache=True)
def raster(P,Z,T,h,w):
    zb=np.full((h,w),1e9); tid=np.full((h,w),-1,np.int32); bc=np.zeros((h,w,3),np.float32)
    for t in range(len(T)):
        a,b,c=T[t]; ax,ay=P[a]; bx,by=P[b]; cx,cy=P[c]; A=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
        if abs(A)<1e-12: continue
        for y in range(max(0,int(min(ay,by,cy)-.5)),min(h,int(max(ay,by,cy)+1.5))):
            for x in range(max(0,int(min(ax,bx,cx)-.5)),min(w,int(max(ax,bx,cx)+1.5))):
                px,py=x+.5,y+.5; v=((px-ax)*(cy-ay)-(py-ay)*(cx-ax))/A; u=((bx-ax)*(py-ay)-(by-ay)*(px-ax))/A; s=1-u-v
                if u<-1e-4 or v<-1e-4 or s<-1e-4: continue
                z=s*Z[a]+v*Z[b]+u*Z[c]
                if z<zb[y,x]: zb[y,x]=z; tid[y,x]=t; bc[y,x,0]=s; bc[y,x,1]=v; bc[y,x,2]=u
    return zb,tid,bc
def proj(q,X):
    yaw,f,sc,tx,ty=q; c,s=np.cos(yaw),np.sin(yaw); x=X[:,0]*c-X[:,1]*s; y=X[:,0]*s+X[:,1]*c; w=1/(1+f*y); return np.stack([.5+x*sc*w+tx,.5-X[:,2]*sc*w+ty],1),y
def view(q): # 표면에서 카메라로 가는 방향
    yaw,f=q[0],q[1]; e=np.array([0,-1/f,0]); c,s=np.cos(yaw),np.sin(yaw); return np.array([e[0]*c+e[1]*s,-e[0]*s+e[1]*c,0])

# 배경에 남은 옅은 얼룩을 지우고 인물만 가운데에 둔다: clean.py 입력 출력
import sys,cv2,numpy as np
a=cv2.imread(sys.argv[1],-1); m=(a[...,3]>24).astype('u1'); n,l,s,_=cv2.connectedComponentsWithStats(m); k=1+s[1:,4].argmax(); m=cv2.dilate((l==k).astype('u1'),np.ones((3,3)))
a[...,3]*=m; a[a[...,3]==0]=0; x,y,w,h=s[k][:4]; S=int(max(w,h)*1.06); o=np.zeros((S,S,4),'u1'); X=(S-w)//2; Y=(S-h)//2; o[Y:Y+h,X:X+w]=a[y:y+h,x:x+w]; cv2.imwrite(sys.argv[2],o); print(sys.argv[2],o.shape,round(h/a.shape[0],3))

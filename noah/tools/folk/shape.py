import sys,shutil,time
from gradio_client import Client,handle_file
img,out,seed=sys.argv[1],sys.argv[2],int(sys.argv[3]); sid=sys.argv[4] if len(sys.argv)>4 else ''; t=time.time(); P=lambda *a:print(round(time.time()-t),*a,flush=True)
c=Client('https://keyuushd-trellis2-split.hf.space',verbose=False)
try:
    if not sid:
        p=c.predict(handle_file(img),api_name='/preprocess_image'); p=p if isinstance(p,str) else p['path']; shutil.copy(p,out+'_in.png'); P('pre')
        sid,rep=c.predict(handle_file(p),seed,'1024',7.5,.7,12,5.0,7.5,.5,12,3.0,1.0,0.0,12,3.0,api_name='/image_to_3d'); P(rep)
    r=c.predict(sid,300000,4096,api_name='/extract_glb'); P(r); f=r[1]; f=f if isinstance(f,str) else f.get('path') or f['value']; shutil.copy(f,out+'.glb')
except Exception as e: P('ERR',type(e).__name__,str(e)[:600])

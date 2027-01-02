import bpy,sys,math,numpy as np
p=sys.argv[1]; d=np.load(p+'_low.npz'); bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; m=bpy.data.meshes.new('m'); m.from_pydata(d['X'].tolist(),[],d['T'].tolist()); u=m.uv_layers.new(); u.data.foreach_set('uv',d['UV'].ravel()); o=bpy.data.objects.new('o',m); sc.collection.objects.link(o)
M=bpy.data.materials.new('m'); M.use_nodes=True; n=M.node_tree; t=n.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(p+'_tex2.png'); e=n.nodes.new('ShaderNodeEmission'); n.links.new(t.outputs[0],e.inputs[0]); n.links.new(e.outputs[0],next(x for x in n.nodes if x.type=='OUTPUT_MATERIAL').inputs[0]); m.materials.append(M)
sc.render.engine='CYCLES'; sc.cycles.samples=8; sc.view_settings.view_transform='Standard'; w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.8,.72,.58,1)
c=bpy.data.cameras.new('c'); c.type='ORTHO'; co=bpy.data.objects.new('c',c); sc.collection.objects.link(co); sc.camera=co; hi=d['X'][:,2].max()
def shot(n,a,z,s,w,h): c.ortho_scale=s; co.location=(3*math.sin(a),-3*math.cos(a),z); co.rotation_euler=(math.pi/2,0,a); sc.render.resolution_x=w; sc.render.resolution_y=h; sc.render.filepath=n; bpy.ops.render.render(write_still=True)
for i,a in enumerate((0,.7,1.57,3.14)): shot(f'tr/v{i}.png',a,0,1.04,520,800); shot(f'tr/h{i}.png',a,hi-.1,.24,520,520)
from PIL import Image
W=Image.new('RGB',(2080,1320))
for i in range(4): W.paste(Image.open(f'tr/v{i}.png').convert('RGB'),(i*520,0)); W.paste(Image.open(f'tr/h{i}.png').convert('RGB'),(i*520,800))
W.save(p+'_sheet.png')

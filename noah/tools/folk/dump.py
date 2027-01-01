import bpy,sys,numpy as np
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=sys.argv[1]); o=next(o for o in bpy.context.scene.objects if o.type=='MESH'); o.data.transform(o.matrix_world); m=o.data; n=len(m.vertices)
X=np.empty(n*3,'f4'); m.vertices.foreach_get('co',X); N=np.empty(n*3,'f4'); m.vertices.foreach_get('normal',N); m.calc_loop_triangles(); t=len(m.loop_triangles); T=np.empty(t*3,'i4'); m.loop_triangles.foreach_get('vertices',T); L=np.empty(t*3,'i4'); m.loop_triangles.foreach_get('loops',L); U=np.empty(len(m.loops)*2,'f4'); m.uv_layers[0].data.foreach_get('uv',U)
mt=m.materials[0].node_tree; im=next(x for x in mt.nodes if x.type=='BSDF_PRINCIPLED').inputs['Base Color'].links[0].from_node.image; im.filepath_raw=sys.argv[2]+'_tex.png'; im.file_format='PNG'; im.save()
np.savez(sys.argv[2]+'_raw.npz',X=X.reshape(-1,3),N=N.reshape(-1,3),T=T.reshape(-1,3),UV=U.reshape(-1,2)[L].reshape(-1,3,2)); print('ok',n,t)

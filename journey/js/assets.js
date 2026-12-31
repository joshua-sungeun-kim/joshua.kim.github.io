// 모델, 텍스처, 하늘 파일을 읽어 온다. 나무와 땅 재질은 〈목자, 다윗〉의 파일을 함께 쓴다
import { T, mat } from './land.js';

const here = new URL('../assets/', import.meta.url).href, david = new URL('../../david/assets/', import.meta.url).href, img = new T.ImageLoader();
export const A = { mdl: {}, sky: {}, tex: {} };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
const again = async f => { for (let i = 0; ; i++) try { return await f(); } catch (e) { if (i > 1) throw e; } };   // 끊긴 연결은 두 번까지 다시 시도한다
const image = u => again(() => img.loadAsync(u));

/* 모델: glTF JSON 안의 base64 버퍼를 풀어 GLB로 묶는다. 안에 든 그림은 blob 주소를 쓰지 않고 바로 푼다 */
const loader = new T.GLTFLoader(); loader.setMeshoptDecoder(T.MeshoptDecoder);
loader.register(p => {
  p.textureLoader = new T.TextureLoader(p.options.manager);
  return { name: 'inline-images', loadTexture(i) {
    const d = p.json.textures[i], src = d.extensions?.EXT_texture_webp?.source ?? d.source, im = p.json.images[src]; if (im.bufferView === undefined) return null;
    return (p.cacheImg ||= {})[src] ||= p.getDependency('bufferView', im.bufferView).then(b => createImageBitmap(new Blob([b], { type: im.mimeType }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then(b => { const t = new T.Texture(b); t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; p.associations.set(t, { textures: i }); return t; });
  } };
});
async function glb(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url} ${r.status}`); const j = await r.json(), s = atob(j.buffers[0].uri.split(',')[1]), n = s.length, bin = n + 3 & ~3; delete j.buffers[0].uri;
  const h = new TextEncoder().encode(JSON.stringify(j)), len = h.length + 3 & ~3, out = new Uint8Array(28 + len + bin), v = new DataView(out.buffer); out.fill(32, 20, 20 + len); out.set(h, 20);
  [0x46546c67, 2, out.length, len, 0x4e4f534a].forEach((x, i) => v.setUint32(i * 4, x, true)); v.setUint32(20 + len, bin, true); v.setUint32(24 + len, 0x004e4942, true); for (let i = 0; i < n; i++) out[28 + len + i] = s.charCodeAt(i); return out.buffer;
}
const p3 = new T.Vector3();
async function model(n, dir) {
  const g = await loader.parseAsync(await again(() => glb(`${dir}mdl/${n}.json`)), dir + 'mdl/'); g.scene.updateMatrixWorld(true);
  g.scene.traverse(o => { if (!o.isMesh) return; const a = o.geometry.attributes.normal; if (a) for (let i = 0; i < a.count; i++) if (!(p3.fromBufferAttribute(a, i).lengthSq() > .05)) a.setXYZ(i, 0, 1, 0); }); A.mdl[n] = g.scene; return g.scene;
}

/* 땅 재질 여덟 장을 배열 텍스처 하나로 묶는다: 풀, 흙, 자갈땅, 조약돌, 길, 절벽, 아스팔트, 보도블록 */
const LAYERS = [[david, 'grass'], [david, 'soil'], [david, 'stony'], [david, 'pebble'], [david, 'path'], [david, 'cliff'], [here, 'asphalt'], [here, 'tiles']];
async function layers(suffix, srgb, size) {
  const ims = await Promise.all(LAYERS.map(([d, n]) => image(`${d}tex/${n}_${suffix}.webp`))), x = canvas(size, size), d = new Uint8Array(size * size * 4 * ims.length);
  ims.forEach((m, i) => { x.drawImage(m, 0, 0, size, size); d.set(x.getImageData(0, 0, size, size).data, size * size * 4 * i); });
  const t = new T.DataArrayTexture(d, size, size, ims.length); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t;
}
const SCALE = { rain: 2.137, gold: 9.6381, clear: 12 };
async function sky(n) {
  const [m, e] = await Promise.all([image(`${here}sky/${n}.webp`), image(`${here}sky/${n}_e.webp`)]), t = new T.Texture(m); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.minFilter = T.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  const w = e.width, h = e.height, x = canvas(w, h); x.drawImage(e, 0, 0); const s = x.getImageData(0, 0, w, h).data, d = new Float32Array(w * h * 3); for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) d[i * 3 + c] = (s[i * 4 + c] / 255) ** 3 * SCALE[n]; A.sky[n] = { map: t, env: d, w, h };
}
export async function need(small, onProgress) {
  let done = 0; const jobs = [
    layers('c', true, small ? 512 : 1024).then(t => { A.tex.color = t; }), layers('n', false, small ? 512 : 1024).then(t => { A.tex.normal = t; }),
    image(`${david}tex/blades.webp`).then(m => { const t = new T.Texture(m); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.flipY = false; t.needsUpdate = true; A.tex.blades = t; }),
    sky('rain'), sky('gold'), sky('clear'), ...['olive', 'olive2', 'oak', 'bush', 'broom', 'rockA', 'rockB', 'rockC', 'rockD', 'stones'].map(n => model(n, david)), model('hero', here), model('cars', here), model('folk', here),
    again(async () => { const r = await fetch(`${david}anim/human.json`); if (!r.ok) throw new Error(`anim ${r.status}`); A.anim = await r.json(); }), props('tent'),
  ];
  await Promise.all(jobs.map(j => j.then(() => onProgress?.(++done / jobs.length))));
}
const packs = {}; export const props = n => packs[n] ||= model(n, here).catch(e => { delete packs[n]; throw e; });
// 스캔한 소품을 꺼낸다. 아직 받는 중이면 빈 그룹을 돌려주고 도착하면 채운다
export function prop(pack, name, x = 0, y = 0, z = 0, ry = 0, s = 1, tint) {
  const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s);
  props(pack).then(sc => { const o = sc.getObjectByName('W_' + name).clone(); o.traverse(m => { if (!m.isMesh) return; m.material = tint ? m.material.clone() : m.material; if (tint) m.material.color.set(tint); if (!m.material.userData.j) { m.material.userData.j = 1; if (m.material.transmission > 0) Object.assign(m.material, { transmission: 0, transparent: true, opacity: .3, depthWrite: false }); mat(m.material); } m.castShadow = m.receiveShadow = true; }); g.add(o); g.userData.ready = true; }, () => {}); return g;
}

// 압축 과정에서 잘게 나뉜 조각을 재질별로 합친다
const cache = {};
export function parts(name, filter) {
  const key = name + filter; if (cache[key]) return cache[key]; const by = new Map();
  A.mdl[name].traverse(o => { if (!o.isMesh || !(o.name.match(filter) || o.parent.name.match(filter))) return; const k = o.material.uuid + o.matrixWorld.elements.join(); if (!by.has(k)) by.set(k, { material: o.material, matrix: o.matrixWorld.clone(), g: [] }); by.get(k).g.push(o.geometry); });
  return cache[key] = [...by.values()].map(p => ({ material: p.material, matrix: p.matrix, geometry: p.g.length > 1 ? T.mergeGeometries(p.g) : p.g[0] }));
}

/* 건물 재질: 색 그림 한 장과, 요철(rg)·거칠기(b)를 담은 그림 한 장 */
const M = {}, tl = new T.TextureLoader(), rough = sh => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'vec3 nr=texture2D(normalMap,vNormalMapUv).rgb; float roughnessFactor=clamp(roughness*nr.b*1.15,.04,1.);')
    .replace('#include <normal_fragment_maps>', 'vec3 mapN=vec3(nr.xy*2.-1.,0.); mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy))); mapN.xy*=normalScale; normal=normalize(tbn*mapN);');
};
const FLAT = { paint: [1, .55, 0], gloss: [1, .16, 0], metal: [1, .32, 1], brass: [0xd7a24a, .24, 1], gold: [0xffc24d, .2, 1], steel: [0xaab0b4, .34, 1], black: [0x17191c, .5, 0], paper: [1, .9, 0], glass: [0x9fc0c8, .06, 0], rubber: [0x101112, .85, 0] };
export function M_(n) {
  if (M[n]) return M[n]; if (FLAT[n]) { const [c, r, m] = FLAT[n]; const q = new T.MeshStandardMaterial({ vertexColors: true, roughness: r, metalness: m }); if (c !== 1) q.color.set(c); if (n === 'glass') Object.assign(q, { transparent: true, opacity: .28, depthWrite: false, envMapIntensity: 1.6 }); return M[n] = mat(q); }
  if (n === 'grain') { const x = tl.load(`${here}tex/grain.webp`); x.wrapS = x.wrapT = T.RepeatWrapping; x.anisotropy = 4; return M[n] = x; }
  const t = k => { const x = tl.load(`${here}tex/${n}_${k}.webp`); x.wrapS = x.wrapT = T.RepeatWrapping; x.anisotropy = 8; if (k === 'c') x.colorSpace = T.SRGBColorSpace; return x; };
  return M[n] = mat(new T.MeshStandardMaterial({ map: t('c'), normalMap: t('n'), vertexColors: true, metalness: { iron: .6, rust: .5 }[n] || 0, side: n === 'canvas' ? T.DoubleSide : T.FrontSide }), rough);
}

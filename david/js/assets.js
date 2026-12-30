// 모델, 텍스처, 하늘 파일을 읽어 온다. 장마다 필요한 것만 먼저 받고 나머지는 뒤에서 미리 받아 둔다
import { T } from './state.js';

const base = new URL('../assets/', import.meta.url).href, loader = new T.GLTFLoader(), img = new T.ImageLoader();
loader.setMeshoptDecoder(T.MeshoptDecoder);
loader.register(p => { p.textureLoader = new T.TextureLoader(p.options.manager); return { name: 'plain-images' }; });

export const A = { mdl: {}, sky: {}, tex: {} };
const LAYERS = ['grass', 'soil', 'stony', 'pebble', 'path', 'cliff', 'cliff2'], jobs = {};
const image = u => img.loadAsync(base + u);
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
async function layers(suffix, srgb, size) { // 땅 재질 일곱 장을 배열 텍스처 하나로 묶는다
  const ims = await Promise.all(LAYERS.map(n => image(`tex/${n}_${suffix}.webp`))), x = canvas(size, size), d = new Uint8Array(size * size * 4 * ims.length);
  ims.forEach((m, i) => { x.drawImage(m, 0, 0, size, size); d.set(x.getImageData(0, 0, size, size).data, size * size * 4 * i); });
  const t = new T.DataArrayTexture(d, size, size, ims.length); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t;
}
const p3 = new T.Vector3(), a3 = new T.Vector3(), b3 = new T.Vector3();
function mendNormals(g) { // 길이가 0인 법선은 셰이더에서 화면 전체를 검게 만들므로 면에서 다시 구한다
  const n = g.attributes.normal, p = g.attributes.position, ix = g.index; if (!n) return; const bad = new Set(); for (let i = 0; i < n.count; i++) if (!(p3.fromBufferAttribute(n, i).lengthSq() > .05)) bad.add(i); if (!bad.size) return;
  const sum = new Map(); if (ix) for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (!t.some(k => bad.has(k))) continue; p3.fromBufferAttribute(p, t[0]); a3.fromBufferAttribute(p, t[1]).sub(p3); b3.fromBufferAttribute(p, t[2]).sub(p3); a3.cross(b3); for (const k of t) if (bad.has(k)) sum.set(k, (sum.get(k) || new T.Vector3()).add(a3)); }
  for (const k of bad) { const v = sum.get(k); v && v.lengthSq() > 0 ? v.normalize() : (v || p3).set(0, 1, 0); const q = v || p3; n.setXYZ(k, q.x, q.y, q.z); } n.needsUpdate = true;
}
async function glb(url) { // 모델은 glTF JSON으로 저장되어 있다. 안에 든 base64 버퍼를 풀어 메모리에서 GLB로 묶는다
  const r = await fetch(url); if (!r.ok) throw new Error(`${url} ${r.status}`); const j = await r.json(), s = atob(j.buffers[0].uri.split(',')[1]), n = s.length, bin = n + 3 & ~3; delete j.buffers[0].uri;
  let h = new TextEncoder().encode(JSON.stringify(j)); const len = h.length + 3 & ~3, out = new Uint8Array(28 + len + bin), v = new DataView(out.buffer); out.fill(32, 20, 20 + len); out.set(h, 20);
  [0x46546c67, 2, out.length, len, 0x4e4f534a].forEach((x, i) => v.setUint32(i * 4, x, true)); v.setUint32(20 + len, bin, true); v.setUint32(24 + len, 0x004e4942, true); for (let i = 0; i < n; i++) out[28 + len + i] = s.charCodeAt(i); return out.buffer;
}
const load = {
  ground: async small => { [A.tex.color, A.tex.normal] = await Promise.all([layers('c', true, small ? 512 : 1024), layers('n', false, small ? 512 : 1024)]); },
  blades: async () => { const t = new T.Texture(await image('tex/blades.webp')); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.flipY = false; t.needsUpdate = true; A.tex.blades = t; },
  sky: async n => {
    const [m, e] = await Promise.all([image(`sky/${n}.webp`), image(`sky/${n}_e.webp`)]), t = new T.Texture(m); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.minFilter = T.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
    const w = e.width, h = e.height, x = canvas(w, h); x.drawImage(e, 0, 0); const s = x.getImageData(0, 0, w, h).data, d = new Uint16Array(w * h * 4), k = SCALE[n];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = (j * w + i) * 4, b = ((h - 1 - j) * w + i) * 4; for (let c = 0; c < 3; c++) d[b + c] = T.DataUtils.toHalfFloat((s[a + c] / 255) ** 3 * k); d[b + 3] = 15360; }
    const env = new T.DataTexture(d, w, h, T.RGBAFormat, T.HalfFloatType, T.EquirectangularReflectionMapping, T.RepeatWrapping, T.ClampToEdgeWrapping, T.LinearFilter, T.LinearFilter); env.needsUpdate = true; A.sky[n] = { map: t, env };
  },
  mdl: async n => { const g = await loader.parseAsync(await glb(`${base}mdl/${n}.json`), base + 'mdl/'); g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isMesh) mendNormals(o.geometry); for (const m of [o.material].flat()) if (m) for (const k of ['map', 'normalMap']) if (m[k]) m[k].anisotropy = 4; }); A.mdl[n] = g.scene; },
};
load.anim = async n => { const r = await fetch(`${base}anim/${n}.json`); if (!r.ok) throw new Error(`anim ${r.status}`); A.anim(await r.json()); }; // 모션 클립
const SCALE = { morning: 2.4167, dusk: 16.75, night: 3.4688, elah: 15.75, glory: 17.5417 };
const M = (...a) => a.map(n => 'mdl:' + n);
const SETS = {
  0: ['ground', 'anim:human', 'blades', 'sky:morning', ...M('david', 'gear', 'b_sheep', 'olive', 'olive2', 'oak', 'bush', 'cyp', 'broom', 'rockA', 'rockB', 'rockC', 'rockD', 'stones')],
  1: ['sky:dusk', 'sky:night', ...M('b_wolf')],
  2: ['sky:night', 'sky:dusk', 'sky:glory', ...M('b_wolf', 'b_bear', 'b_lion')],
  3: ['sky:elah', 'sky:glory', ...M('goliath', 'c_isr0', 'c_isr1', 'c_phi0', 'c_phi1')],
};
let small = false;
export const useSmallTextures = v => { small = v; };
const get = k => jobs[k] ||= (([a, b]) => load[a](b ?? small))(k.split(':')).catch(e => { delete jobs[k]; throw e; });
export async function need(n, onProgress) { // 끊긴 연결은 두 번까지 다시 시도한다
  const L = SETS[n]; let done = 0; const once = async k => { for (let i = 0; ; i++) try { await get(k); break; } catch (e) { if (i > 1) throw e; } onProgress?.(++done / L.length); };
  await Promise.all(L.map(once));
}
export async function prefetch() { for (const n of [1, 2, 3]) await need(n).catch(() => {}); }

// 압축 과정에서 잘게 나뉜 조각을 재질별로 합쳐 { geometry, material, matrix } 목록으로 돌려준다
const partsCache = {};
export function parts(model, filter) {
  const key = model + filter; if (partsCache[key]) return partsCache[key]; const by = new Map();
  A.mdl[model].traverse(o => { if (!o.isMesh || !(o.name.match(filter) || o.parent.name.match(filter))) return; const k = o.material.uuid + o.matrixWorld.elements.join(); if (!by.has(k)) by.set(k, { material: o.material, matrix: o.matrixWorld.clone(), g: [] }); by.get(k).g.push(o.geometry); });
  return partsCache[key] = [...by.values()].map(p => ({ material: p.material, matrix: p.matrix, geometry: p.g.length > 1 ? T.mergeGeometries(p.g) : p.g[0] }));
}
export function prop(model, filter) { const g = new T.Group(); for (const p of parts(model, filter)) { const m = new T.Mesh(p.geometry, p.material); m.applyMatrix4(p.matrix); m.castShadow = m.receiveShadow = true; g.add(m); } return g; }

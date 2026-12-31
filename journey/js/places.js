// 경력마다 하나씩 있는 장소. 각 함수는 { nodes, solids, update } 를 돌려준다
// nodes: 고칠 자리 [x, z, 표시 높이], solids: 지나갈 수 없는 원 [x, z, 반지름]
// update(k, u, time, dt): k[i]는 i번째 문제가 풀린 정도(0~1), u는 장소 전체가 되살아난 정도(0~1)
import { T, V, mat, lerp, smooth, clamp, seeded } from './world.js';

const VC = mat(new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9 }));
const glowMat = (hex, power = 1) => mat(new T.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: power, roughness: .6 }));
const tint = (geo, hex) => { geo = geo.index ? geo.toNonIndexed() : geo; const c = new T.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); geo.setAttribute('color', new T.BufferAttribute(a, 3)); geo.deleteAttribute('uv'); return geo; };

// 모양을 모아 메시 하나로 합치는 도구. 그리는 횟수를 줄인다
export class Kit {
  constructor() { this.g = []; }
  add(geo, hex, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { this.g.push(tint(geo.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z), hex)); return this; }
  box(w, h, d, hex, x, y, z, ry, rx, rz) { return this.add(new T.BoxGeometry(w, h, d), hex, x, y, z, ry, rx, rz); }
  cyl(r0, r1, h, hex, x, y, z, seg = 10, rx = 0, rz = 0) { return this.add(new T.CylinderGeometry(r0, r1, h, seg), hex, x, y, z, 0, rx, rz); }
  ball(r, hex, x, y, z, sy = 1) { return this.add(new T.IcosahedronGeometry(r, 1).scale(1, sy, 1), hex, x, y, z); }
  cone(r, h, hex, x, y, z, seg = 8) { return this.add(new T.ConeGeometry(r, h, seg), hex, x, y, z); }
  tri(pts, hex) { const a = []; for (const p of pts) a.push(...p); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(a, 3)); g.computeVertexNormals(); g.setAttribute('uv', new T.Float32BufferAttribute(pts.length * 2, 2)); this.g.push(tint(g, hex)); return this; }
  // 박공지붕: 폭 w(x), 높이 h, 길이 d(z)
  gable(w, h, d, hex, x, y, z) { const s = new T.Shape([new T.Vector2(-w / 2, 0), new T.Vector2(w / 2, 0), new T.Vector2(0, h)]); return this.add(new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), hex, x, y, z); }
  mesh(parent) { const m = new T.Mesh(T.mergeGeometries(this.g.map(g => { g.deleteAttribute('uv'); return g; })), VC); m.castShadow = m.receiveShadow = true; parent?.add(m); return m; }
}
const kit = () => new Kit();
const grp = (parent, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const glow = (geo, hex, parent, x, y, z) => { const m = new T.Mesh(geo, glowMat(hex, 0)); m.position.set(x, y, z); parent.add(m); return m; };
const back = x => { const c = 1.7; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };   // 살짝 넘쳤다 돌아오는 움직임
const smoke = (parent, x, y, z, hex = 0xdfe3e4) => { const a = Array.from({ length: 5 }, () => { const m = new T.Mesh(new T.IcosahedronGeometry(.35, 1), mat(new T.MeshStandardMaterial({ color: hex, transparent: true, flatShading: true }))); parent.add(m); return m; });
  return (on, t) => a.forEach((m, i) => { const f = (t * .22 + i / 5) % 1; m.visible = on > .05; m.position.set(x + Math.sin(f * 4 + i) * .4 + f * .8, y + f * 3.6, z); m.scale.setScalar((.4 + f * 1.3) * on); m.material.opacity = (1 - f) * .7; }); };

export const PLACES = {
  tent(o) {
    const K = kit(); // 바닥 물웅덩이, 상자 책상, 낡은 컴퓨터
    K.cyl(1.5, 1.5, .04, 0x4b5a63, 3.6, .1, 3.4, 9).cyl(1, 1, .04, 0x4b5a63, -4.4, .1, 1.2, 8);
    K.box(1.5, .9, 1, 0x7a5a3c, 4.6, .45, -.6, .3).box(.85, .7, .7, 0xb8b09c, 4.6, 1.25, -.6, .3).box(1.1, .75, .9, 0x6b4e34, 5.9, .38, .7, -.2);
    for (let i = 0; i < 8; i++) K.ball(.24, 0x6e6a64, -3.6 + Math.cos(i * .785) * .75, .12, 4.4 + Math.sin(i * .785) * .75);
    K.cyl(.1, .1, 1.1, 0x5c4330, -3.6, .22, 4.4, 5, 1.57, .4).cyl(.1, .1, 1.1, 0x5c4330, -3.6, .3, 4.4, 5, 1.57, 1.6).mesh(o);
    const tent = grp(o, 0, 0, -1.6), W = 3.1, H = 3.7, D = 3.4, A = [-W, 0, D], B = [W, 0, D], C = [0, H, D], a = [-W, 0, -D], b = [W, 0, -D], c = [0, H, -D];
    const t = kit().tri([A, C, c, A, c, a, a, c, C, a, C, A, B, b, c, B, c, C, C, c, b, C, b, B, a, c, b, b, c, a], 0x8e8260);
    t.cyl(.08, .08, H + .5, 0x59432f, 0, H / 2 + .1, D + .02, 6).cyl(.07, .07, D * 2.2, 0x59432f, 0, H, 0, 6, 1.57).mesh(tent);
    const n = Math.atan2(H, W), hole = (x, z, side) => { const y = H * (1 - Math.abs(x) / W); const g = grp(tent, x + side * .05, y + .05, z); g.rotation.z = side * -n; return g; };
    const holes = [hole(-1.5, 1.6, -1), hole(1.6, 1.3, 1), hole(1.4, -1.4, 1)], cols = [0xd9583b, 0x3c7fb0, 0xe0a93b];
    const drops = [], patch = holes.map((h, i) => { new Kit().cyl(.62, .55, .03, 0x26221f, 0, 0, 0, 7).mesh(h); const d = new T.Mesh(new T.SphereGeometry(.07, 6, 5), mat(new T.MeshStandardMaterial({ color: 0x9cc3d8 }))); o.add(d); drops.push(d); return kit().box(1.5, .07, 1.35, cols[i], 0, .05, 0, .2 * i).box(1.6, .02, .06, 0xf5ead0, 0, .1, .5, .2 * i).box(1.6, .02, .06, 0xf5ead0, 0, .1, -.5, .2 * i).mesh(h); });
    const fire = [0xff8a2b, 0xffc64a].map((h, i) => glow(new T.ConeGeometry(.42 - i * .16, 1.3 - i * .4, 6), h, o, -3.6, .75, 4.4)), lamp = glow(new T.SphereGeometry(.2, 8, 6), 0xffc964, tent, 0, 2.6, D + .35), scr = glow(new T.BoxGeometry(.62, .46, .04), 0x8fe3b0, o, 4.72, 1.28, -.24); scr.rotation.y = .3;
    return { nodes: [[-3.4, 1, 2.4], [3.5, 2, 2.4], [3.4, -4.2, 2.4]], solids: [[0, -.4, 2.3], [0, -3.2, 2.3], [4.6, -.6, .9], [5.9, .7, .7], [-3.6, 4.4, .8]],
      update(k, u, time) {
        tent.scale.set(1 + .08 * (1 - u), lerp(.72, 1, back(u)), 1); tent.rotation.z = .1 * (1 - u);
        patch.forEach((p, i) => { p.scale.setScalar(Math.max(.001, back(k[i]))); p.visible = k[i] > .01; });
        drops.forEach((d, i) => { const f = (time * .9 + i * .37) % 1; d.visible = k[i] < .5; d.position.set([-1.4, 1.5, 1.3][i], 1.5 * (1 - f * f) + .1, [0, -.3, -3][i]); });
        fire.forEach((f, i) => { f.visible = u > .05; f.material.emissiveIntensity = 1.4 * u; f.scale.set(u, u * (1 + Math.sin(time * 9 + i * 2) * .14), u); }); lamp.material.emissiveIntensity = 1.8 * u; scr.material.emissiveIntensity = .9 * u;
      } };
  },
  cabin(o) {
    const K = kit(); for (let i = 0; i < 8; i++) { const y = .3 + i * .38; K.cyl(.2, .2, 6.4, i % 2 ? 0x8a6240 : 0x7b5637, 0, y, .6, 7, 0, 1.57).cyl(.2, .2, 6.4, 0x7b5637, 0, y, -4.6, 7, 0, 1.57).cyl(.2, .2, 5.6, 0x83603f, -3, y, -2, 7, 1.57).cyl(.2, .2, 5.6, 0x83603f, 3, y, -2, 7, 1.57); }
    K.gable(7.6, 2.3, 6.8, 0x5c5148, 0, 3.15, -2).box(1.25, 2.2, .3, 0x4a3524, 0, 1.1, .78).box(1, 3, 1, 0x7c7670, 2, 4.6, -3.2).box(6.6, .18, 2.2, 0x957350, 0, .12, 2).mesh(o);
    const win = [-1.9, 1.9].map(x => glow(new T.BoxGeometry(1.1, 1, .12), 0xffcf73, o, x, 1.75, .82)), puff = smoke(o, 2, 6.2, -3.2), R = seeded(5);
    const pile = (x, z, n) => { const q = kit(); for (let i = 0; i < n; i++) q.box(1.15, .1, .85, [0xf1ead8, 0xe5dcc5, 0xf7f3e6][i % 3], (R() - .5) * .28, .07 + i * .105, (R() - .5) * .28, (R() - .5) * .7); const g = grp(o, x, 0, z); q.mesh(g); return g; };
    const piles = [[pile(-4.8, 3.2, 26), pile(-6, 2.4, 17), pile(-4.9, 4.6, 12)], [pile(4.8, 2.6, 30), pile(6.1, 3.4, 20), pile(5, 4.3, 11)]];
    const tab = grp(o, 0, 0, 5); kit().box(2.5, .3, .8, 0x4c4f57, 0, .15, 0).box(.3, 1.3, .3, 0x4c4f57, 0, .8, 0).box(3.4, 2.4, .2, 0x2c3038, 0, 2.4, 0, 0, -.18).mesh(tab);
    const scr = glow(new T.BoxGeometry(3.1, 2.1, .06), 0xe8f3f8, tab, 0, 2.42, .12); scr.rotation.x = -.18;
    const pts = [[-1.1, 0], [-.9, .4], [-.7, -.3], [-.45, .3], [-.25, -.2], [0, .22], [.25, -.12], [.55, .12], [1.1, .02]].map(([x, y]) => V(x, y, 0)), ink = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 60, .05, 5), mat(new T.MeshStandardMaterial({ color: 0x1d3fae, emissive: 0x1d3fae, emissiveIntensity: .5 }))); ink.position.set(0, 2.3, .2); ink.rotation.x = -.18; tab.add(ink); const full = ink.geometry.index.count;
    return { nodes: [[-4, 5.6, 2.8], [4, 5.4, 3.2], [0, 7, 4.3]], solids: [[-1.7, -2, 2.6], [1.7, -2, 2.6], [0, 5, 1.1], [-5.2, 3.4, 1.4], [5.3, 3.3, 1.4]],
      update(k, u, time) {
        piles.forEach((a, i) => a.forEach((p, j) => { const f = smooth(j * .15, .7 + j * .15, k[i]); p.visible = f < .99; p.scale.setScalar(1 - f * .96); p.position.y = Math.sin(f * 3.14) * 3; const h = p.userData.h ||= p.position.clone(); p.position.x = lerp(h.x, 0, f); p.position.z = lerp(h.z, 5, f); if (f > .5) p.position.y = lerp(3, 2.4, f * 2 - 1); }));
        scr.material.emissiveIntensity = .1 + .3 * k[0] + .3 * k[1]; ink.geometry.setDrawRange(0, Math.floor(full * k[2] / 3) * 3); ink.visible = k[2] > .01;
        win.forEach(w => { w.material.emissiveIntensity = 1.1 * u; }); puff(u, time);
      } };
  },
  works(o) {
    kit().box(7, 4, 5, 0xa5573f, 0, 2, -3.4).box(7.1, .3, 5.1, 0x82432f, 0, 1.2, -3.4).gable(3.6, 1.5, 5.2, 0x4d5257, -1.8, 4, -3.4).gable(3.6, 1.5, 5.2, 0x4d5257, 1.8, 4, -3.4).cyl(.45, .6, 7, 0x8c4a37, 2.6, 3.5, -5.2, 9).box(2.2, 2.6, .2, 0x5b3e2b, -1.9, 1.3, -.85).box(2, 2, 1.5, 0x3f5a63, 1.6, 1, .3).cyl(.55, .55, .5, 0xd8b24a, 1.6, 2.2, .3, 12).mesh(o);
    const win = [.6, 2.4].map(x => glow(new T.BoxGeometry(1.1, 1.1, .1), 0xffcf73, o, x, 2.9, -.88)), dial = glow(new T.CylinderGeometry(.42, .42, .06, 16).rotateX(1.57), 0x8dffb4, o, 1.6, 1.25, 1.08), puff = smoke(o, 2.6, 7.2, -5.2);
    const n = 52, pipes = new T.InstancedMesh(tint(new T.CylinderGeometry(.09, .09, 1, 6), 0xffffff), VC, n), R = seeded(11), A = [], B = [], q = new T.Quaternion(), e = new T.Euler(), d = new T.Object3D(), cl = new T.Color(), COL = [0xc96f3a, 0xb0543c, 0x7f8c8d, 0xd19a3c, 0x5f7f7a];
    for (let i = 0; i < n; i++) {
      const an = R() * 6.28, r = 1.5 + R() * 5; A.push({ p: V(Math.cos(an) * r, .4 + R() * 2.6, 2.4 + Math.sin(an) * r * .55), q: new T.Quaternion().setFromEuler(e.set(R() * 3, R() * 3, R() * 3)), s: 2 + R() * 3 });
      const c = i % 13, w = Math.floor(i / 13); B.push({ p: V(-4.4 + c * .2 + .4, .25 + w * .2, 3), q: new T.Quaternion().setFromEuler(e.set(1.5708, 0, 0)), s: 5.4 }); pipes.setColorAt(i, cl.set(COL[i % 5]));
    }
    pipes.castShadow = true; pipes.frustumCulled = false; o.add(pipes);
    const trunk = kit().cyl(.5, .5, 3.4, 0xd19a3c, -1, .8, 1.1, 12, 0, 1.57).cyl(.62, .62, .3, 0xa87424, .4, .8, 1.1, 12, 0, 1.57).cyl(.62, .62, .3, 0xa87424, -2.5, .8, 1.1, 12, 0, 1.57).mesh(o);
    return { nodes: [[-5, 5, 2.8], [-1.6, 6.6, 2.8], [2, 6.4, 2.8], [5.2, 4.6, 2.8]], solids: [[-1.8, -3.4, 2.8], [1.8, -3.4, 2.8], [1.6, .3, 1.3], [-3.2, 1.6, 1.2]],
      update(k, u, time) {
        for (let i = 0; i < n; i++) { const f = smooth((i % 13) * .03, .6 + (i % 13) * .03, k[i % 4]), a = A[i], b = B[i]; d.position.lerpVectors(a.p, b.p, f); d.position.y += Math.sin(f * 3.14) * 1.6 + (f < .02 ? Math.sin(time * 1.4 + i) * .03 : 0); d.quaternion.copy(a.q).slerp(b.q, f); d.scale.set(1, lerp(a.s, b.s, f), 1); d.updateMatrix(); pipes.setMatrixAt(i, d.matrix); } pipes.instanceMatrix.needsUpdate = true;
        trunk.scale.setScalar(Math.max(.001, back(u))); trunk.visible = u > .01; win.forEach(w => { w.material.emissiveIntensity = u; }); dial.material.emissiveIntensity = 1.4 * u; puff(u, time);
      } };
  },
  bank(o) {
    const K = kit().box(9, .5, 6.4, 0xcfc8ba, 0, .25, -3).box(8, 4, 4.6, 0xe3dccd, 0, 2.4, -3.4).box(8.8, .5, 5.8, 0xc4bbaa, 0, 4.6, -3.1).gable(8.8, 1.7, 5.6, 0x3f6f8f, 0, 4.85, -3.1);
    for (const x of [-3.6, -1.6, 1.6, 3.6]) K.cyl(.28, .34, 3.9, 0xf3eee2, x, 2.4, -.5, 10); K.box(2.6, 2.7, .1, 0x35312c, 0, 1.85, -1.06).mesh(o);
    const scr = glow(new T.BoxGeometry(2.3, 2.3, .08), 0x9fd8f2, o, 0, 1.9, -.98), man = grp(o, 0, 1.2, -.9); kit().ball(.42, 0xf2c9a5, 0, 1.12, 0).box(1.15, .8, .1, 0x2f4d73, 0, .32, 0).box(.2, .5, .12, 0xf6f6f6, 0, .45, .02).ball(.44, 0x2b2523, 0, 1.26, -.1).mesh(man); man.scale.z = .2;
    const clock = (x, y, z, r, parent = o) => { const g = grp(parent, x, y, z); kit().cyl(r, r, .18, 0x37434c, 0, 0, 0, 20, 1.57).cyl(r * .87, r * .87, .2, 0xfdfaf0, 0, 0, .01, 20, 1.57).mesh(g); const hand = (l, w) => { const h = grp(g, 0, 0, .14); kit().box(w, l, .03, 0x20262b, 0, l / 2 - .05, 0).mesh(h); return h; }; return [hand(r * .5, .12), hand(r * .75, .07)]; };
    const P = [[-5.2, 3.6], [5.2, 3.6], [0, 5.4]]; P.forEach(([x, z]) => kit().cyl(.1, .16, 2.9, 0x37434c, x, 1.45, z, 7).box(.8, .2, .8, 0x37434c, x, .1, z).mesh(o));
    const C = P.map(([x, z]) => clock(x, 3.3, z, .85)), big = clock(0, 5.5, -.28, .72), wrong = [2.2, -1.7, 4.1], lamps = [-2.6, 2.6].map(x => glow(new T.SphereGeometry(.2, 8, 6), 0xffd98a, o, x, 3.6, -.3));
    return { nodes: P.map(([x, z]) => [x, z + 1.4, 4.9]), solids: [[-2.6, -3, 2.9], [2.6, -3, 2.9], [0, -2.6, 2.4], ...P.map(([x, z]) => [x, z, .4])],
      update(k, u, time) {
        const m = -time * .3; [...C.map((c, i) => [c, k[i], wrong[i]]), [big, u, 1.2]].forEach(([c, f, w]) => { const off = w * (1 - back(clamp(f))); c[1].rotation.z = m * (f > .99 ? 1 : .2 + f * .8) * 1 + off * 4; c[0].rotation.z = -1 + off; if (f > .99) c[1].rotation.z = m; });
        scr.material.emissiveIntensity = .75 * u; man.visible = u > .05; man.scale.set(back(u), back(u), .2); man.rotation.z = Math.sin(time * 1.6) * .03; lamps.forEach(l => { l.material.emissiveIntensity = 1.6 * u; });
      } };
  },
  scale(o) {
    kit().cyl(2.2, 2.6, .5, 0x7d8790, 0, .25, -2, 8).cyl(1.4, 1.7, .5, 0x929ca4, 0, .75, -2, 8).cyl(.22, .38, 6.2, 0xb98a3c, 0, 4, -2, 9).ball(.45, 0xd9ab4f, 0, 7.3, -2).mesh(o);
    const beam = grp(o, 0, 6.7, -2); kit().box(9, .28, .28, 0xc99842, 0, 0, 0).ball(.3, 0xd9ab4f, -4.4, 0, 0).ball(.3, 0xd9ab4f, 4.4, 0, 0).mesh(beam);
    const pan = (side, hex) => { const g = grp(o); const q = kit().cyl(1.5, 1.05, .35, 0xc99842, 0, -3.4, 0, 12); for (let i = 0; i < 3; i++) { const a = i * 2.09, x = Math.cos(a) * .7, z = Math.sin(a) * .7; q.cyl(.03, .03, 3.6, 0x5e5648, x, -1.65, z, 4, z * .42, -x * .42); } q.mesh(g); const w = grp(g, 0, -3.2, 0); kit().box(.8, .8, .8, hex, -.35, .4, .1, .2).box(.7, .7, .7, hex, .5, .35, -.2, -.3).box(.6, .6, .6, hex, .05, 1.05, 0, .5).mesh(w); return [g, w]; };
    const [L, lw] = pan(-1, 0xd2503c), [Rr, rw] = pan(1, 0x3578c4);
    kit().box(3, .3, 6, 0x6b7780, 7, .1, -2).box(2.4, .1, 6, 0x3f97b3, 7, .26, -2).box(.3, 2.8, .4, 0x6d5138, 5.9, 1.4, -.6).box(.3, 2.8, .4, 0x6d5138, 8.1, 1.4, -.6).mesh(o);
    const wheel = grp(o, 7, 2.5, -.6), q = kit().cyl(.18, .18, 2.6, 0x4d3827, 0, 0, 0, 8, 0, 1.57); for (let i = 0; i < 10; i++) { const a = i * .628, y = Math.cos(a), z = Math.sin(a); q.box(.12, 1.9, .14, 0x8a6544, 0, y * .95, z * .95, 0, a).box(1.5, .12, .62, 0xa87c52, 0, y * 1.95, z * 1.95, 0, a + 1.57); } q.mesh(wheel);
    const gem = glow(new T.OctahedronGeometry(.45), 0x9bf0d2, o, 7, 5.6, -.6); let spin = 0;
    return { nodes: [[-3.6, 2.4, 4], [3, 2.8, 4], [5.2, 2.6, 4.6]], solids: [[0, -2, 2.7], [7, -1.4, 1.9], [7, -3.6, 1.6]],
      update(k, u, time, dt) {
        const tilt = .42 * (1 - (back(k[0]) + back(k[1])) / 2) + Math.sin(time * .8) * .015; beam.rotation.z = tilt;
        L.position.set(-4.4 * Math.cos(tilt), 6.7 - 4.4 * Math.sin(tilt), -2); Rr.position.set(4.4 * Math.cos(tilt), 6.7 + 4.4 * Math.sin(tilt), -2); lw.scale.setScalar(lerp(1.35, 1, k[0])); rw.scale.setScalar(lerp(.5, 1, k[1]));
        spin += dt * k[2] * 1.3; wheel.rotation.x = spin; gem.material.emissiveIntensity = 1.2 * u; gem.scale.setScalar(Math.max(.001, back(u))); gem.rotation.y = time; gem.position.y = 5.6 + Math.sin(time * 1.5) * .15;
      } };
  },
  mint(o) {
    const K = kit().cyl(3.4, 3.7, 3.4, 0x6f6a78, 0, 1.7, -3.2, 10).cone(4.1, 2.4, 0x453f55, 0, 4.6, -3.2, 10).cyl(.5, .7, 4.2, 0x59535f, -2, 5.4, -4.4, 8).box(2, 1.9, .9, 0x4b4552, 0, .95, .2);
    K.box(2.4, .6, 1.8, 0x59616b, 4, .3, 2.2).box(.35, 3, .5, 0x59616b, 3, 1.8, 2.2).box(.35, 3, .5, 0x59616b, 5, 1.8, 2.2).box(2.6, .5, .9, 0x6d7680, 4, 3.4, 2.2).mesh(o);
    const fire = glow(new T.BoxGeometry(1.2, 1, .1), 0xff7a2e, o, 0, .95, .67), press = grp(o, 4, 0, 2.2); kit().cyl(.2, .2, 1.4, 0xc9ced3, 0, .6, 0, 8).cyl(.6, .6, .35, 0x9aa3ab, 0, 0, 0, 12).mesh(press);
    const win = [-1.9, 1.9].map(x => glow(new T.BoxGeometry(.8, 1, .3), 0xffb45a, o, x, 2.2, -.4)), puff = smoke(o, -2, 7.7, -4.4, 0xcbbfd8);
    const n = 96, coins = new T.InstancedMesh(tint(new T.CylinderGeometry(.42, .42, .12, 14), 0xf2bd3d), VC, n), d = new T.Object3D(); coins.castShadow = true; coins.frustumCulled = false; o.add(coins);
    const big = grp(o, 0, 7.6, -3.2); kit().cyl(1.35, 1.35, .28, 0xf2bd3d, 0, 0, 0, 24, 1.57).cyl(1.05, 1.05, .34, 0xd89a22, 0, 0, 0, 24, 1.57).box(.3, 1.2, .42, 0xf8dc86, 0, 0, 0, 0, 0, .5).mesh(big);
    return { nodes: [[0, 2.2, 3.2], [-4.6, 5, 2.6], [4, 4.3, 4.6]], solids: [[0, -3.2, 3.8], [0, .2, 1.1], [4, 2.2, 1.6], [-5.2, 2.6, 1.9]],
      update(k, u, time) {
        const a = k[0]; fire.material.emissiveIntensity = a * (1.6 + Math.sin(time * 11) * .3); win.forEach(w => { w.material.emissiveIntensity = a; }); puff(a, time);
        press.position.y = 2.2 - Math.abs(Math.sin(time * 3)) * 1.2 * smooth(0, .1, k[2]) * (u > 0 ? .8 : 1);
        for (let i = 0; i < n; i++) { const c = i % 8, h = Math.floor(i / 8), g = c < 4 ? k[1] : k[2], lim = 5 + (c * 5) % 8, f = h < lim ? smooth(h / 14, h / 14 + .25, g) : 0; d.position.set(-6.3 + (c % 4) * 1 + (c > 3 ? .4 : 0), .12 + h * .125 + (1 - f) * 3, c < 4 ? 2.1 : 3.2); d.scale.setScalar(Math.max(.001, f)); d.updateMatrix(); coins.setMatrixAt(i, d.matrix); } coins.instanceMatrix.needsUpdate = true;
        big.scale.setScalar(Math.max(.001, back(u))); big.visible = u > .01; big.rotation.y = time * .9; big.position.y = 7.9 + Math.sin(time) * .15;
      } };
  },
  hall(o) {
    const K = kit().cyl(8.6, 8.9, .3, 0xd9d3c8, 0, .15, -.6, 28), sh = new T.SphereGeometry(5.2, 20, 9, Math.PI, Math.PI, 0, Math.PI / 2); K.add(sh.clone(), 0xf4efe6, 0, .2, -2.6); K.add(new T.SphereGeometry(5, 20, 9, Math.PI, Math.PI, 0, Math.PI / 2).scale(-1, 1, 1), 0xd8674c, 0, .2, -2.55);
    K.cyl(4.6, 4.8, .5, 0xa87c52, 0, .4, -3.2, 24).box(1.5, 1.2, .8, 0x2d333d, 0, .9, 3.4).box(1.7, .12, 1, 0x4b5462, 0, 1.55, 3.4, 0, .25).mesh(o);
    const con = glow(new T.BoxGeometry(1.3, .05, .7), 0x8fe9ff, o, 0, 1.66, 3.42); con.rotation.x = .25;
    const HX = [0xff6b57, 0xffc23d, 0x45c98a, 0x4d9dff], Z = [[-5.6, 1.8], [-2.9, 5.4], [2.9, 5.4], [5.6, 1.8]], pads = Z.map(([x, z], i) => { const m = glow(new T.CylinderGeometry(1.35, 1.45, .16, 20), HX[i], o, x, .38, z); return m; });
    const bars = Z.map(([x, z], i) => Array.from({ length: 5 }, (_, j) => { const m = glow(new T.BoxGeometry(.3, 1, .3).translate(0, .5, 0), HX[i], o, x + (j - 2) * .42, .46, z); m.castShadow = true; return m; }));
    Z.forEach(([x, z]) => kit().box(.7, 1.3, .6, 0x2d333d, x * 1.24, .95, z - .9).cyl(.2, .2, .1, 0x8a94a3, x * 1.24, 1.2, z - .57, 10, 1.57).cyl(.27, .27, .1, 0x8a94a3, x * 1.24, .7, z - .57, 10, 1.57).mesh(o));
    const stage = [-2.4, -.8, .8, 2.4].map((x, i) => glow(new T.SphereGeometry(.22, 8, 6), HX[i], o, x, 4.6 - Math.abs(x) * .35, -1.6 - Math.abs(x) * .1));
    return { nodes: Z.map(([x, z]) => [x * .98, z + 1.7, 3]), solids: [[0, -5, 4.2], [-3.6, -3.4, 1.9], [3.6, -3.4, 1.9], [0, 3.4, 1]],
      update(k, u, time) {
        pads.forEach((p, i) => { p.material.emissiveIntensity = .7 * k[i]; stage[i].material.emissiveIntensity = 1.8 * u; });
        bars.forEach((a, i) => a.forEach((m, j) => { m.material.emissiveIntensity = .55 * k[i]; m.scale.y = .08 + k[i] * (.35 + 1.3 * Math.abs(Math.sin(time * (2 + i * .7) + j * 1.3 + i) * Math.cos(time * 1.7 + j))); })); con.material.emissiveIntensity = .15 + u;
      } };
  },
  market(o) {
    const COL = [0xe0563f, 0x2f8f83, 0xf0b13c, 0x4a6fc0], P = [[-5.2, -.6], [-1.9, -2.8], [1.9, -2.8], [5.2, -.6]], RX = [[1.1, .5], [-.8, .9], [.9, -1.1], [-1.2, -.4]];
    const st = P.map(([x, z], i) => { const g = grp(o, x, 0, z); g.rotation.y = -x * .09; const f = grp(g), q = kit(); for (const a of [-1.2, 1.2]) for (const b of [-.8, .8]) q.cyl(.07, .07, 2.9, 0x7a5a3e, a, 1.45, b, 6); q.box(2.7, .95, 1, 0xb98d5c, 0, .48, .45); for (let j = 0; j < 6; j++) q.box(.5, .1, 2.3, j % 2 ? 0xfaf4e6 : COL[i], -1.25 + j * .5, 2.95, .1, 0, .22); for (let j = 0; j < 7; j++) q.ball(.19, [0xe85d4a, 0xf4b63f, 0x79b84f][(j + i) % 3], -1 + j * .33, 1.08, .4 + (j % 2) * .22); q.mesh(f); return f; });
    const junk = kit(), R = seeded(3); for (let i = 0; i < 16; i++) junk.box(.2 + R() * 1.2, .12, .15 + R() * .5, 0x6b5a4a, (R() - .5) * 11, .1, (R() - .5) * 7, R() * 3, 0, R() * .3); const jm = junk.mesh(o);
    kit().cyl(.2, .26, 5.6, 0x46505a, -4, 2.8, 6.4, 8).cyl(.2, .26, 5.6, 0x46505a, 4, 2.8, 6.4, 8).mesh(o); const gate = grp(o, 0, 5.3, 6.4); kit().box(9, 1.3, .3, 0x1f7a5c, 0, 0, 0).mesh(gate);
    const say = board(1100, 150, x => { x.strokeStyle = '#fff'; x.lineWidth = 7; x.strokeRect(12, 12, 1076, 126); x.font = '84px "Do Hyeon"'; x.fillText('다시 문 열었습니다', 550, 82); }, 8.9, 1.2); say.position.z = .16; gate.add(say);
    const lights = Array.from({ length: 14 }, (_, i) => glow(new T.SphereGeometry(.13, 7, 5), COL[i % 4], o, -6 + i * .92, 3.9 - Math.sin(i / 13 * 3.14) * .7, 2.2));
    const n = 46, folk = new T.InstancedMesh(T.mergeGeometries([tint(new T.ConeGeometry(.3, 1.1, 7).translate(0, .55, 0), 0xffffff), tint(new T.IcosahedronGeometry(.2, 1).translate(0, 1.2, 0), 0xf2cba6)]), VC, n), d = new T.Object3D(), c = new T.Color(), F = Array.from({ length: n }, (_, i) => { folk.setColorAt(i, c.set([0xe58a6c, 0x7fb3c8, 0xf0cf74, 0x9ac08a, 0xd9a0c0][i % 5])); return [(R() - .5) * 11, .6 + R() * 4, R() * 6]; }); folk.castShadow = true; folk.frustumCulled = false; o.add(folk);
    return { nodes: P.map(([x, z]) => [x * .95, z + 2.4, 3.8]), solids: [...P.map(([x, z]) => [x, z, 1.4]), [-4, 6.4, .4], [4, 6.4, .4]],
      update(k, u, time) {
        st.forEach((f, i) => { const b = 1 - back(k[i]); f.rotation.set(RX[i][0] * b, 0, RX[i][1] * b); f.position.y = .35 * Math.max(0, b) + Math.sin(k[i] * 3.14) * .8; }); jm.scale.set(1, Math.max(.001, 1 - u), 1); jm.visible = u < .99;
        gate.rotation.z = -.32 * (1 - back(u)); gate.position.y = lerp(3.9, 5.3, u); lights.forEach((l, i) => { l.material.emissiveIntensity = u * (1 + Math.sin(time * 3 + i) * .5); });
        F.forEach(([x, z, p], i) => { const f = smooth(i / n * .7, i / n * .7 + .3, u); d.position.set(x + Math.sin(time * .5 + p) * .4, .1 + Math.abs(Math.sin(time * 3 + p)) * .12, z); d.rotation.y = p + time * .2; d.scale.setScalar(Math.max(.001, f)); d.updateMatrix(); folk.setMatrixAt(i, d.matrix); }); folk.instanceMatrix.needsUpdate = true;
      } };
  },
  charge(o) {
    const K = kit().box(15, .2, 11, 0x6a737c, 0, .1, 0); for (const x of [-6, 0, 6]) K.cyl(.16, .22, 4.6, 0xe9eef0, x, 2.3, -3.6, 9); K.box(14.6, .22, 5.2, 0xf4f7f8, 0, 4.7, -2.6, 0, -.1); for (let i = 0; i < 7; i++) K.box(1.8, .08, 4.6, 0x234a73, -6 + i * 2, 4.88, -2.6, 0, -.1); for (const x of [-6, -2, 2, 6]) K.box(.1, .03, 4.4, 0xf4f7f8, x, .22, 1.2); K.mesh(o);
    const X = [-4, 0, 4], real = X.map(x => { const g = grp(o, x, .2, -2.4); kit().box(1, 2.3, .6, 0xf7f9fa, 0, 1.15, 0).box(1.04, .3, .64, 0x1f9d74, 0, 2.1, 0).cyl(.05, .05, 1.4, 0x2b3036, .6, 1.1, .2, 6, .3).mesh(g); return [g, glow(new T.BoxGeometry(.66, .5, .06), 0x6affc3, g, 0, 1.45, .31)]; });
    const crate = X.map(x => { const g = grp(o, x, .2, -2.4); kit().box(1.5, 1.5, 1.3, 0xb08a5a, 0, .75, 0).box(1.54, .12, 1.34, 0x8b6a42, 0, .3, 0).box(1.54, .12, 1.34, 0x8b6a42, 0, 1.2, 0).mesh(g); return g; });
    const holo = X.map(x => { const m = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.05, 2.35, .65, 1, 1, 1)), new T.LineBasicMaterial({ color: 0x4dfff0, transparent: true, fog: false })); m.position.set(x, 1.4, -2.4); o.add(m); const f = new T.Mesh(new T.BoxGeometry(1, 2.3, .6), new T.MeshBasicMaterial({ color: 0x3fe0e8, transparent: true, opacity: .25, depthWrite: false, fog: false })); m.add(f); return m; });
    const cars = X.map((x, i) => { const g = grp(o, x, .2, 1.6); car(g, [0xdf5b48, 0xf1f3f4, 0x3b78c9][i], true); return g; });
    const town = kit(), R = seeded(9); for (let i = 0; i < 7; i++) { const h = 3 + R() * 4; town.box(1.7, h, 1.7, [0xdfe7ea, 0xb9cbd6, 0x93aebd][i % 3], -6.6 + i * 2.2, h / 2, -7 - R()); } town.mesh(o); const wins = Array.from({ length: 21 }, (_, i) => glow(new T.BoxGeometry(1.1, .22, .06), 0xffe39a, o, -6.6 + (i % 7) * 2.2, .9 + Math.floor(i / 7) * .85, -5.75 + (i % 7 % 2) * -.02));
    return { nodes: X.map(x => [x + 1.9, .6, 3]), solids: [...X.map(x => [x, -2.4, .9]), ...X.flatMap(x => [[x, 1, 1.1], [x, 2.4, 1.1]]), [-5, -7, 2.2], [0, -7, 2.4], [5, -7, 2.2], [-2.5, -7, 2], [2.5, -7, 2]],
      update(k, u, time) {
        holo.forEach((h, i) => { const f = k[i] * (1 - u); h.visible = f > .02; h.scale.y = Math.max(.01, k[i]); h.material.opacity = f; h.children[0].material.opacity = f * (.2 + Math.sin(time * 6 + i) * .06); crate[i].scale.setScalar(Math.max(.001, 1 - k[i] * .999)); crate[i].visible = k[i] < .99; });
        real.forEach(([g, s], i) => { const f = smooth(i * .15, .6 + i * .15, u); g.visible = f > .01; g.scale.set(1, Math.max(.001, back(f)), 1); s.material.emissiveIntensity = f * (.9 + Math.sin(time * 3 - i) * .3); }); cars.forEach((c, i) => { const f = smooth(i * .12, .7 + i * .12, u); c.visible = f > .01; c.position.z = lerp(9, 1.6, f); c.scale.setScalar(Math.max(.01, Math.min(1, f * 2))); }); wins.forEach((w, i) => { w.material.emissiveIntensity = .9 * smooth(i / 30, i / 30 + .3, u); });
      } };
  },
  home(o) {
    kit().box(9, .3, 8, 0xd8cbb4, 0, .15, -1.6).box(7, 3, 4.6, 0xfaf7f0, -.6, 1.8, -3.4).box(4.6, 2.7, 4.2, 0xb98a5c, 1.4, 4.6, -3.6).box(7.8, .22, 5.4, 0x474f57, -.6, 3.4, -3.3).box(5.4, .22, 5, 0x474f57, 1.4, 6.05, -3.5).box(.2, 1, 4.4, 0x474f57, -4, 4, -3.3).box(3, .9, .1, 0x474f57, -2.6, 3.9, -.7).box(1.1, 2.3, .15, 0x7d5636, 1.9, 1.45, -1.06).mesh(o);
    const win = [[-2.2, 1.9, -1.05, 2.8, 1.7], [1.4, 4.7, -1.45, 3.4, 1.6]].map(([x, y, z, w, h]) => glow(new T.BoxGeometry(w, h, .12), 0xffdf9e, o, x, y, z));
    const sc = grp(o, 3.4, .3, 3.4); kit().cyl(.06, .06, 1.7, 0x4a4f55, -.3, .75, .2, 6, .2, .2).cyl(.06, .06, 1.7, 0x4a4f55, .3, .75, .2, 6, .2, -.2).cyl(.06, .06, 1.7, 0x4a4f55, 0, .75, -.3, 6, -.25).cyl(.17, .24, 1.9, 0xd9a441, 0, 1.75, .1, 12, 1.35).cyl(.27, .27, .25, 0x8d6524, 0, 1.56, .98, 12, 1.35).mesh(sc);
    const flag = grp(o, -4.4, 0, 2.6); kit().cyl(.06, .08, 7, 0xe8ecee, 0, 3.5, 0, 7).ball(.16, 0xf2bd3d, 0, 7.1, 0).mesh(flag); const cloth = new T.Mesh(new T.PlaneGeometry(2.4, 1.4, 10, 1).translate(1.2, 0, 0), mat(new T.MeshStandardMaterial({ color: 0x1f8a63, side: T.DoubleSide, roughness: 1 }))); cloth.castShadow = true; flag.add(cloth); const base = cloth.geometry.attributes.position.array.slice();
    const bed = kit(), R = seeded(21); for (let i = 0; i < 34; i++) { const x = -6.5 + R() * 13, z = 4.4 + R() * 1.1; if (Math.abs(x) < 1.6) continue; bed.cyl(.02, .02, .5, 0x4f8f45, x, .25, z, 4).ball(.16, [0xff7f6a, 0xffd34d, 0xffffff, 0xc79bf2][i % 4], x, .55, z); } const beds = bed.mesh(o);
    return { nodes: [[3.4, 5.2, 3.2]], solids: [[-2.6, -3.3, 2.5], [1.2, -3.3, 2.7], [3.4, 3.4, .7], [-4.4, 2.6, .25]],
      update(k, u, time) {
        win.forEach(w => { w.material.emissiveIntensity = .25 + .6 * u; }); cloth.position.y = lerp(1.2, 6.2, u); const a = cloth.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.array[i * 3 + 2] = Math.sin(base[i * 3] * 2.6 - time * 5) * .16 * base[i * 3]; a.needsUpdate = true; beds.scale.y = .4 + .6 * back(u);
      } };
  },
};

export function car(parent, hex, sleek) {
  const q = kit(), dark = 0x23292f; const wheel = (x, z) => { const g = grp(parent, x, .36, z); kit().cyl(.36, .36, .26, 0x23262a, 0, 0, 0, 12, 0, 1.57).cyl(.18, .18, .28, 0xc9ced2, 0, 0, 0, 6, 0, 1.57).mesh(g); return g; };
  const side = (pts, w, color, y = 0) => q.add(new T.ExtrudeGeometry(new T.Shape(pts.map(([z, h]) => new T.Vector2(z, h))), { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(-Math.PI / 2), color, 0, y, 0);
  if (sleek) { side([[-2.1, .3], [2.15, .3], [2.2, .72], [1.2, .98], [-1.9, 1.05], [-2.15, .8]], 1.8, hex); side([[1.25, .96], [.25, 1.5], [-.9, 1.52], [-1.95, 1.04]], 1.5, dark); side([[.2, 1.49], [-.85, 1.51], [-.85, 1.57], [.2, 1.55]], 1.4, hex); q.box(1.5, .07, .05, 0xeafcff, 0, .78, 2.17).box(1.6, .07, .05, 0xff4b3e, 0, .85, -2.12); }
  else { side([[-1.6, .32], [1.6, .32], [1.65, .9], [.8, 1], [-1.6, 1]], 1.55, hex); side([[.8, .98], [.5, 1.62], [-1.35, 1.62], [-1.5, .98]], 1.35, dark); q.box(1.45, .1, 1.95, hex, 0, 1.66, -.43).box(.25, .2, .06, 0xfff1b8, -.52, .72, 1.63).box(.25, .2, .06, 0xfff1b8, .52, .72, 1.63).box(1.6, .14, .12, 0x9aa0a3, 0, .4, 1.64); }
  q.mesh(parent); const zz = sleek ? 1.35 : 1; return [wheel(-.78, zz), wheel(.78, zz), wheel(-.78, -zz), wheel(.78, -zz)];
}

// 여행자와 탈것
export function traveler(scene) {
  const root = new T.Group(); scene.add(root); const body = grp(root);
  const limb = (x, y, hex, len, w, foot) => { const g = grp(body, x, y, 0), k = kit().box(w, len, w * 1.1, hex, 0, -len / 2, 0); if (foot) k.box(w * 1.15, .13, w * 1.9, 0x4c342a, 0, -len, .06); else k.ball(w * .55, 0xf2c9a5, 0, -len - .03, 0); k.mesh(g); return g; };
  const legs = [limb(-.13, .82, 0x33465e, .76, .2, 1), limb(.13, .82, 0x33465e, .76, .2, 1)], arms = [limb(-.34, 1.42, 0x1f7a5c, .56, .15), limb(.34, 1.42, 0x1f7a5c, .56, .15)];
  kit().add(new T.CylinderGeometry(.22, .29, .7, 8).scale(1, 1, .72), 0x1f7a5c, 0, 1.15, 0).box(.42, .5, .24, 0xd98a34, 0, 1.2, -.3).box(.3, .2, .1, 0xb56c22, 0, 1.08, -.45).cyl(.12, .12, .52, 0x8b5a3a, 0, 1.52, -.3, 8, 0, 1.57).cyl(.09, .09, .12, 0xf2c9a5, 0, 1.54, 0, 7).add(new T.IcosahedronGeometry(.235, 2), 0xf2c9a5, 0, 1.78, .01).add(new T.SphereGeometry(.262, 12, 7, 0, 6.3, 0, 1.45), 0x2c211d, 0, 1.81, -.03, 0, -.25).box(.05, .05, .02, 0x231b18, -.085, 1.78, .235).box(.05, .05, .02, 0x231b18, .085, 1.78, .235).mesh(body);
  const rides = [null, grp(root), grp(root), grp(root), grp(root)], wheels = [[]];
  const rim = (p, x, z, r, w = .05) => { const g = grp(p, x, r, z), k = kit().add(new T.TorusGeometry(r - w, w, 6, 18), 0x26292d, 0, 0, 0, Math.PI / 2); for (let i = 0; i < 3; i++) k.box(.02, r * 1.8, .02, 0xb9bfc4, 0, 0, 0, 0, i * 1.05); k.mesh(g); return g; };
  wheels.push([rim(rides[1], 0, .62, .38, .035), rim(rides[1], 0, -.62, .38, .035)]); kit().cyl(.035, .035, .72, 0x3b78c9, 0, .62, .05, 6, 1.1).cyl(.035, .035, .78, 0x3b78c9, 0, .86, .02, 6, 1.57).cyl(.035, .035, .6, 0x3b78c9, 0, .7, -.3, 6, -.35).cyl(.03, .03, .8, 0x3b78c9, 0, .72, .5, 6, -.3).cyl(.03, .03, .55, 0x23262a, 0, 1.12, .38, 6, 0, 1.57).box(.2, .07, .32, 0x5b3b28, 0, 1, -.38).box(.4, .28, .36, 0xb98d5c, 0, .95, .72).mesh(rides[1]);
  wheels.push([rim(rides[2], 0, .7, .27, .08), rim(rides[2], 0, -.62, .27, .08)]); kit().box(.42, .14, .75, 0xf2ecdf, 0, .36, .1).box(.42, .5, .8, 0xe8604a, 0, .6, -.55).box(.36, .13, .72, 0x3a2b25, 0, .91, -.48).box(.44, .75, .12, 0xe8604a, 0, .72, .52, 0, -.2).cyl(.04, .04, .5, 0x9aa0a3, 0, 1.12, .44, 6, -.25).cyl(.03, .03, .66, 0x23262a, 0, 1.32, .38, 6, 0, 1.57).ball(.11, 0xfff1b8, 0, 1.16, .56).box(.5, .5, .5, 0x1f7a5c, 0, 1.12, -1).mesh(rides[2]);
  wheels.push(car(rides[3], 0xe3a13a, false)); wheels.push(car(rides[4], 0xf4f6f7, true));
  let ph = 0, cur = 0;
  return { root, body, get ride() { return cur; },
    set(r) { cur = r; rides.forEach((g, i) => { if (g) g.visible = i === r; }); body.visible = r < 3; },
    animate(v, dt, air) {
      ph += dt * (3 + v * 1.15); const w = clamp(v / 5) * (air ? .3 : 1), s = Math.sin(ph) * .75 * w; body.position.set(0, cur === 1 ? .2 : cur === 2 ? .13 : Math.abs(Math.cos(ph)) * .05 * w, cur ? -.36 : 0); body.rotation.x = cur ? .1 : .05 * w;
      if (cur) { const p = cur === 1 ? Math.sin(ph * .7) * .32 * clamp(v) : 0; legs[0].rotation.x = -.95 + p; legs[1].rotation.x = -.95 - p; arms[0].rotation.x = arms[1].rotation.x = -1.05; }
      else { legs[0].rotation.x = air ? -.5 : s; legs[1].rotation.x = air ? .3 : -s; arms[0].rotation.x = air ? -1.3 : -s; arms[1].rotation.x = air ? -1.1 : s; }
      wheels[cur].forEach(g => { g.rotation.x += v * dt / (cur > 2 ? .36 : .32); });
    } };
}

// 초록 판에 흰 글씨를 쓴 면
function board(w, h, draw, pw, ph) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#0d6b4c'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; draw(x);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return new T.Mesh(new T.PlaneGeometry(pw, ph), mat(new T.MeshStandardMaterial({ map: t, roughness: .6 })));
}
// 초록 도로 표지판
export function sign(s) {
  const f = board(640, 320, x => { x.strokeStyle = '#fff'; x.lineWidth = 9; x.beginPath(); x.roundRect(14, 14, 612, 292, 26); x.stroke(); x.font = '70px "Do Hyeon"'; x.fillText(s.years, 320, 96); x.font = `${s.name.length > 5 ? 96 : 112}px "Do Hyeon"`; x.fillText(s.name, 320, 208); }, 3.1, 1.55);
  const g = new T.Group(); kit().cyl(.09, .09, 3.4, 0xb4bcc2, -1.1, 1.7, 0, 7).cyl(.09, .09, 3.4, 0xb4bcc2, 1.1, 1.7, 0, 7).box(3.2, 1.62, .08, 0xb4bcc2, 0, 3.1, .06).mesh(g);
  f.position.set(0, 3.1, .115); g.add(f); return g;
}

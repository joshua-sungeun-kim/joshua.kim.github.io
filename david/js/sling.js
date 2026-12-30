// 물매. 돌릴 때는 손을 축으로 원을 그리고, 놓으면 한쪽 줄이 풀려 나가며, 평소에는 손에서 늘어져 흔들린다
import { T, V, clamp, lerp, damp, smooth } from './state.js';
import { scene } from './engine.js';
import { ground } from './world.js';
import { parts } from './assets.js';
import { surface } from './models.js';

const N = 14, SEG = 6, ARC = 26, LEN = .66, TAU = Math.PI * 2, a = V(), b = V(), c = V(), t = V(), n1 = V(), n2 = V(), H = V(), ax = V(), m4 = new T.Matrix4();
export const stoneGeo = new T.IcosahedronGeometry(.036, 2); { const p = stoneGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.18, p.getY(i) * .86, p.getZ(i)); stoneGeo.computeVertexNormals(); }

const grid = (rows, cols) => { const ix = []; for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) { const k = i * cols + j; ix.push(k, k + 1, k + cols, k + 1, k + cols + 1, k + cols); } return ix; };
const geo = (rows, cols, size = 3) => { const g = new T.BufferGeometry(), n = rows * cols; g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); if (size === 3) { g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3)); const u = new Float32Array(n * 2); for (let i = 0; i < n; i++) { u[i * 2] = i % cols / (cols - 1) * .5; u[i * 2 + 1] = Math.floor(i / cols) / (rows - 1) * 5; } g.setAttribute('uv', new T.BufferAttribute(u, 2)); } else g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 4), 4)); g.setIndex(grid(rows, cols)); return g; };
// 돌을 감싸는 주머니: 가운데가 넓고 양 끝이 줄로 좁아지는 가죽 띠를 U자로 접은 모양. +y가 손 쪽
function pouchGeo() {
  const R = 25, C = 9, g = geo(R, C), p = g.attributes.position; for (let i = 0; i < R; i++) { const s = i / (R - 1) * 2 - 1, th = clamp(s * 1.9, -1.35, 1.35), up = Math.max(0, Math.abs(s) - .71) * .2, r = .046, z = Math.sin(th) * r - Math.sign(s) * up * .55, y = -Math.cos(th) * r + up, w = .043 * Math.pow(Math.max(0, 1 - Math.abs(s) ** 2.4), .7) + .005; for (let j = 0; j < C; j++) { const u = j / (C - 1) * 2 - 1; p.setXYZ(i * C + j, u * w, y + u * u * w * .55, z * (1 - u * u * .12)); } } g.computeVertexNormals(); return g;
}

export class Sling {
  constructor() {
    const src = parts('gear', '^sling$')[0].material, mat = src.clone(), cord = src.clone(); for (const m of [mat, cord]) { m.side = T.DoubleSide; surface(m); } mat.color.multiplyScalar(1.5); cord.color.set(0xd8b98a).multiplyScalar(1.5);
    this.g = new T.Group(); scene.add(this.g); this.cords = [0, 1].map(() => { const m = new T.Mesh(geo(N, SEG + 1), cord); m.castShadow = true; m.frustumCulled = false; this.g.add(m); return m; });
    this.pouch = new T.Mesh(pouchGeo(), mat); this.stone = new T.Mesh(stoneGeo, new T.MeshStandardMaterial({ color: 0x9c8f7a, roughness: .55, emissive: 0xffb44a, emissiveIntensity: 0 })); this.stone.position.y = -.008; this.pouch.add(this.stone); this.pouch.castShadow = this.pouch.receiveShadow = true; this.pouch.frustumCulled = false; this.g.add(this.pouch);
    this.blur = new T.Mesh(geo(ARC, 4, 4), new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, fog: false })); this.blur.frustumCulled = false; this.blur.renderOrder = 3; this.g.add(this.blur);
    this.P = V(); this.vel = V(); this.hand = V(); this.len = LEN; this.u = V(1); this.v = V(0, 0, 1); this.sep = V(0, 0, 1); this.nodes = [0, 1].map(() => Array.from({ length: N }, () => V())); this.free = Array.from({ length: N }, () => ({ p: V(), o: V() })); this.freeT = 9; this.glow = 0; this.whirl = 0; this.fresh = true;
  }
  /* o: hand(월드), yaw, pos, whirl, angle, rate, charge, perfect, thrown, run */
  update(dt, o) {
    if (dt <= 0) return; H.copy(o.hand); if (this.fresh || H.distanceTo(this.hand) > 1.5) { this.hand.copy(H); this.P.copy(H).y -= this.len; this.vel.set(0, 0, 0); this.whirl = this.glow = 0; this.freeT = 9; this.fresh = false; }
    const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw), was = this.on; this.on = o.whirl; this.freeT += dt;
    // 도는 면은 앞이 들려 있다. 각이 커지면 오른쪽에서 앞으로 나간다
    this.u.set(-fz, -.16, fx).normalize(); this.v.set(fx * .93, .37, fz * .93); this.whirl = damp(this.whirl, o.whirl ? 1 : 0, o.whirl ? 13 : 30, dt); this.len = damp(this.len, o.whirl || this.freeT < .5 ? LEN : lerp(.52, .4, o.run), 9, dt); const L = this.len;
    if (o.whirl) { this.angle = o.angle; this.rate = o.rate; this.glow = damp(this.glow, .25 + .75 * o.charge, 12, dt); this.hot = o.perfect ? 1 : 0; b.copy(H).addScaledVector(this.u, Math.cos(o.angle) * L).addScaledVector(this.v, Math.sin(o.angle) * L); if (this.whirl < .97) b.lerp(a.copy(this.P).sub(this.hand).add(H), 1 - this.whirl); this.vel.copy(b).sub(this.P).divideScalar(dt).clampLength(0, 14); this.P.copy(b); }
    else {
      if (was && o.thrown) { // 놓는 순간: 주머니는 앞으로 쏠려 나가고 한쪽 줄 끝이 손을 떠난다
        for (let i = 0; i < N; i++) { const q = this.free[i], f = i / (N - 1); q.p.copy(this.nodes[1][i]); q.o.copy(q.p).addScaledVector(a.set(fx, .35, fz), -(1 - f * .5) * .075); } this.freeT = 0; this.P.copy(H).addScaledVector(a.set(fx, .5, fz).normalize(), L); this.vel.set(fx * 5, 3.2, fz * 5); this.hot = o.perfect ? 1 : 0;
      }
      this.glow = damp(this.glow, 0, 13, dt); const k = Math.max(1, Math.ceil(dt * 120)), h = dt / k; for (let s = 0; s < k; s++) {
        this.vel.y -= 13 * h; this.vel.multiplyScalar(Math.exp(-2.6 * h)); this.P.addScaledVector(this.vel, h); b.lerpVectors(this.hand, H, (s + 1) / k); c.copy(this.P).sub(b); const d = c.length(); if (d > L) { c.divideScalar(d); this.P.copy(b).addScaledVector(c, L); const r = this.vel.dot(c); if (r > 0) this.vel.addScaledVector(c, -r); }
        a.set(this.P.x - o.pos.x, 0, this.P.z - o.pos.z); const w = a.length(); if (w < .3 && this.P.y < o.pos.y + 1.2) { if (w < .02) a.set(-fz, 0, fx); a.normalize(); this.P.addScaledVector(a, .3 - w); const r = this.vel.dot(a); if (r < 0) this.vel.addScaledVector(a, -r); }
      }
      const g = ground(this.P.x, this.P.z) + .06; if (this.P.y < g) { this.P.y = g; this.vel.multiplyScalar(.8); }
    }
    const W = this.whirl; a.copy(this.P).sub(H); const D = a.length() || 1; a.divideScalar(D);
    // 두 줄이 벌어지는 방향. 돌 때는 진행 방향, 늘어져 있을 때는 몸 앞쪽
    t.set(fx, 0, fz); if (o.whirl) t.lerp(c.copy(this.u).multiplyScalar(-Math.sin(o.angle)).addScaledVector(this.v, Math.cos(o.angle)), W); t.addScaledVector(a, -t.dot(a)).normalize(); this.sep.lerp(t, o.whirl ? 1 : 1 - Math.exp(-10 * dt)); this.sep.addScaledVector(a, -this.sep.dot(a)); if (this.sep.lengthSq() < .01) this.sep.copy(t); this.sep.normalize();
    ax.crossVectors(b.copy(a).negate(), this.sep).normalize(); m4.makeBasis(ax, b, this.sep); this.pouch.quaternion.setFromRotationMatrix(m4); this.pouch.position.copy(this.P); this.stone.visible = o.whirl || this.freeT > .75; this.stone.material.emissiveIntensity = this.on ? this.hot * 2.2 + o.charge * .25 : 0;
    n1.copy(this.vel).addScaledVector(a, -this.vel.dot(a)).multiplyScalar(-.014).clampLength(0, .09); // 줄은 주머니보다 늦게 따라온다
    for (const s of [0, 1]) { const sg = s ? 1 : -1, Q = this.nodes[s]; for (let i = 0; i < N; i++) { const f = i / (N - 1), bow = Math.sin(Math.PI * f); Q[i].copy(H).addScaledVector(a, f * (D - .038)).addScaledVector(this.sep, sg * (.005 + .021 * f + bow * lerp(.012, .004, W))).addScaledVector(n1, bow); } }
    if (this.freeT < .8) this.loose(dt, a); this.cords.forEach((m, s) => this.tube(m.geometry, this.nodes[s])); this.arc(o); this.hand.copy(H);
  }
  loose(dt) { // 풀린 줄: 한 끝은 주머니에, 다른 끝은 허공에. 잠시 뒤 손으로 다시 모인다
    const F = this.free, seg = LEN / (N - 1), end = b.copy(this.nodes[1][N - 1]), k = Math.max(1, Math.ceil(dt * 120)), h = dt / k; for (let s = 0; s < k; s++) { for (const q of F) { c.copy(q.p); q.p.addScaledVector(t.copy(q.p).sub(q.o), Math.exp(-3 * h)); q.p.y -= 9.8 * h * h; q.o.copy(c); } for (let r = 0; r < 5; r++) { F[N - 1].p.copy(end); for (let i = N - 2; i >= 0; i--) { t.copy(F[i].p).sub(F[i + 1].p); const d = t.length() || 1; F[i].p.copy(F[i + 1].p).addScaledVector(t, seg / d); } } }
    const w = 1 - smooth(.42, .8, this.freeT); for (let i = 0; i < N; i++) this.nodes[1][i].lerp(F[i].p, w);
  }
  tube(g, Q) { // 두 가닥을 꼰 가죽 줄
    const p = g.attributes.position, n = g.attributes.normal; for (let i = 0, k = 0; i < N; i++) { t.copy(Q[Math.min(i + 1, N - 1)]).sub(Q[Math.max(i - 1, 0)]).normalize(); n1.set(.31, .2, .93).cross(t).normalize(); n2.crossVectors(t, n1); const r = i ? .0062 : .009; for (let j = 0; j <= SEG; j++, k++) { const th = j / SEG * TAU, x = Math.cos(th), y = Math.sin(th); c.copy(n1).multiplyScalar(x).addScaledVector(n2, y); n.setXYZ(k, c.x, c.y, c.z); c.multiplyScalar(r).add(Q[i]); p.setXYZ(k, c.x, c.y, c.z); } } p.needsUpdate = n.needsUpdate = true;
  }
  arc(o) { // 주머니가 지나간 자리에 남는 잔상
    const B = this.blur; B.visible = this.glow > .03 && this.angle !== undefined; if (!B.visible) return; const p = B.geometry.attributes.position, q = B.geometry.attributes.color, span = clamp(this.rate * .115, .5, 2.7), hot = this.hot, L = this.len, ks = [.12, .74, .97, 1.1], al = [0, .1, .62, 0];
    for (let i = 0, k = 0; i < ARC; i++) { const f = i / (ARC - 1), th = this.angle - f * span, x = Math.cos(th), y = Math.sin(th), fade = (1 - f) ** 1.6 * this.glow * smooth(.5, 1, this.on ? this.whirl : 1); for (let j = 0; j < 4; j++, k++) { const r = ks[j] * L; c.copy(H).addScaledVector(this.u, x * r).addScaledVector(this.v, y * r); p.setXYZ(k, c.x, c.y, c.z); q.setXYZW(k, 1.25 + hot * .9, lerp(1.06, 1.2, hot), lerp(.78, .42, hot), al[j] * fade * (1 + hot * .4)); } } p.needsUpdate = q.needsUpdate = true;
  }
}

/* 날아가는 돌의 꼬리: 뒤로 갈수록 가늘고 옅어진다 */
const tailGeo = (() => { const g = new T.CylinderGeometry(.034, .002, 1, 8, 6, true); g.translate(0, -.5, 0); const p = g.attributes.position, k = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const f = 1 + p.getY(i); k.set([1, 1, 1, f * f * .8], i * 4); } g.setAttribute('color', new T.BufferAttribute(k, 4)); return g; })();
const tailMat = [[1.3, 1.15, .85], [2.4, 1.5, .5]].map(k => new T.MeshBasicMaterial({ color: new T.Color(...k), vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide })), UP = V(0, 1);
const stoneMat = [new T.MeshStandardMaterial({ color: 0x9c8f7a, roughness: .55, emissive: 0xffc873, emissiveIntensity: .35 }), new T.MeshStandardMaterial({ color: 0xffe2a8, roughness: .5, emissive: 0xffa62e, emissiveIntensity: 2.4 })];
export function stoneMesh(perfect) { const g = new T.Group(), k = perfect ? 1 : 0; g.add(new T.Mesh(stoneGeo, stoneMat[k]), new T.Mesh(tailGeo, tailMat[k])); g.children[0].scale.setScalar(1.25); return g; }
export function flyStone(g, v, t) { g.quaternion.setFromUnitVectors(UP, a.copy(v).normalize()); g.children[0].rotation.x = t * 31; const L = Math.min(t * v.length(), v.length() * .042); g.children[1].scale.set(1, Math.max(.01, L), 1); }

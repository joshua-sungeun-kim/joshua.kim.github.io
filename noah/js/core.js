// 쌓기 규칙. 화면과 상관없이 돌아가며 tools/test.mjs가 이 파일을 그대로 시험한다
// 칸 하나는 2.5규빗. 조각과 설계도는 [x, y, z, 종류] 목록이다. 종류: 1 잣나무, 2 단단한 나무, 5 들보
export const W = 6, BEAM = 5, PRE = { 3: 1, 4: 2, 6: 5 }; // PRE: 이미 놓인 나무의 글자와 그 종류

export function norm(c) { // 가장 작은 좌표를 0으로 맞추고 늘 같은 순서로 둔다
  const mx = Math.min(...c.map(a => a[0])), my = Math.min(...c.map(a => a[1])), mz = Math.min(...c.map(a => a[2]));
  return c.map(([x, y, z, t]) => [x - mx, y - my, z - mz, t]).sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);
}
export function turn(c, r = 1) { for (r = (r % 4 + 4) % 4; r > 0; r--) c = norm(c.map(([x, y, z, t]) => [-z, y, x, t])); return norm(c); }
export const sig = c => c.map(a => a.join('')).join(' ');
export const parse = s => s.split(' ').map(a => [...a].map(Number));
export const turns = c => { const out = [], seen = new Set(); for (let r = 0; r < 4; r++) { const k = turn(c, r), s = sig(k); if (!seen.has(s)) { seen.add(s); out.push({ r, c: k }); } } return out; };

export class Bay {
  // need: y층 → z줄 → x칸 순서의 글자. 0 빈 곳, 1·2·5 놓을 나무, 3·4·6 이미 놓인 나무(1·2·5와 같은 종류)
  constructor({ d, h, need }) {
    this.d = d; this.h = h; this.need = Uint8Array.from(need, Number); this.fill = new Int16Array(this.need.length).fill(-1);
    this.need.forEach((v, i) => { if (PRE[v]) { this.need[i] = PRE[v]; this.fill[i] = -2; } }); this.put = new Map();
  }
  i(x, y, z) { return (y * this.d + z) * W + x; }
  dropY(c, x, z) { // 위에서 떨어뜨렸을 때 멈추는 높이. 옆으로 벗어나면 -1
    for (const a of c) if (a[0] + x < 0 || a[0] + x >= W || a[2] + z < 0 || a[2] + z >= this.d) return -1;
    let y = this.h; while (y > 0 && c.every(a => a[1] + y - 1 >= this.h || this.fill[this.i(a[0] + x, a[1] + y - 1, a[2] + z)] === -1)) y--; return y;
  }
  held(c, x, y, z) { // 들보는 서로 떨어진 받침 두 곳 이상에 걸쳐야 한다
    const s = c.filter(a => y + a[1] === 0 || this.fill[this.i(a[0] + x, a[1] + y - 1, a[2] + z)] !== -1); return s.some(a => s.some(b => Math.abs(a[0] - b[0]) + Math.abs(a[2] - b[2]) > 1));
  }
  beam(c, x, z) { // 들보가 올라갈 높이는 설계도에서 정해져 있다. 받침이 없으면 떨어지지 않고 그 자리에서 이유를 알려 준다
    const y = this.h - 1, at = (a, h) => this.i(a[0] + x, h, a[2] + z); if (c.some(a => this.need[at(a, y)] !== BEAM || this.fill[at(a, y)] !== -1)) return { ok: false, y, why: 'beam' };
    for (const a of c) for (let h = 0; h < y; h++) if (this.need[at(a, h)] && this.fill[at(a, h)] === -1) return { ok: false, y, why: 'under' }; return this.held(c, x, y, z) ? { ok: true, y, why: '' } : { ok: false, y, why: 'fall' };
  }
  check(c, x, z) { // { ok, y, why }
    const y = this.dropY(c, x, z); if (y < 0) return { ok: false, y: 0, why: 'side' }; if (c[0][3] === BEAM) return this.beam(c, x, z); let why = '';
    for (const a of c) { const h = a[1] + y, n = h < this.h ? this.need[this.i(a[0] + x, h, a[2] + z)] : 0; if (!n) { why = 'high'; break; } if (n !== a[3]) why = 'wood'; }
    return { ok: !why, y, why };
  }
  set(c, x, y, z, v) { for (const a of c) this.fill[this.i(a[0] + x, a[1] + y, a[2] + z)] = v; }
  place(id, c, x, z) { const k = this.check(c, x, z); if (!k.ok) return k; this.set(c, x, k.y, z, id); this.put.set(id, { c, x, y: k.y, z }); return k; }
  free(id) { const p = this.put.get(id); return !!p && p.c.every(a => { const y = a[1] + p.y + 1; if (y >= this.h) return true; const f = this.fill[this.i(a[0] + p.x, y, a[2] + p.z)]; return f === -1 || f === id; }); } // 위에 얹힌 것이 없나
  lift(id) { if (!this.free(id)) return false; const p = this.put.get(id); this.set(p.c, p.x, p.y, p.z, -1); this.put.delete(id); return true; }
  get left() { let n = 0; this.need.forEach((v, i) => { if (v && this.fill[i] === -1) n++; }); return n; }
  get done() { return this.left === 0; }
}

// 남은 빈자리를 남은 조각으로 채우는 방법을 찾는다. pieces: [{ id, c }]. 남는 조각이 있어도 된다
export function solve(bay, pieces, { limit = 1, cap = 60000, rnd = null } = {}) {
  const fill = bay.fill.slice(), all = [], path = [], used = new Set(); let nodes = 0, over = false;
  const opts = pieces.map(p => ({ id: p.id, s: sig(norm(p.c)), t: turns(p.c) })), cells = [];
  bay.need.forEach((v, i) => { if (v && fill[i] === -1) cells.push(i); });
  if (pieces.reduce((n, p) => n + p.c.length, 0) < cells.length) return { all, nodes, over };
  if (rnd) for (let i = opts.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [opts[i], opts[j]] = [opts[j], opts[i]]; }
  const over2 = (c, x, y, z) => Bay.prototype.held.call({ fill, i: bay.i, d: bay.d }, c, x, y, z); // 층 순서로 채우므로 들보 차례에는 아래가 다 차 있다
  const go = k => {
    while (k < cells.length && fill[cells[k]] !== -1) k++;
    if (k === cells.length) { const s = path.slice(); if (order(bay, s)) all.push(s); return all.length >= limit; }
    const q = cells[k], qx = q % W, qz = (q / W | 0) % bay.d, qy = q / W / bay.d | 0, tried = new Set();
    for (const o of opts) {
      if (used.has(o.id) || tried.has(o.s)) continue; tried.add(o.s);
      for (const { c, r } of o.t) {
        if (++nodes > cap) { over = true; return true; }
        const a = c[0], x = qx - a[0], z = qz - a[2], y = qy - a[1]; // 목록 순서상 첫 칸이 빈자리의 첫 칸을 덮는다
        if (c.some(b => { const X = b[0] + x, Y = b[1] + y, Z = b[2] + z; if (X < 0 || X >= W || Z < 0 || Z >= bay.d || Y < 0 || Y >= bay.h) return true; const i = bay.i(X, Y, Z); return fill[i] !== -1 || bay.need[i] !== b[3]; }) || c[0][3] === BEAM && !over2(c, x, y, z)) continue;
        for (const b of c) fill[bay.i(b[0] + x, b[1] + y, b[2] + z)] = o.id;
        used.add(o.id); path.push({ id: o.id, r, c, x, y, z }); if (go(k + 1)) return true;
        path.pop(); used.delete(o.id); for (const b of c) fill[bay.i(b[0] + x, b[1] + y, b[2] + z)] = -1;
      }
    }
    return false;
  };
  go(0); return { all, nodes, over };
}
export function order(bay, sol) { // 위에서 떨어뜨려 쌓는 차례. 다 쌓은 모습에서 위가 트인 것부터 들어내고 그 차례를 뒤집는다. 없으면 null
  const fill = bay.fill.slice(), left = sol.slice(), out = [], at = (p, a) => bay.i(a[0] + p.x, a[1] + p.y, a[2] + p.z), up = W * bay.d;
  for (const p of sol) for (const a of p.c) fill[at(p, a)] = p.id;
  while (left.length) { const k = left.findIndex(p => p.c.every(a => { const i = at(p, a) + up; return i >= fill.length || fill[i] === -1 || fill[i] === p.id; })); if (k < 0) return null; const [p] = left.splice(k, 1); for (const a of p.c) fill[at(p, a)] = -1; out.unshift(p); } return out;
}
export function split(c) { // 이어진 덩어리로 나눈다
  const left = c.slice(), out = []; while (left.length) { const g = [left.pop()]; for (let i = 0; i < g.length; i++) for (let j = left.length - 1; j >= 0; j--) if (Math.abs(g[i][0] - left[j][0]) + Math.abs(g[i][1] - left[j][1]) + Math.abs(g[i][2] - left[j][2]) === 1) g.push(left.splice(j, 1)[0]); out.push(norm(g)); } return out;
}
export function saw(c) { // 가장 긴 쪽을 반으로 자른다. 들보는 자르면 걸칠 곳이 없어지므로 자르지 않는다
  if (c.length < 2 || c[0][3] === BEAM) return [c]; const len = k => Math.max(...c.map(a => a[k])) + 1, k = [0, 2, 1].sort((a, b) => len(b) - len(a))[0], m = len(k) / 2 | 0;
  return [...split(c.filter(a => a[k] < m)), ...split(c.filter(a => a[k] >= m))];
}
// 도움말: 지금 놓을 수 있는 조각 하나의 자리, 또는 들어내야 할 조각
export function hint(bay, hand) {
  const now = solve(bay, hand, { cap: 40000 }); if (now.all.length) return { put: order(bay, now.all[0])[0] };
  const ids = [...bay.put.keys()].reverse(), b = Object.assign(Object.create(Bay.prototype), { d: bay.d, h: bay.h, need: bay.need, fill: bay.fill.slice(), put: new Map(bay.put) }), h = hand.slice();
  while (b.put.size) { // 나중에 놓은 것부터 걷어 내며 답이 생기는 곳을 찾는다
    const id = ids.find(i => b.put.has(i) && b.free(i)), c = b.put.get(id).c; b.lift(id); h.push({ id, c }); const s = solve(b, h, { cap: 40000 });
    if (s.all.length) { const was = bay.put.get(id), q = s.all[0].find(p => p.id === id); if (q && q.x === was.x && q.z === was.z && q.y === was.y && sig(q.c) === sig(was.c)) continue; return { lift: [...bay.put.keys()].reverse().find(i => bay.free(i)) }; }
  }
  return bay.put.size ? { lift: [...bay.put.keys()].reverse().find(i => bay.free(i)) } : {};
}

/* 저장 */
export const PEOPLE = ['wife', 'methu', 'lamech', 'geret', 'nahal', 'ham'], NONE = { wife: 0, methu: 0, lamech: 0, geret: 0, nahal: 0, ham: 0 };
export const fresh = () => ({ v: 1, year: 1, phase: 'intro', timber: 4, heart: { ...NONE, wife: 2, methu: 2, lamech: 2 }, worked: { ...NONE }, seen: [], picks: {}, strong: {}, layout: {}, cur: null, mute: false, music: true });
export function migrate(o) {
  const f = fresh(); if (!o || typeof o !== 'object' || o.v !== 1 || !Number.isInteger(o.year) || o.year < 1) return f;
  const s = { ...f, ...o }; for (const k of ['heart', 'worked']) { s[k] = { ...f[k], ...(o[k] || {}) }; for (const p of PEOPLE) if (!Number.isFinite(s[k][p])) s[k][p] = f[k][p]; }
  if (!Array.isArray(s.seen)) s.seen = []; for (const k of ['picks', 'strong', 'layout']) if (!s[k] || typeof s[k] !== 'object') s[k] = {}; if (!Number.isFinite(s.timber)) s.timber = f.timber; return s;
}

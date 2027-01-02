// 장마다 판 20개를 만들어 js/ch1.js, js/ch2.js에 저장한다: node noah/tools/gen.mjs [장]
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { W, BEAM, Bay, solve, order, norm, turn, turns, sig, split } from '../js/core.js';
const D = 20, H = 4;
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// up: [x0, z0, x1, z1, 높이], hard: 단단한 나무 자리, pre: 이미 놓인 바닥, bays: 칸 나누기, size: [가까운 숲, 먼 숲] 조각 크기, lv: 어려운 정도 0~1
const curb = [[0, 0, 5, 0, 2], [0, 19, 5, 19, 2]];
const Y = [
  { t: '첫 널', say: '돌을 치우고 땅을 골랐다. 이제 첫 널을 놓을 차례다.', bays: [4, 4, 4, 4, 4], pre: [[0, 0, 5, 3], [0, 16, 5, 19]], size: [6, 8], lv: 0 },
  { t: '굽은 나무', say: '곧은 나무만 골라 쓸 수는 없다. 굽은 것은 굽은 대로 제자리가 있다.', bays: [5, 5, 5, 5], size: [5, 7], lv: .2 },
  { t: '볕 드는 쪽', say: '겨우내 말린 널에서 단내가 난다.', bays: [5, 5, 5, 5], pre: [[2, 2, 3, 2], [0, 9, 1, 9], [4, 12, 5, 12]], size: [5, 7.5], lv: .4 },
  { t: '옆벽의 첫 단', say: '바닥 가장자리에 벽의 첫 단을 올린다. 이제부터는 쌓는 일이다.', up: curb, bays: [5, 5, 5, 5], size: [5.2, 7.5], lv: .3 },
  { t: '무거운 걸음', special: 1, say: '가장 무거운 짐승이 설 자리다. 검고 단단한 나무를 써야 한다.', up: [...curb, [1, 7, 4, 12, 2]], hard: [[0, 6, 5, 13]], bays: [6, 4, 4, 6], size: [5.5, 7.5], lv: .4 },
  { t: '기둥 밑동', say: '위층을 받칠 기둥의 밑동을 바닥과 함께 짠다.', up: [...curb, [1, 4, 1, 4, 3], [4, 4, 4, 4, 3], [1, 15, 1, 15, 3], [4, 15, 4, 15, 3]], bays: [5, 5, 5, 5], size: [5.2, 7.5], lv: .4 },
  { t: '섞여 온 나무', say: '실어 온 나무에 딴 데 쓸 것이 섞였다. 골라내는 것도 일이다.', up: curb, bays: [5, 5, 5, 5], size: [5.2, 7], lv: .35, extra: 1 },
  { t: '물 두는 곳', say: '물 항아리를 둘 자리에 낮은 턱을 둘러 친다.', up: [...curb, [0, 6, 5, 6, 2], [0, 13, 5, 13, 2], [0, 6, 0, 13, 2], [5, 6, 5, 13, 2]], bays: [6, 4, 4, 6], size: [5.5, 7.5], lv: .5 },
  { t: '넓은 마루', say: '기둥도 턱도 없는 너른 바닥. 한 번에 크게 짠다.', up: curb, hard: [[0, 9, 5, 10]], bays: [7, 6, 7], size: [6, 8], lv: .2 },
  { t: '비탈길', special: 1, say: '짐승이 걸어 오를 비탈길을 쌓는다. 계단이 아니라 완만한 오르막이어야 한다.', up: [...curb, [1, 5, 4, 6, 2], [1, 7, 4, 8, 3], [1, 9, 4, 12, 4]], bays: [5, 4, 3, 3, 5], size: [5.5, 7.5], lv: .4 },
  { t: '곡식 창고', say: '곡식은 쥐와 습기를 싫어한다. 단단한 나무로 바닥을 깐다.', up: [...curb, [0, 5, 5, 5, 2]], hard: [[0, 0, 2, 9], [3, 10, 5, 19]], bays: [5, 5, 5, 5], size: [5.2, 7.5], lv: .5, extra: 1 },
  { t: '큰 칸', say: '칸막이가 설 자리를 바닥에서부터 올린다.', up: [...curb, [2, 1, 2, 18, 2]], bays: [5, 5, 5, 5], size: [5.5, 7.5], lv: .5 },
  { t: '불탄 자리', say: '성한 널은 남기고 탄 자리만 뜯어냈다. 구멍을 메운다.', up: curb, pre: [[0, 1, 1, 2], [4, 1, 5, 1], [3, 3, 3, 4], [0, 6, 0, 8], [4, 7, 5, 8], [2, 9, 2, 9], [0, 11, 2, 11], [5, 10, 5, 12], [3, 14, 3, 14], [1, 16, 1, 17], [4, 16, 5, 17]], bays: [5, 5, 5, 5], size: [4.6, 6.2], lv: .6 },
  { t: '식구들의 방', say: '여기는 사람이 잘 자리다. 아내가 줄자를 들고 먼저 누워 보았다.', up: [...curb, [0, 7, 5, 7, 2], [0, 12, 3, 12, 2], [0, 7, 0, 12, 3]], bays: [5, 5, 5, 5], size: [5.5, 7.5], lv: .5 },
  { t: '물길', special: 1, say: '새어 든 물이 한데 모여 흐르도록 구불구불한 물길을 낸다.', up: [...curb, [0, 3, 3, 3, 2], [3, 3, 3, 8, 2], [3, 8, 5, 8, 2], [0, 6, 0, 13, 2], [0, 13, 3, 13, 2], [3, 11, 3, 17, 2], [5, 11, 5, 17, 2]], bays: [5, 5, 5, 5], size: [5.5, 7.5], lv: .6 },
  { t: '기둥 숲', say: '기둥 밑동 여섯. 그 사이로 바람이 지나간다.', up: [...curb, [0, 3, 0, 3, 4], [5, 3, 5, 3, 4], [0, 9, 0, 9, 4], [5, 10, 5, 10, 4], [0, 16, 0, 16, 4], [5, 16, 5, 16, 4]], bays: [5, 5, 5, 5], size: [5.5, 7.5], lv: .6 },
  { t: '마른 나무', say: '가뭄에 말라 죽은 나무를 베어 왔다. 단단하지만 모양이 제각각이다.', up: curb, hard: [[1, 2, 4, 7], [1, 12, 4, 17]], bays: [5, 5, 5, 5], size: [5, 7], lv: .7, extra: 2 },
  { t: '겹마루', say: '자주 밟는 길목은 두 겹으로 깐다.', up: [...curb, [0, 5, 5, 9, 2]], bays: [5, 3, 3, 4, 5], size: [5.5, 7.5], lv: .5 },
  { t: '마지막 너른 자리', say: '이제 바닥도 한 구간 남았다. 너른 자리를 크게 짠다.', up: [...curb, [2, 9, 3, 10, 3]], hard: [[2, 9, 3, 10]], bays: [7, 6, 7], size: [6, 8], lv: .5 },
  { t: '끝 벽', special: 1, say: '방주의 한쪽 끝이다. 바닥을 마치고 벽을 세운다.', up: [...curb, [5, 0, 5, 19, 4]], hard: [[5, 0, 5, 19]], bays: [5, 5, 5, 5], size: [6, 8], lv: .5 },
];
// 2장: 1장의 바닥 위에 올리는 1층(y 1~3). 줄마다 z 한 칸, 글자마다 x 한 칸이고 1장에서 이미 올린 나무는 저절로 빠진다
// # 기둥·벽과 그 위의 들보, d 단단한 나무로 세운 #, = 아래가 빈 들보, . 빈 곳
const Y2 = [
  { t: '첫 벽', say: '바닥 위에 벽을 세운다. 방주의 한쪽 끝부터다.', bays: [5, 5, 5, 5], size: [6.5, 8.5], lv: 0, map: '###### #..... #..... #..... #==##= #..... #..... ###==# #..... #..... #..... #....# #===## #..... #..... #==##= #..... #..... #..... ######' },
  { t: '두 줄 기둥', say: '기둥을 두 줄로 세우고 그 위로 긴 들보를 건다.', bays: [5, 5, 5, 5], size: [6, 8], lv: .2, map: '###### .=..=. .=..=. .#..#. .#==#. .#..#. .=..=. .=..=. .=..=. .#==#. .#==#. .=..=. .=..=. .=..=. .#..#. .#==#. .#..#. .=..=. .=..=. ######' },
  { t: '어긋난 기둥', say: '바위를 피하느라 기둥 줄이 어긋났다. 들보로 이어 주면 된다.', bays: [5, 5, 5, 5], size: [6, 8], lv: .3, map: '###### ..=... ..=... ..#... ..#### ..#..# ..=..= ..=..= ..=..= ..#==# #==#.. =..=.. =..=.. =..=.. #..#.. ####.. ..#... ..=... ..=... ######' },
  { t: '나무 창고', say: '비를 맞으면 안 되는 나무를 들여놓을 방이다.', bays: [5, 5, 5, 5], size: [6, 8], lv: .4, map: '###### .=.... .=.... .#.... .#===# ....#. .#..=. .=..=. .=..=. ###### ..#... ..=... ..=... ..#... #####. .#..#. .=..=. .=..=. .=..=. ######' },
  { t: '큰 짐승의 방', special: 1, say: '가장 큰 짐승이 들어올 방이다. 검은 나무로 버티게 하고 가운데는 넓게 비운다.', bays: [6, 4, 4, 6], size: [6, 8], lv: .4, map: '###### #....# #....# =....= =....= dd==dd d....d =....= =....= dd==dd dd==dd =....= =....= d....d dd==dd =....= =....= #....# #....# ######' },
  { t: '미리 둔 밑동', say: '스무 해 전에 놓은 기둥 밑동이 이제야 제 일을 한다.', bays: [5, 5, 5, 5], size: [6, 8], lv: .8, map: '###### .=..=. .=..=. .=..=. .#==#. .#..#. .=..=. .=..=. .=..=. .#==#. #=..=# #....# =....= =....= ##==## .#==#. .=..=. .=..=. .=..=. ######' },
  { t: '이웃이 켠 나무', say: '여럿이 켠 나무라 치수가 조금씩 다르다. 안 맞는 것은 골라낸다.', bays: [5, 5, 5, 5], size: [5.5, 7.5], lv: .7, extra: 1, map: '###### #..... =..... #..... ##==#. ....#. ....=. .#===. .=.... .##### #....# =....= =....= #....# #==#=# ..#... ..=... ..=... ..#... ######' },
  { t: '물 항아리 방', say: '낮은 턱 위로 벽을 올려 물 두는 방을 막는다.', bays: [6, 4, 4, 6], size: [6, 8], lv: .8, map: '###### ..=... ..=... ..#... ..=... .####. ###### #....# #....# #....# #....# #....# #....# ###### ..##.. ..=... ..=... ..=... ..#... ######' },
  { t: '긴 들보', say: '숲에서 제일 곧은 나무만 골라 왔다. 세 줄로 길게 건다.', bays: [5, 5, 5, 5], size: [5.5, 7.5], lv: .8, map: '###### =.=.=. =.=.=. =.=.=. #.#.#. #.#.#. =.=.=. =.=.=. =.=.=. #=#=#. #=#=#. =.=.=. =.=.=. =.=.=. #.#.#. #.#.#. =.=.=. =.=.=. =.=.=. ######' },
  { t: '비워 둔 자리', special: 1, say: '비탈길 앞은 벽을 세우지 않는다. 언젠가 문이 들어올 자리다.', bays: [5, 4, 4, 7], size: [6, 8], lv: .6, map: '###### #....# =....= =....= #====# #....# =....= =....= #....# #....# =....= =....= #....# #====# =....= =....= #....# =....= =....= #....#' },
  { t: '곡식 시렁', say: '쥐가 갉지 못하게 검은 나무로 곡식 칸을 두른다.', bays: [5, 5, 5, 5], size: [5.5, 7.5], lv: .8, extra: 1, map: 'ddd### d..... =..... =..... d====# ###### ..=..= ..=..= ..=..= ..d==d #..#.. =..=.. =..=.. =..=.. #==#.. ...#.. .###.. .=.... .=.... ######' },
  { t: '가운데 벽', say: '긴 벽을 따라 양쪽으로 작은 칸들이 생긴다.', bays: [5, 5, 5, 5], size: [6, 8], lv: .9, map: '###### ..#... ..#... ..#... ..#==# ..#..# ..#..= ..#..# ..#... ###... ..#... #=#... =.#... =.#... #=#### ..#... ..#..# ..#..= ..#..= ######' },
  { t: '탄 자국 위에', say: '불에 그을린 자국이 아직 남은 바닥이다. 그 위에도 벽은 선다.', bays: [5, 5, 5, 5], size: [5.5, 7.5], lv: .9, map: '###### .=..#. .=..=. .=..=. .#..## #..#.. =..=.. ##.=.. ...=.. ...### ##==#. .=.... .=.... .#.... .#==#. #....# =....= =....= =....= ######' },
  { t: '아이들 방', say: '세 아들이 누울 방이다. 셋 다 벽 쪽에서 자겠다고 한다.', bays: [5, 5, 5, 5], size: [6, 8], lv: .9, map: '###### ..=... ..=... ..=... .##==# ...... ...... ###### #..... #..... #..... #..... ####=# #....= #....# ##==## .=..=. .=..=. .=..=. ######' },
  { t: '물길을 따라', special: 1, say: '구불구불한 물길을 따라 벽을 세운다. 길을 잃지 않게 조심할 것.', bays: [5, 5, 5, 5], size: [5.5, 7.5], lv: .9, map: '###### #..... #..... ####.. ...#.. ...#.. #..#.. #..#.. #..### #..... #..... #..#.# #..#.# ####.# ...#.# ...#.# ...#.# ...#.# ...#.# ######' },
  { t: '기둥 사이', say: '오래전에 세운 기둥 사이로 들보를 끼워 넣는다.', bays: [5, 5, 5, 5], size: [6, 8], lv: .9, map: '###### .=..=. .=..=. .=..=. .#==#. .#..#. .=..=. .====. .=..=. .#..#. ..##.. ..==.. ..##.. ..==.. .####. .#==#. .=..=. .=..=. .=..=. ######' },
  { t: '검은 기둥', say: '말라 죽은 나무는 무겁고 단단하다. 기둥으로는 더 좋은 것이 없다.', bays: [5, 5, 5, 5], size: [5.5, 7.5], lv: 1, extra: 2, map: 'dddddd d..... =..... =..... d=d==d ....d. .d..=. .=..=. .=..=. .d==d. d....d =....= =dd==d =....= d....d ..d... .dd==d .=...= .d...d ######' },
  { t: '겹마루 위', say: '두 겹으로 깐 길목이다. 벽은 한 단만 올리면 된다.', bays: [5, 5, 5, 5], size: [5.5, 7.5], lv: .9, map: '###### #....# =....= =....= ##==## #=##=# =....= =....= =....= #=##=# ##..## =....= #....# =....= #=##=# .#..#. .=..=. .=..=. .=..=. ######' },
  { t: '모이는 방', say: '온 식구가 둘러앉을 방이다. 가운데 기둥에 등을 기댈 수 있다.', bays: [5, 5, 5, 5], size: [6, 8], lv: 1, map: '###### .=..=. .=..=. .=..=. .#==#. #....# =....= ==..== .=##=. .####. .####. .=##=. ==..== =....= #....# .#==#. .=..=. .=..=. .=..=. ######' },
  { t: '마지막 들보', special: 1, say: '반대쪽 끝이다. 이 들보를 걸면 1층이 닫힌다.', bays: [5, 5, 5, 5], size: [6, 8], lv: .9, map: '#####. #..... =..... =..... #===#. #...#. =...=. =...=. ##..=. .#==#. .#==#. .=..=. ##..=. =...=. #...#. #===#. =..... =..... #..... #####.' },
];
const inside = (r, x, z) => x >= r[0] && z >= r[1] && x <= r[2] && z <= r[3];
function grid(y) { // 이 해의 설계도 전체
  const g = []; for (let h = 0; h < H; h++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const top = Math.max(1, ...(y.up || []).filter(r => inside(r, x, z)).map(r => r[4])), hard = (y.hard || []).some(r => inside(r, x, z)), pre = h === 0 && (y.pre || []).some(r => inside(r, x, z));
    g.push(h < top ? (hard ? 2 : 1) + (pre ? 2 : 0) : 0);
  } return g;
}
function grid2(y, n) { // 1층의 설계도. 1장에서 올린 나무는 이미 놓인 것으로 둔다
  const old = grid(Y[n]), g = [], rows = y.map.split(' '); if (rows.length !== D || rows.some(r => r.length !== W)) throw new Error('평면도 크기: ' + y.t);
  for (let h = 0; h < 3; h++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const o = old[((h + 1) * D + z) * W + x], c = rows[z][x]; g.push(o ? (o === 1 || o === 3 ? 3 : 4) : c === '.' ? 0 : h === 2 ? BEAM : c === '=' ? 0 : c === 'd' ? 2 : 1); } return g;
}
const todo = v => v === 1 || v === 2 || v === BEAM;
function cut(need, d, h, size, rnd) { // 설계도를 이어진 조각으로 나눈다
  const own = new Int16Array(need.length).fill(-1), out = [], at = i => [i % W, i / W / d | 0, (i / W | 0) % d, need[i]];
  const near = i => { const [x, y, z] = at(i), r = []; if (x) r.push(i - 1); if (x < W - 1) r.push(i + 1); if (z) r.push(i - W); if (z < d - 1) r.push(i + W); if (y) r.push(i - W * d); if (y < h - 1) r.push(i + W * d); return r.filter(j => todo(need[j]) && (need[j] === BEAM) === (need[i] === BEAM) && own[j] === -1); };
  const rest = () => [...need.keys()].filter(i => todo(need[i]) && own[i] === -1);
  for (let left = rest(); left.length; left = rest()) {
    left.sort((a, b) => near(a).length - near(b).length || rnd() - .5); const want = Math.max(3, Math.round(size + (rnd() * 3 - 1.5))), g = [left[0]]; own[left[0]] = out.length;
    while (g.length < want) { const c = [...new Set(g.flatMap(near))]; if (!c.length) break; // 이미 고른 칸과 많이 닿은 곳을 좋아해서 모양이 뭉친다
      const w = c.map(i => 1 + 2.2 * (near(i).length < 2) + 1.6 * (g.filter(j => { const a = at(i), b = at(j); return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) === 1; }).length - 1)); let r = rnd() * w.reduce((a, b) => a + b, 0), k = 0; while ((r -= w[k]) > 0) k++; g.push(c[k]); own[c[k]] = out.length; }
    out.push(g.map(at).map(([x, y, z, t]) => [x, y, z, t]));
  } return out;
}
const fits = p => p.length >= 3 && p.length <= 11;
function lone(need, d, h) { // 따로 떨어져 선 기둥처럼 처음부터 세 칸이 안 되는 덩어리의 칸
  const all = [...need.keys()].filter(i => todo(need[i])).map(i => [i % W, i / W / d | 0, (i / W | 0) % d, need[i] === BEAM ? BEAM : 1]), up = all.filter(a => a[3] === 1), out = new Set();
  while (up.length) { const g = [up.pop()]; for (let i = 0; i < g.length; i++) for (let j = up.length - 1; j >= 0; j--) if (Math.abs(g[i][0] - up[j][0]) + Math.abs(g[i][1] - up[j][1]) + Math.abs(g[i][2] - up[j][2]) === 1) g.push(up.splice(j, 1)[0]); if (g.length < 3) g.forEach(a => out.add(a.slice(0, 3).join())); } return out;
}
function make(need, d, h, size, lv, extra, seed) {
  const rnd = rng(seed), pool = [], one = lone(need, d, h), good = p => fits(p) || one.has(p[0].slice(0, 3).join());
  for (let n = 0; n < 4000 && pool.length < 24 || n < 60000 && !pool.length; n++) {
    const raw = cut(need, d, h, size, rnd); if (!raw.every(good)) continue;
    const bay = new Bay({ d, h, need }), at = raw.map((c, id) => { const x = Math.min(...c.map(a => a[0])), y = Math.min(...c.map(a => a[1])), z = Math.min(...c.map(a => a[2])); return { id, c: norm(c), x, y, z }; }); if (!order(bay, at)) continue; if (need.includes(BEAM)) { const q = new Bay({ d, h, need }); if (!order(bay, at).every(p => q.place(p.id, p.c, p.x, p.z).ok)) continue; }
    const big = at.filter(p => p.c.length > 2), kinds = new Set(big.map(p => turns(p.c).map(t => sig(t.c)).sort()[0])); if (kinds.size < big.length * (n < 4000 ? .7 : .5)) continue;
    const ps = at.map(p => ({ id: p.id, c: turn(p.c, rnd() * 4 | 0) })); let hard = 0, far = false; for (let k = 0; k < 4; k++) { const r = solve(bay, ps, { cap: 20000, rnd }); far ||= r.over; hard += Math.log(1 + r.nodes); } if (far && n < 2500) continue; // 도움말이 금방 답을 찾을 수 있는 판만 쓴다
    pool.push({ ps, hard: hard / 4 });
  }
  if (!pool.length) { console.error('판을 만들지 못했다', seed); process.exitCode = 1; return { p: [], ex: [], hard: 0 }; } pool.sort((a, b) => a.hard - b.hard); const { ps, hard } = pool[Math.min(pool.length - 1, Math.round(lv * (pool.length - 1) * .8))];
  const ex = []; while (ex.length < extra) { const c = cut(need, d, h, size, rnd).filter(fits).map(norm).find(c => c.every(a => a[1] === 0) && !ps.some(p => turns(p.c).some(t => sig(t.c) === sig(c)))); if (c) ex.push(turn(c, rnd() * 4 | 0)); }
  for (let i = ps.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0;[ps[i], ps[j]] = [ps[j], ps[i]]; } return { p: ps.map(p => sig(p.c)), ex: ex.map(sig), hard };
}
const one = (y, n, ch) => {
  const H = ch === 2 ? 3 : 4, g = ch === 2 ? grid2(y, n) : grid(y), from = ch === 2 ? n + 20 : n; let z0 = 0; const bays = y.bays.map((d, b) => {
    let need = []; for (let h = 0; h < H; h++) for (let z = z0; z < z0 + d; z++) for (let x = 0; x < W; x++) need.push(g[(h * D + z) * W + x]);
    let h = H; while (ch === 1 && h > 1 && !need.slice((h - 1) * d * W).some(Boolean)) { h--; need = need.slice(0, h * d * W); } const r = { z: z0, d, h, need: need.join('') }; z0 += d; if (!need.some(todo)) return r;
    ['near', 'far'].forEach((k, i) => { const m = make(need, d, h, y.size[i], y.lv, y.extra || 0, from * 1000 + b * 10 + i + 7); r[k] = m.p; if (m.ex.length) r[k + 'X'] = m.ex; r['_' + k] = m.hard; }); return r;
  }); if (z0 !== D) throw new Error('칸 합이 20이 아니다: ' + y.t);
  const log = String(from + 1).padStart(2) + ' ' + y.t + ' ' + bays.map(b => b.near ? `${b.near.length}/${b.far.length}(${b._near.toFixed(1)}/${b._far.toFixed(1)})` : '-').join(' '); bays.forEach(b => { delete b._near; delete b._far; });
  return { log, year: { t: y.t, say: y.say, ...(y.special && { special: 1 }), bays } };
};
if (!isMainThread) { const { k, of, ch } = workerData, L = ch === 2 ? Y2 : Y; for (let n = k; n < L.length; n += of) parentPort.postMessage({ n, ...one(L[n], n, ch) }); } else for (const ch of process.argv[2] ? [+process.argv[2]] : [1, 2]) { // 해마다 따로 계산하므로 나눠서 돌린다
  const of = Math.min(Y.length, availableParallelism()), got = [];
  await Promise.all(Array.from({ length: of }, (_, k) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { k, of, ch } }); w.on('message', m => { got[m.n] = m; }); w.on('error', no); w.on('exit', c => c ? no(new Error('exit ' + c)) : ok()); })));
  const out = got.map(g => { console.log(g.log); return g.year; });
  writeFileSync(new URL(`../js/ch${ch}.js`, import.meta.url), `// tools/gen.mjs가 만든 ${ch}장의 판. 직접 고치지 말고 만드는 파일을 고친 뒤 다시 만든다\nexport const CH${ch} = ` + JSON.stringify(out).replace(/\{"t"/g, '\n{"t"').replace(/\{"z"/g, '\n {"z"') + ';\n');
}

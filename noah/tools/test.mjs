// 규칙, 모든 판, 이야기 데이터를 확인한다: node noah/tools/test.mjs
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { W, Bay, solve, order, norm, turn, parse, sig, saw, hint, migrate, fresh, PEOPLE } from '../js/core.js';
import { CH1 } from '../js/ch1.js';
const t = (n, f) => { f(); console.log('ok', n); };
const flat = (d, h = 1) => new Bay({ d, h, need: '1'.repeat(W * d * h) });

t('네 번 돌리면 제자리', () => { const c = parse('0001 1001 2001 0011'); assert.equal(sig(turn(c, 4)), sig(norm(c))); assert.notEqual(sig(turn(c, 1)), sig(norm(c))); });
t('떨어뜨리면 아래 조각 위에 얹힌다', () => { const b = flat(4, 2), c = parse('0001 1001'); assert.equal(b.place(0, c, 0, 0).y, 0); assert.equal(b.place(1, c, 0, 0).y, 1); assert.equal(b.place(2, c, 0, 0).why, 'high'); });
t('벗어나거나 나무가 다르면 놓지 못한다', () => { const b = flat(4); assert.equal(b.check(parse('0001 1001'), 5, 0).why, 'side'); assert.equal(b.check(parse('0002 1002'), 0, 0).why, 'wood'); });
t('위에 얹힌 것부터 들어낸다', () => { const b = flat(4, 2), c = parse('0001 1001'); b.place(0, c, 0, 0); b.place(1, c, 1, 0); assert.equal(b.lift(0), false); assert.equal(b.lift(1), true); assert.equal(b.lift(0), true); assert.equal(b.left, W * 8); });
t('톱질은 칸 수를 지키고 한 칸은 자르지 않는다', () => { const c = parse('0001 1001 2001 0011 0101'); assert.equal(saw(c).flat().length, 5); assert.ok(saw(c).length >= 2); assert.equal(saw(parse('0001')).length, 1); });
const play = (bay, hand) => { for (let n = 0; n < 200 && !bay.done; n++) { const k = hint(bay, hand); if (k.put) { const p = k.put; assert.ok(bay.place(p.id, p.c, p.x, p.z).ok); hand = hand.filter(h => h.id !== p.id); } else { assert.notEqual(k.lift, undefined); const c = bay.put.get(k.lift).c; assert.ok(bay.lift(k.lift)); hand.push({ id: k.lift, c }); } } assert.ok(bay.done); };
t('1장의 모든 판에 쌓을 수 있는 답이 있다', () => {
  assert.equal(CH1.length, 20); for (const [n, y] of CH1.entries()) { assert.equal(y.bays.reduce((a, b) => a + b.d, 0), 20); for (const b of y.bays) for (const k of ['near', 'far']) { if (!b[k]) { assert.ok(new Bay(b).done); continue; } const hand = [...b[k], ...(b[k + 'X'] || [])].map((s, id) => ({ id, c: parse(s) })), s = solve(new Bay(b), hand, { cap: 3e6 }); assert.ok(s.all.length, `${n + 1}년 ${k}`); assert.ok(order(new Bay(b), s.all[0])); } }
});
t('도움말만 따라가도 모든 판이 끝난다', () => { for (const y of CH1) for (const b of y.bays) if (b.near) for (const k of ['near', 'far']) play(new Bay(b), [...b[k], ...(b[k + 'X'] || [])].map((s, id) => ({ id, c: parse(s) }))); });
t('엉뚱하게 놓고 도움말을 눌러도 끝난다', () => { for (const y of CH1) { const b = y.bays.find(b => b.near), bay = new Bay(b); let hand = b.near.map((s, id) => ({ id, c: parse(s) })), n = 0; for (const h of hand.slice()) { if (n > 2) break; out: for (let z = b.d - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) if (bay.place(h.id, h.c, x, z).ok) { hand = hand.filter(q => q !== h); n++; break out; } } play(bay, hand); } });
t('모두 한 칸까지 잘라도 끝난다', () => { for (const y of CH1) { const b = y.bays.find(b => b.near); let hand = b.near.map(parse); while (hand.some(c => c.length > 1)) hand = hand.flatMap(saw); play(new Bay(b), hand.map((c, id) => ({ id, c }))); } });
t('깨진 저장은 새로 시작한다', () => { for (const x of [null, 3, {}, { v: 1, year: 'a' }, { v: 1, year: 0 }]) assert.deepEqual(migrate(x), fresh()); const m = migrate({ v: 1, year: 5, heart: { wife: null }, seen: 3, layout: null }); assert.equal(m.year, 5); assert.equal(m.heart.wife, 2); assert.deepEqual(m.seen, []); assert.deepEqual(m.layout, {}); });
const S = await import('../js/story1.js').catch(() => null);
if (S) t('이야기 데이터', () => {
  const ids = new Set(); for (const s of S.STORIES) { assert.ok(!ids.has(s.id), s.id); ids.add(s.id); assert.ok(existsSync(new URL(`../img/${s.img}.webp`, import.meta.url)), s.img); for (const l of [...s.l, ...(s.opts || []).flatMap(o => o[2])]) assert.ok(typeof l === 'string' || l.v && l.t || l.length === 2 && S.CAST[l[0]], s.id + JSON.stringify(l)); for (const o of s.opts || []) for (const k of Object.keys(o[1].h || {})) assert.ok(PEOPLE.includes(k)); }
  for (const p of PEOPLE) assert.equal(S.STORIES.filter(s => s.who === p).length, 2, p); for (const s of S.STORIES) assert.ok(s.who || s.year !== undefined, s.id);
});

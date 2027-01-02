// 규칙, 모든 판, 이야기 데이터를 확인한다: node noah/tools/test.mjs
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { W, BEAM, Bay, solve, order, norm, turn, parse, sig, saw, hint, migrate, fresh, PEOPLE } from '../js/core.js';
import { CH1 } from '../js/ch1.js';
import { CH2 } from '../js/ch2.js';
const CH = [...CH1, ...CH2];
const t = (n, f) => { f(); console.log('ok', n); };
const flat = (d, h = 1) => new Bay({ d, h, need: '1'.repeat(W * d * h) });

t('네 번 돌리면 제자리', () => { const c = parse('0001 1001 2001 0011'); assert.equal(sig(turn(c, 4)), sig(norm(c))); assert.notEqual(sig(turn(c, 1)), sig(norm(c))); });
t('떨어뜨리면 아래 조각 위에 얹힌다', () => { const b = flat(4, 2), c = parse('0001 1001'); assert.equal(b.place(0, c, 0, 0).y, 0); assert.equal(b.place(1, c, 0, 0).y, 1); assert.equal(b.place(2, c, 0, 0).why, 'high'); });
t('벗어나거나 나무가 다르면 놓지 못한다', () => { const b = flat(4); assert.equal(b.check(parse('0001 1001'), 5, 0).why, 'side'); assert.equal(b.check(parse('0002 1002'), 0, 0).why, 'wood'); });
t('위에 얹힌 것부터 들어낸다', () => { const b = flat(4, 2), c = parse('0001 1001'); b.place(0, c, 0, 0); b.place(1, c, 1, 0); assert.equal(b.lift(0), false); assert.equal(b.lift(1), true); assert.equal(b.lift(0), true); assert.equal(b.left, W * 8); });
t('들보는 벽이 선 뒤에 떨어진 받침 두 곳에 걸친다', () => { const row = s => s.repeat(1), b = new Bay({ d: 1, h: 2, need: row('100001555555') }), c = parse('0005 1005 2005 3005 4005 5005'); assert.equal(b.check(c, 0, 0).why, 'under'); b.place(0, parse('0001'), 0, 0); assert.equal(b.check(c, 0, 0).why, 'under'); b.place(1, parse('0001'), 5, 0); assert.equal(b.check(parse('0005 1005 2005'), 0, 0).why, 'fall'); assert.deepEqual(b.place(2, c, 0, 0), { ok: true, y: 1, why: '' }); assert.equal(b.lift(0), false); assert.ok(b.done); assert.equal(saw(c).length, 1); assert.equal(new Bay({ d: 1, h: 2, need: '111111111111' }).check(c, 0, 0).why, 'beam'); });
t('2장의 판은 1장에서 올린 나무와 맞물린다', () => { CH2.forEach((y, n) => { const was = {}; for (const b of CH1[n].bays) [...b.need].forEach((v, i) => { const h = i / W / b.d | 0; if (+v && h) was[[i % W, h - 1, b.z + (i / W | 0) % b.d]] = +v > 2 ? +v - 2 : +v; }); let seen = 0; for (const b of y.bays) [...b.need].forEach((v, i) => { const k = [i % W, i / W / b.d | 0, b.z + (i / W | 0) % b.d]; if ('346'.includes(v)) { assert.equal(was[k], +v - 2, `${n + 21}년 ${k}`); seen++; } else assert.equal(was[k], undefined, `${n + 21}년 ${k}`); }); assert.equal(seen, Object.keys(was).length); }); });
t('톱질은 칸 수를 지키고 한 칸은 자르지 않는다', () => { const c = parse('0001 1001 2001 0011 0101'); assert.equal(saw(c).flat().length, 5); assert.ok(saw(c).length >= 2); assert.equal(saw(parse('0001')).length, 1); });
const play = (bay, hand) => { for (let n = 0; n < 200 && !bay.done; n++) { const k = hint(bay, hand); if (k.put) { const p = k.put; assert.ok(bay.place(p.id, p.c, p.x, p.z).ok); hand = hand.filter(h => h.id !== p.id); } else { assert.notEqual(k.lift, undefined); const c = bay.put.get(k.lift).c; assert.ok(bay.lift(k.lift)); hand.push({ id: k.lift, c }); } } assert.ok(bay.done); };
t('모든 판에 쌓을 수 있는 답이 있다', () => {
  assert.equal(CH1.length, 20); assert.equal(CH2.length, 20); for (const [n, y] of CH.entries()) { assert.equal(y.bays.reduce((a, b) => a + b.d, 0), 20); for (const b of y.bays) for (const k of ['near', 'far']) { if (!b[k]) { assert.ok(new Bay(b).done); continue; } const hand = [...b[k], ...(b[k + 'X'] || [])].map((s, id) => ({ id, c: parse(s) })), s = solve(new Bay(b), hand, { cap: 3e6 }); assert.ok(s.all.length, `${n + 1}년 ${k}`); assert.ok(order(new Bay(b), s.all[0])); } }
});
t('도움말만 따라가도 모든 판이 끝난다', () => { for (const y of CH) for (const b of y.bays) if (b.near) for (const k of ['near', 'far']) play(new Bay(b), [...b[k], ...(b[k + 'X'] || [])].map((s, id) => ({ id, c: parse(s) }))); });
t('엉뚱하게 놓고 도움말을 눌러도 끝난다', () => { for (const y of CH) { const b = y.bays.find(b => b.near), bay = new Bay(b); let hand = b.near.map((s, id) => ({ id, c: parse(s) })), n = 0; for (const h of hand.slice()) { if (n > 2) break; out: for (let z = b.d - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) if (bay.place(h.id, h.c, x, z).ok) { hand = hand.filter(q => q !== h); n++; break out; } } play(bay, hand); } });
t('모두 한 칸까지 잘라도 끝난다', () => { for (const y of CH) { const b = y.bays.find(b => b.near); let hand = b.near.map(parse); while (hand.some(c => c.length > 1 && c[0][3] !== BEAM)) hand = hand.flatMap(saw); play(new Bay(b), hand.map((c, id) => ({ id, c }))); } });
t('깨진 저장은 새로 시작한다', () => { for (const x of [null, 3, {}, { v: 1, year: 'a' }, { v: 1, year: 0 }]) assert.deepEqual(migrate(x), fresh()); const m = migrate({ v: 1, year: 5, heart: { wife: null }, seen: 3, layout: null }); assert.equal(m.year, 5); assert.equal(m.heart.wife, 2); assert.deepEqual(m.seen, []); assert.deepEqual(m.layout, {}); });
const S1 = await import('../js/story1.js'), S2 = await import('../js/story2.js'), ALL = [...S1.STORIES, ...S2.STORIES2], CAST = { ...S1.CAST, ...S2.CAST2 };
t('이야기 데이터', () => {
  const ids = new Set(), flags = new Set(ALL.flatMap(s => (s.opts || []).map(o => o[1].flag))), ok = (l, s) => l.on ? flags.has(l.on) && l.l.every(a => ok(a, s)) : typeof l === 'string' || l.v && l.t || l.length === 2 && CAST[l[0]];
  for (const s of ALL) { assert.ok(!ids.has(s.id), s.id); ids.add(s.id); assert.ok(existsSync(new URL(`../img/${s.img}.webp`, import.meta.url)), s.img); for (const l of [...s.l, ...(s.opts || []).flatMap(o => o[2])]) assert.ok(ok(l, s), s.id + JSON.stringify(l)); for (const o of s.opts || []) for (const k of Object.keys(o[1].h || {})) assert.ok(PEOPLE.includes(k)); if (s.opts) assert.ok(s.opts.some(o => !(o[1].timber < 0)), s.id + ' 목재가 없어도 고를 것'); }
  for (const s of ALL) assert.ok(s.who || s.year !== undefined, s.id); for (const p of PEOPLE) { const n = ALL.filter(s => s.who === p).map(s => s.need); assert.ok(n.length >= 2, p); assert.deepEqual(n, n.slice().sort()); }
  for (let y = 21; y <= 40; y++) assert.ok(ALL.some(s => s.year === y), y + '년'); for (const [l, r] of [[S1.STORIES, S1.RECALL], [S2.STORIES2, S2.RECALL2]]) for (const s of l) for (const o of s.opts || []) assert.ok(r[o[1].flag], o[1].flag);
});

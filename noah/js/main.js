// 진행, 입력, 화면. 규칙은 core.js, 그림은 view.js, 글은 story1·2.js, 판은 ch1·2.js에 있다
import { W, BEAM, PRE, Bay, turn, sig, parse, saw, hint, migrate, fresh, PEOPLE } from './core.js';
import { CH1 } from './ch1.js';
import { CH2 } from './ch2.js';
import { STORIES as TALE1, CAST as CAST1, RECALL } from './story1.js';
import { STORIES2, CAST2, RECALL2 } from './story2.js';
import { View } from './view.js';
import * as snd from './sound.js';
import { initAccount } from './account.js';
const $ = id => document.getElementById(id), KEY = 'noah.v1', TEST = new URLSearchParams(location.search).has('test'), CH = [...CH1, ...CH2], LAST = CH.length, STORIES = [...TALE1, ...STORIES2], CAST = { ...CAST1, ...CAST2 };
const seg = y => (y - 1) % 20, base = y => y > 20 ? 1 : 0, last = y => y % 20 === 0; // 방주 길이의 몇째 구간인지, 이 장의 나무가 놓이기 시작하는 높이, 장의 마지막 해인지
const BASE = fresh().heart, FACE = ['noah', 'japheth', 'shem', 'adah', ...PEOPLE], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let S, had = false, warned = false, acct = null; try { const o = JSON.parse(localStorage.getItem(KEY)); S = migrate(o); had = !!o && (S.year > 1 || S.phase !== 'intro'); } catch { S = fresh(); } if (S.year > LAST) { S.year = LAST; S.phase = 'end'; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { if (!warned) { warned = true; say('이 브라우저에는 진행이 저장되지 않습니다.', 1); } } acct?.notifyDirty(); };
let view; try { view = new View($('c')); } catch (e) { console.error(e); $('title').innerHTML = '<div class="in"><h1>노아의 방주</h1><p>이 브라우저에서는 3D 화면을 켤 수 없습니다. 다른 브라우저로 열어 주세요.</p></div>'; throw e; }

/* 알림과 머리글 */
let sayT; function say(t, bad = 0, ms = 3600) { clearTimeout(sayT); const e = $('say'); e.hidden = !t; e.textContent = t || ''; e.classList.toggle('bad', !!bad); if (t && ms) sayT = setTimeout(() => { e.hidden = true; coach(); }, ms); }
function hud() { $('yr').textContent = `${S.year}년`; $('ttl').textContent = `노아 ${480 + S.year}세, ${CH[S.year - 1].t}`; $('tim').textContent = S.timber; $('bays').innerHTML = ''; if (S.phase === 'build' && B) { const real = B.def.bays.map((b, i) => b.near ? i : -1).filter(i => i >= 0); $('bays').innerHTML = real.map(i => `<i class="${i < B.i ? 'ok' : i === B.i ? 'on' : ''}"></i>`).join(''); $('bays').setAttribute('aria-label', `${real.length}칸 가운데 ${real.filter(i => i < B.i).length}칸 완성`); } }
function layout() { const w = innerWidth, h = innerHeight, t = $('tray'), pad = { l: 0, r: 0, t: $('hud').hidden ? 0 : $('hud').offsetHeight, b: 0 }, p = [...document.querySelectorAll('.panel')].find(e => !e.hidden); if (!t.hidden) { const r = t.getBoundingClientRect(); if (r.left > 40) pad.r = r.width; else pad.b = r.height; pad.t += 44; } else if (p) { const r = p.getBoundingClientRect(); if (w >= 900) pad.l = r.right; else pad.b = Math.min(r.height, h - pad.t - 120); } view.size(w, h, pad); }
addEventListener('resize', () => { layout(); if (B) tray(); });

/* 지난 구간 */
const enc = (bay, list) => { const k = new Map([...bay.put.keys()].map((id, i) => [id, String.fromCharCode(65 + i)])); return [...bay.fill].map(f => f === -1 ? '.' : f === -2 ? '-' : k.get(f)).join(''); };
function parts(y, strs) { // 이미 놓여 있던 나무는 1장에서만 그린다. 2장의 것은 1장 바닥이 그린다
  const out = []; CH[y - 1].bays.forEach((b, n) => {
    const g = new Map(), s = typeof strs?.[n] === 'string' && strs[n].length === b.need.length ? strs[n] : null; for (let i = 0; i < b.need.length; i++) { const v = +b.need[i], ch = s ? s[i] : PRE[v] ? '-' : '.'; if (ch === '.' || !v || ch === '-' && y > 20) continue; const x = i % W, z = (i / W | 0) % b.d, h = i / W / b.d | 0, k = ch === '-' ? `-${h},${z},${x / 3 | 0}` : ch; if (!g.has(k)) g.set(k, []); g.get(k).push([x, h, z, PRE[v] || v]); }
    let q = 0; for (const c of g.values()) out.push({ c, at: [0, base(y), b.z], seed: q++ + y * 3 + n });
  }); return out;
}
function past(inYear) { const l = [], to = inYear || S.layout[S.year]?.length === CH[S.year - 1].bays.length ? S.year : S.year - 1; for (let y = 1; y <= to; y++) l.push({ key: y + '|' + (S.layout[y] || []).join('|'), x: seg(y) * W, parts: () => parts(y, S.layout[y]) }); view.past(l); }
function overview(snap) {
  const x = X0() + W, y = base(S.year), wide = innerWidth / innerHeight > 1; view.free = true; view.hull.visible = true; view.frame({ x0: Math.max(0, x - (wide ? 40 : 11)), x1: x + 6, y0: y, y1: y + 4, z0: -1, z1: 21 }, { yaw: -.42, pitch: .5, snap }); }

/* 공사장 사람들 */
const JOIN = { geret: 'laugh', nahal: 'nahal', ham: 'ham' }, BORN = { japheth: 20, shem: 22, ham: 24 }; // 합류하는 이야기, 태어난 해
const crew = () => PEOPLE.filter(p => !JOIN[p] || S.seen.includes(JOIN[p])), kids = () => Object.keys(BORN).filter(k => S.year - BORN[k] >= 3 && !crew().includes(k));
const tall = n => BORN[n] === undefined ? undefined : Math.min(1, .45 + (S.year - BORN[n]) * .035);
const clear = (x, z) => { const s = Math.floor(x / W); if (S.year <= 20 || s > 19) return true; const b = CH1[s].bays.find(b => z >= b.z && z < b.z + b.d); return !!b && [1, 2, 3].every(h => h >= b.h || b.need[(h * b.d + Math.floor(z) - b.z) * W + Math.floor(x) - s * W] === '0'); }; // 기둥 밑동에 겹쳐 서지 않게
function stand(names, spots, yaw, big = 1, up = 0, sway = .3, all) { const free = spots.filter(([x, z]) => clear(x, z) && clear(x - .35, z) && clear(x + .35, z)), l = !all && free.length >= names.length ? free : spots; view.people(names.map((n, i) => { const [x, z] = l[i]; return { n, size: tall(n), big, up, x, z, y: x < 120 ? base(S.year) : 0, yaw: yaw + (i % 3 - 1) * sway }; }), all); }
function gather(names) { const s = []; for (let r = 0; r < 5; r++) for (let i = 0; i < 4; i++) s.push([X0() + W + 2.1 + i * 1.5 + (r % 2) * .6, 14 - r * 1.9]); stand(names, s, -.4, 1.22, .12); }
function meet(names) { // 사람들이 눈높이에서 이쪽을 보고 선다. 뒤로는 지금까지 지은 방주가 보인다
  const wide = innerWidth / innerHeight > 1, a = .62, per = wide ? Math.max(4, Math.ceil(names.length / 2)) : 3, gap = wide ? 1.3 : 1.12, px = X0() + W + 3.4, pz = 13, l = []; names.forEach((n, i) => { const r = i / per | 0, c = Math.min(per, names.length - r * per), u = (i % per - (c - 1) / 2) * gap + (r % 2) * gap * .5; l.push([px + Math.cos(a) * u - Math.sin(a) * r * 1.5, pz - Math.sin(a) * u - Math.cos(a) * r * 1.5]); });
  stand(names, l, a, 1.22, 0, .16, 1); const y = base(S.year), xs = l.map(p => p[0]), zs = l.map(p => p[1]); view.free = true; view.hull.visible = false; view.frame({ x0: Math.min(...xs) - .5, x1: Math.max(...xs) + .5, y0: y, y1: y + 2.5, z0: Math.min(...zs) - .3, z1: Math.max(...zs) + .3 }, { yaw: a, pitch: .17, snap: 1 }); }

/* 조각 그림 */
function thumb(c, u) {
  const has = new Set(c.map(a => a.slice(0, 3).join())), on = (x, y, z) => has.has([x, y, z].join()), P = (x, y, z) => [x * u, (z * .8 - y * .6) * u], f = [], l = [], mx = Math.max(...c.map(a => a[0])) + 1, my = Math.max(...c.map(a => a[1])) + 1, mz = Math.max(...c.map(a => a[2])) + 1;
  const d = p => p.map((v, i) => (i ? 'L' : 'M') + v.map(n => n.toFixed(1)).join(' ')).join(''), edge = (a, b, s) => l.push(`<path d="${d([a, b])}" stroke="${s ? '#1f1813' : 'rgba(31,24,19,.22)'}" stroke-width="${s ? 2 : 1}" stroke-linecap="round"/>`);
  for (const [x, y, z, t] of c.slice().sort((a, b) => a[2] - b[2] || a[1] - b[1])) {
    const col = t === BEAM ? ['#c9694a', '#8f3f28'] : t === 2 ? ['#7a5138', '#54331f'] : ['#edc878', '#c38d38'], top = !on(x, y + 1, z), fr = !on(x, y, z + 1);
    if (top) { const q = [P(x, y + 1, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)], n = (a, b) => !(on(x + a, y, z + b) && !on(x + a, y + 1, z + b)); f.push(`<path d="${d(q)}Z" fill="${col[0]}"/>`); l.length && f.push(...l.splice(0)); edge(q[0], q[1], n(0, -1)); edge(q[1], q[2], n(1, 0)); edge(q[2], q[3], n(0, 1)); edge(q[3], q[0], n(-1, 0)); }
    if (fr) { const q = [P(x, y + 1, z + 1), P(x + 1, y + 1, z + 1), P(x + 1, y, z + 1), P(x, y, z + 1)], n = (a, b) => !(on(x + a, y + b, z) && !on(x + a, y + b, z + 1)); f.push(`<path d="${d(q)}Z" fill="${col[1]}"/>`); edge(q[1], q[2], n(1, 0)); edge(q[2], q[3], n(0, -1)); edge(q[3], q[0], n(-1, 0)); edge(q[0], q[1], n(0, 1)); }
    f.push(...l.splice(0));
  }
  const h = mz * .8 * u + my * .6 * u; return `<svg width="${(mx * u + 2).toFixed(0)}" height="${(h + 2).toFixed(0)}" viewBox="-1 ${(-my * .6 * u - 1).toFixed(1)} ${(mx * u + 2).toFixed(1)} ${(h + 2).toFixed(1)}">${f.join('')}</svg>`;
}

/* 쌓기 */
let B = null, D = null; // B: 지금 쌓는 칸, D: 끌고 있는 조각
const WHY = { turn: '이 방향으로는 들어가지 않습니다. 돌려 보세요.', side: '설계도 밖으로 나갑니다.', high: '설계도보다 높거나 빈자리가 아닙니다.', wood: '이 자리에는 다른 나무를 써야 합니다.', beam: '들보는 붉은 자리에만 놓을 수 있습니다.', under: '들보 아래 빈자리부터 채우세요.', fall: '들보는 떨어진 받침 두 곳에 걸쳐야 합니다.' };
const size = c => [0, 1, 2].map(k => Math.max(...c.map(a => a[k])) + 1), X0 = () => seg(S.year) * W, kind = c => c[0][3] === BEAM ? '들보' : c[0][3] === 2 ? '단단한 나무' : '잣나무', fits = c => { const s = size(c); return s[0] <= W && s[2] <= B.bay.d; };
function keep() { const c = S.cur; c.bay = B.i; c.put = [...B.bay.put].map(([id, p]) => [id, p.x, p.z, sig(p.c)]); c.hand = B.hand.map(h => [h.id, sig(h.c)]); c.nid = B.nid; save(); }
function openBay(old) {
  const d = B.def.bays[B.i], b = B.bay = new Bay(d), key = S.cur.forest; B.sel = null; B.lit = null; B.kb = null; B.nid = 0; B.hand = [];
  const start = () => { B.hand = [...d[key], ...(S.cur.help === 'geret' ? [] : d[key + 'X'] || [])].map((s, id) => ({ id, c: parse(s) })).map(h => fits(h.c) ? h : { ...h, c: turn(h.c) }).sort((a, z) => (a.id * 7 + 3) % 5 - (z.id * 7 + 3) % 5); B.nid = B.hand.length; };
  if (old?.hand) { try { for (const [id, x, z, s] of old.put) if (!b.place(id, parse(s), x, z).ok) throw 0; B.hand = old.hand.map(([id, s]) => ({ id, c: parse(s) })); B.nid = old.nid || 99; if ([...b.put.keys(), ...B.hand.map(h => h.id)].some((v, i, a) => !Number.isInteger(v) || v < 0 || a.indexOf(v) !== i)) throw 0; } catch { B.bay = new Bay(d); old = null; } } else old = null;
  if (!old) start(); view.bay(B.bay, X0(), d.z, base(S.year)); for (const [id, p] of B.bay.put) view.add(id, p, false);
  const wide = innerWidth >= 900; view.free = false; view.hull.visible = false; { const s = [], x = X0() + W + (wide ? 1.3 : .85), z = d.z + d.d / 2; for (const a of [0, .6, 1.2, 1.8]) for (const b of [-1, 1, -2, 2, 0, 3]) s.push([x + a, z + b * .95]); const a = s.filter(([x, z]) => clear(x, z))[0] || s[0]; stand(S.cur.help ? [S.cur.help, 'noah'] : ['noah'], S.cur.help ? [a, ...s.filter(([x, z]) => Math.hypot(x - a[0], z - a[1]) > 1.6)] : s, -.3, 1.4, .5); } tray(); layout(); view.frame({ x0: X0() - .5, x1: X0() + W + (wide ? 2.6 : 1.6), y0: base(S.year), y1: base(S.year) + Math.max(1, d.h - .6), z0: d.z - .4, z1: d.z + d.d + .4 }, { pitch: S.year > 20 ? .9 : .98 });
  if (!old && S.cur.help === 'lamech') { const k = hint(B.bay, B.hand).put; const b = B.bay; if (k) setTimeout(() => { if (B?.bay === b && !b.put.size && !D?.on && B.hand.some(h => h.id === k.id)) { put(k.id, k.c, k.x, k.z); say('라멕이 첫 조각을 놓아 주었다.'); } }, 700); }
  if (!old && S.cur.help === 'methu') light(hint(B.bay, B.hand).put, '므두셀라가 지팡이로 한 자리를 짚었다.');
  keep(); hud(); coach(); if (B.bay.done) setTimeout(closeBay, 300);
}
function light(k, t) { if (!k) return; const h = B.hand.find(h => h.id === k.id); h.c = k.c; B.lit = { id: k.id }; view.sketch(new Set(k.c.map(a => [a[0] + k.x, a[1] + k.y, a[2] + k.z].join()))); tray(); say(t); }
function dark() { if (B.lit) { B.lit = null; view.sketch(null); } }
function tray() {
  const e = $('pcs'), act = document.activeElement?.dataset?.id, u = innerHeight < 520 ? 11 : B.hand.length > 9 ? 13 : innerWidth >= 900 ? (B.hand.length > 7 ? 19 : 23) : 15; e.innerHTML = B.hand.map((h, i) => `<button data-id="${h.id}" class="${h.id === B.sel ? 'sel' : ''} ${h.id === B.lit?.id ? 'lit' : ''} ${D?.on && D.id === h.id ? 'away' : ''}" aria-pressed="${h.id === B.sel}" aria-label="${kind(h.c)} ${h.c.length}칸 조각">${i < 9 ? `<kbd>${i + 1}</kbd>` : ''}${thumb(h.c, u)}</button>`).join('');
  if (act !== undefined) e.querySelector(`[data-id="${act}"]`)?.focus({ preventScroll: true }); $('bturn').disabled = B.sel === null; const h = B.hand.find(h => h.id === B.sel); $('bsaw').disabled = !h || h.c.length < 2 || h.c[0][3] === BEAM; $('sawc').textContent = S.timber && S.cur.help !== 'ham' ? '−1' : ''; $('bback').disabled = !B.bay.put.size; $('tim').textContent = S.timber;
  const t = $('tray').offsetHeight; if (B.th !== t) { B.th = t; layout(); }
}
const sel = () => B.hand.find(h => h.id === B.sel);
function pick(id) { B.sel = id; B.kb = null; view.hold(null); tray(); coach(); }
function spin(d = 1) { const h = D?.on ? D.h : sel(); if (!h) return say('먼저 돌릴 조각을 고르세요.'); h.c = turn(h.c, d); h.k = (h.k || 0) + 1; snd.sfx('page', { vol: .35, rate: 1.5 }); if (D?.on) { D.el.innerHTML = thumb(h.c, D.u); drag(D.px, D.py); } tray(); if (B.kb) kbShow(); B.turned = 1; if (S.year === 1 && !S.cur.t1) { S.cur.t1 = 1; coach(); } }
function put(id, c, x, z) {
  const k = B.bay.place(id, c, x, z); if (!k.ok) return false; B.hand = B.hand.filter(h => h.id !== id); if (B.sel === id) B.sel = null; B.kb = null; view.hold(null); B.lit = null; view.add(id, B.bay.put.get(id)); snd.knock(c.length); keep(); tray(); coach();
  if (B.bay.done) { B.wait = 1; setTimeout(closeBay, calm || TEST ? 50 : 650); } return true;
}
function lift(id, why = 1) { const p = B.bay.put.get(id); if (!p || B.wait) return null; if (!B.bay.lift(id)) { if (why) { say('위에 얹힌 나무부터 들어내세요.', 1); view.flash(id); } return null; } const h = { id, c: p.c }; B.hand.push(h); dark(); view.remove(id); keep(); tray(); return h; }
function undo() { const id = [...B.bay.put.keys()].reverse().find(i => B.bay.free(i)); if (id !== undefined) { lift(id); snd.sfx('page', { vol: .4 }); } }
function cut() {
  const h = sel(); if (!h) return say('먼저 자를 조각을 고르세요.'); if (h.c.length < 2) return; if (h.c[0][3] === BEAM) return say('들보는 자를 수 없습니다.', 1, 1800); if (S.timber > 0 && S.cur.help !== 'ham') S.timber--; S.cur.saws = (S.cur.saws || 0) + 1; dark(); const i = B.hand.indexOf(h); B.hand.splice(i, 1, ...saw(h.c).map(c => ({ id: B.nid++, c }))); B.sel = null; B.kb = null; view.hold(null); snd.sfx('saw'); keep(); tray(); say(S.cur.help === 'wife' ? '아내가 이음새를 단단히 맞췄다. 튼튼함은 줄지 않는다.' : S.cur.saws % 2 ? '조각을 둘로 잘랐다. 두 번 자를 때마다 튼튼함이 하나 줄어든다.' : '이음새가 늘어 튼튼함이 하나 줄었다.');
}
function help() { const k = hint(B.bay, B.hand); if (k.put) { B.sel = k.put.id; light(k.put, '노랗게 빛나는 자리에 놓아 보세요.'); } else if (k.lift !== undefined) { view.flash(k.lift); say('붉게 깜빡이는 나무 때문에 막혔습니다. 눌러서 들어내세요.', 0, 5000); } else say('놓인 조각을 몇 개 들어내고 다시 눌러 보세요.'); }
function closeBay() {
  if (!B || !B.bay.done) return; B.wait = 0; (S.layout[S.year] ||= [])[B.i] = enc(B.bay); snd.sfx('peg', { vol: .8 }); view.act('cheer'); next(B.i + 1);
}
function next(i) { // 이미 다 놓인 칸은 건너뛴다
  const l = S.layout[S.year] ||= []; while (i < B.def.bays.length && !B.def.bays[i].near) { l[i] = B.def.bays[i].need.replace(/0/g, '.').replace(/[346]/g, '-'); i++; }
  if (i >= B.def.bays.length) { const end = B.end; view.bay(new Bay({ d: 1, h: 1, need: '000000' }), 0, 0); B = null; $('tray').hidden = true; past(0); end(); return; } B.i = i; S.cur.hand = null; past(1); openBay();
}
function build() { return new Promise(end => {
  B = { def: CH[S.year - 1], i: S.cur.bay || 0, end }; $('tray').hidden = false; snd.music('day'); const old = S.cur.hand ? S.cur : null; if (B.def.bays[B.i]?.near) { past(1); openBay(old); } else next(B.i); layout();
}); }
function coach() { // 첫해와, 들보가 처음 나오는 21년에만 나오는 안내
  if (!B || S.year !== 1 && S.year !== 21 || !$('say').hidden && !$('say').dataset.c) return; const n = B.i - 1, p = B.bay.put.size, touch = matchMedia('(pointer: coarse)').matches; let t = '';
  if (S.year === 21) { const red = B.bay.need.every((v, i) => !v || v === BEAM || B.bay.fill[i] !== -1); if (!B.i) t = red ? '이제 들보입니다. 떨어진 받침 두 곳에 걸쳐 놓으세요.' : !p ? '벽부터 세우세요. 붉은 테두리는 나중에 들보를 걸 자리입니다.' : ''; }
  else if (n === 0 && !p) t = '조각을 끌어다 푸른 설계도 위에 놓으세요.'; else if (n === 0 && p === 1) t = '고른 조각을 한 번 더 누르면 돌아갑니다.'; else if (n === 0 && p === 2) t = '잘못 놓았으면 놓인 조각을 눌러 들어내세요.'; else if (n === 1 && !p) t = touch ? '빈 땅을 밀면 둘러보고, 두 손가락으로 확대합니다.' : '빈 땅을 끌면 둘러보고, 휠로 확대합니다.'; else if (n === 2 && !p) t = '막히면 톱질로 조각을 자르거나 도움말을 누르세요.';
  const e = $('say'); clearTimeout(sayT); e.classList.remove('bad'); e.textContent = t; e.hidden = !t; e.dataset.c = t ? 1 : '';
}

/* 손 입력 */
function locate(c, px, py) { // 손가락에서 가장 가까운 자리. 놓을 수 있는 자리를 먼저 고른다
  const s = size(c), u = view.cell(); let ok = null, no = null; for (let z = 0; z <= B.bay.d - s[2]; z++) for (let x = 0; x <= W - s[0]; x++) { const k = B.bay.check(c, x, z), q = view.screen(x + s[0] / 2, k.y + s[1] / 2, z + s[2] / 2), d = Math.hypot(q[0] - px, q[1] - py) / u, r = { x, z, y: k.y, ok: k.ok, why: k.why, d }; if (k.ok) { if (!ok || d < ok.d) ok = r; } else if (!no || d < no.d) no = r; }
  if (ok && ok.d < 1.15) return ok; if (no && no.d < 1.5) return no; return null;
}
function grab(h, e, el0) { D = { id: h.id, h, sx: e.clientX, sy: e.clientY, pid: e.pointerId, touch: e.pointerType !== 'mouse', el0, was: B.sel === h.id, el: $('drag'), on: false }; }
function begin() { D.on = true; B.sel = D.id; B.kb = null; D.u = Math.max(12, Math.min(60, view.cell())); D.el.innerHTML = thumb(D.h.c, D.u); document.body.style.cursor = 'grabbing'; tray(); }
function drag(px, py) { D.px = px; D.py = py; const y = py - (D.touch ? 64 : 0), t = D.t = locate(D.h.c, px, y); view.hold(t ? { key: D.id + ':' + (D.h.k || 0), id: D.id, c: D.h.c, ...t } : null); const r = D.el.firstChild; D.el.style.opacity = t ? 0 : 1; D.el.style.transform = `translate(${px - r.getAttribute('width') / 2}px,${y - r.getAttribute('height') / 2}px)`; }
const overTray = d => { const r = $('tray').getBoundingClientRect(); return d.px >= r.left && d.px <= r.right && d.py >= r.top && d.py <= r.bottom; };
function drop(cancel) { const d = D; D = null; d.el.innerHTML = ''; document.body.style.cursor = ''; if (!d.on) { if (!cancel) d.was ? spin() : pick(d.id); return; } view.hold(null); if (!cancel && d.t?.ok) { S.cur.t0 = 1; put(d.id, d.h.c, d.t.x, d.t.z); } else { if (!cancel && (d.t || !fits(d.h.c) && !overTray(d))) say(WHY[d.t ? d.t.why : 'turn'], 1, 1800); tray(); } }
$('pcs').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b || !B || B.wait || D || e.button > 0) return; e.preventDefault(); snd.wake(); grab(B.hand.find(h => h.id === +b.dataset.id), e); });
$('pcs').addEventListener('click', e => { const b = e.target.closest('button'); if (b && B && !B.wait && e.detail === 0) { const id = +b.dataset.id; B.sel === id ? spin() : pick(id); } }); // 키보드로 눌렀을 때
addEventListener('pointermove', e => { if (!D || e.pointerId !== D.pid) return; if (!D.on && Math.hypot(e.clientX - D.sx, e.clientY - D.sy) > 7) begin(); if (D.on) drag(e.clientX, e.clientY); });
addEventListener('pointerup', e => { if (D && e.pointerId === D.pid) drop(); }); addEventListener('pointercancel', e => { if (D && e.pointerId === D.pid) drop(1); });
const pts = new Map(), cv = $('c'); let tap = null, gap = 0;
cv.addEventListener('pointerdown', e => { snd.wake(); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) tap = { x: e.clientX, y: e.clientY, id: B && !B.wait ? view.hit(e.clientX, e.clientY) : null, moved: false }; else { tap = null; const [a, b] = [...pts.values()]; gap = Math.hypot(a[0] - b[0], a[1] - b[1]); } try { cv.setPointerCapture(e.pointerId); } catch {} });
cv.addEventListener('pointermove', e => {
  const o = pts.get(e.pointerId); if (!o) { if (B && !D && e.pointerType === 'mouse' && B.sel !== null && !B.wait) { const h = sel(), t = h && locate(h.c, e.clientX, e.clientY); view.hold(t ? { key: h.id + ':' + (h.k || 0), id: h.id, c: h.c, ...t } : null); } return; }
  const dx = e.clientX - o[0], dy = e.clientY - o[1]; if (pts.size === 2) { pts.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...pts.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) view.zoom(gap / g); gap = g; view.orbit(dx / 2, dy / 2); return; }
  if (tap && !tap.moved) { if (Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 8) return; tap.moved = true; if (tap.id !== null && B && !B.wait && B.bay.free(tap.id)) { const h = lift(tap.id, 0); if (h) { pts.delete(e.pointerId); cv.releasePointerCapture(e.pointerId); grab(h, e); begin(); drag(e.clientX, e.clientY); tap = null; return; } } }
  pts.set(e.pointerId, [e.clientX, e.clientY]); view.orbit(dx, dy);
});
const upc = e => { const had = pts.delete(e.pointerId); gap = 0; if (!had || !tap || tap.moved || e.type !== 'pointerup' || !B || B.wait) { if (!pts.size) tap = null; return; } const h = sel(), t = h && locate(h.c, e.clientX, e.clientY), id = tap.id; tap = null; if (t?.ok) return void put(h.id, h.c, t.x, t.z); if (id !== null) { const q = lift(id); if (q) { snd.sfx('page', { vol: .4 }); pick(id); } return; } if (t) say(WHY[t.why], 1, 1800); else if (h && !fits(h.c)) say(WHY.turn, 1, 1800); else if (h) pick(null); };
cv.addEventListener('pointerup', upc); cv.addEventListener('pointercancel', upc); cv.addEventListener('wheel', e => { e.preventDefault(); view.zoom(Math.exp(e.deltaY * .001)); }, { passive: false });
function kbShow() { const h = sel(); if (!h) return; const s = size(h.c), k = B.kb ||= { x: (W - s[0]) >> 1, z: (B.bay.d - s[2]) >> 1 }; k.x = Math.max(0, Math.min(W - s[0], k.x)); k.z = Math.max(0, Math.min(B.bay.d - s[2], k.z)); const c = B.bay.check(h.c, k.x, k.z); view.hold({ key: h.id + ':' + (h.k || 0), id: h.id, c: h.c, x: k.x, z: k.z, y: c.y, ok: c.ok }); return c; }
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape') { if (!$('acct').hidden) return acct?.close(); if (!$('menu').hidden) return closeMenu(); if (B && B.sel !== null) return pick(null); if (!$('hud').hidden && $('story').hidden) openMenu(); return; }
  if (!B || B.wait || D?.on || !$('menu').hidden || !$('acct').hidden || !$('story').hidden) { if (D?.on && e.code === 'KeyR') spin(); return; } const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code], btn = document.activeElement?.tagName === 'BUTTON';
  if (/^(Digit|Numpad)[1-9]$/.test(e.code)) { const h = B.hand[+e.code.slice(-1) - 1]; if (h) { pick(h.id); kbShow(); } } else if (e.code === 'KeyR') spin(); else if (e.code === 'KeyQ') spin(3); else if (e.code === 'KeyT') cut(); else if (e.code === 'KeyH') help(); else if (e.code === 'Backspace') undo();
  else if (go && B.sel !== null) { kbShow(); B.kb.x += go[0]; B.kb.z += go[1]; kbShow(); } else if ((e.code === 'Enter' || e.code === 'Space') && B.kb && B.sel !== null) { const h = sel(), c = kbShow(); if (c.ok) put(h.id, h.c, B.kb.x, B.kb.z); else say(WHY[fits(h.c) ? c.why : 'turn'], 1, 1800); } else return; e.preventDefault(); if (btn && go) document.activeElement.blur();
});
$('bturn').onclick = () => spin(); $('bsaw').onclick = cut; $('bhelp').onclick = help; $('bback').onclick = undo;

/* 이야기 */
let ST = null;
const told = s => s.l.flatMap(l => l.on ? Object.values(S.picks).includes(l.on) ? l.l : [] : [l]); // 앞에서 고른 것에 따라 달라지는 줄
function story(s, again = false) { return new Promise(done => {
  $('story').hidden = false; $('sti').textContent = s.t; const L = told(s); $('sta').textContent = L.some(l => l.v) ? '푸른 바탕은 성경 본문이고, 나머지는 상상으로 쓴 이야기입니다.' : '성경에 없는, 상상으로 쓴 이야기입니다.'; const im = $('sim'); im.src = `img/${s.img}.webp`; im.style.animation = 'none'; im.offsetWidth; im.style.animation = '';
  $('sli').innerHTML = ''; $('sop').innerHTML = ''; snd.music('tale'); let q = L.slice(), chosen = false;
  const line = l => { const e = document.createElement('div'); if (typeof l === 'string') { e.textContent = l; } else if (l.v) { e.className = 'word'; e.innerHTML = `${esc(l.t)}<cite>${esc(l.v)}</cite>`; } else { const f = FACE.includes(l[0]); e.className = 'dlg' + (f ? '' : ' no'); e.innerHTML = (f ? `<img src="img/face-${l[0]}.webp" alt="">` : '') + `<div><b>${CAST[l[0]]}</b>${esc(l[1])}</div>`; } $('sli').append(e); return e; };
  const show = () => { const l = q.shift(); if (!l) return; line(l); $('sli').scrollTo({ top: 1e6, behavior: calm ? 'auto' : 'smooth' }); tidy(); };
  const tidy = () => { const end = !q.length; if (end && s.note && (!s.opts || chosen) && !tidy.n) { tidy.n = 1; line(s.note).className = 'note'; } const ask = end && s.opts && !chosen; $('snx').hidden = ask; $('sall').hidden = end; $('snx').textContent = end ? (again ? '닫기' : '계속') : '다음'; if (ask && !$('sop').children.length) opts(); $('sli').scrollTop = end ? 1e6 : $('sli').scrollTop; };
  const opts = () => { s.opts.forEach((o, i) => { const b = document.createElement('button'), need = -(o[1].timber || 0); b.textContent = o[0]; b.disabled = again ? true : need > S.timber; if (need > S.timber && !again) b.textContent += ' 목재가 모자랍니다.'; b.onclick = () => choose(o); $('sop').append(b); }); $('sli').scrollTop = 1e6; };
  const choose = o => { chosen = true; $('sop').innerHTML = ''; S.timber = Math.max(0, S.timber + (o[1].timber || 0)); for (const k in o[1].h || {}) S.heart[k] += o[1].h[k]; S.picks[s.id] = o[1].flag; S.seen.push(s.id); save(); hud(); const e = line('‘' + o[0].replace(/ \(.*/, '') + '’를 골랐다.'); e.className = 'note'; q = o[2].slice(); show(); $('snx').focus(); };
  const fin = () => { ST = null; $('story').hidden = true; if (!again && !S.seen.includes(s.id)) { S.seen.push(s.id); save(); } done(); };
  if (again && s.opts) { const o = s.opts.find(o => o[1].flag === S.picks[s.id]); chosen = true; if (o) q.push('‘' + o[0].replace(/ \(.*/, '') + '’를 골랐다.', ...o[2]); }
  ST = { next: () => { if (q.length) { snd.sfx('page', { vol: .4 }); show(); } else if (!s.opts || chosen) fin(); }, all: () => { while (q.length) line(q.shift()); tidy(); } }; show(); $('snx').focus({ preventScroll: true });
}); }
$('snx').onclick = () => { snd.wake(); ST?.next(); }; $('sall').onclick = () => ST?.all(); $('sli').onclick = () => { if (!$('snx').hidden && !$('sall').hidden) ST?.next(); };

/* 한 해 */
const HELP = { wife: ['아내', '톱질을 해도 튼튼함이 줄지 않는다.'], methu: ['므두셀라', '칸마다 조각 하나의 자리를 짚어 준다.'], lamech: ['라멕', '칸마다 첫 조각을 놓아 준다.'], geret: ['게렛', '목재를 두 개 더 가져오고, 섞인 나무를 골라낸다.'], nahal: ['나할', '해가 저물 때 목재 없이 덧대 준다.'], ham: ['함', '목재를 하나 더 주워 오고, 톱질에 목재가 들지 않는다.'] };
const gain = (f, h) => f !== 'near' ? 0 : (S.year > 20 ? 1 : 2) + (h === 'geret' ? 2 : h === 'ham' ? 1 : 0), cost = () => S.cur?.help === 'nahal' ? 0 : S.year > 20 ? 4 : 3; // 벤 나무, 덧대는 데 드는 목재
const pal = p => STORIES.find(s => s.who === p && !S.seen.includes(s.id) && S.year >= (s.from || 0)), rest = p => { const s = pal(p); return s ? s.need - (S.heart[p] - BASE[p]) : -1; };
function prep() { return new Promise(done => {
  const y = CH[S.year - 1], e = $('prep'), who = crew(); let f = 'near', h = who.includes(S.lastHelp) ? S.lastHelp : 'wife'; past(0); meet(['noah', ...who, ...kids()]); snd.music('day');
  const first = S.year === 1, draw = () => { e.innerHTML = `<h2>${S.year}년, ${esc(y.t)}</h2><p>${esc(y.say)}</p>` + (first ? '' : `<h3>어디서 나무를 벨까</h3><div class="pick"><button data-f="near" aria-pressed="${f === 'near'}"><b>가까운 숲</b>작은 조각이 여러 개. 목재 ${gain('near')}${S.year > 20 ? '을' : '를'} 얻고 한 사람이 거든다.</button><button data-f="far" aria-pressed="${f === 'far'}"><b>먼 숲</b>큰 조각 몇 개. 더 튼튼해지지만 노아 혼자 일한다.</button></div>` + (f === 'near' ? `<h3>누구와 함께 일할까</h3><div class="pick four">${who.map(p => { const r = rest(p); return `<button class="who" data-h="${p}" aria-pressed="${h === p}"><img src="img/face-${p}.webp" alt=""><span><b>${HELP[p][0]}</b>${HELP[p][1]}${r > 0 ? `<em>${r === 1 ? '이번에 함께하면 이야기를 들려준다.' : `이야기까지 ${r}번`}</em>` : ''}</span></button>`; }).join('')}</div>` : '')) + `<div class="acts"><button class="big" id="pgo">나무를 벤다</button></div>`; layout(); };
  e.hidden = false; draw(); e.scrollTop = 0; e.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; snd.wake(); if (b.dataset.f) { f = b.dataset.f; draw(); e.querySelector(`[data-f=${f}]`).focus(); } else if (b.dataset.h) { h = b.dataset.h; draw(); e.querySelector(`[data-h=${h}]`).focus(); } else if (b.id === 'pgo') { e.hidden = true; snd.sfx('tree', { vol: .7 }); const help = f === 'near' ? h : null; if (help) S.lastHelp = help; S.timber += gain(f, help); S.cur = { forest: f, help, bay: 0, saws: 0 }; S.layout[S.year] = []; S.phase = 'build'; save(); done(); } };
}); }
function strength() { const c = S.cur || {}; return Math.max(1, Math.min(3, 2 + (c.forest === 'far' ? 1 : 0) - (c.help === 'wife' ? 0 : (c.saws || 0) / 2 | 0) + (c.patch ? 1 : 0))); }
function result() { return new Promise(done => {
  const e = $('result'); past(0); meet(['noah', ...(S.cur?.help ? [S.cur.help] : []), ...kids()]); view.act('cheer');
  const draw = () => { const n = strength(), two = S.year > 20, len = (seg(S.year) + 1) * 15, fee = cost(); e.innerHTML = `<h2>${last(S.year) ? two ? '1층이 끝났다' : '바닥이 끝났다' : '한 해가 저물었다'}</h2><p>${two ? `1층을 ${len}규빗까지 세웠다. 전체의 ${len / 3}퍼센트다.` : `방주 길이 ${len}규빗. 바닥의 ${len / 3}퍼센트를 놓았다.`}</p><h3>올해 ${two ? '세운 벽' : '놓은 바닥'}의 튼튼함</h3><div class="str" role="img" aria-label="셋 가운데 ${n}">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div><p>${n === 3 ? '큰 물에도 끄떡없겠다.' : n === 2 ? '쓸 만하다. 덧대면 더 튼튼해진다.' : '이음새가 많아 마음이 놓이지 않는다.'}</p><div class="acts"><button class="big" id="rgo">${last(S.year) ? two ? '1층을 걸어 본다' : '바닥을 걸어 본다' : '다음 해로'}</button>${n < 3 && !S.cur?.patch ? `<button class="line2" id="rpa" ${S.timber < fee ? 'disabled' : ''}>${fee ? `나무를 덧댄다 (목재 ${fee})` : '나할이 나무를 덧댄다'}</button>` : ''}</div>`; layout(); };
  e.hidden = false; draw(); e.querySelector('#rgo').focus({ preventScroll: true }); e.onclick = ev => { const id = ev.target.closest('button')?.id; if (id === 'rpa' && S.timber >= cost() && !S.cur.patch) { S.timber -= cost(); S.cur.patch = 1; save(); hud(); snd.sfx('peg'); draw(); } else if (id === 'rgo') { e.hidden = true; S.strong[S.year] = strength(); S.cur = null; S.phase = 'after'; save(); done(); } };
}); }
const due = before => STORIES.filter(s => s.year === (S.phase === 'intro' ? 0 : S.year) && (s.at === 'before') === before && !S.seen.includes(s.id));
function end() { return new Promise(done => {
  past(0); overview(1); const two = S.year > 20, from = S.year - 19, st = Object.entries(S.strong).reduce((a, [y, v]) => a + (+y >= from && +y <= S.year ? v : 0), 0), map = two ? RECALL2 : RECALL, rec = Object.values(S.picks).map(f => map[f]).filter(Boolean), ids = new Set((two ? STORIES2 : TALE1).map(s => s.id)), e = $('end'); e.hidden = false; e.scrollTop = 0; snd.music('tale');
  e.innerHTML = `<div class="wrap"><img class="hero" src="img/${two ? 'stars' : 'floor'}.webp" alt="${two ? '들보 사이로 별을 올려다보는 노아의 식구들' : '저녁 햇살 아래 바닥을 걷는 노아와 아내'}"><h2>${two ? 2 : 1}장을 마쳤습니다</h2><p>${two ? '스무 해 동안 벽을 세우고 들보를 걸어 1층을 마쳤습니다.' : '스무 해 동안 길이 삼백 규빗짜리 바닥을 놓았습니다.'} 튼튼함은 60 가운데 ${st}, 이 장에서 들은 이야기는 ${S.seen.filter(i => ids.has(i)).length}편입니다.</p>${rec.map(r => `<p>${esc(r)}</p>`).join('')}<p>${two ? '3장은 2층을 올리는 스무 해입니다. 아직 만들지 않았으며, 여기까지의 진행은 이 브라우저에 남아 있습니다.' : '2장에서는 바닥 위에 벽을 세우고 들보를 걸어 1층을 짓습니다.'}</p><div class="acts">${S.year < LAST ? '<button class="big" id="enext">2장 시작하기</button>' : ''}<button class="${S.year < LAST ? 'line2' : 'big'}" id="etour">방주 둘러보기</button><button class="line2" id="eread">이야기 다시 읽기</button></div></div>`;
  $('etour').onclick = tour; $('eread').onclick = openMenu; if ($('enext')) $('enext').onclick = () => { snd.wake(); e.hidden = true; S.year++; S.phase = 'prep'; S.cur = null; save(); done(); };
}); }
function tour() {
  $('end').hidden = true; $('hud').hidden = false; hud(); gather(['noah', ...crew(), ...kids()]); const e = $('result'); e.innerHTML = `<p>${matchMedia('(pointer: coarse)').matches ? '밀어서 돌리고 두 손가락으로 확대하세요.' : '끌어서 돌리고 휠로 확대하세요.'}</p><div class="acts"><button class="big" id="tback">돌아가기</button></div>`; e.hidden = false; layout();
  view.free = true; view.frame({ x0: 0, x1: 120, y0: 0, y1: 8, z0: 0, z1: 20 }, innerWidth > innerHeight ? { yaw: -.5, pitch: .42 } : { yaw: -1.12, pitch: .5 }); e.onclick = ev => { if (ev.target.id !== 'tback') return; e.hidden = true; $('hud').hidden = true; $('end').hidden = false; layout(); overview(1); };
}

/* 메뉴 */
function openMenu() {
  const e = $('menu'), l = STORIES.filter(s => S.seen.includes(s.id)); let sure = false; e.hidden = false; e.scrollTop = 0;
  const draw = () => { e.innerHTML = `<div class="wrap"><div class="top"><h2>메뉴</h2><button class="big" id="mx">돌아가기</button></div><div class="set"><button id="mm" aria-pressed="${S.music}">음악 ${S.music ? '켜짐' : '꺼짐'}</button><button id="ms" aria-pressed="${!S.mute}">효과음 ${S.mute ? '꺼짐' : '켜짐'}</button>${acct?.isAvailable() ? `<button id="ma">${esc(acct.label())}</button>` : ''}<button id="mr" class="warn">${sure ? '정말 모두 지우고 새로 시작' : '처음부터 다시'}</button></div><h3>조작법</h3><ul class="how"><li>조각을 끌어다 설계도 위에 놓습니다. 조각을 누르고 설계도를 눌러도 됩니다.</li><li>고른 조각을 한 번 더 누르면 돌아갑니다.</li><li>놓인 조각을 누르면 들어냅니다.</li><li>키보드: 숫자로 고르고, 화살표로 옮기고, <span>Enter</span>로 놓습니다. R 돌리기, T 톱질, H 도움말.</li></ul><h3>지금까지 들은 이야기 (${l.length}/${STORIES.length})</h3><div class="rd">${l.map(s => `<button data-s="${s.id}"><img src="img/${s.img}.webp" alt="" loading="lazy">${esc(s.t)}</button>`).join('')}</div><h3>출처</h3><p>그림, 음악, 나무 놓는 소리는 ElevenLabs로 만들었습니다. 톱과 나무 쓰러지는 소리는 anvolworks의 CC0 효과음입니다. 성경 본문은 개역한글(1961)입니다. 글꼴은 Song Myung과 Gowun Dodum(SIL OFL), 3D는 three.js(MIT), 로그인·저장은 Firebase(Apache 2.0)를 씁니다. <a href="../shared/privacy.html" target="_blank" rel="noopener">개인정보 처리방침</a></p></div>`; }; draw(); $('mx').focus();
  e.onclick = async ev => { const b = ev.target.closest('button'); if (!b) return; snd.wake(); if (b.id === 'mx') return closeMenu(); if (b.id === 'ma') return acct?.open(b); if (b.id === 'mm') { S.music = !S.music; snd.setMusic(S.music); } else if (b.id === 'ms') { S.mute = !S.mute; snd.setSound(!S.mute); } else if (b.id === 'mr') { if (sure) { const k = { mute: S.mute, music: S.music }; S = { ...fresh(), ...k }; save(); await acct?.flush(); return location.reload(); } sure = true; } else if (b.dataset.s) { e.hidden = true; await story(STORIES.find(s => s.id === b.dataset.s), true); e.hidden = false; snd.music(S.phase === 'end' ? 'tale' : 'day'); return; } save(); draw(); };
}
function closeMenu() { $('menu').hidden = true; $('mbtn').focus({ preventScroll: true }); } $('mbtn').onclick = openMenu;

async function run() {
  for (;;) {
    say(''); $('hud').hidden = S.phase === 'end' || S.phase === 'intro'; hud(); layout();
    if (S.phase === 'intro') { for (const s of due(false)) await story(s); S.phase = 'prep'; save(); }
    else if (S.phase === 'prep') { for (const s of due(true)) await story(s); hud(); await prep(); }
    else if (S.phase === 'build' && S.cur) { await build(); if (S.cur.help) { S.worked[S.cur.help]++; S.heart[S.cur.help]++; } S.phase = 'result'; save(); }
    else if (S.phase === 'result' && S.cur) await result();
    else if (S.phase === 'after') { for (const s of due(false)) await story(s); for (const p of PEOPLE) if (pal(p) && rest(p) <= 0) await story(pal(p)); if (last(S.year)) S.phase = 'end'; else { S.year++; S.phase = 'prep'; } save(); }
    else if (S.phase === 'end') await end(); else { S.phase = 'prep'; S.cur = null; save(); }
  }
}
function refreshTitle() {
  had = S.year > 1 || S.phase !== 'intro';
  $('go').textContent = S.phase === 'end' ? S.year < LAST ? '이어서 하기, 2장' : '2장 돌아보기' : had ? `이어서 하기, ${S.year}년` : '시작하기';
  past(0); overview(1); layout();
}
if (S.phase === 'build' && (!S.cur || !['near', 'far'].includes(S.cur.forest))) { S.phase = 'prep'; S.cur = null; } snd.setSound(!S.mute); snd.setMusic(S.music);
refreshTitle();
$('go').onclick = () => { snd.wake(); $('title').hidden = true; run(); };
acct = initAccount({
  lastYear: LAST,
  readState: () => S,
  applyState(next) {
    const audio = { mute: S.mute, music: S.music };
    S = { ...migrate(next), ...audio };
    if (S.year > LAST) { S.year = LAST; S.phase = 'end'; }
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {}
    if (!$('title').hidden) refreshTitle();
  },
  resetState() {
    const audio = { mute: S.mute, music: S.music };
    S = { ...fresh(), ...audio };
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {}
    if (!$('title').hidden) refreshTitle();
    else location.reload();
  },
  isIdle: () => !$('title').hidden,
  onUpdate: () => { const b = $('ma'); if (b) b.textContent = acct.label(); },
});
if (TEST) window.N = { view, get S() { return S; }, get B() { return B; }, auto() { const k = hint(B.bay, B.hand); if (k.put) { const h = B.hand.find(h => h.id === k.put.id); return put(h.id, k.put.c, k.put.x, k.put.z); } return lift(k.lift); }, step(s = .05) { view.tick(s); } };
let t0 = 0; function frame(t) { const dt = Math.min(.05, (t - t0) / 1000 || 0); t0 = t; if (!document.hidden && $('title').hidden && $('story').hidden && $('menu').hidden && $('acct').hidden) view.tick(dt); requestAnimationFrame(frame); } requestAnimationFrame(frame);

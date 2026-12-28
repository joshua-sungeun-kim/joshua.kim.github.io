// 화면 표시: HUD, 자막, 메뉴
import { G, T, clamp, V, dist2 } from './state.js';
import { camera } from './engine.js';
import { I } from './input.js';
export const $ = id => document.getElementById(id);
const set = (el, txt) => { if (el.textContent !== txt) el.textContent = txt; };
let capT = 0, toastT = 0;
export const ui = {
  verse(text, ref, secs = 6) { set($('capText'), text); set($('capRef'), ref || ''); $('cap').className = 'on verse'; capT = secs; },
  say(who, text, secs = 4) { set($('capText'), text); set($('capRef'), who); $('cap').className = 'on talk'; capT = secs; },
  hush() { $('cap').className = ''; capT = 0; },
  goal(t, sub = '') { set($('goalT'), t); set($('goalS'), sub); $('goal').classList.toggle('on', !!t); $('goal').animate([{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'none' }], { duration: 600 }); },
  sub(t) { set($('goalS'), t); },
  toast(t, secs = 3.4) { set($('toast'), t); $('toast').classList.add('on'); toastT = secs; },
  tip(html) { $('tip').innerHTML = html || ''; $('tip').classList.toggle('on', !!html); },
  boss(name) { $('boss').classList.toggle('on', !!name); if (name) set($('bossN'), name); },
  chapter(n, name, sub) { set($('chN'), n); set($('chT'), name); set($('chS'), sub); $('chap').classList.remove('on'); void $('chap').offsetWidth; $('chap').classList.add('on'); },
  chapterOff() { $('chap').classList.remove('on'); },
  busy(on) { $('fade').textContent = on ? '다음 장을 불러오고 있습니다' : ''; },
  fade(v, secs = 1) { const f = $('fade'); f.style.transition = `opacity ${secs}s`; f.style.opacity = v; },
  screen(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id); document.body.classList.toggle('menu', !!id); if (id && !I.touch) $(id).querySelector('button:not([disabled]),a')?.focus({ preventScroll: true }); },
};
export const key = (k, t) => I.touch ? `<b>${t}</b>` : `<kbd>${k}</kbd>`;
const v = V(), bars = [...document.querySelectorAll('.ebar')];
const project = (p, dy) => { v.set(p.x, p.y + dy, p.z).project(camera); return { x: (v.x * .5 + .5) * innerWidth, y: (-v.y * .5 + .5) * innerHeight, front: v.z < 1 }; };
export function updateUI(dt) {
  if (capT > 0 && (capT -= dt) <= 0) $('cap').className = ''; if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
  document.body.dataset.mode = G.mode; const P = G.player; if (!P) return;
  $('hpF').style.transform = `scaleX(${clamp(P.hp / P.max)})`; $('stF').style.transform = `scaleX(${clamp(P.stam / 100)})`; $('prF').style.transform = `scaleX(${clamp(P.praise / 100)})`;
  $('vit').classList.toggle('ready', P.praise >= 100); $('vit').classList.toggle('danger', P.hp < P.max * .3); $('padPraise').classList.toggle('ready', P.praise >= 100);
  $('pips').style.display = G.chapter === 3 ? '' : 'none'; [...$('pips').children].forEach((e, i) => e.classList.toggle('on', i < P.smooth));
  const c = clamp(P.charge), x = $('aim'); x.classList.toggle('on', G.mode === 'play'); x.classList.toggle('hot', !!P.target); x.classList.toggle('perfect', P.isPerfect()); $('aimC').style.strokeDashoffset = 126 * (1 - (P.aiming ? c : 0));
  if (G.boss) { $('bossF').style.transform = `scaleX(${clamp(G.boss.hp / G.boss.max)})`; }
  const pr = $('prompt'); pr.classList.toggle('on', !!G.prompt && G.mode === 'play'); if (G.prompt && pr.dataset.t !== G.prompt) { pr.dataset.t = G.prompt; pr.innerHTML = key('E', '행동') + ' '; pr.append(G.prompt); }
  const m = $('mark'), mk = typeof G.marker === 'function' ? G.marker() : G.marker, show = mk && G.mode === 'play' && dist2(mk, P.pos) > 4; m.classList.toggle('on', !!show);
  if (show) { const p = project(mk, 2.2); let { x: a, y: b } = p; const pad = 46; if (!p.front) { a = innerWidth - a; b = innerHeight; } if (!p.front || a < pad || a > innerWidth - pad || b < pad || b > innerHeight - pad) { const cx = innerWidth / 2, cy = innerHeight / 2, dx = a - cx, dy = b - cy, k = Math.min((cx - pad) / Math.abs(dx || 1), (cy - pad * 1.6) / Math.abs(dy || 1)); a = cx + dx * k; b = cy + dy * k; } m.style.transform = `translate(${a}px,${b}px)`; set($('markD'), Math.round(dist2(mk, P.pos)) + 'm'); }
  let i = 0; for (const e of G.enemies) { if (i >= bars.length) break; if (e === G.boss || e.hp >= e.max || e.gone || e.hp <= 0) continue; const p = project(e.pos, e.tall), b = bars[i++]; b.classList.toggle('on', p.front && G.mode === 'play'); b.style.transform = `translate(${p.x}px,${p.y}px)`; b.firstChild.style.transform = `scaleX(${e.hp / e.max})`; } for (; i < bars.length; i++) bars[i].classList.remove('on');
}
$('chap').addEventListener('animationend', () => ui.chapterOff());

// 키보드·마우스, 터치, 게임패드 입력을 하나로 모은다
import { G, clamp } from './state.js';
import { canvas } from './engine.js';

export const I = { mx: 0, mz: 0, run: false, aim: false, lx: 0, ly: 0, zoom: 0, hit: {}, touch: matchMedia('(pointer:coarse)').matches };
export const pressed = k => { const v = I.hit[k]; I.hit[k] = false; return v; };
const keys = {}, press = k => { I.hit[k] = true; };
const MAP = { Space: 'jump', KeyQ: 'dodge', KeyL: 'dodge', KeyF: 'melee', KeyJ: 'melee', KeyE: 'act', KeyR: 'praise', Tab: 'lock', Escape: 'pause', KeyP: 'pause', Enter: 'skip' };
addEventListener('keydown', e => {
  if (e.target.closest?.('input,select')) return;
  if (G.mode !== 'title' && ['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && !(e.target.closest?.('button') && G.mode === 'pause')) e.preventDefault();
  if (!e.repeat) { if (MAP[e.code]) press(MAP[e.code]); if (e.code === 'Space') press('skip'); } keys[e.code] = true;
});
addEventListener('keyup', e => { keys[e.code] = false; });
let followT = 0; // 마우스를 쓰는 동안에는 방향키로 걸어도 시점을 돌리지 않는다
let mouseAim = false, touchAim = false, mouseSeen = false, edge = 0;
export const clearInput = () => { for (const k in keys) keys[k] = false; mouseAim = touchAim = false; I.hit = {}; stick.x = stick.y = I.zoom = 0; };
addEventListener('blur', () => { clearInput(); if (G.mode === 'play') press('pause'); });
canvas.addEventListener('contextmenu', e => e.preventDefault());

let hadLock = false;
export function lockPointer() { if (I.touch || document.pointerLockElement) return; try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* 잠금을 막은 환경에서는 일반 마우스 이동으로 시점을 돌린다 */ } }
export const freePointer = () => { hadLock = false; document.exitPointerLock?.(); };
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) hadLock = true; else if (hadLock) { hadLock = false; if (G.mode === 'play') press('pause'); } });
canvas.addEventListener('mousedown', e => { if (I.touch) return; if (G.mode === 'cine') { press('skip'); return; } if (G.mode !== 'play') return; lockPointer(); if (e.button === 0) mouseAim = true; if (e.button === 2) press('melee'); });
addEventListener('mouseup', e => { if (e.button === 0) mouseAim = false; });
addEventListener('mousemove', e => { if (I.touch || G.mode !== 'play') return; const s = .0023 * G.save.sens; I.lx += clamp(e.movementX, -150, 150) * s; I.ly += clamp(e.movementY, -150, 150) * s; mouseSeen = true; followT = 1.5; edge = document.pointerLockElement ? 0 : e.clientX < 24 ? -1 : e.clientX > innerWidth - 24 ? 1 : 0; });

// 휠과 트랙패드로 당기고 민다. 한 칸이 대략 12%
addEventListener('wheel', e => { if (G.mode !== 'play' || e.target.closest?.('.screen')) return; e.preventDefault(); I.zoom += clamp(e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1) * (e.ctrlKey ? 4 : 1), -160, 160) * .0012; }, { passive: false });

/* 터치 */
const pinch = new Map(); let gap = 0; const spread = () => { const [a, b] = [...pinch.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
const stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, look = { id: null, x: 0, y: 0 }, knob = document.getElementById('knob'), base = document.getElementById('stick');
addEventListener('touchstart', () => { if (!I.touch) { I.touch = true; document.body.classList.add('touch'); } }, { passive: true });
if (I.touch) document.body.classList.add('touch');
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') return; if (G.mode === 'cine') { press('skip'); return; }
  if (look.id !== null && stick.id === null && !touchAim && pinch.size === 1) { pinch.set(e.pointerId, { x: e.clientX, y: e.clientY }); gap = spread(); return; }
  if (e.clientX < innerWidth * .42 && stick.id === null) { Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 }); base.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;bottom:auto;opacity:1`; } else if (look.id === null) { Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY }); pinch.clear(); pinch.set(e.pointerId, { x: e.clientX, y: e.clientY }); }
});
addEventListener('pointermove', e => {
  if (pinch.has(e.pointerId)) { const q = pinch.get(e.pointerId); q.x = e.clientX; q.y = e.clientY; if (pinch.size === 2) { const n = Math.max(20, spread()); I.zoom += Math.log(gap / n); gap = n; look.x = pinch.get(look.id)?.x ?? look.x; look.y = pinch.get(look.id)?.y ?? look.y; return; } }
  if (e.pointerId === stick.id) { const dx = e.clientX - stick.ox, dy = e.clientY - stick.oy, d = Math.hypot(dx, dy), k = Math.min(1, 52 / (d || 1)); stick.x = dx * k / 52; stick.y = dy * k / 52; knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; }
  if (e.pointerId === look.id) { const s = .0062 * G.save.sens; I.lx += (e.clientX - look.x) * s; I.ly += (e.clientY - look.y) * s; look.x = e.clientX; look.y = e.clientY; }
});
const up = e => { if (pinch.size === 2 && pinch.has(e.pointerId)) { pinch.delete(e.pointerId); if (e.pointerId === look.id) { const [[id, q]] = pinch; Object.assign(look, { id, x: q.x, y: q.y }); } return; } pinch.delete(e.pointerId); if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; base.style.cssText = ''; } if (e.pointerId === look.id) { look.id = null; touchAim = false; } };
addEventListener('pointerup', up); addEventListener('pointercancel', up);
for (const b of document.querySelectorAll('#pad button')) b.addEventListener('pointerdown', e => { e.preventDefault(); const k = b.dataset.k; if (k === 'aim') { touchAim = true; Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY }); } else press(k); });

/* 게임패드(표준 배치) */
const was = {};
function pad(dt) {
  const p = navigator.getGamepads?.()?.[0]; if (!p) return null; const dz = v => Math.abs(v) < .16 ? 0 : v, b = i => p.buttons[i]?.pressed;
  I.lx += dz(p.axes[2]) * 2.9 * dt * G.save.sens; I.ly += dz(p.axes[3]) * 2 * dt * G.save.sens;
  for (const [i, ks] of [[0, ['jump', 'skip']], [4, ['dodge']], [2, ['melee']], [1, ['act']], [3, ['praise']], [11, ['lock']], [9, ['pause']]]) { if (b(i) && !was[i]) ks.forEach(press); was[i] = b(i); }
  I.zoom += ((b(13) ? 1 : 0) - (b(12) ? 1 : 0)) * 1.1 * dt;
  return { x: dz(p.axes[0]), y: dz(p.axes[1]), aim: b(7), run: b(5) || b(6) };
}
// 메뉴를 게임패드로 고르기
const mw = {}; export function padMenu() {
  const scr = document.querySelector('.screen.on'); let p = null; try { p = navigator.getGamepads?.()?.[0]; } catch { /* 막힌 환경 */ } if (!p || !scr) return; const on = i => { const d = i < 0 ? (i === -1 ? p.axes[1] < -.6 : p.axes[1] > .6) : !!p.buttons[i]?.pressed, n = d && !mw[i]; mw[i] = d; return n; }, up = on(12) | on(-1), dn = on(13) | on(-2), lf = on(14), rt = on(15), ok = on(0), no = on(1);
  const L = [...scr.querySelectorAll('button:not([disabled]):not([hidden]),input,select')], c = document.activeElement, i = L.indexOf(c); if (up || dn) L[(i + (dn ? 1 : -1) + L.length) % L.length]?.focus(); if (lf || rt) { if (c?.type === 'range') { rt ? c.stepUp() : c.stepDown(); c.dispatchEvent(new Event('input')); } else if (c?.tagName === 'SELECT') { c.selectedIndex = clamp(c.selectedIndex + (rt ? 1 : -1), 0, c.options.length - 1); c.dispatchEvent(new Event('input')); } else L[(i + (rt ? 1 : -1) + L.length) % L.length]?.focus(); }
  if (ok && c?.tagName === 'BUTTON') { c.click(); was[0] = true; } if (no) scr.querySelector('.back')?.click();
}
export function pollInput(dt) {
  let gp = null; try { gp = pad(dt); } catch { /* 게임패드 접근이 막힌 환경 */ }
  // 방향키는 이동이다. K로 조준하는 동안에만 겨냥에 쓰고, 옆으로 걸으면 시점이 천천히 따라 돌아 키보드만으로도 할 수 있다
  const ax = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0), az = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0), aimKeys = !!keys.KeyK && !mouseAim; followT -= dt;
  let x = clamp((keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + (aimKeys ? 0 : ax), -1, 1) + stick.x + (gp?.x || 0), z = clamp((keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) + (aimKeys ? 0 : az), -1, 1) - stick.y - (gp?.y || 0); const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
  I.mx = x; I.mz = z; I.run = !!(keys.ShiftLeft || keys.ShiftRight || gp?.run || Math.hypot(stick.x, stick.y) > .93); I.aim = mouseAim || touchAim || !!keys.KeyK || !!gp?.aim;
  I.lx += (edge + (aimKeys ? ax : 0)) * 2.1 * dt; if (aimKeys) I.ly -= az * 1.3 * dt; else if (!mouseAim && followT < 0) I.lx += ax * 1.1 * dt;
  I.zoom += ((keys.Minus || keys.NumpadSubtract || keys.PageDown ? 1 : 0) - (keys.Equal || keys.NumpadAdd || keys.PageUp ? 1 : 0)) * 1.1 * dt;
}

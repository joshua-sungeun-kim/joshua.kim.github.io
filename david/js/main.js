// 진입점: 메뉴, 설정, 게임 루프
import { G, tasks, clamp, damp, persist } from './state.js';
import { updateEngine, render, setQuality, watchFrame, quality, compile, post, camera, renderer } from './engine.js';
import { updateStones, updateWaves } from './actors.js';
import { updateCamera } from './camera.js';
import { pollInput, pressed, clearInput, lockPointer, freePointer, padMenu, I } from './input.js';
import { ui, updateUI, $ } from './ui.js';
import { startAudio, setMusic, setVolumes, suspendAudio, play } from './audio.js';
import { titleScene, startChapter } from './story.js';
import { ground } from './world.js';
import { stopHarp } from './harp.js';
import { need, prefetch, useSmallTextures } from './assets.js';
import { initAccount } from './account.js';

let paused = null;
function sim(dt) { // 게임 시간 dt만큼 한 번 진행
  if (G.slowT > 0) { G.slowT -= dt; if (G.slowT <= 0) G.slow = 1; }
  let s = G.slow; if (G.boss?.phase === 4 && G.boss.st === 'final' && G.player.aiming) s = Math.min(s, .38);
  const d = dt * s; G.time += d; if (G.mode === 'play') G.stats.time += dt; post.focus.value = damp(post.focus.value, s < .5 ? 1 : 0, 7, dt);
  G.realDt = dt; pollInput(dt); for (const t of [...tasks]) if (tasks.has(t)) t.tick(dt);
  if (!G.player || G.mode === 'loading' || G.mode === 'choose') { I.lx = I.ly = 0; return; }
  if (G.mode === 'play') { if (pressed('pause')) { pause(); return; } G.prompt = G.prompter?.() || null; if (pressed('act')) G.onAct?.(); } else { G.prompt = null; if ((G.mode === 'cine' || G.mode === 'harp') && pressed('pause')) { pause(); return; } }
  G.player.update(d); for (const x of G.sheep) x.update(d); for (const e of [...G.enemies]) if (!e.gone) e.update(d); updateStones(d); updateWaves(d); for (const u of G.updaters) u(d);
  updateEngine(d); updateCamera(d, dt); I.lx = I.ly = 0; updateUI(dt);
}
let last = 0;
function frame(now) {
  requestAnimationFrame(frame); const ms = now - last; last = now; if (document.hidden) return; if (G.manual) return; watchFrame(ms);
  padMenu(); if (G.mode === 'pause') { pollInput(0); if (pressed('pause')) resume(); I.lx = I.ly = 0; if (G.lookDirty) { G.lookDirty = false; render(G.player.pos); } return; }
  sim(clamp(ms / 1000, .001, .05)); if (G.player && G.level) render(G.player.pos);
}

function pause() { paused = G.mode; G.mode = 'pause'; document.body.dataset.mode = 'pause'; clearInput(); freePointer(); suspendAudio(true); ui.way(); ui.screen('pause'); }
function resume() { if (!paused) return; G.mode = paused; paused = null; clearInput(); suspendAudio(false); ui.screen(null); lockPointer(); last = performance.now(); }
function toTitle() { stopHarp(); paused = null; suspendAudio(false); freePointer(); document.body.classList.remove('letter'); ui.boss(null); ui.hush(); titleScene(); refresh(); ui.fade(0, .8); ui.screen('title'); }
function begin(n, stage = 0) { stopHarp(); startAudio(); G.prompter = G.onAct = null; paused = null; suspendAudio(false); ui.hush(); document.body.classList.remove('letter'); lockPointer(); startChapter(n, stage); }

const STAGE = ['', '흩어진 양', '쉴만한 물가', '밤 파수'];
const NAMES = ['', '푸른 초장', '음침한 골짜기', '엘라 골짜기'];
function refresh() {
  const c = G.save.chapter; $('cont').hidden = !c; $('contS').textContent = c ? `${c}장 ${c === 1 && G.save.stage ? STAGE[G.save.stage] : NAMES[c]}` : ''; $('new').classList.toggle('main', !c);
  document.querySelectorAll('#chapters [data-ch]').forEach(b => { const n = +b.dataset.ch; b.disabled = n > G.save.unlocked; b.querySelector('small').textContent = n > G.save.unlocked ? '앞 장을 마치면 열립니다' : ['', '흩어진 양을 찾고 밤새 양 우리를 지킵니다', '늑대와 곰, 사자가 도사린 밤길입니다', '매끄러운 돌 다섯을 들고 골리앗 앞에 섭니다'][n]; });
}
let back = 'title'; const open = id => { back = G.mode === 'pause' ? 'pause' : 'title'; ui.screen(id); };
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-do]'); if (!b) return; startAudio(); play('ui'); const a = b.dataset.do;
  if (a === 'cont') begin(G.save.chapter, G.save.chapter === 1 ? G.save.stage : 0); if (a === 'new') begin(1); if (a === 'chapter') begin(+b.dataset.ch); if (a === 'open') { if (b.dataset.to === 'scroll') ui.scroll(); open(b.dataset.to); } if (a === 'back') ui.screen(back); if (a === 'resume') resume(); if (a === 'restart') begin(G.chapter); if (a === 'title') toTitle();
});
addEventListener('keydown', e => { if (e.code === 'Escape' && document.querySelector('.screen.sub.on')) { e.stopPropagation(); ui.screen(back); I.hit.pause = false; } });
for (const id of ['music', 'sfx', 'voice', 'sens', 'quality', 'level', 'look']) { const el = $(id); el.value = G.save[id]; el.addEventListener('input', () => { G.save[id] = el.type === 'range' ? +el.value : el.value; persist(); setVolumes(); if (id === 'quality' || id === 'look') { setQuality(); G.lookDirty = true; } }); }
document.addEventListener('visibilitychange', () => { if (document.hidden && ['play', 'cine', 'harp'].includes(G.mode)) pause(); else if (!paused) suspendAudio(document.hidden); });
renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); $('load').classList.remove('off'); $('loadT').textContent = '그래픽 장치 연결이 끊겼습니다. 페이지를 새로고침해 주세요.'; });

G.dev = { sim, render: () => render(G.player.pos), begin, camera, quality, ground, I };
const step = (t, p) => new Promise(r => { $('loadT').textContent = t; $('loadF').style.transform = `scaleX(${p})`; requestAnimationFrame(() => setTimeout(r, 20)); });
await step('빛과 하늘을 준비하고 있습니다', .03); setQuality(); useSmallTextures(quality.name === 'low');
await need(0, p => { $('loadT').textContent = `들판을 불러오고 있습니다 ${Math.round(p * 100)}%`; $('loadF').style.transform = `scaleX(${.05 + p * .75})`; });
await step('들판을 가꾸고 있습니다', .85); titleScene(); updateUI(0);
await step('양 떼를 풀어놓고 있습니다', .92); updateCamera(.016, .016); compile(); render(G.player.pos);
await step('준비되었습니다', 1); refresh(); $('load').classList.add('off'); ui.screen('title'); last = performance.now(); requestAnimationFrame(frame); prefetch(); initAccount(refresh);

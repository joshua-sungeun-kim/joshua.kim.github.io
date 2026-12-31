// 플레이 카메라와 컷신 카메라
import { G, V, persist, clamp, damp, dampAngle, lerp, noise } from './state.js';
import { camera, shakeAmt } from './engine.js';
import { ground } from './world.js';
import { I, pressed } from './input.js';
import { ui } from './ui.js';

G.cam = { yaw: Math.PI, pitch: .16, pos: V(), dir: V(0, 0, -1), dist: 5, side: .4, fov: 55, snap: true, tgt: V() };
let shotNow = null;
const ease = t => t * t * (3 - 2 * t), val = p => typeof p === 'function' ? p() : p, look = V(), a = V(), b = V(), right = V();

// 컷신 한 컷. from/to는 카메라 위치, look/look2는 바라보는 지점
export const shot = o => new Promise(done => { shotNow = { t: 0, dur: 5, fov: 45, ...o, done }; if (o.verse) shotNow.dur = Math.max(shotNow.dur, ui.verse(...o.verse, o.dur + 1)); if (o.say) shotNow.dur = ui.say(...o.say, shotNow.dur); I.hit.skip = false; G.shotId = (G.shotId || 0) + 1; G.shotT = 0; });
export const dropShot = () => { shotNow = null; };
export function beginCine() { G.mode = 'cine'; document.body.classList.add('letter'); G.player.vel.set(0, 0, 0); G.player.aiming = false; G.player.hold = G.player.charge = 0; }
export function endCine(yaw, pitch = .14) { shotNow = null; G.mode = 'play'; document.body.classList.remove('letter'); G.player.faceYaw = null; G.player.walkTo = null; G.cam.snap = true; if (yaw != null) G.cam.yaw = G.player.yaw = yaw; G.cam.pitch = pitch; I.lx = I.ly = 0; I.hit = {}; ui.hush(); ui.chapterOff(); }

export function updateCamera(dt, real) {
  const C = G.cam, P = G.player;
  if (G.mode === 'title') { const t = G.time * .045; camera.position.set(3 + Math.sin(t) * 4.6 - 1.5, 0, 34 + 5.6); camera.position.y = ground(camera.position.x, camera.position.z) + 1.25; look.set(P.pos.x - 1.7, P.pos.y + 1.75, P.pos.z); camera.lookAt(look); camera.fov = 46; }
  else if (G.mode === 'end') { const t = G.time * .03; camera.position.set(Math.sin(t) * 26, 15, 34 + Math.cos(t) * 8); camera.lookAt(look.set(-6, 5, -20)); camera.fov = 46; }
  else if (shotNow) {
    const s = shotNow; s.t += real; const t = ease(clamp(s.t / s.dur)); G.shotT = s.t / s.dur; a.copy(val(s.from)); if (s.to) a.lerp(b.copy(val(s.to)), t); a.y = Math.max(a.y, ground(a.x, a.z) + .3); camera.position.copy(a); look.copy(val(s.look)); if (s.look2) look.lerp(b.copy(val(s.look2)), t); camera.lookAt(look); camera.fov = s.fov2 ? lerp(s.fov, s.fov2, t) : s.fov;
    if (s.t >= s.dur || (s.t > .35 && !s.lock && pressed('skip'))) { const d = s.done; s.done = () => {}; if (!s.ended) { s.ended = true; if (s.t < s.dur) ui.hush(); d(); } }
  } else {
    if (G.mode === 'play') { if (P.lock) { const l = P.lock, y = Math.atan2(l.pos.x - P.pos.x, l.pos.z - P.pos.z); C.yaw = dampAngle(C.yaw, y, 7, real); C.pitch = damp(C.pitch, .16, 5, real); I.lx *= .25; } const k = P.aiming ? .62 : 1; C.yaw -= I.lx * k; C.pitch = clamp(C.pitch + I.ly * k, -.55, 1.05); }
    // 줌은 배율로 다룬다. 싸움에 맞춘 기본 거리에 곱하고, 조준 중에는 반만 따른다
    if (G.mode === 'play' && I.zoom) { G.save.zoom = clamp((G.save.zoom || 1) * Math.exp(I.zoom), .42, 2.2); C.zoomed = 1; } I.zoom = 0; C.zoom = damp(C.zoom || G.save.zoom || 1, G.save.zoom || 1, 12, real); const zm = C.zoom; if (C.zoomed && (C.zoomed -= real) <= 0) { C.zoomed = 0; persist(); }
    const aim = P.aiming, big = G.boss && G.enemies.length; C.dist = damp(C.dist, aim ? 2.9 * clamp(Math.sqrt(zm), .8, 1.35) : (big ? 6.8 : 5.2) * zm, 9, real); C.side = damp(C.side, aim ? .72 : .38 * clamp(zm, .75, 1.1), 9, real); C.fov = damp(C.fov, aim ? 44 - P.charge * 5 : 55 + clamp((P.sp - 5) / 3) * 7, 8, real);
    C.tilt = damp(C.tilt || 0, aim ? 0 : Math.max(0, zm - 1) * .17, 9, real); const pt = clamp(C.pitch + C.tilt, -.55, 1.15), cp = Math.cos(pt); C.dir.set(Math.sin(C.yaw) * cp, -Math.sin(pt), Math.cos(C.yaw) * cp); right.set(-Math.cos(C.yaw), 0, Math.sin(C.yaw)); b.copy(P.pos); b.y += P.st === 'down' ? 1 : 1.62; if (C.snap) { C.tgt.copy(b); C.snap = false; C.dist = 5.2 * zm; } C.tgt.x = damp(C.tgt.x, b.x, 22, real); C.tgt.z = damp(C.tgt.z, b.z, 22, real); C.tgt.y = damp(C.tgt.y, b.y - (P.lift || 0) * .45, 12, real);
    a.copy(C.tgt).addScaledVector(right, C.side); let d = C.dist; for (let s = .6; s <= C.dist; s += .3) { const x = a.x - C.dir.x * s, y = a.y - C.dir.y * s, z = a.z - C.dir.z * s; if (y < Math.max(ground(x, z), ground(x + right.x * .5, z + right.z * .5), ground(x - right.x * .5, z - right.z * .5)) + .3) { d = Math.max(.9, s - .3); break; } }
    C.pos.copy(a).addScaledVector(C.dir, -d); C.pos.y = Math.max(C.pos.y, ground(C.pos.x, C.pos.z) + .28); camera.position.copy(C.pos); camera.lookAt(a.copy(C.pos).add(C.dir)); camera.fov = C.fov;
  }
  // 세로 화면에서는 시야각을 넓혀 인물이 잘리지 않게 한다
  if (camera.aspect < 1) camera.fov = Math.min(84, camera.fov * 1.32);
  if (shakeAmt > .01) { const s = shakeAmt * shakeAmt * .5, t = G.time * 38; camera.position.x += (noise(t, 1) - .5) * s; camera.position.y += (noise(t, 7) - .5) * s; camera.rotation.z += (noise(t, 13) - .5) * s * .12; }
  camera.updateProjectionMatrix();
}

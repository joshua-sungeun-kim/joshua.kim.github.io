// 음악, 환경음, 효과음, 내레이션. 파일은 쓰기 직전에 받아 오고, 못 받으면 그 소리만 빠진다
import { tr } from './lang.js';
import { clamp, smooth } from './land.js';
const dir = new URL('../assets/', import.meta.url).href, buf = {}, loops = {}; let ac, out, bed, fx, on = true, talk = null;
// 내레이션: 자막 글과 길이(초). 소리를 꺼도 자막은 나온다
export const SAY = {
  intro: ['2009년, 비 새는 천막 하나에서 시작했습니다. 그때 만난 문제를 하나씩 고치면서, 여기까지 걸어왔습니다.', 8.67],
  tent0: ['첫 회사였습니다. 막 나온 개발 도구로 보험 청약 화면을 만들어야 했는데, 도구부터가 버그투성이였습니다.', 7.7], tent1: ['버그를 정리해 제조사에 보냈고, 실제 제품에 반영됐습니다. 구멍은 그렇게 하나씩 메웠습니다.', 7.15],
  cabin0: ['종이로 받던 보험 청약을 휴대폰으로 옮겨야 했습니다. 서명까지 안전하게요.', 5.64], cabin1: ['서명을 받아 암호화해 저장하는 모바일 청약을 만들었습니다. 쌓여 있던 종이가 화면 하나로 들어갔습니다.', 7.54],
  works0: ['이자를 계산하는 코드가 쉰 개 넘게 흩어져 있었습니다. 하나가 바뀌면 여러 곳을 따로 고쳐야 했죠.', 7], works1: ['쉰여 개의 계산을 서비스 하나로 모았습니다. 이제 한 번만 고치면 됩니다.', 5.14],
  bank0: ['은행의 비대면 상담 화면을 만들다가, 상담 시간이 서로 어긋나는 경우가 설계에서 빠져 있는 걸 발견했습니다.', 7.31], bank1: ['개선안을 냈고, 기획이 바뀌었습니다. 시계가 다시 맞기 시작했습니다.', 5.25],
  scale0: ['거래소의 봇이 고장 나 매수와 매도의 균형이 무너져 있었습니다. 스테이킹 서비스도 멈춰 있었고요.', 6.84], scale1: ['매칭 오류를 고치고, 멈춘 서비스를 다시 열었습니다. 밀린 리워드도 모두 되찾았습니다.', 6.42],
  mint0: ['블록체인 위에 금융 시스템을 새로 만들어야 했습니다. 토큰을 발행하는 일부터 수익을 나누는 일까지 전부요.', 7.62], mint1: ['팀장으로 기획부터 운영까지 맡아, 자체 토큰을 발행하고 이용자 대시보드까지 만들었습니다.', 6.19],
  hall0: ['기기 한 대로 구역마다 다른 음악을 틀어야 했습니다. 한번 켜 보시겠어요?', 5.14], hall1: ['재생과 음량, 일정을 구역별로 다루는 시스템을 만들고, 소프트웨어 저작 등록도 마쳤습니다.', 6.92],
  market0: ['외부에 맡겼던 서비스가 자주 멈췄습니다. 고쳐 쓰기 어려운 상태였죠.', 5.14], market1: ['처음부터 다시 만들기로 했습니다. 다시 문을 연 뒤, 회원 2,000명이 모였습니다.', 5.79],
  charge0: ['전기차 충전기를 관리하는 시스템인데, 정작 충전기가 늦어질 상황이었습니다. 기기가 없으면 시험도 할 수 없었죠.', 8.04], charge1: ['그래서 충전기처럼 움직이는 시뮬레이터를 직접 만들었습니다. 진짜 기기가 오기 전에, 시험은 이미 끝나 있었습니다.', 8.12],
  home: ['비 새는 천막에서 시작한 길이 여기까지 왔습니다. 가장 자주 한 일은, 고장 난 것을 다시 움직이게 하는 일이었습니다. 이제 다음 길을 함께 걸어 보시죠.', 10.9],
};
const SAY_EN = {
  intro: ["It started in 2009, in a tent with a leaking roof. I fixed one problem, then the next, and walked all the way here.", 8.32],
  tent0: ["My first company. I had to build insurance application screens with a brand-new development tool, and the tool itself was full of bugs.", 8.31],
  tent1: ["I wrote up the bugs and sent them to the vendor, and the fixes made it into the real product. One hole at a time.", 6.4],
  cabin0: ["Insurance applications were still on paper. I had to move them onto a phone, signature and all, and keep them safe.", 7.12],
  cabin1: ["I built a mobile application that captures the signature, encrypts it, and stores it. All that paper fit into a single screen.", 7.57],
  works0: ["The code that calculated interest was scattered across more than fifty places. Change one, and you had to go and fix the others too.", 7.66],
  works1: ["I brought all fifty-odd calculations into one service. Now you change it once, and it's done.", 5.88],
  bank0: ["While building a bank's online consultation screens, I found cases where the appointment times didn't line up. The design had missed them.", 7.74],
  bank1: ["I proposed a fix, and the plan changed. The clocks began to agree again.", 5.0],
  scale0: ["The exchange's trading bot had broken, and buying and selling were out of balance. The staking service was down, too.", 6.8],
  scale1: ["I fixed the matching errors and brought the service back up. Every delayed reward was recovered.", 5.44],
  mint0: ["We needed a new financial system on a blockchain, everything from issuing the token to sharing out the returns.", 6.39],
  mint1: ["I led the team from planning to operations. We issued our own token and built the dashboard people used.", 6.1],
  hall0: ["One device had to play different music in every zone. Want to try switching them on?", 4.8],
  hall1: ["I built a system that handles playback, volume, and schedules zone by zone, and registered the software copyright.", 7.23],
  market0: ["The service had been outsourced, and it kept breaking down. It was past the point of patching.", 5.34],
  market1: ["So we rebuilt it from the ground up. After we reopened, 2,000 people signed up.", 6.1],
  charge0: ["I was building a system to manage electric car chargers, but the chargers themselves were at risk of running late. Without them, there was nothing to test.", 8.73],
  charge1: ["So I built a simulator that behaves just like a charger. The testing was done before the real ones arrived.", 6.47],
  home: ["The road that began in a leaking tent has come this far. What I've done most, all along the way, is get broken things working again. Let's walk the next stretch together.", 10.47],
};
const line = id => `voice/${tr('', 'en/')}${id}`;
// 장소마다 고칠 때 나는 소리: [파일, 크기]
const FIX = { tent: [['cloth', .9]], cabin: [['page', .9], ['page', .9], ['page', .7]], works: [['pipes', .6]], bank: [['tick', .8]], scale: [['latch', .9], ['latch', .9], ['lever', 1]], mint: [['lighter', .8], ['coin', .7], ['coin', .7]], hall: [['switch', 1]], market: [['stall', .7]], charge: [['charger', .7]], home: [['latch', .7]] };
const get = p => buf[p] ||= fetch(`${dir}${p}.mp3`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b)).catch(() => { delete buf[p]; return null; });
export function start() {
  if (ac) { ac.resume(); return; } try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const c = ac.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 4; out = ac.createGain(); out.gain.value = on ? .9 : 0; out.connect(c).connect(ac.destination); bed = ac.createGain(); bed.connect(out); fx = ac.createGain(); fx.connect(out); ac.resume();
}
// 새 장소에서 쓸 소리를 미리 받아 둔다
export const ready = id => { if (ac) for (const p of [...(FIX[id] || []).map(f => 'snd/' + f[0]), 'snd/bell', 'snd/bloom', ...(id === 'home' ? [line('home')] : [line(id + '0'), line(id + '1')])]) get(p); };
export function toggle() { on = !on; if (ac) out.gain.setTargetAtTime(on ? .9 : 0, ac.currentTime, .06); return on; }
export const pause = v => { if (ac) v ? ac.suspend() : ac.resume(); };
export async function play(name, vol = 1, rate = 1) { if (!ac || !on) return; const b = await get('snd/' + name); if (!b) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(fx); s.start(); }
export function fix(id, i) { const f = FIX[id], [n, v] = f[Math.min(i, f.length - 1)]; play(n, v, .96 + Math.random() * .08); play('bell', .22, 1 + i * .12); }
export const done = () => play('bloom', .75);
// 이어지는 소리: 필요한 크기가 0보다 커질 때 받아서 튼다
function level(p, vol, rate = 1, tc = .5) {
  let l = loops[p]; if (!l) { if (vol < .01) return; l = loops[p] = { v: 0 }; get(p).then(b => { if (!b) { setTimeout(() => delete loops[p], 8000); return; } l.g = ac.createGain(); l.g.gain.value = 0; l.g.connect(bed); l.b = b; }); return; }
  if (!l.b) return; if (!l.s && vol >= .01) { l.s = ac.createBufferSource(); l.s.buffer = l.b; l.s.loop = true; l.s.connect(l.g); l.s.start(0, p.includes('mus/z') ? ac.currentTime % l.b.duration : 0); }   // 구역 음악 네 곡은 같은 박자에 맞춘다
  if (!l.s) return; l.g.gain.setTargetAtTime(vol, ac.currentTime, tc); if (rate !== 1 || l.rate) { l.rate = 1; l.s.playbackRate.setTargetAtTime(rate, ac.currentTime, .15); }
  l.q = vol < .01 ? (l.q || 0) + 1 : 0; if (l.q > 40) { l.s.stop(); l.s.disconnect(); l.s = null; l.q = 0; }
}
export async function say(id, show) {
  hush(); const [text, len] = tr(SAY, SAY_EN)[id], me = talk = { id }; show(text); const end = s => { me.t = setTimeout(() => { if (talk === me) { talk = null; show(''); } }, s * 1000 + 350); }; me.show = show;
  if (!ac || !on) return end(len); const b = await get(line(id)); if (talk !== me) return; if (!b) return end(len); const t = ac.currentTime; me.s = ac.createBufferSource(); me.g = ac.createGain(); me.g.gain.value = 1.15; me.s.buffer = b; me.s.connect(me.g).connect(out); me.s.start(); bed.gain.cancelScheduledValues(t); bed.gain.setTargetAtTime(.4, t, .1); bed.gain.setTargetAtTime(1, t + b.duration, .5); end(b.duration);
}
export function hush() { const m = talk; if (!m) return; talk = null; clearTimeout(m.t); m.show(''); if (m.s) { const t = ac.currentTime; m.g.gain.setTargetAtTime(0, t, .04); m.s.stop(t + .25); bed.gain.cancelScheduledValues(t); bed.gain.setTargetAtTime(1, t, .3); } }
// 매 0.1초: 지금 있는 곳에 맞춰 크기를 바꾼다
let wait = 0; const RIDE = [null, 'snd/bike', 'snd/scooter', 'snd/car', 'snd/ev'], RV = [0, .5, .3, .34, .3];
export function update(dt, { p, wet, sea, zone, zones, k, market, wheel, ride, speed, top }) {
  if (!ac || ac.state !== 'running' || (wait -= dt) > 0) return; wait = .1; const quiet = 1 - zone * .92, a = 1 - smooth(.24, .36, p), c = smooth(.62, .72, p);
  level('mus/m_early', a * .34 * quiet, 1, 1.4); level('mus/m_mid', (1 - a) * (1 - c) * .34 * quiet, 1, 1.4); level('mus/m_late', c * .34 * quiet, 1, 1.4);
  for (let i = 0; i < 4; i++) level('mus/z' + i, zone * k[i] * (.12 + .5 * zones[i]), 1, .35);
  level('snd/rain', wet * .5); level('snd/sea', sea * .32); level('snd/market', market * .5); level('snd/wheel', wheel * .5);
  const v = clamp(speed / top); for (let i = 1; i < 5; i++) level(RIDE[i], i === ride ? RV[i] * (i === 1 ? clamp(v * 1.5) : .35 + v * .65) : 0, i === ride ? .75 + v * .5 : 1, .15);
}
export const step = road => play(`step_${road ? 'road' : 'dirt'}${Math.floor(Math.random() * 4)}`, road ? .5 : .32, .92 + Math.random() * .16);

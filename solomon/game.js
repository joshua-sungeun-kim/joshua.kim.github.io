{
const $ = id => document.getElementById(id);
const COLORS = ["#ffffff","#f7a8a3","#e2433f","#fbeea0","#f7cf2e","#b9e58f","#58b84c","#14713a"]; // 낮음 → 높음
const LOOKS = ["멍한 얼굴","어리둥절한 얼굴","생각하는 얼굴","현명한 얼굴"];
const KEY = "solomon-maker-v1", ENDKEY = "solomon-maker-endings";
const store = {
  get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k,v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const SNDKEY = "solomon-maker-sound";
let S = null, sound = store.get(SNDKEY) !== false, ac = null;

// 배경음악: 브라우저는 첫 터치 뒤에만 소리를 허용한다
const bgm = new Audio("bgm.mp3");
bgm.loop = true; bgm.preload = "none"; bgm.volume = .7;
function music(){ if (sound && S && !document.hidden) bgm.play().catch(() => {}); else bgm.pause(); }
document.addEventListener("visibilitychange", music);
document.addEventListener("click", () => { if (bgm.paused) music(); });
const fresh = () => ({ phase:"story", i:0, W:5, j:0, m:0, r:0, hints:3, hinted:false, vain:false, pick:null, delta:0, log:[], seed:Math.floor(Math.random()*1e6) });
const level = () => Math.min(7, Math.floor(S.W / 12.5));
const clamp = n => Math.max(0, Math.min(100, n));

// 짧은 효과음
function play(kind){
  if (!sound) return;
  try {
    ac ||= new AudioContext();
    const notes = { up:[523,659,784], down:[330,262], tap:[440], end:[523,659,784,1047] }[kind];
    notes.forEach((f,n) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + n*.11;
      o.type = "triangle"; o.frequency.value = f;
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.14,t+.015); g.gain.exponentialRampToValueAtTime(.001,t+.4);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t+.42);
    });
  } catch {}
}
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (cls, text, fn) => { const b = el("button", cls, text); b.onclick = fn; return b; };
const drawGauge = box => { box.innerHTML = COLORS.map(c => `<i style="--c:${c}"><b></b></i>`).join(""); };
function fill(box, w){ [...box.querySelectorAll("b")].forEach((b,n) => b.style.width = clamp((w - n*12.5) / 12.5 * 100) + "%"); }
// 같은 판에서는 새로고침해도 선택지 순서가 그대로다
function order(){
  let x = S.seed + S.i*7919; const a = [0,1,2];
  for (let n=2; n>0; n--){ x = (x*1103515245 + 12345) % 2147483648; const k = Math.floor(x/65536) % (n+1); [a[n],a[k]] = [a[k],a[n]]; }
  return a;
}
function save(){ store.set(KEY, S); window.claude?.hot?.snapshot?.(() => ({ S })); }

function king(anim){
  const ev = STORY[Math.min(S.i, STORY.length-1)], L = level(), look = L >> 1, row = [0,1,1,2][ev.age];
  const f = $("face");
  f.style.backgroundImage = `url(img/s${row}${look}.jpg)`; f.style.setProperty("--lv", COLORS[L]);
  f.setAttribute("aria-label", LOOKS[look]);
  f.classList.remove("up","down");
  if (anim) { void f.offsetWidth; f.classList.add(anim); }
  $("age").textContent = AGES[ev.age]; $("wis").textContent = `지혜 ${S.W}`;
  $("gg").setAttribute("aria-valuenow", S.W); fill($("gg"), S.W);
  $("hearts").textContent = `공의 ${S.j}, 사랑 ${S.m}, 경외 ${S.r}`;
}
function draw(anim){
  const p = $("panel"); p.replaceChildren();
  const ev = STORY[Math.min(S.i, STORY.length-1)];
  $("title").hidden = true; $("game").hidden = false;
  $("prog").textContent = S.phase === "end" ? "마지막 이야기" : `${Math.min(S.i+1,STORY.length)} / ${STORY.length}`;
  $("scene").style.backgroundImage = `url(img/b${ev.bg}.jpg)`;
  $("kind").textContent = S.phase === "story" || S.phase === "result" ? ev.kind : "";
  $("kind").hidden = !$("kind").textContent;
  king(anim);
  ({ story, result, days, end })[S.phase](p, ev);
  save();
}
function go(){ draw(); scrollTo(0,0); $("panel").focus({ preventScroll:true }); }

function story(p, ev){
  p.append(el("h2", "", ev.title), ...ev.text.map(t => el("p", "", t)));
  if (S.hinted) p.append(el("p", "hint", ev.hint));
  else {
    const b = button("listen", S.hints ? `귀 기울이기 (${S.hints}번 남음)` : "귀 기울이기를 다 썼습니다", () => { S.hints--; S.hinted = true; play("tap"); draw(); });
    b.disabled = !S.hints; p.append(b);
  }
  const box = el("div", "choices");
  order().forEach(n => box.append(button("choice", ev.choices[n][0], () => choose(n))));
  p.append(box);
}
function choose(n){
  const ev = STORY[S.i], c = ev.choices[n], before = S.W, lv = level();
  S.W = clamp(S.W + c[1]); S.delta = S.W - before;
  for (const k in c[2]) S[k] += c[2][k];
  if (c[4] === "vain") S.vain = true;
  S.pick = n; S.log.push(n); S.phase = "result"; S.turned = (level()>>1) !== (lv>>1) ? level()>lv ? 1 : -1 : 0;
  const a = c[1] > 2 ? "up" : c[1] < 0 ? "down" : "";
  play(a || "tap"); draw(a); scrollTo(0,0); $("panel").focus({ preventScroll:true });
}
function result(p, ev){
  const c = ev.choices[S.pick], d = S.delta;
  p.append(el("h2", "", ev.title), el("p", "ref", `솔로몬의 선택: ${c[0]}`), el("p", "", c[3]));
  p.append(el("p", "delta " + (d>0 ? "good" : d<0 ? "bad" : ""), d>0 ? `지혜가 ${d} 올랐습니다` : d<0 ? `지혜가 ${-d} 내려갔습니다` : S.W===100 && c[1]>0 ? "지혜가 이미 가득합니다" : "지혜는 그대로입니다"));
  if (S.turned) p.append(el("p", "hint", S.turned>0 ? "솔로몬의 얼굴이 전보다 또렷해졌습니다." : "솔로몬의 얼굴이 다시 흐려졌습니다."));
  if (ev.lesson) p.append(el("p", "lesson", ev.lesson), el("p", "ref", ev.ref));
  p.append(button("main", S.i === STORY.length-1 ? "마지막 이야기 보기" : "다음으로", next));
}
function next(){
  play("tap"); S.hinted = false; S.pick = null;
  const age = STORY[S.i].age;
  if (S.i === STORY.length-1) { S.phase = "end"; go(); play("end"); return; }
  S.i++; S.phase = STORY[S.i].age !== age ? "days" : "story"; go();
}
function days(p, ev){
  const on = new Set();
  p.append(el("h2", "", "몇 해가 흘렀습니다"), el("p", "", `${AGES[ev.age]}이 되기까지, 그 시간을 무엇으로 채웠을까요? 두 가지를 골라 주세요.`));
  const box = el("div", "choices"), ok = button("main", "이렇게 보내기", () => {
    on.forEach(n => { const d = DAYS[n]; if (d.s) { S[d.s]++; S.W = clamp(S.W+1); } else S.hints += 2; });
    S.phase = "story"; play("up"); go();
  });
  ok.disabled = true;
  DAYS.forEach((d,n) => {
    const b = button("choice", d.n, () => {
      on.has(n) ? on.delete(n) : on.size < 2 && on.add(n);
      b.setAttribute("aria-pressed", on.has(n)); ok.disabled = on.size !== 2; play("tap");
    });
    b.setAttribute("aria-pressed", false);
    b.append(el("small", "", `${d.d} ${d.s ? `지혜와 ${d.t}이 1씩 오릅니다.`.replace("경외이","경외가").replace("공의이","공의가") : "귀 기울이기가 2번 늘어납니다."}`));
    box.append(b);
  });
  p.append(box, ok);
}
function ending(){
  const top = ["r","m","j"].reduce((a,b) => S[b] > S[a] ? b : a);
  if (S.W < 30) return "fool";
  if (S.vain && S.W >= 50) return "vain";
  if (S.W >= 88) return "wise";
  return S.W >= 55 ? top : "rich";
}
function end(p){
  const k = ending(), e = ENDINGS[k], got = new Set(store.get(ENDKEY) || []);
  got.add(k); store.set(ENDKEY, [...got]);
  p.append(el("h2", "", e.t), el("p", "", e.p), el("p", "delta", `마지막 지혜 ${S.W}, ${LOOKS[level()>>1]}`));
  const ends = el("ul", "ends");
  Object.entries(ENDINGS).forEach(([n,x]) => ends.append(el("li", got.has(n) ? "got" : "", got.has(n) ? x.t : "아직 못 본 엔딩")));
  p.append(ends, button("main", "다시 키우기", () => { S = fresh(); play("tap"); go(); }));
  const book = el("ul", "book");
  STORY.forEach((ev,i) => { if (!ev.lesson) return; const li = el("li"); li.append(el("b", "", `${ev.title}: ${ev.choices[S.log[i]][0]}`), ev.lesson); book.append(li); });
  p.append(el("h2", "", "솔로몬의 지혜서"), book,
    el("p", "ref", "성경 이야기는 열왕기상을 바탕으로 풀어 썼습니다. 성경 본문은 직접 읽어 보세요. 민담과 상상 이야기는 화면에 따로 표시했습니다."));
}

drawGauge($("tg")); drawGauge($("gg"));
requestAnimationFrame(() => requestAnimationFrame(() => fill($("tg"), 100)));
function showSound(){ $("snd").textContent = sound ? "소리 켜짐" : "소리 꺼짐"; $("snd").setAttribute("aria-pressed", sound); }
$("snd").onclick = () => { sound = !sound; store.set(SNDKEY, sound); showSound(); music(); play("tap"); };
showSound();
$("go").onclick = () => { S = fresh(); play("tap"); go(); };
const valid = s => s && STORY[s.i] && ["story","result","days","end"].includes(s.phase) && Array.isArray(s.log);
function start(data){
  const old = store.get(KEY);
  if (valid(data?.S)) { S = data.S; go(); return; }
  if (valid(old) && old.phase !== "end") { $("cont").hidden = false; $("cont").onclick = () => { S = old; play("tap"); go(); }; }
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}

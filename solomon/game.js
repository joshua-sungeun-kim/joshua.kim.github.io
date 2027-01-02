{
const $ = id => document.getElementById(id);
const COLORS = ["#ffffff","#f7a8a3","#e2433f","#fbeea0","#f7cf2e","#b9e58f","#58b84c","#14713a"]; // 낮음 → 높음
const LOOKS = ["멍한 얼굴","어리둥절한 얼굴","생각하는 얼굴","현명한 얼굴"], ROWS = ["s0","s1","m","s2"];
const KEY = "solomon-maker-v2", OLDKEY = "solomon-maker-v1", ENDKEY = "solomon-maker-endings", SNDKEY = "solomon-maker-sound", MINIKEY = "solomon-maker-mini";
const EV = Object.fromEntries(STORY.map((e,n) => [e.id, Object.assign(e,{n})]));

// 이야기 순서: 장면극 c, 철마다 일정 p, 선택 장면 e, 미니게임 m, 하루를 닫는 잔치 z
const FLOW = CHAPTERS.flatMap((c,ch) => [{k:"c"+ch,t:"cut",ch},
  ...c.steps.flatMap(s => [{k:"p:"+(Array.isArray(s) ? s.join("") : s),t:"plan",ch}, Array.isArray(s) ? {k:`m:${s[0]}${s[1]}`,t:"mini",ch,game:s[0],lv:s[1]} : {k:"e:"+s,t:"event",ch,id:s}]),
  {k:"z"+ch,t:"feast",ch}]).concat([{k:"fin",t:"finale",ch:6},{k:"end",t:"end",ch:6}]);
const at = k => FLOW.findIndex(s => s.k === k);
const MAXW = 5 + STORY.reduce((a,e) => a + e.choices[0][1], 0) + 170 + 3*FLOW.filter(s => s.t==="mini").length;

let S = null, playing = false, quiet = false, cleanup = () => {}, run = 0;
// 배경음악: 브라우저는 첫 터치 뒤에만 소리를 허용한다
const bgm = new Audio("bgm.mp3");
bgm.loop = true; bgm.preload = "none"; bgm.volume = .7;
function music(){ if (Sound.on && playing && !quiet && !document.hidden) bgm.play().catch(() => {}); else bgm.pause(); }
document.addEventListener("visibilitychange", music);
document.addEventListener("click", () => { if (bgm.paused) music(); });

const grow = ch => ({ st:Object.fromEntries(Object.keys(STATS).map(k => [k, 8+ch*6])), tire:10, gold:100+ch*40, cnt:{}, plan:[], own:{}, wear:"robe0", oil:0, heart:{}, met:false, trove:[], skills:[], uses:{}, trips:0, won:0 });
const fresh = () => ({ ...grow(0), at:"c0", phase:"story", W:5, hints:5, hinted:false, vain:false, pick:null, delta:0, done:{}, stars:{}, seed:Math.floor(Math.random()*1e6) });
const clamp = n => Math.max(0, Math.min(100, n));
const wisdom = () => S.W + Math.floor(Object.values(S.st).reduce((a,b) => a+b, 0) / 4); // 고른 답과 키운 능력치를 함께 센다
const pct = () => clamp(Math.round(wisdom() / (MAXW*.92) * 100)); // 게이지는 몇 번 틀려도 끝까지 찰 수 있다
const level = () => Math.min(7, Math.floor(pct() / 12.5));
const drawGauge = box => { box.innerHTML = COLORS.map(c => `<i style="--c:${c}"><b></b></i>`).join(""); };
function fill(box, w){ [...box.querySelectorAll("b")].forEach((b,n) => b.style.width = clamp((w - n*12.5) / 12.5 * 100) + "%"); }
function starRow(n, small){
  const d = el("div","stars"+(small?" s":"")); d.setAttribute("role","img"); d.setAttribute("aria-label",`별 ${n}개`);
  d.innerHTML = [0,1,2].map(i => `<svg viewBox="0 0 24 24"><path d="M12 2l3 6.6 7.2.8-5.4 4.8 1.6 7.1L12 17.6l-6.4 3.7 1.6-7.1L1.8 9.4 9 8.6z" fill="${i<n?"#f7cf2e":"#e3e6ef"}" stroke="${i<n?"#a87900":"#aab0c2"}" stroke-width="1.2" stroke-linejoin="round"/></svg>`).join("");
  return d;
}
// 같은 판에서는 새로고침해도 선택지 순서가 그대로다
function order(ev){
  let x = S.seed + ev.n*7919; const a = [0,1,2];
  for (let n=2; n>0; n--){ x = (x*1103515245 + 12345) % 2147483648; const k = Math.floor(x/65536) % (n+1); [a[n],a[k]] = [a[k],a[n]]; }
  return a;
}
let onDirty = null;
function save(){ store.set(KEY, S); onDirty?.(); window.claude?.hot?.snapshot?.(() => ({ S })); }

let bgNow = -1, stopFx = () => {};
function scene(bg, kind){
  if (bg !== bgNow) { stopFx(); stopFx = () => {}; bgNow = bg; if (bg >= 0) { $("bg").style.backgroundImage = `url(img/b${bg}.jpg)`; stopFx = Fx($("fx"), BG_FX[bg]); } }
  $("kind").textContent = kind || ""; $("kind").hidden = !kind;
}
function king(ch, anim){
  const L = level(), look = L >> 1, age = CHAPTERS[ch].age, f = $("face");
  f.style.backgroundImage = `url(img/${ROWS[age]}${look}.jpg)`; f.style.setProperty("--lv", COLORS[L]);
  f.setAttribute("aria-label", LOOKS[look]); f.classList.remove("up","down");
  if (anim) { void f.offsetWidth; f.classList.add(anim); }
  $("age").textContent = AGES[age]; $("wis").textContent = `지혜 ${wisdom()}`;
  $("gg").setAttribute("aria-valuenow", pct()); $("gg").setAttribute("aria-valuetext", `지혜 ${wisdom()}, ${LOOKS[look]}`); fill($("gg"), pct());
  $("hearts").textContent = Object.keys(STATS).map(k => `${STATS[k][0]} ${S.st[k]}`).join("  ");
}
function screen(){ // 새 화면을 그리기 전에 앞 화면의 놀이와 장면을 멈춘다
  run++; cleanup(); cleanup = () => {}; life.leave(); quiet = false; $("game").classList.remove("playing");
  const p = $("panel"); p.replaceChildren(); $("title").hidden = true; $("game").hidden = false; return p;
}
const seasonOf = () => { const s = FLOW[at(S.at)]; return FLOW.slice(0, at(S.at)+1).filter(x => x.t === "plan" && x.ch === s.ch).length - 1; };
const life = Raise({ $, screen, scene, next, save, top, draw, pct, wisdom, drawGauge, fill, seasonOf, get S(){ return S; }, faceOf:ch => `img/${ROWS[CHAPTERS[ch].age]}${level()>>1}.jpg`, colorOf:() => COLORS[level()], onLeave:f => cleanup = f });
const VIEW = { cut, event, mini, plan:life.plan, feast:life.feast, finale, end };
function draw(anim){
  const s = FLOW[at(S.at)], p = screen(), c = CHAPTERS[s.ch], list = FLOW.filter(x => x.ch === s.ch);
  playing = true; music();
  $("prog").textContent = s.t === "end" || s.t === "finale" ? "마지막 이야기" : `${c.day} ${list.indexOf(s)+1} / ${list.length}`;
  king(s.ch, anim); VIEW[s.t](p, s, c); save();
  const nx = FLOW[at(S.at)+1]; if (nx?.t === "event") new Image().src = `img/b${EV[nx.id].bg}.jpg`;
}
function top(){ scrollTo(0,0); $("panel").focus({ preventScroll:true }); }
function go(){ draw(); top(); }
function next(){
  let i = at(S.at)+1; while ((FLOW[i].t === "event" && FLOW[i].id in S.done) || (FLOW[i].t === "plan" && FLOW[i+1].id in S.done)) i++; // 예전 버전에서 이미 고른 이야기는 건너뛴다
  if (FLOW[i].t === "plan") { S.met = false; S.talk = null; S.trip = S.rep = null; S.plan = []; S.gold += 15; if (life.knows("tune")) S.tire = Math.max(0, S.tire-8); } // 철마다 용돈
  if (FLOW[i].t === "cut") { S.uses = {}; S.fest = null; }
  S.at = FLOW[i].k; S.phase = "story"; S.hinted = false; S.pick = null;
  Sound.play(FLOW[i].t === "end" ? "end" : "tap"); go();
}

function cut(p, s, c){ scene(c.cut[0].bg); preload(c.cut); cleanup = playCut($("scene"), p, { day:c.day, title:c.title }, c.cut, next); }
function finale(p){ scene(0); preload(FINALE); cleanup = playCut($("scene"), p, null, FINALE, next); }
function preload(shots){ shots.forEach(s => { new Image().src = `img/b${s.bg}.jpg`; s.who?.forEach(w => new Image().src = `img/p-${w.p}.webp`); }); }

function event(p, s){
  const ev = EV[s.id]; scene(ev.bg, ev.kind);
  if (S.phase === "result") return result(p, ev);
  p.append(el("h2","",ev.title), ...ev.text.map(t => el("p","",t)));
  if (S.hinted || life.knows("judge")) p.append(el("p","hint",ev.hint));
  else {
    const b = button("listen", S.hints ? `귀 기울이기 (${S.hints}번 남음)` : "귀 기울이기를 다 썼습니다", () => { S.hints--; S.hinted = true; Sound.play("tap"); draw(); });
    b.disabled = !S.hints; const row = el("div","btns left"); row.append(b); p.append(row);
  }
  const box = el("div","choices"), low = ev.choices.reduce((a,c,n) => c[1] < ev.choices[a][1] ? n : a, 0);
  order(ev).forEach(n => { const b = button("choice", ev.choices[n][0], () => choose(ev,n)); if (S.cut === ev.id && n === low) { b.disabled = true; b.append(el("small","","좋은 답이 아닙니다")); } box.append(b); });
  if (life.knows("see") && S.cut !== ev.id) { const left = 2-(S.uses.see||0), b = button("listen",`꿰뚫어 보기 (${left}번 남음)`,() => { S.uses.see = (S.uses.see||0)+1; S.cut = ev.id; Sound.play("up"); draw(); }); b.disabled = !left; p.append(b); }
  p.append(box);
}
function choose(ev, n){
  S.snap = { W:S.W, st:{...S.st}, vain:S.vain, hinted:S.hinted };
  const c = ev.choices[n], before = S.W, lv = level();
  S.W = Math.max(0, S.W + c[1] + (n === 0 && life.knows("fair") ? 2 : 0)); S.delta = S.W - before; S.grew = {};
  for (const k in c[2]) S.grew[k] = life.gain(k, c[2][k]);
  if (c[4] === "vain") S.vain = true;
  S.pick = n; S.done[ev.id] = n; S.phase = "result"; S.turned = Math.sign((level()>>1) - (lv>>1));
  const a = c[1] > 2 ? "up" : c[1] < 0 ? "down" : "";
  Sound.play(a || "tap"); draw(a); top();
}
function result(p, ev){
  const c = ev.choices[S.pick], d = S.delta;
  p.append(el("h2","",ev.title), el("p","ref",`솔로몬의 선택: ${c[0]}`), el("p","",c[3]));
  p.append(el("p","delta "+(d>0?"good":d<0?"bad":""), d>0 ? `지혜가 ${d} 올랐습니다` : d<0 ? `지혜가 ${-d} 내려갔습니다` : "지혜는 그대로입니다"));
  if (S.turned) p.append(el("p","hint", S.turned>0 ? "솔로몬의 얼굴이 전보다 또렷해졌습니다." : "솔로몬의 얼굴이 다시 흐려졌습니다."));
  const grew = Object.entries(S.grew||{}).filter(x => x[1]).map(([k,n]) => `${STATS[k][0]} +${n}`).join(", "); if (grew) p.append(el("p","ref",grew));
  if (ev.lesson) p.append(el("p","lesson",ev.lesson), el("p","ref",ev.ref));
  const row = el("div","btns left"); row.append(button("main", "다음으로", next));
  if (life.knows("again") && !S.uses.again && S.snap && S.pick) row.append(button("plain","돌이키는 마음으로 다시 고르기",() => { const s = S.snap; S.W = s.W; S.st = s.st; S.vain = s.vain; S.hinted = s.hinted; S.snap = null; S.uses.again = 1; delete S.done[ev.id]; S.pick = null; S.phase = "story"; Sound.play("tap"); go(); }));
  p.append(row);
}

/* 미니게임: 이야기 안에서도, 놀이마당에서도 같은 화면을 쓴다 */
const best = () => store.get(MINIKEY) || {};
function mini(p, s){
  const b = best(); if (!(s.game in b)) { b[s.game] = 1; store.set(MINIKEY, b); onDirty?.(); } // 만난 놀이는 놀이마당에 열린다
  intro(p, s.game, s.lv, n => {
    const had = S.stars[s.k] || 0; if (n > had) { S.stars[s.k] = n; S.W += n-had; save(); king(s.ch, "up"); }
  }, next, "이야기로 돌아가기", "이번 놀이는 건너뛰기");
}
function intro(p, game, lv, score, leave, leaveText, skipText){
  const G = MINI[game]; scene(G.bg, "미니게임");
  p.append(el("h2","",G.name), el("p","ref",`${G.tip}, ${["쉬움","보통","어려움"][lv-1]}`), el("p","",G.rule));
  const row = el("div","btns left"); row.append(button("main","시작",() => play()), button("plain",skipText,leave)); p.append(row);
  function play(){
    const p = screen(), id = run; $("game").classList.add("playing"); quiet = game === "harp"; music(); Sound.play("tap");
    const box = el("div","play"); p.append(el("h2","",G.name), box);
    const stop = G.start(box, lv, (n,line) => { if (id !== run) return; over(n,line); });
    cleanup = stop || (() => {});
    const out = el("div","btns left"); out.append(button("plain","그만두기",() => { const q = screen(); music(); intro(q, game, lv, score, leave, leaveText, skipText); top(); })); p.append(out);
    top(); box.querySelector(".site")?.focus({ preventScroll:true });
  }
  function over(n, line){
    const p = screen(); music(); scene(G.bg, "미니게임");
    const b = best(), k = game+lv; if (n > (b[k]||0)) { b[k] = n; store.set(MINIKEY, b); onDirty?.(); }
    score(n); Sound.play(n>1 ? "up" : "tap");
    p.append(el("h2","", ["괜찮습니다","해냈습니다","잘했습니다","훌륭합니다"][n]), starRow(n), el("p","",line));
    if (n < 3) p.append(el("p","ref","다시 해서 별을 더 모으면 가장 좋은 기록만 남습니다."));
    const row = el("div","btns left"); row.append(button("main",leaveText,leave), button("plain","한 번 더",play)); p.append(row); top();
  }
}
function yard(){
  const p = screen(), b = best(); playing = true; music(); $("game").classList.add("playing"); document.querySelector(".king").hidden = true; $("prog").textContent = "";
  p.append(el("h2","","놀이마당"), el("p","","이야기에서 만난 놀이를 마음껏 다시 할 수 있습니다. 여기서 모은 별은 이야기에 영향을 주지 않습니다."));
  const ul = el("ul","yardlist");
  for (const g in MINI) {
    const li = el("li"); li.append(el("strong","", g in b ? MINI[g].name : "아직 만나지 못한 놀이"));
    if (g in b) { const row = el("div","lvs"); [1,2,3].forEach(lv => { const x = button("",["쉬움","보통","어려움"][lv-1],() => { const q = screen(); intro(q,g,lv,() => {},yard,"놀이마당으로","돌아가기"); top(); }); x.append(starRow(b[g+lv]||0,true)); row.append(x); }); li.append(row); }
    ul.append(li);
  }
  p.append(ul, button("main","첫 화면으로",home)); top();
}

function ending(){
  const w = pct(), v = k => S.st[k] - ("jmr".includes(k) ? 15 : 0), best = Object.keys(STATS).reduce((a,b) => v(b) > v(a) ? b : a), h = id => (S.heart[id]||0) >= 6;
  const rest = (S.cnt.walk||0) + (S.cnt.feast||0), all = Object.values(ACTS).length && Object.keys(ACTS).reduce((a,k) => a + (S.cnt[k]||0), 0);
  if (w < 28) return "fool";
  if (S.vain && w >= 50) return "vain";
  if (w >= 86) return Math.min(...Object.values(S.st)) >= 60 ? "jedid" : "wise";
  if (all > 60 && rest > all*.45) return "idle";
  if (S.trips >= 14) return "road";
  if (w >= 52) return best === "s" && h("sheba") ? "queen" : best === "c" && h("hiram") ? "sea" : best === "m" && (S.cnt.sheep||0) >= 15 ? "shepherd" : best;
  return S.gold >= 900 ? "rich" : "plain";
}
function end(p){
  const k = ending(), e = ENDINGS[k], got = new Set(store.get(ENDKEY) || []), total = Object.values(S.stars).reduce((a,b) => a+b, 0), max = 3*FLOW.filter(s => s.t==="mini").length;
  got.add(k); store.set(ENDKEY, [...got]); onDirty?.(); scene(11);
  p.append(el("h2","",e.t), el("p","",e.p), el("p","delta",`마지막 지혜 ${wisdom()}, ${LOOKS[level()>>1]}`), el("p","",`${Object.keys(STATS).map(k => `${STATS[k][0]} ${S.st[k]}`).join(", ")}. 은 ${S.gold}, 배운 기술 ${S.skills.length}가지, 보물 ${S.trove.length}개, 미니게임 별 ${total} / ${max}.`));
  const ends = el("ul","ends");
  Object.entries(ENDINGS).forEach(([n,x]) => ends.append(el("li", got.has(n) ? "got" : "", got.has(n) ? x.t : "아직 못 본 엔딩")));
  p.append(ends, button("main","다시 키우기",() => { S = fresh(); Sound.play("tap"); go(); }));
  const book = el("ul","book");
  CHAPTERS.forEach(c => c.steps.forEach(id => { const ev = EV[id]; if (!ev?.lesson || !(id in S.done)) return; const li = el("li"); li.append(el("b","",`${ev.title}: ${ev.choices[S.done[id]][0]}`), ev.lesson); book.append(li); }));
  p.append(el("h2","","솔로몬의 지혜서"), book,
    el("p","ref","성경 이야기는 열왕기상을 바탕으로 풀어 썼습니다. ‘잠언 맞추기’의 본문은 개역한글판입니다. 민담과 상상 이야기는 화면에 따로 표시했습니다."));
}

function home(){
  if (S) screen(); playing = false; music(); stopFx(); stopFx = () => {}; bgNow = -1; document.querySelector(".king").hidden = false;
  $("game").hidden = true; $("title").hidden = false; $("warn").textContent = "";
  const old = S || stored(), on = old && old.at !== "end";
  $("cont").hidden = !on; if (on) { const c = CHAPTERS[FLOW[at(old.at)].ch]; $("cont").textContent = `이어서 하기: ${c.day}`; $("cont").onclick = () => { S = old; Sound.play("tap"); go(); }; }
  $("go").className = on ? "pale" : "main"; $("go").textContent = "처음부터 시작"; let sure = !on;
  $("go").onclick = () => { if (!sure) { sure = true; $("go").textContent = "지우고 새로 시작"; $("warn").textContent = `지금까지의 이야기가 지워집니다. 그래도 새로 시작할까요?`; return; } S = fresh(); Sound.play("tap"); go(); };
  $("yard").hidden = !Object.keys(best()).length; scrollTo(0,0);
}
const valid = s => s && at(s.at) >= 0 && s.done && s.stars && (!s.st || Object.keys(STATS).every(k => s.st[k] >= 0)) && (s.phase !== "result" || (FLOW[at(s.at)].t === "event" && s.pick != null));
// 첫 버전의 진행을 옮긴다: 이미 고른 이야기와 마음은 그대로 두고, 새로 생긴 이야기부터 시작한다
function migrate(){
  const o = store.get(OLDKEY); if (!o || !Array.isArray(o.log) || !o.log.length || o.phase === "end") return null;
  const s = fresh(); o.log.forEach((n,i) => { const e = EV[V1_ORDER[i]]; if (e?.choices[n]) { s.done[e.id] = n; s.W = Math.max(0, s.W + e.choices[n][1]); } });
  for (const k of ["j","m","r"]) s.st[k] += o[k] || 0; s.hints += o.hints || 0; s.vain = !!o.vain; return s;
}
// 육성이 없던 때의 저장에는 지나온 날만큼 자란 능력치를 채워 준다
function upgrade(s){ if (s.st) return s; const g = grow(FLOW[at(s.at)].ch); for (const k of ["j","m","r"]) g.st[k] = Math.min(100, g.st[k] + (s[k]||0)); return Object.assign(s, g, s.phase === "result" ? {} : { phase:"story" }); }
const stored = () => { const s = store.get(KEY); return valid(s) ? upgrade(s) : migrate(); };

window.SolomonAccount = {
  isIdle: () => !$("title").hidden,
  valid: s => valid(s),
  upgrade: s => upgrade(s),
  rankOf: s => s && valid(s) ? at(s.at) : -1,
  read: () => ({ run: S || stored(), endings: store.get(ENDKEY) || [], mini: best() }),
  apply({ run, endings, mini }, { idle } = {}) {
    store.set(ENDKEY, endings);
    store.set(MINIKEY, mini);
    if (idle) {
      if (run) store.set(KEY, run); else try { localStorage.removeItem(KEY); } catch {}
      S = null;
      home();
    }
  },
  reset() {
    for (const k of [KEY, OLDKEY, ENDKEY, MINIKEY]) try { localStorage.removeItem(k); } catch {}
    S = null;
    if (!$("title").hidden) home();
  },
  onDirty(fn) { onDirty = fn; },
};

drawGauge($("tg")); drawGauge($("gg"));
requestAnimationFrame(() => requestAnimationFrame(() => fill($("tg"), 100)));
function showSound(){ $("snd").textContent = Sound.on ? "소리 켜짐" : "소리 꺼짐"; $("snd").setAttribute("aria-pressed", Sound.on); }
$("snd").onclick = () => { Sound.on = !Sound.on; store.set(SNDKEY, Sound.on); showSound(); music(); Sound.play("tap"); };
showSound();
$("yard").onclick = () => { Sound.play("tap"); yard(); }; $("home").onclick = home;
function start(data){ if (valid(data?.S)) { S = upgrade(data.S); go(); } else home(); }
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}

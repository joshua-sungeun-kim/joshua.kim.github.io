// 미니게임 일곱 가지. 저마다 start(box, lv, finish) 하나로 움직이고, 끝나면 finish(별 0~3, 한마디)를 부른다
const MINI = {};

/* 1. 수금 따라 켜기 */
MINI.harp = {
  name:"아버지의 수금", bg:13, tip:"소리를 기억하는 놀이",
  rule:"수금이 들려주는 가락을 잘 듣고, 같은 순서로 줄을 튕기세요. 가락은 점점 길어집니다.",
  start(box, lv, finish){
    const NOTE = [294,349,392,440,523], COL = ["#b5202f","#e07a1f","#c99a00","#2c8a4b","#1e44a8"], NAME = ["첫째","둘째","셋째","넷째","다섯째"];
    const goals = [[3,4,5],[4,5,6],[5,6,7]][lv-1]; let r = 0, miss = 0, seq = [], at = 0, busy = true, dead = false;
    const msg = el("p","status"), harp = el("div","harp");
    const strings = NOTE.map((f,i) => { const b = button("string","",() => pluck(i)); b.style.setProperty("--c",COL[i]); b.setAttribute("aria-label",NAME[i]+" 줄"); harp.append(b); return b; });
    box.append(msg, harp);
    const ring = i => { Sound.tone(NOTE[i],0,.9,"triangle",.2); Sound.tone(NOTE[i]*2,0,.5,"sine",.06); strings[i].classList.remove("on"); void strings[i].offsetWidth; strings[i].classList.add("on"); };
    const wait = ms => new Promise(r => setTimeout(r, ms));
    async function demo(){
      busy = true; harp.classList.add("busy"); msg.textContent = `${r+1}번째 가락입니다. 잘 들어 보세요.`; await wait(900);
      for (const i of seq) { if (dead || !box.isConnected) return; ring(i); await wait(lv>2 ? 480 : 620); }
      busy = false; harp.classList.remove("busy"); at = 0; msg.textContent = "이제 따라 켜 보세요."; }
    function round(){ seq = Array.from({length:goals[r]}, () => Math.random()*5|0); demo(); }
    function pluck(i){
      if (busy) return; ring(i);
      if (i !== seq[at]) { miss++; busy = true; Sound.play("bad"); if (miss > 2) { dead = true; return finish(r ? 1 : 0, "손끝이 꼬였습니다. 아버지가 웃으며 다시 들려줍니다."); } msg.textContent = "앗, 다른 줄입니다. 한 번 더 들어 보세요."; setTimeout(demo, 1000); return; }
      if (++at < seq.length) return;
      busy = true; if (++r === goals.length) { dead = true; setTimeout(() => finish(3-miss, "다윗이 눈을 감고 끝까지 들었습니다."), 700); } else { msg.textContent = "좋아요!"; setTimeout(round, 900); }
    }
    round(); return () => { dead = true; };
  }
};

/* 2. 성문 재판: 거짓말한 사람 수를 단서로 범인을 찾는다 */
MINI.court = {
  name:"성문 재판", bg:1, tip:"거짓말을 가려내는 놀이",
  rule:"범인은 한 사람입니다. 거짓말한 사람이 몇 명인지도 알려 드립니다. 누가 범인이라고 해야 말이 모두 맞아떨어지는지 따져 보세요.",
  NAMES:["르우벤","시므온","레위","유다","아셀","요셉","베냐민","갓"],
  CRIME:["무화과 바구니가 사라졌습니다.","왕의 반지가 없어졌습니다.","우물 두레박 줄이 끊겼습니다.","새끼 염소가 사라졌습니다.","포도주 항아리가 비었습니다.","성문 열쇠가 없어졌습니다."],
  truth(s, me, c, all){ const t = s.t; return t==="self" ? me!==c : t==="is" ? s.a===c : t==="not" ? s.a!==c : t==="or" ? s.a===c||s.b===c : !this.truth(all[s.a], s.a, c, all); },
  make(lv){
    const n = lv===1 ? 3 : 4, lies = lv===3 ? (Math.random()<.5 ? 2 : 3) : 1, types = lv===1 ? ["self","is","not"] : ["self","is","not","or","liar"];
    for (;;) {
      const S = Array.from({length:n}, (_,i) => { const o = shuffle([...Array(n).keys()].filter(k => k!==i)); return { t:types[Math.random()*types.length|0], a:o[0], b:o[1] }; });
      if (S.some(s => s.t==="liar" && S[s.a].t==="liar") || S.filter(s => s.t==="self").length > 1 || new Set(S.map(s => s.t)).size < 2) continue;
      const fit = S.map((_,c) => S.filter((s,i) => !this.truth(s,i,c,S)).length).reduce((a,k,c) => k===lies ? [...a,c] : a, []);
      if (fit.length === 1) return { S, lies, c:fit[0], who:shuffle([...this.NAMES]).slice(0,n) };
    }
  },
  start(box, lv, finish){
    let k = 0, miss = 0; const crimes = shuffle([...this.CRIME]);
    const line = (s,w) => s.t==="self" ? "저는 안 그랬습니다." : s.t==="is" ? `${josa(w[s.a],"이","가")} 그랬습니다.` : s.t==="not" ? `${josa(w[s.a],"은","는")} 안 그랬습니다.` : s.t==="or" ? `${josa(w[s.a],"이나","나")} ${w[s.b]}, 둘 중 하나입니다.` : `${w[s.a]}의 말은 거짓말입니다.`;
    const round = () => {
      const Q = this.make(lv); box.replaceChildren();
      box.append(el("p","status",`사건 ${k+1} / 3. ${crimes[k]}`), el("p","hint",`이 가운데 거짓말한 사람은 ${["","한","두","세"][Q.lies]} 명입니다.`));
      const ul = el("div","choices"), msg = el("p","status"); msg.setAttribute("role","status");
      Q.S.forEach((s,i) => { const b = button("choice","",() => {
          if (i !== Q.c) { miss++; b.disabled = true; Sound.play("bad"); const cnt = Q.S.filter((t,j) => !this.truth(t,j,i,Q.S)).length;
            msg.textContent = `${josa(Q.who[i],"이","가")} 범인이라면 거짓말한 사람이 ${cnt}명이 됩니다. 맞지 않네요.`; return; }
          Sound.play("up"); [...ul.children].forEach((c,j) => { c.disabled = true; c.append(el("small", "", j===Q.c ? "범인입니다" : "")); c.append(el("small","",this.truth(Q.S[j],j,Q.c,Q.S) ? "참말을 했습니다" : "거짓말을 했습니다")); }); b.setAttribute("aria-pressed","true");
          msg.replaceChildren(button("main", ++k<3 ? "다음 사건" : "재판 마치기", () => k<3 ? round() : finish(Math.max(1,3-miss), miss ? "진실이 드러났습니다." : "장로들이 서로 눈짓하며 고개를 끄덕입니다.")));
        });
        b.append(el("b","",Q.who[i]), el("span","",`“${line(s,Q.who)}”`)); ul.append(b); });
      box.append(ul, msg);
    }; round();
  }
};

/* 3. 가짜 금화: 저울이 언제나 가장 까다로운 쪽으로 답하므로 운으로는 맞힐 수 없다 */
MINI.scales = {
  name:"가짜 금화 찾기", bg:20, tip:"저울로 따져 보는 놀이",
  rule:"금화 가운데 하나는 가벼운 가짜입니다. 금화를 누르면 왼쪽 접시, 오른쪽 접시, 바닥 순으로 옮겨집니다. 정해진 횟수만 달아서 가짜를 찾으세요.",
  start(box, lv, finish){
    const [n,max] = [[6,2],[9,2],[12,3]][lv-1]; let left = max, cand = new Set(Array(n).keys()), place = Array(n).fill(0), picking = false;
    const status = el("p","status"), bal = el("div","balance"), beam = el("div","beam"), L = el("div","pan"), R = el("div","pan"), coins = el("div","coins"), log = el("ul","log"), row = el("div","btns left");
    beam.append(L,R); bal.append(beam); const C = [];
    for (let i=0;i<n;i++) { const c = button("coin",i+1,() => { if (picking) return pick(i); place[i] = (place[i]+1)%3; Sound.play("tap"); bal.dataset.t = ""; put(); c.focus(); }); C.push(c); }
    const weigh = button("main","저울에 달기",() => {
      const l = place.flatMap((p,i) => p===1?[i]:[]), r = place.flatMap((p,i) => p===2?[i]:[]);
      if (!l.length || l.length !== r.length) { status.textContent = "양쪽에 같은 수의 금화를 올려 주세요."; return; }
      const has = a => new Set(a.filter(i => cand.has(i))), A = has(l), B = has(r), O = new Set([...cand].filter(i => !place[i]));
      const big = Math.max(A.size,B.size,O.size), t = O.size===big ? "=" : A.size===big ? "l" : "r"; cand = t==="=" ? O : t==="l" ? A : B;
      bal.dataset.t = t; left--; Sound.play("thud"); const nm = a => a.map(i => i+1).join(", ");
      log.append(el("li","",`${nm(l)} 대 ${nm(r)}: ${t==="=" ? "무게가 같습니다" : t==="l" ? "왼쪽이 가볍습니다" : "오른쪽이 가볍습니다"}`)); tell();
      if (!left) toPick();
    });
    const clear = button("plain","모두 내리기",() => { place.fill(0); bal.dataset.t = ""; put(); }), ans = button("plain","가짜를 고르기",toPick);
    function toPick(){ picking = true; place.fill(0); put(); row.hidden = true; coins.classList.add("pick"); status.textContent = "어느 금화가 가짜일까요? 하나를 고르세요."; }
    function pick(i){ const ok = cand.size===1 && cand.has(i), real = ok ? i : [...cand].find(k => k!==i); C[real].classList.add("fake"); picking = false; C.forEach(c => c.disabled = true); Sound.play(ok?"up":"bad");
      setTimeout(() => finish(ok ? 3 : 1, ok ? "가짜 금화가 탁자 위에서 가볍게 튀었습니다." : `가짜는 ${real+1}번이었습니다. ${cand.size>1 ? "아직 둘 이상이 남아 있어서 찍을 수밖에 없었네요." : "기록을 다시 보면 알 수 있습니다."}`), 1100); }
    function put(){ C.forEach((c,i) => [coins,L,R][place[i]].append(c)); }
    function tell(){ status.textContent = `금화 ${n}개, 저울은 ${left}번 더 쓸 수 있습니다.`; }
    row.append(weigh, ans, clear); box.append(status, bal, coins, row, log); put(); tell();
  }
};

/* 4. 물 나누기 */
MINI.jugs = {
  name:"우물물 나누기", bg:6, tip:"항아리 두세 개로 푸는 셈",
  rule:"눈금 없는 항아리로 정해진 만큼을 재야 합니다. 먼저 물을 덜어 낼 곳을 누르고, 그다음 부을 곳을 누르세요.",
  SETS:[[{cap:[5,3],goal:4},{cap:[7,4],goal:6}],[{cap:[8,5,3],goal:4,full:1},{cap:[9,4],goal:6}],[{cap:[12,7,5],goal:6,full:1},{cap:[11,6],goal:8}]],
  best(Q){ const s0 = Q.cap.map((c,i) => Q.full && !i ? c : 0), seen = new Set([s0.join()]); let fr = [s0], d = 0;
    while (fr.length) { const nx = []; for (const s of fr) { if (s.includes(Q.goal)) return d; for (let a=-1;a<s.length;a++) for (let b=-1;b<s.length;b++) { const t = this.pour(Q,s,a,b); if (t && !seen.has(t.join())) { seen.add(t.join()); nx.push(t); } } } fr = nx; d++; } return 99; },
  pour(Q,s,a,b){ if (a===b || (Q.full && (a<0||b<0))) return null; const t = [...s]; if (a<0) t[b] = Q.cap[b]; else if (b<0) t[a] = 0; else { const k = Math.min(s[a], Q.cap[b]-s[b]); t[a]-=k; t[b]+=k; } return t.join()===s.join() ? null : t; },
  start(box, lv, finish){
    let k = 0, lost = 0;
    const round = () => {
      const Q = this.SETS[lv-1][k], best = this.best(Q); let s = Q.cap.map((c,i) => Q.full && !i ? c : 0), from = null, moves = 0;
      box.replaceChildren(); const status = el("p","status"), row = el("div","jugs"), foot = el("div","btns left"), T = [];
      const spot = (i,name) => { const b = button("jug","",() => tap(i)); b.append(el("span","vessel"), el("b","",name)); if (i<0) b.classList.add("well"); else b.firstChild.style.height = 46+Q.cap[i]*8+"px"; T.push([i,b,name]); row.append(b); };
      Q.cap.forEach((c,i) => spot(i, c+"되들이")); if (!Q.full) spot(-1,"우물");
      const tap = i => { if (from===null) { if (i>=0 && !s[i]) { status.textContent = "비어 있는 항아리입니다. 우물이나 물이 든 항아리부터 고르세요."; return; } from = i; Sound.play("tap"); draw(); return; }
        const t = this.pour(Q,s,from,i); from = null; if (t) { s = t; moves++; Sound.tone(520,0,.18,"sine",.12); Sound.tone(390,.1,.25,"sine",.1); } draw();
        if (s.includes(Q.goal)) { T.forEach(x => x[1].disabled = true); foot.replaceChildren(); Sound.play("up"); lost += moves<=best ? 0 : moves<=best+4 ? 1 : 2; status.textContent = `${moves}번 만에 ${Q.goal}되를 쟀습니다. 가장 빠른 길은 ${best}번입니다.`; foot.append(button("main", ++k<2 ? "다음 물" : "마치기", () => k<2 ? round() : finish(Math.max(1,3-Math.ceil(lost/2)), "두 마을 사람들이 나란히 물을 떠 갑니다."))); } };
      const draw = () => { T.forEach(([i,b,name]) => { const v = i<0 ? 1 : s[i]/Q.cap[i]; b.firstChild.style.setProperty("--w", v*100+"%"); b.firstChild.textContent = i<0 ? "" : s[i]; b.setAttribute("aria-pressed", from===i); b.setAttribute("aria-label", i<0 ? "우물" : `${name}, 지금 ${s[i]}되`); });
        status.textContent = from===null ? `한 항아리에 정확히 ${Q.goal}되를 담으세요. (문제 ${k+1} / 2, 옮긴 횟수 ${moves})` : from<0 ? "우물물을 어느 항아리에 채울까요?" : Q.full ? "어디에 부을까요?" : "어디에 부을까요? 우물을 누르면 비웁니다."; };
      foot.append(button("plain","처음부터",() => { s = Q.cap.map((c,i) => Q.full && !i ? c : 0); from = null; moves = 0; draw(); })); box.append(status,row,foot); draw();
    }; round();
  }
};

/* 5. 백향목 길 트기. [가장 적은 횟수, [[행, 열, 길이, 세로면 1], …]] 첫 번째가 내보낼 통나무 */
MINI.cedar = {
  name:"백향목 길 트기", bg:25, tip:"통나무를 밀어 길을 내는 놀이",
  rule:"통나무는 놓인 방향으로만 움직입니다. 길을 막은 통나무를 밀어내고, 금빛 통나무를 오른쪽 바다로 내보내세요.",
  LEVELS:[
  [[8,[[2,0,2,0],[2,3,3,1],[3,4,2,1],[1,5,2,1],[0,3,3,0],[3,0,2,1],[5,1,2,0],[2,2,3,1],[4,5,2,1],[0,0,2,1],[0,2,2,1]]],
   [6,[[2,1,2,0],[4,0,2,1],[2,5,2,1],[3,4,2,1],[0,3,3,1],[5,1,3,0],[0,1,2,1],[3,2,2,0]]],
   [6,[[2,1,2,0],[4,2,2,1],[1,5,3,1],[0,0,3,1],[0,4,2,0],[5,4,2,0],[5,0,2,0],[3,2,2,0],[2,4,3,1],[1,1,2,0]]],
   [8,[[2,1,2,0],[0,4,3,1],[4,1,2,0],[0,0,2,1],[3,1,2,0],[1,1,3,0],[1,5,3,1],[5,4,2,0],[2,3,2,1],[4,0,2,1],[4,3,2,1]]],
   [7,[[2,0,2,0],[5,3,3,0],[2,4,2,1],[0,1,2,0],[0,3,2,0],[2,3,3,1],[4,1,2,0],[4,4,2,0],[1,5,2,1]]]],
  [[13,[[2,0,2,0],[3,2,3,1],[0,1,2,0],[1,2,2,1],[2,4,3,1],[0,4,2,1],[2,5,2,1],[4,1,2,1],[0,0,2,1]]],
   [11,[[2,0,2,0],[4,2,3,0],[1,2,2,1],[1,4,2,0],[3,1,2,1],[3,2,3,0],[0,0,3,0],[4,5,2,1],[0,3,3,0],[5,1,2,0]]],
   [10,[[2,1,2,0],[5,2,3,0],[0,1,2,0],[3,1,3,1],[1,4,3,1],[1,3,2,1],[4,4,2,0],[4,2,2,0],[3,2,2,0],[2,5,2,1],[0,3,2,0],[2,0,2,1]]],
   [10,[[2,0,2,0],[5,3,3,0],[0,3,2,1],[3,0,3,1],[1,4,2,1],[0,0,3,0],[3,3,2,0],[3,5,2,1],[4,2,3,0],[5,1,2,0],[2,2,2,1],[1,5,2,1]]],
   [10,[[2,0,2,0],[5,2,3,0],[4,1,2,1],[0,2,2,0],[3,1,2,0],[2,5,2,1],[0,0,2,0],[3,4,2,1],[2,3,3,1]]]],
  [[15,[[2,0,2,0],[2,5,2,1],[0,5,2,1],[3,1,2,1],[5,2,2,0],[0,3,2,0],[1,3,3,1],[2,4,2,1],[4,0,2,1],[0,2,2,1],[4,4,2,0],[2,2,2,1]]],
   [19,[[2,1,2,0],[1,0,3,1],[1,4,3,1],[0,1,2,1],[0,3,2,0],[4,2,2,1],[2,5,2,1],[5,0,2,0],[3,2,2,0],[3,1,2,1],[5,3,2,0]]],
   [15,[[2,0,2,0],[0,4,3,1],[0,0,3,0],[2,2,2,1],[3,1,2,1],[4,2,2,0],[0,3,3,1],[3,5,2,1]]],
   [15,[[2,0,2,0],[1,5,3,1],[3,1,3,0],[0,4,2,1],[0,1,3,0],[5,3,2,0],[3,4,2,1],[4,0,2,0],[1,3,2,1],[0,0,2,1],[5,1,2,0],[1,2,2,1]]],
   [19,[[2,0,2,0],[3,4,2,0],[5,1,3,0],[2,2,3,1],[3,1,2,1],[0,3,2,0],[1,0,2,0],[4,0,2,1],[0,5,2,1],[1,3,2,0],[2,3,2,1],[4,4,2,1]]]]
  ],
  start(box, lv, finish){
    const [best,init] = this.LEVELS[lv-1][Math.random()*this.LEVELS[lv-1].length|0]; let P, moves, done;
    const status = el("p","status"), wrap = el("div","yard"), bd = el("div","board"), foot = el("div","btns left"); wrap.append(bd, el("span","sea","바다")); box.append(status,wrap,foot);
    const range = i => { const q = P[i], v = q[3], at = v?q[0]:q[1], hit = (r,c) => P.some((o,j) => j!==i && (o[3] ? c===o[1]&&r>=o[0]&&r<o[0]+o[2] : r===o[0]&&c>=o[1]&&c<o[1]+o[2])); let a = at, b = at;
      while (a>0 && !hit(v?a-1:q[0], v?q[1]:a-1)) a--; while (b+q[2]<6 && !hit(v?b+q[2]:q[0], v?q[1]:b+q[2])) b++; return [a,b]; };
    const tell = () => status.textContent = `움직인 횟수 ${moves}번 (가장 빠른 길 ${best}번)`;
    const place = (b,q) => { b.style.left = q[1]*100/6+"%"; b.style.top = q[0]*100/6+"%"; };
    const settle = (i,b,to) => { const q = P[i], k = q[3]?0:1; if (q[k]!==to) { q[k] = to; moves++; Sound.tone(150,0,.14,"triangle",.2); tell(); } place(b,q);
      if (!i && q[1]===4 && !done) { done = true; b.classList.add("out"); Sound.play("up"); setTimeout(() => finish(moves<=best+3 ? 3 : moves<=best*2+2 ? 2 : 1, "통나무가 첨벙 소리를 내며 바다로 나아갑니다."), 900); } };
    function draw(){ bd.replaceChildren(); P = init.map(q => [...q]); moves = 0; done = false; tell();
      P.forEach((q,i) => { const b = el("button","log-piece"+(i?"":" gold")+(q[3]?" v":"")); b.type = "button"; b.style.width = (q[3]?1:q[2])*100/6+"%"; b.style.height = (q[3]?q[2]:1)*100/6+"%"; place(b,q); b.setAttribute("aria-label",(i?"통나무":"금빛 통나무")+(q[3]?", 위아래 화살표로 움직입니다":", 좌우 화살표로 움직입니다"));
        b.onpointerdown = e => { if (done) return; b.setPointerCapture(e.pointerId); const cell = bd.clientWidth/6, [a,z] = range(i), k = q[3]?0:1, s0 = q[k], p0 = q[3]?e.clientY:e.clientX; let now = s0; b.classList.add("drag");
          b.onpointermove = m => { now = Math.max(a,Math.min(z, s0+((q[3]?m.clientY:m.clientX)-p0)/cell)); b.style[q[3]?"top":"left"] = now*100/6+"%"; };
          b.onpointerup = b.onpointercancel = () => { b.onpointermove = b.onpointerup = b.onpointercancel = null; b.classList.remove("drag"); settle(i,b,Math.round(now)); }; };
        b.onkeydown = e => { const d = { ArrowUp:[1,-1], ArrowDown:[1,1], ArrowLeft:[0,-1], ArrowRight:[0,1] }[e.key]; if (!d || d[0]!==q[3] || done) return; e.preventDefault(); const [a,z] = range(i), to = q[q[3]?0:1]+d[1]; if (to>=a && to<=z) settle(i,b,to); };
        bd.append(b); }); }
    foot.append(button("plain","처음부터",() => !done && draw())); draw();
  }
};

/* 6. 돌 쌓기 */
MINI.stack = {
  name:"성전 돌 쌓기", bg:8, tip:"때를 맞추는 놀이",
  rule:"돌이 좌우로 움직입니다. 아래 돌과 꼭 맞을 때 누르세요. 벗어난 만큼 깎여 나갑니다. 스페이스 키로도 할 수 있습니다.",
  start(box, lv, finish){
    const goal = [8,10,12][lv-1]; let n = 0, w = 52, x = 24, cx = 0, t = Math.random()*6, raf, last = performance.now(), dead = false;
    const status = el("p","status"), site = button("site","",drop); site.setAttribute("aria-label","돌 내려놓기"); const H = 100/(goal+2);
    const stone = (l,wd,i,c) => { const s = el("i","stone "+(c||"")); s.style.cssText = `left:${l}%;width:${wd}%;bottom:${i*H}%;height:${H}%`; site.append(s); return s; };
    stone(x,w,0,"base"); let cur = stone(0,w,1,"move"); box.append(status, site, el("p","ref","화면이나 스페이스 키를 누르면 돌을 내려놓습니다."));
    const tell = () => status.textContent = `${n}단 / ${goal}단`; tell();
    (function tick(now){ if (dead) return; if (!site.isConnected) { dead = true; return; } raf = requestAnimationFrame(tick); const dt = Math.min(.05,(now-last)/1000); last = now; t += dt*(1.25+lv*.3+n*.09); cx = (Math.sin(t)+1)/2*(100-w); cur.style.left = cx+"%"; })(last);
    function drop(){ if (dead) return; let l = Math.max(x,cx), r = Math.min(x+w,cx+w); if (Math.abs(cx-x)<1.6) { l = x; r = x+w; Sound.tone(660,0,.3); }
      if (r-l < 1.5) { dead = true; cancelAnimationFrame(raf); cur.classList.add("fall"); Sound.play("bad"); return setTimeout(() => finish(n>=goal/2 ? 1 : 0, `${n}단까지 쌓았습니다. 돌은 다시 다듬으면 됩니다.`), 900); }
      Sound.play("thud"); cur.classList.remove("move"); if (r-l < w) { const cut = stone(cx<x ? cx : r, w-(r-l), n+1, "fall"); setTimeout(() => cut.remove(), 800); }
      cur.style.left = l+"%"; cur.style.width = r-l+"%"; x = l; w = r-l; n++; tell();
      if (n === goal) { dead = true; cancelAnimationFrame(raf); Sound.play("end"); return setTimeout(() => finish(w>=26 ? 3 : w>=12 ? 2 : 1, "망치 소리 하나 없이 벽이 올라갔습니다."), 900); }
      cur = stone(0,w,n+1,"move"); }
    return () => { dead = true; cancelAnimationFrame(raf); };
  }
};

/* 7. 잠언 맞추기 */
MINI.proverb = {
  name:"잠언 맞추기", bg:30, tip:"흩어진 말씀을 잇는 놀이",
  rule:"흩어진 말을 차례대로 눌러 말씀을 완성하세요. 놓은 말을 다시 누르면 돌아갑니다. 옛 말투라 천천히 읽어 보면 길이 보입니다.",
  start(box, lv, finish){
    const len = [[0,8],[9,9],[10,99]][lv-1], pool = shuffle(VERSES.filter(v => { const n = v[1].split(" ").length; return n>=len[0] && n<=len[1]; })).slice(0,3); let k = 0, miss = 0;
    const round = () => {
      const [ref,text] = pool[k], W = text.split(" "), max = lv===1 ? 6 : 8, parts = []; // 낱말이 많으면 둘씩 묶는다
      for (let i=0, over=Math.max(0,W.length-max); i<W.length;) { const two = over>0 && i+1<W.length; parts.push(two ? W[i]+" "+W[i+1] : W[i]); i += two ? 2 : 1; if (two) over--; }
      const put = [0]; let mix; do mix = shuffle(parts.map((_,i) => i).slice(1)); while (mix.every((v,i) => v===i+1));
      box.replaceChildren(); const status = el("p","status",`${k+1} / 3. ${ref}`), line = el("div","verse"), bank = el("div","bank"), foot = el("div"); box.append(status,line,bank,foot); let ok = false;
      const draw = () => { line.replaceChildren(...put.map((i,n) => { const b = button("word",parts[i],() => { if (!n || ok) return; put.splice(n,1); foot.replaceChildren(); draw(); }); if (!n || ok) b.disabled = true; return b; }));
        bank.replaceChildren(...mix.filter(i => !put.includes(i)).map(i => button("word",parts[i],() => { put.push(i); Sound.play("tap"); draw(); if (put.length===parts.length) check(); }))); };
      const check = () => { const good = put.every((i,n) => parts[i]===parts[n]);
        if (!good) { miss++; Sound.play("bad"); const upto = put.findIndex((i,n) => parts[i]!==parts[n]); put.length = upto; foot.replaceChildren(el("p","hint","앞에서부터 맞은 곳까지만 남겼습니다. 이어서 다시 놓아 보세요.")); return draw(); }
        ok = true; draw(); Sound.play("up"); foot.replaceChildren(button("main", ++k<pool.length ? "다음 말씀" : "두루마리 말기", () => k<pool.length ? round() : finish(Math.max(1,3-Math.ceil(miss/2)), "서기관이 마지막 점을 찍었습니다."))); };
      draw();
    }; round();
  }
};

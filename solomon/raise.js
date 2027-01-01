// 육성 화면: 방, 일정, 만남, 시장, 기술, 길 떠나기, 초막절 겨루기. G는 game.js가 넘겨주는 도구 모음
// 물건 그림은 img/items.webp 한 장(가로 7, 세로 4)에 모여 있다
const ICON = { fig:0, honey:1, oil:2, pen:3, scroll:4, scale:5, lyre:6, bowl:7, bow:8, cord:9, seal:10, "어머니의 반지":11, "물맷돌 하나":12, "낡은 지팡이":13, "둘이 쓴 수수께끼 책":14, "청동 방패 장식":15, "기름병":16, "백향목 배 모형":17, "유향 상자":18, "들꽃 화관":19, "강돌 열두 개":20, "바위 염소 뿔":21, "제단의 숯":22, "백향목 솔방울":23, "공작 깃털":24, silver:25, crown:26, chest:27 };
const icon = id => { const i = el("i","icon"), n = ICON[id]; i.style.backgroundPosition = `${n%7*100/6}% ${Math.floor(n/7)*100/3}%`; return i; };
function Raise(G){
  const { $, screen, scene, next, save, top } = G, S = () => G.S;
  const BODY = ["boy","young","mid","old"], rnd = a => a[Math.random()*a.length|0];
  const age = ch => AGE0[ch] + Math.floor(nth(ch)/4), nth = ch => Math.max(0, G.seasonOf());
  const has = id => id in S().own, knows = id => S().skills.includes(id);
  const figure = (ch, wear) => `img/p-${BODY[CHAPTERS[ch].age]}${wear && wear !== "robe0" ? wear.slice(4) : ""}.webp`;
  const price = g => Math.round(g.cost * (knows("deal") ? .8 : 1));
  const gainText = g => Object.entries(g).filter(x => x[1]).map(([k,n]) => `${STATS[k][0]} ${n>0?"+":""}${n}`).join(", ");

  function gain(k, n){ // 높아질수록 천천히 오른다
    const s = S(), up = Object.keys(s.own).some(id => GOODS[id]?.up === k); let d = n;
    if (n > 0) { const x = (n + (up?.6:0)) * (1 - s.st[k]/118); d = Math.floor(x) + (Math.random() < x % 1 ? 1 : 0); }
    d = Math.max(-s.st[k], Math.min(100 - s.st[k], d)); s.st[k] += d; return d;
  }
  function tire(n){ const s = S(); if (n > 0 && knows("tough")) n = Math.round(n*.75); const b = s.tire; s.tire = Math.max(0, Math.min(100, b+n)); return s.tire-b; }
  function learn(){ const s = S(), got = Object.keys(SKILLS).filter(id => !knows(id) && Object.entries(SKILLS[id].need).every(([k,n]) => s.st[k] >= n)); s.skills.push(...got); return got; }
  function learned(ids){ return ids.map(id => { const d = el("div","hint skill"); d.append(el("b","",`새 기술을 배웠습니다: ${SKILLS[id].n}`), el("span","",SKILLS[id].d)); return d; }); }

  function strip(ch){ // 지혜 게이지와 능력치
    const s = S(), box = $("strip"); box.hidden = false; box.replaceChildren();
    const w = el("div","wis"), f = el("i","mini-face"); f.style.backgroundImage = `url(${G.faceOf(ch)})`; f.style.borderColor = G.colorOf();
    const g = el("div","gauge"); G.drawGauge(g); G.fill(g, G.pct()); w.append(f, el("span","",`지혜 ${G.wisdom()}`), g); box.append(w);
    const row = el("div","stats");
    for (const k in STATS) { const d = el("div","stat"), b = el("i"); b.style.setProperty("--v", s.st[k]+"%"); b.style.setProperty("--c", STATS[k][1]); d.append(el("span","",`${STATS[k][0]} ${s.st[k]}`), b); row.append(d); }
    const t = el("div","stat tire"), b = el("i"); b.style.setProperty("--v", s.tire+"%"); b.style.setProperty("--c", s.tire > 70 ? "#ff5a4f" : "#ffae42"); t.append(el("span","",`피로 ${s.tire}`), b); box.append(row, t);
  }
  function stage(cls, bgUrl){ $("scene").querySelectorAll(".room").forEach(x => x.remove()); const r = el("div","room "+cls); if (bgUrl) { const b = el("div","cut-bg"); b.style.backgroundImage = `url(${bgUrl})`; r.append(b); } $("scene").append(r); return r; }
  const wide = on => { $("game").classList.toggle("home", on); document.querySelector(".king").hidden = on; };
  const coin = n => { const c = el("span","tag"); c.append(el("i","silver"), `은 ${n}`); return c; };
  function room(ch, talk, bg, who){ // 솔로몬이 서 있는 방
    wide(true); const s = S(), n = nth(ch); scene(-2, "");
    const r = stage(CHAPTERS[ch].age ? "" : "kid", bg || `img/r${CHAPTERS[ch].age}.jpg`), t = el("div","top"); t.append(el("span","tag",`${ageText(age(ch))}, ${SEASONS[n%4]}`), coin(s.gold)); r.append(t);
    const im = el("img","hero"+(s.tire > 70 ? " weary" : "")); im.alt = "솔로몬"; im.src = figure(ch, s.wear); r.append(im); if (who) { const o = el("img","hero other"); o.src = `img/${who}.webp`; o.alt = ""; r.append(o); }
    if (talk) r.append(el("p","bubble", talk)); strip(ch); return r;
  }

  /* 이번 철 일정 */
  let tab = 0;
  function plan(p, st){
    const s = S(), ch = st.ch;
    if (s.phase === "ran") return report(p, ch, false);
    if (s.phase === "trip") return trip(p, ch);
    const n = nth(ch), se = SEASONS[n%4]; s.talk ??= s.tire > 70 ? rnd(TALK.tired) : s.gold < 15 ? rnd(TALK.poor) : rnd(TALK[ch]);
    const r = room(ch, s.talk), cmd = el("div","cmds");
    cmd.append(button("cmd", s.met ? "만남은 다음 철에" : "만나러 가기", () => folks(ch)), button("cmd","시장과 옷장", () => market(ch)), button("cmd","기술과 보물", () => skills(ch)), button("cmd","길 떠나기", () => places(ch)));
    cmd.firstChild.disabled = s.met; r.append(cmd);
    const slots = el("div","slots"), tabs = el("div","tabs"), list = el("div","acts"), go = button("main wide","",() => run(ch));
    const draw = () => {
      slots.replaceChildren(...[0,1,2].map(i => { const id = s.plan[i], b = button("slot"+(id?" on":""), "", () => { if (!id) return; s.plan.splice(i,1); Sound.play("tap"); draw(); save(); }); if (id) { b.style.backgroundImage = `url(${actBg(id)})`; b.append(el("span","",ACTS[id].n)); b.setAttribute("aria-label",`${ACTS[id].n}, 누르면 뺍니다`); } else { b.append(el("span","","빈칸")); b.disabled = true; } return b; }));
      tabs.replaceChildren(...TABS.map((t,i) => { const b = button("tab",t,() => { tab = i; draw(); }); b.setAttribute("aria-pressed", tab===i); return b; }));
      list.replaceChildren(...Object.entries(ACTS).filter(([,a]) => a.tab === tab).map(([id,a]) => { const b = button("act","",() => { if (s.plan.length > 2) return; s.plan.push(id); Sound.play("tap"); draw(); save(); });
        b.append(el("b","",a.n), el("span","", Object.keys(a.g).length ? Object.keys(a.g).map(k => STATS[k][0]).join(", ")+" 오름" : "피로가 크게 줄어듦"));
        const pay = a.cost > 0 ? `은 ${a.cost} 냄` : a.cost < 0 ? `은 ${-a.cost} 벌기` : "은이 들지 않음"; b.append(el("span", a.cost>0?"pay":"earn", pay+(a.tire < 0 ? `, 피로 ${a.tire}` : ""))); b.disabled = s.plan.length > 2; return b; }));
      let g = s.gold, poor = false; s.plan.forEach(id => { g -= ACTS[id].cost; if (g < 0) poor = true; }); const left = 3 - s.plan.length;
      go.disabled = left > 0 || poor; go.textContent = poor ? "은이 모자랍니다. 순서를 바꾸거나 일을 넣어 보세요" : left ? `${["","한","두","세"][left]} 칸을 더 채워 주세요` : `이렇게 ${josa(se,"을","를")} 보내기`;
    };
    if (!s.seen0) p.append(el("p","hint","철마다 할 일을 세 가지 고릅니다. 능력치가 오르면 지혜도 함께 오르고, 피로가 쌓이면 실수가 잦아집니다. 일정이 끝나면 이야기가 하나씩 이어집니다."));
    p.append(el("h2","",`이번 ${josa(se,"은","는")} 어떻게 보낼까요?`), slots, tabs, list);
    if (s.last?.length === 3 && !s.plan.length) { const b = button("plain",`지난번처럼: ${s.last.map(x => ACTS[x].n).join(", ")}`,() => { s.plan = [...s.last]; Sound.play("tap"); b.remove(); draw(); save(); }); p.append(b); }
    p.append(go); draw();
  }
  const actBg = id => `img/a-${id}.jpg`;
  function run(ch){
    const s = S(), rep = []; s.seen0 = true;
    for (const id of s.plan) {
      const a = ACTS[id], rank = RANKS.findLastIndex(r => (s.cnt[id]||0) >= r[0]), bad = Math.max(.04, .16 + Math.max(0, s.tire-45)*.011 - rank*.04 - (a.tab===0 && s.wear==="robe2" ? .09 : 0));
      const ok = a.tab===2 ? Math.random() > .12 : Math.random() > bad, great = ok && Math.random() < .14 + (knows("eye") ? .12 : 0), g = {};
      for (const k in a.g) { const d = gain(k, ok ? a.g[k] + (great?2:0) + (rank>1?1:0) : a.g[k] > 1 ? 1 : 0); if (d) g[k] = d; }
      const pay = a.cost > 0 ? -a.cost : Math.round(-a.cost * (ok?1:.5) * (great?1.5:1) * (1+rank*.12) * (s.wear==="robe1"?1.3:1)); s.gold = Math.max(0, s.gold+pay);
      const t = tire(ok || a.tire > 0 ? a.tire : Math.round(a.tire/2)); s.cnt[id] = (s.cnt[id]||0)+1; const nr = RANKS.findLastIndex(r => s.cnt[id] >= r[0]);
      rep.push({ id, ok, great, g, pay, t, line:rnd(ok ? a.ok : a.no), rank:nr > rank ? RANKS[nr][1] : "" });
      if (s.tire >= 100) { const k = rnd(Object.keys(STATS)); s.st[k] = Math.max(0, s.st[k]-2); s.tire = 45; rep.push({ faint:true, line:`지쳐서 쓰러지고 말았습니다. 남은 날은 자리에 누워 보냈습니다. ${STATS[k][0]} -2` }); break; }
    }
    if (Math.random() < .42) { const [line,g,gold,t] = rnd(LUCK), got = {}; for (const k in g) got[k] = gain(k,g[k]); s.gold = Math.max(0, s.gold+gold); rep.push({ luck:true, line, g:got, pay:gold, t:tire(Math.min(t, 95-s.tire)) }); }
    s.last = [...s.plan]; s.plan = []; s.rep = rep; s.news = learn(); s.phase = "ran"; save();
    const p = screen(); report(p, ch, !still); top();
  }
  function entry(r){
    const d = el("li", r.ok===false || r.faint ? "bad" : ""), h = el("b","", r.faint ? "몸져누움" : r.luck ? "뜻밖의 일" : `${ACTS[r.id].n}${r.great ? ": 크게 잘됨" : r.ok ? "" : ": 실수"}`);
    d.append(h, el("span","",r.line)); const bits = [gainText(r.g||{}), r.pay ? `은 ${r.pay>0?"+":""}${r.pay}` : "", r.t ? `피로 ${r.t>0?"+":""}${r.t}` : ""].filter(Boolean).join(", "); if (bits) d.append(el("small","",bits));
    if (r.rank) d.append(el("small","good",`${ACTS[r.id].n}에 ${r.rank}해졌습니다.`.replace("달인해졌","달인이 되었"))); return d;
  }
  function report(p, ch, live){
    const s = S(), se = SEASONS[nth(ch)%4], h = el("h2","",`${josa(se,"을","를")} 보내는 중입니다`), ul = el("ul","report"), foot = el("div","btns left"); p.append(h, ul, foot);
    const done = () => { foot.replaceChildren(); h.textContent = `${josa(se,"이","가")} 지나갔습니다`; ul.replaceChildren(...s.rep.map(entry), ...learned(s.news||[])); room(ch, s.news?.length ? "새로운 것이 보이기 시작했어요." : s.tire > 70 ? "조금 쉬고 싶어요." : ""); foot.append(button("main","다음으로", next)); };
    if (!live) return done();
    wide(true); strip(ch); let i = -1, timer;
    const step = () => { if (++i >= s.rep.length) return done(); const r = s.rep[i], a = ACTS[r.id];
      const st = stage("play-act"+(CHAPTERS[ch].age ? "" : " kid"), r.id ? actBg(r.id) : `img/${r.faint ? "r"+CHAPTERS[ch].age : "a-help"}.jpg`), im = el("img","hero act-"+(r.faint ? "down" : r.ok===false ? "oops" : a?.move || "sway")); im.src = figure(ch, s.wear); im.alt = ""; if (!r.faint) st.append(im);
      st.append(el("span","tag cap", r.faint ? "쉬어야 합니다" : r.luck ? "뜻밖의 일" : a.n)); const fl = el("div","floats"); Object.entries(r.g||{}).forEach(([k,n],x) => { const f = el("span","",`${STATS[k][0]} ${n>0?"+":""}${n}`); f.style.animationDelay = .5+x*.25+"s"; fl.append(f); }); if (r.pay) { const f = el("span","",`은 ${r.pay>0?"+":""}${r.pay}`); f.style.animationDelay = "1s"; fl.append(f); } st.append(fl);
      Sound.play(r.faint ? "down" : r.ok===false ? "bad" : r.great ? "up" : "tap"); ul.append(entry(r)); timer = setTimeout(step, 2300); };
    foot.append(button("plain","빨리 보기",() => { clearTimeout(timer); done(); })); G.onLeave(() => clearTimeout(timer)); step();
  }
  const MEETAT = { mother:"img/a-walk.jpg", nathan:"img/a-law.jpg", ethan:"img/a-write.jpg", benaiah:"img/a-gate.jpg", zadok:"img/a-pray.jpg", hiram:"img/a-tongue.jpg", david:"img/a-harp.jpg", sheba:"img/r2.jpg" };
  const back = p => p.append(button("plain","방으로 돌아가기", () => { G.draw(); top(); }));

  /* 만남 */
  const art = (id, ch) => `img/${id === "ethan" && !CHAPTERS[ch].age ? "f-ethan0" : FOLKS[id].img}.webp`;
  function face(id, ch){ const i = el("i","portrait "+id); i.style.backgroundImage = `url(${art(id,ch)})`; return i; }
  const hearts = n => { const d = el("span","hearts6"); d.setAttribute("aria-label",`친한 정도 6 가운데 ${Math.floor(n)}`); d.innerHTML = [0,1,2,3,4,5].map(i => `<svg viewBox="0 0 24 24"><path d="M12 21C5 15 2 11.5 2 7.8 2 4.8 4.3 3 6.8 3 9 3 11 4.2 12 6c1-1.8 3-3 5.2-3C19.7 3 22 4.8 22 7.8 22 11.5 19 15 12 21z" fill="${i < Math.floor(n) ? "#d3324a" : "#dfe3ee"}"/></svg>`).join(""); return d; };
  function folks(ch){
    const p = screen(), s = S(); room(ch, "누구를 만날까요?"); Sound.play("tap");
    p.append(el("h2","","누구를 만나러 갈까요?"), el("p","","한 철에 한 사람을 만날 수 있습니다. 친해지면 마음에 담아 둔 말을 들려줍니다."));
    const ul = el("div","folks");
    for (const id in FOLKS) { const f = FOLKS[id], h = s.heart[id]||0; if (ch < f.from || ch > f.to) continue; const c = el("div","folk"), t = el("div"), row = el("div","btns left"); t.append(el("b","",f.n), el("span","",` ${f.d}`), hearts(h)); row.append(button("plain","이야기하기",() => visit(ch,id,false))); if (s.oil) row.append(button("plain",`향유 건네기 (${s.oil})`,() => visit(ch,id,true))); c.append(face(id,ch), t, row); ul.append(c); }
    p.append(ul); back(p); top();
  }
  function visit(ch, id, gift){
    const s = S(), f = FOLKS[id], h = s.heart[id]||0, nh = Math.min(6, h + 1 + (gift?1:0) + (knows("warm")?.5:0)); if (gift) s.oil--; s.heart[id] = nh; s.met = true;
    const g = { [f.like]:gain(f.like, h >= 6 ? 2 : 3) }, t = tire(-6); let got = ""; if (h < 6 && nh >= 6) { got = f.gift; s.trove.push(f.gift); } const news = learn(); save();
    const p = screen(); wide(true); scene(-2,""); strip(ch); const st = stage("meet"+(CHAPTERS[ch].age ? "" : " kid"), MEETAT[id]), me = el("img","hero"); me.src = figure(ch,s.wear); me.alt = "";
    const o = el("img","hero other"); o.src = art(id,ch); o.alt = f.n; st.append(me,o);
    Sound.play("up"); p.append(el("h2","",f.n), hearts(nh));
    const a = Math.min(5, Math.floor(h)), b = Math.min(5, Math.max(a, Math.floor(nh)-1)); if (h >= 6) p.append(el("p","say",f.say[(s.cnt["v"+id] = (s.cnt["v"+id]||0)+1) % 6])); else for (let i=a; i<=b; i++) p.append(el("p","say",f.say[i]));
    p.append(el("p","delta good",`${gainText(g)}, 피로 ${t}`)); if (got) { const d = el("div","hint found"); d.append(icon(got), `선물을 받았습니다: ${got}`); p.append(d); }; p.append(...learned(news)); back(p); top();
  }

  /* 시장과 옷장 */
  function market(ch, kind = "옷", note = ""){
    const p = screen(), s = S(); room(ch, note || "어서 와요. 천천히 보고 가세요.", "img/a-trade.jpg", kind === "옷" ? "" : "f-seller");
    p.append(el("h2","","시장과 옷장")); const tabs = el("div","tabs"); ["옷","먹을 것","선물","도구"].forEach(k => { const b = button("tab",k,() => market(ch,k)); b.setAttribute("aria-pressed", k===kind); tabs.append(b); }); p.append(tabs);
    const list = el("div","goods");
    for (const id in GOODS) { const g = GOODS[id]; if (g.t !== kind) continue; const own = g.t !== "먹을 것" && g.t !== "선물" && (id === "robe0" || has(id)), cost = price(g), c = el("div","good-item"+(s.wear===id?" worn":""));
      if (g.t !== "옷") c.append(icon(id)); else { const im = el("img"); im.src = figure(ch,id); im.alt = ""; c.append(im); }
      const d = el("div"); d.append(el("b","",g.n), el("span","",g.d), el("small","", own ? g.t==="옷" ? s.wear===id ? "입고 있습니다" : "가지고 있습니다" : "쓰고 있습니다" : `은 ${cost}`+(s.gold < cost ? `, ${cost-s.gold}이 모자랍니다` : "")+(id==="oil" && s.oil ? `, ${s.oil}병 가지고 있습니다` : ""))); c.append(d);
      if (own && g.t === "도구") { list.append(c); continue; }
      const b = button(own ? "plain" : "buy", own ? "입기" : g.eat ? "사 먹기" : "사기", () => {
        if (!own) { s.gold -= cost; if (g.eat) tire(-g.eat); else if (id === "oil") s.oil++; else s.own[id] = 1; } if (g.t === "옷") s.wear = id; Sound.play("up"); save(); market(ch, kind, g.eat ? "맛있어요. 힘이 나요." : g.t==="옷" ? "어때요, 어울리나요?" : "잘 쓸게요."); });
      b.disabled = own ? s.wear === id : s.gold < cost || (g.eat && !s.tire); c.append(b); list.append(c); }
    p.append(list); back(p); if (!note) top();
  }

  /* 기술과 보물 */
  function skills(ch){
    const p = screen(), s = S(); room(ch, "배운 것을 세어 볼까요?"); p.append(el("h2","","지혜의 기술")); const ul = el("ul","skills");
    for (const id in SKILLS) { const k = SKILLS[id], on = knows(id), li = el("li", on ? "got" : ""); li.append(el("b","",k.n), el("span","",k.d)); if (!on) li.append(el("small","","배우려면 "+Object.entries(k.need).map(([x,n]) => `${STATS[x][0]} ${n} (지금 ${s.st[x]})`).join(", "))); ul.append(li); }
    const all = [...Object.values(FOLKS).map(f => [f.gift,`${josa(f.n,"과","와")} 아주 친해지면 받습니다`]), ...PLACES.map(x => [x.trove,`${x.n}에서 찾습니다`])], tr = el("ul","ends trove");
    all.forEach(([n,how]) => { const on = s.trove.includes(n), li = el("li", on ? "got" : ""); li.append(icon(on ? n : "chest"), el("span","", on ? n : how)); tr.append(li); });
    p.append(ul, el("h2","",`보물 궤짝 ${s.trove.length} / ${all.length}`), tr, el("p","ref",`초막절 겨루기에서 ${s.won}번 이겼고, 길을 ${s.trips}번 떠났습니다.`)); back(p); top();
  }

  /* 길 떠나기: 한 철을 통째로 쓴다 */
  function places(ch){
    const p = screen(), s = S(); room(ch, "어디로 가 볼까요?"); p.append(el("h2","","길 떠나기"), el("p","","한 철을 들여 길을 떠납니다. 네 번의 만남에서 능력치에 맞는 답을 고르면 잘 풀립니다. 세 번 넘게 잘 풀리면 그곳의 보물을 찾습니다."));
    const ul = el("div","places"); PLACES.forEach(x => { const open = ch >= x.from, b = button("place","",() => { s.trip = { id:x.id, i:0, win:0, log:[], deck:deal(s) }; s.phase = "trip"; s.seen0 = true; s.trips++; Sound.play("tap"); G.draw(); top(); }); b.style.backgroundImage = `linear-gradient(#0d1f55cc,#0d1f55cc),url(img/${x.bg}.jpg)`; b.append(el("b","",open ? x.n : "아직 모르는 곳"), el("span","", open ? x.d + (s.trove.includes(x.trove) ? ", 보물을 찾았습니다" : "") : "이야기가 더 지나면 열립니다")); b.disabled = !open || s.tire > 60; ul.append(b); });
    if (s.tire > 60) p.append(el("p","hint","너무 지쳐서 길을 떠날 수 없습니다. 먼저 쉬어 주세요.")); p.append(ul); back(p); top();
  }
  function deal(s){ let d = shuffle([...MEET.keys()].filter(i => !(s.seen||[]).includes(i))).slice(0,4); s.seen = [...(s.seen||[]), ...d].slice(-8); return d; }
  const odds = (k, hard) => Math.max(.12, Math.min(.95, .5 + (S().st[k] - 12 - hard)/40));
  function trip(p, ch){
    const s = S(), T = s.trip, pl = PLACES.find(x => x.id === T.id); wide(true); scene(-2,""); strip(ch);
    const st = stage("walk-on"+(CHAPTERS[ch].age ? "" : " kid")+(pl.id === "jordan" ? " mid" : ""), `img/${pl.bg}.jpg`), im = el("img","hero act-walk"); im.src = figure(ch,s.wear); im.alt = ""; const t = el("div","top"); t.append(el("span","tag",pl.n), coin(s.gold)); st.append(t,im);
    const path = el("div","path"); [0,1,2,3].forEach(i => path.append(el("i", T.log[i]===1 ? "win" : T.log[i]===0 ? "lose" : i===T.i ? "now" : ""))); p.append(path);
    if (T.res) { p.append(el("h2","",T.res.ok ? "잘 풀렸습니다" : "쉽지 않았습니다"), el("p","",T.res.line), el("p","delta "+(T.res.ok?"good":"bad"),T.res.bits));
      return p.append(button("main", T.i < 3 && s.tire < 100 ? "계속 걷기" : "집으로 돌아가기", () => { delete T.res; if (T.i < 3 && s.tire < 100) { T.i++; } else T.over = true; Sound.play("tap"); G.draw(); top(); })); }
    if (T.over) { if (!T.paid) { T.paid = true; T.found = T.win >= 3 && !s.trove.includes(pl.trove); if (T.found) s.trove.push(pl.trove); if (s.tire >= 100) s.tire = 60; T.news = learn(); save(); }
      p.append(el("h2","","길에서 돌아왔습니다"), el("p","",`네 번의 만남 가운데 ${T.win}번을 잘 풀었습니다.`)); if (T.found) { const d = el("div","hint found"); d.append(icon(pl.trove), `보물을 찾았습니다: ${pl.trove}`); p.append(d); }; p.append(...learned(T.news||[]), button("main","다음으로", next)); return; }
    const [text, opts, no, rw] = MEET[T.deck[T.i]]; p.append(el("h2","",`${["첫","두","세","네"][T.i]} 번째 만남`), el("p","",text)); const box = el("div","choices");
    opts.forEach(([label,k,yes]) => { const o = odds(k,pl.hard), b = button("choice",label,() => { const ok = Math.random() < o, g = { [k]:gain(k, ok?3:1) }, pay = ok ? Math.round((rw.g + pl.hard)*.55) : 0; s.gold += pay; const tr = tire(ok ? 6 : 15); T.log[T.i] = ok?1:0; if (ok) T.win++; T.res = { ok, line:ok?yes:no, bits:[gainText(g), pay?`은 +${pay}`:"", `피로 +${tr}`].filter(Boolean).join(", ") }; Sound.play(ok?"up":"down"); G.draw(); top(); });
      b.append(el("small","",`${STATS[k][0]} ${s.st[k]}, ${o>=.75 ? "자신 있습니다" : o>=.48 ? "해 볼 만합니다" : "어려워 보입니다"}`)); box.append(b); }); p.append(box);
  }

  /* 초막절 겨루기 */
  function feast(p, st, c){
    const s = S(), ch = st.ch, F = s.fest, avg = k => (s.st[CONTEST[k].st[0]] + s.st[CONTEST[k].st[1]])/2; wide(true); scene(18,""); strip(ch);
    const rg = stage("fest"+(CHAPTERS[ch].age ? "" : " kid"), "img/a-feast.jpg"), im = el("img","hero act-hop"); im.src = figure(ch,s.wear); im.alt = ""; const dr = el("img","hero other act-sway"); dr.src = "img/f-drum.webp"; dr.alt = ""; rg.append(im, dr);
    if (!F) { p.append(el("p","ref",`${c.day}이 저물었습니다`), el("h2","","초막절 잔치"), el("p","","추수를 마친 온 나라가 모였습니다. 솔로몬은 어느 겨루기에 나갈까요?")); const box = el("div","choices");
      for (const k in CONTEST) { const b = button("choice",CONTEST[k].n,() => { s.fest = { k, i:0, hit:0, moods:shuffle([...MOODS.keys()]).slice(0,3) }; Sound.play("tap"); G.draw(); top(); }); b.append(el("small","",`${josa(CONTEST[k].d,"이","가")} 힘이 됩니다. 지금 ${Math.round(avg(k))}`)); box.append(b); } return p.append(box); }
    const C = CONTEST[F.k];
    if (F.i < 3) { const [line,best] = MOODS[F.moods[F.i]]; p.append(el("h2","",`${C.n}, ${["첫","두","마지막"][F.i]} ${F.i===2?"":"번째 "}마당`)); if (F.note) p.append(el("p","hint",F.note)); p.append(el("p","",line), el("p","","어떻게 해 볼까요?")); const row = el("div","choices three");
      MOVES.forEach((m,i) => row.append(button("choice",m,() => { const ok = i===best; if (ok) F.hit++; F.note = ok ? "박수가 터져 나왔습니다." : "박수 소리가 드문드문합니다."; F.i++; Sound.play(ok?"up":"tap"); G.draw(); top(); }))); return p.append(row); }
    if (!F.board) { const me = Math.round(avg(F.k)*.62 + F.hit*12 + (s.wear==="robe3"?8:0) + Math.random()*8); F.board = [["솔로몬",me,1], ...RIVALS.map(([n,d]) => [n, Math.max(4, Math.round(16 + ch*7 + d + Math.random()*14)), 0])].sort((a,b) => b[1]-a[1] || b[2]-a[2]); F.rank = F.board.findIndex(x => x[2]); const pay = [140,70,40,20,10][F.rank]; s.gold += pay; F.pay = pay; if (!F.rank) { s.won++; s.W += 3; } tire(-20); s.hints += 2; save(); Sound.play(F.rank ? "tap" : "end"); }
    p.append(el("h2","", F.rank ? `${F.rank+1}등을 했습니다` : "1등을 했습니다")); const ol = el("ul","ranks"); F.board.forEach(([n,v,me],i) => { const li = el("li", me?"me":""), b = el("i"); b.style.width = Math.min(100, v)+"%"; b.style.animationDelay = (4-i)*.25+"s"; li.append(el("span","",`${i+1}등 ${n}`), b, el("em","",v)); ol.append(li); });
    p.append(ol, el("p","delta good",`상금 은 ${F.pay}`+(F.rank ? "" : ", 지혜 +3")), el("p","ref","잔치에서 쉬며 피로가 20 풀렸고, 귀 기울이기가 2번 늘었습니다."));
    const nx = CHAPTERS[ch+1]; p.append(button("main", nx ? `${nx.day}로 가기` : "마지막 이야기로", next)); if (nx) p.append(el("p","ref",`여기서 쉬고 내일 이어 해도 됩니다. 진행은 이 기기에 저장됩니다. 다음 이야기는 ‘${nx.title}’입니다.`));
  }
  const leave = () => { $("scene").querySelectorAll(".room").forEach(x => x.remove()); $("strip").hidden = true; wide(false); };
  return { plan, feast, leave, knows, gain };
}

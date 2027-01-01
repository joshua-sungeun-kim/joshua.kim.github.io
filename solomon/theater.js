// 움직이는 그림: 장면극(Theater)과 배경에 날리는 입자(Fx)
const Fx = (() => {
  const KIND = {
    petals:{ n:22, c:["#f3b6c4","#ffffff","#e2647a"], vy:[.03,.07], vx:[-.03,.01], r:[3,6], spin:1 },
    dust:{ n:26, c:["#fff3c9"], vy:[-.012,.006], vx:[.004,.02], r:[1,2.6], glow:1 },
    stars:{ n:34, c:["#ffffff","#ffeeb0"], top:.5, r:[.8,2.2], twinkle:1 },
    embers:{ n:22, c:["#ffb347","#ff7a2f"], vy:[-.08,-.03], vx:[-.015,.015], r:[1,2.4], glow:1 },
    rain:{ n:70, c:["#cfe2ff"], vy:[.9,1.3], vx:[-.12,-.08], line:1 },
    snow:{ n:50, c:["#ffffff"], vy:[.05,.12], vx:[-.04,.01], r:[1.2,3.2] },
    light:{ n:20, c:["#fff6cf"], vy:[-.03,-.01], vx:[-.005,.005], r:[2,5], glow:1 },
    bees:{ n:5, c:["#f0b400"], r:[3,4], buzz:1 }
  };
  const rnd = a => a[0] + Math.random()*(a[1]-a[0]);
  return function start(cv, kind){
    const K = KIND[kind]; if (!K || still) return () => {};
    const g = cv.getContext("2d"); let W, H, raf, last = performance.now();
    const ro = new ResizeObserver(() => { const d = Math.min(2, devicePixelRatio||1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W*d; cv.height = H*d; g.setTransform(d,0,0,d,0,0); }); ro.observe(cv);
    const P = Array.from({length:K.n}, () => ({ x:Math.random(), y:Math.random()*(K.top||1), vx:rnd(K.vx||[0,0]), vy:rnd(K.vy||[0,0]), r:rnd(K.r||[1,1]), c:K.c[Math.random()*K.c.length|0], a:Math.random()*6.3 }));
    (function tick(now){
      raf = requestAnimationFrame(tick);
      const dt = Math.min(.05, (now-last)/1000); last = now; if (!W) return;
      g.clearRect(0,0,W,H);
      for (const p of P) {
        p.a += dt*2;
        if (K.buzz) { p.x += Math.sin(p.a*1.7+p.r*9)*dt*.09; p.y += Math.cos(p.a*2.3+p.r*5)*dt*.1; p.x = Math.max(.5,Math.min(.97,p.x)); p.y = Math.max(.06,Math.min(.6,p.y)); }
        p.x += p.vx*dt; p.y += p.vy*dt;
        if (!K.twinkle && !K.buzz) { if (p.y>1.04) p.y=-.04; if (p.y<-.04) p.y=1.04; if (p.x<-.04) p.x=1.04; if (p.x>1.04) p.x=-.04; }
        const x = p.x*W, y = p.y*H;
        g.globalAlpha = K.twinkle ? .35+.6*Math.abs(Math.sin(p.a)) : K.glow ? .35+.35*Math.abs(Math.sin(p.a*.7)) : K.line ? .4 : .9;
        if (K.line) { g.strokeStyle = p.c; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x,y); g.lineTo(x+H*.006,y-H*.05); g.stroke(); continue; }
        g.fillStyle = p.c; g.beginPath();
        if (K.spin) g.ellipse(x,y,p.r,p.r*.55,p.a,0,7); else g.arc(x,y,p.r,0,7);
        g.fill();
        if (K.buzz) { g.globalAlpha = .6; g.fillStyle = "#fff"; g.beginPath(); g.ellipse(x,y-p.r,p.r*.9,p.r*(.3+.4*Math.abs(Math.sin(now/30))),.5,0,7); g.fill(); }
      }
    })(last);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); g.clearRect(0,0,cv.width,cv.height); };
  };
})();
const BG_FX = { 0:"petals", 3:"embers", 4:"stars", 8:"light", 9:"bees", 10:"dust", 11:"embers", 13:"stars", 14:"dust", 15:"dust", 18:"petals", 21:"embers", 22:"dust", 24:"dust", 26:"embers", 27:"embers", 28:"rain", 29:"petals", 30:"petals", 32:"dust", 34:"rain", 35:"snow" };

/* 장면극을 한 막씩 보여준다. stage: 그림 자리, panel: 자막 자리 */
function playCut(stage, panel, heading, shots, done){
  let n = -1, timer, stop = () => {}, over = false;
  const end = () => { if (over) return; over = true; clearTimeout(timer); stop(); stage.querySelectorAll(".cut").forEach(c => c.remove()); done(); };
  const next = () => { n+1 < shots.length ? show(++n) : end(); };
  function show(i){
    clearTimeout(timer); stop();
    const s = shots[i], old = stage.querySelector(".cut"), cut = el("div","cut"), ms = 2600 + s.say.length*85;
    const bg = el("div","cut-bg"); bg.style.backgroundImage = `url(img/b${s.bg}.jpg)`; cut.append(bg);
    (s.who||[]).forEach(w => {
      const im = el("img","puppet"); im.src = `img/p-${w.p}.webp`; im.alt = ""; im.style.height = w.h+"%"; cut.append(im);
      const walk = w.x[0] !== w.x[1], go = ms*.72, flip = w.flip ? " scaleX(-1)" : "";
      im.style.left = w.x[1]+"%"; im.style.transform = flip;
      if (still) return;
      if (walk) {
        im.animate([{left:w.x[0]+"%"},{left:w.x[1]+"%"}], {duration:go, easing:"cubic-bezier(.3,.1,.5,1)", fill:"both"});
        const r = flip ? -1 : 1;
        im.animate([{transform:`translateY(0) rotate(${-2*r}deg)${flip}`},{transform:`translateY(-3.5%) rotate(0)${flip}`},{transform:`translateY(0) rotate(${2*r}deg)${flip}`},{transform:`translateY(-3.5%) rotate(0)${flip}`},{transform:`translateY(0) rotate(${-2*r}deg)${flip}`}], {duration:w.p==="camel"||w.p==="old"?1100:760, iterations:Math.round(go/760)});
      } else im.animate([{transform:"rotate(-1.2deg)"+flip},{transform:"rotate(1.2deg)"+flip}], {duration:1300, iterations:Infinity, direction:"alternate", easing:"ease-in-out"});
    });
    const cv = el("canvas"); cut.append(cv); stage.append(cut); stop = Fx(cv, s.fx);
    if (!still) {
      const d = i%2 ? -1 : 1;
      bg.animate([{transform:`scale(1.04) translateX(${1.5*d}%)`},{transform:`scale(1.13) translateX(${-1.5*d}%)`}], {duration:ms+1500, fill:"both", easing:"linear"});
      cut.animate([{opacity:0},{opacity:1}], {duration:700});
    }
    setTimeout(() => old?.remove(), still ? 0 : 700);
    panel.replaceChildren();
    if (heading) panel.append(el("p","ref",heading.day), el("h2","",heading.title));
    const line = el("p","say",s.say), row = el("div","btns left");
    row.append(button("main", i+1<shots.length ? "다음 장면" : heading ? "이야기 시작하기" : "마지막 이야기 보기", next));
    if (i+1 < shots.length) row.append(button("plain","장면 건너뛰기", end));
    panel.append(line, row);
    if (!still && i+1 < shots.length) timer = setTimeout(next, ms+900);
  }
  next();
  return () => { over = true; clearTimeout(timer); stop(); stage.querySelectorAll(".cut").forEach(c => c.remove()); };
}

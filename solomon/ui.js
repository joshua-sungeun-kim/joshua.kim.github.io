// 여러 파일이 함께 쓰는 도구: 화면 요소, 조사, 저장, 소리
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; b.onclick = fn; return b; };
const josa = (w, a, b) => w + ((w.charCodeAt(w.length-1) - 0xAC00) % 28 ? a : b); // josa("시몬","은","는")
const shuffle = a => { for (let n=a.length-1; n>0; n--) { const k = Math.floor(Math.random()*(n+1)); [a[n],a[k]] = [a[k],a[n]]; } return a; };
const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
const store = {
  get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k,v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const Sound = {
  on: store.get("solomon-maker-sound") !== false, ac: null,
  tone(f, at=0, len=.4, type="triangle", vol=.14){
    if (!this.on) return;
    try {
      const ac = this.ac ||= new AudioContext(); if (ac.state === "suspended") ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+.012); g.gain.exponentialRampToValueAtTime(.001,t+len);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t+len+.02);
    } catch {}
  },
  play(kind){ ({ up:[523,659,784], down:[330,262], tap:[440], end:[523,659,784,1047], bad:[196], thud:[110] })[kind].forEach((f,n) => this.tone(f, n*.11)); }
};

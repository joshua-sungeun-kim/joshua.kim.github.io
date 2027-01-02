// 달리기 규칙. 화면과 소리는 모릅니다. step()은 1/60초에 한 번 부릅니다.
export const GROUND = 240;   // 땅의 y
export const SPAWN = 800;    // 장애물이 나타나는 x

export const STORIES = [
  { m: 500, title: '부르심을 받은 아브람', tone: 'a', text: '하나님께서 아브람을 부르시고 약속의 땅으로 인도하셨습니다. 비전이 없던 아브람에게 새로운 미래를 열어주셨습니다.' },
  { m: 1000, title: '선택의 갈림길', tone: 'b', text: '롯과 아브라함의 선택이 갈라졌습니다. 세상의 비전과 하나님의 비전 중 어떤 것을 따를지 결정해야 합니다.' },
  { m: 1200, title: '언약을 맺으시는 하나님', tone: 'c', text: '하나님께서 아브라함과 언약을 맺으시고 쪼개진 고기 사이로 지나가시며 약속을 확증하셨습니다.' },
];

// [너비, 너비 폭, 높이, 높이 폭, 다음 장애물까지 더 쉬는 프레임]
const SIZE = {
  bush: [28, 10, 18, 8, 0], sheep: [30, 12, 20, 10, 0], rock: [15, 20, 10, 15, 0],
  cactus: [20, 8, 25, 20, -10], tent: [35, 10, 20, 10, 20], crow: [30, 10, 20, 5, 10],
};
const LAND = ['rock', 'cactus', 'tent', 'bush', 'sheep'];
const CROW_Y = 180;

export class Run {
  constructor(rnd = Math.random) {
    this.rnd = rnd;
    this.p = { x: 80, y: 200, w: 40, h: 40, vy: 0, jump: false, slide: false };
    this.obs = [];
    this.speed = 4;
    this.gap = 120;          // 장애물 사이 프레임
    this.frame = 0;
    this.last = 0;           // 마지막 장애물이 나온 프레임
    this.fresh = true;       // 출발 직후(또는 이야기를 본 직후)
    this.dist = 0;
    this.scroll = 0;
    this.level = 0;
    this.seen = 0;           // 본 이야기 수
    this.hit = null;
  }

  get m() { return Math.floor(this.dist); }

  jump() {
    if (this.p.jump) return false;
    this.p.jump = true;
    this.p.vy = -12;
    return true;
  }

  spawn() {
    const r = this.rnd;
    const crow = r() < Math.min(.4, .2 + Math.floor(this.frame / 10) / 500 * .2);
    const type = crow ? 'crow' : LAND[Math.floor(r() * LAND.length)];
    const [w, dw, h, dh, rest] = SIZE[type];
    const o = { type, x: SPAWN, w: w + dw * r(), h: h + dh * r(), rest };
    o.y = crow ? CROW_Y : GROUND - o.h;
    this.obs.push(o);
    this.last = this.frame;
  }

  touches(o) {
    const p = this.p;
    if (p.x + 5 >= o.x + o.w || p.x + p.w - 5 <= o.x) return false;
    if (o.type === 'crow') return !p.slide;      // 까마귀는 슬라이드로만 피한다
    const h = p.slide ? p.h * .65 : p.h;
    return p.y + 5 < o.y + o.h && p.y + h - 5 > o.y;
  }

  // null, 'hit', 또는 새로 열린 이야기를 돌려준다
  step() {
    const p = this.p;
    this.frame++;
    this.scroll += this.speed;
    if (p.jump) {
      p.vy += .6;
      p.y += p.vy;
      if (p.y >= GROUND - p.h) { p.y = GROUND - p.h; p.jump = false; p.vy = 0; }
    }

    const wait = this.frame - this.last;
    const rest = this.obs.length ? this.obs[this.obs.length - 1].rest : 0;
    if (this.fresh) {
      if (wait >= 100) { this.spawn(); this.fresh = false; }
    } else if (wait > this.gap + Math.floor(80 * this.rnd()) - 40 + rest) {
      this.spawn();
      if (this.rnd() < .3) this.last += Math.floor(30 * this.rnd());
    }

    for (const o of this.obs) o.x -= this.speed;
    this.obs = this.obs.filter(o => o.x + o.w > 0);
    this.hit = this.obs.find(o => this.touches(o)) || null;
    if (this.hit) return 'hit';

    this.dist += .05;
    const level = Math.floor(this.m / 100);
    if (level > this.level) {
      this.level = level;
      this.speed = 4 + level;
      this.gap = Math.max(40, 120 - 5 * level);
    }
    const s = STORIES[this.seen];
    if (s && this.m >= s.m) { this.seen++; return s; }
    return null;
  }

  // 이야기를 본 뒤 길을 비우고 다시 달린다
  go() {
    this.obs = [];
    this.fresh = true;
    this.last = this.frame;
  }
}

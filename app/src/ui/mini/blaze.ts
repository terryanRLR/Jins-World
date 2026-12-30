// 불꽃 조각: 새해 불꽃놀이의 터지는 그림. 조각은 숫자 줄(Float32Array)에 담고, 꼬리는 「조금씩 지워지는 그림판」 한 장에 이어 그려서 느린 폰에서도 가볍다.
//   layer  꼬리가 남는 그림판 (화면보다 성기게, 그래서 은은하게 번져 보인다). draw 가 조각마다 짧은 줄 하나만 긋는다
//   heads  화면에 바로 그리는 밝은 머리 (가볍게부터는 없다)
// 그림에만 쓰는 무작위라 Math.random 을 쓴다. 무엇이 언제 터지는지는 engine/mini/firework.ts 가 정한다.
type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2; const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** 0 빨강 · 1 파랑 · 2 초록 · 3 노랑 · 4 보라 (불꽃의 색) · 5 하양 · 6 금 · 7 분홍 · 8 주황 */
export const TINT = ['#ff4b61', '#4aa8ff', '#3ef58b', '#ffd83d', '#c678ff', '#fffbe8', '#ffb347', '#ff8ad4', '#ff8a3d'];
const GREY = ['#e8e8e8', '#e8e8e8', '#e8e8e8', '#e8e8e8', '#e8e8e8', '#ffffff', '#d0d0d0', '#dddddd', '#cccccc'];
/** 색마다 어울리는 둘째 색 */
const MATE = [8, 5, 3, 6, 7, 5, 5, 5, 3];
export type Shape = 'peony' | 'mum' | 'ring' | 'heart' | 'star' | 'double' | 'flower' | 'smile' | 'palm' | 'willow' | 'king';
/** 이을수록 멋진 모양 */
const BY_CHAIN: Shape[][] = [['peony', 'mum'], ['ring', 'mum'], ['heart', 'star'], ['double', 'flower'], ['smile', 'palm'], ['double', 'star', 'flower'], ['willow', 'palm']];
export const shapeOf = (chain: number): Shape => { if (chain >= 8) return Math.random() < 0.7 ? 'king' : 'willow'; const l = BY_CHAIN[Math.max(0, Math.min(BY_CHAIN.length, chain) - 1)]; return l[Math.floor(Math.random() * l.length)]; };

/** 끌림의 세기: 멀리 갈 거리 R 이면 처음 빠르기는 R × DRAG */
const DRAG = 2.7;
const N0 = 1_500;

/** 모양의 점들: 가운데에서 (−1 ~ 1). in 이 참이면 둘째 색 */
function points(shape: Shape, n: number): [number, number, boolean][] {
  const out: [number, number, boolean][] = []; const put = (x: number, y: number, b = false) => out.push([x, y, b]);
  const ball = (m: number, k: number, b = false) => { for (let i = 0; i < m; i++) { const z = rnd(-1, 1); const a = rnd(0, TAU); const q = Math.sqrt(1 - z * z) * 0.55 + 0.45; const r = k * q * rnd(0.88, 1.02); put(Math.cos(a) * r, Math.sin(a) * r, b); } };
  const turn = rnd(-0.25, 0.25); const spin = (x: number, y: number, b = false) => put(x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn), b);
  if (shape === 'heart') for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const x = 16 * Math.sin(a) ** 3; const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a); spin(x / 17, -y / 17 - 0.05, i % 4 === 0); }
  else if (shape === 'star') for (let i = 0; i < n; i++) { const u = (i / n) * 10; const k = Math.floor(u); const f = u - k; const c = (j: number) => { const r = j % 2 ? 0.42 : 1; const a = (j / 10) * TAU - Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r]; }; const [x0, y0] = c(k); const [x1, y1] = c(k + 1); spin(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, i % 5 === 0); }
  else if (shape === 'flower') for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const r = i % 4 === 0 ? 0.28 : 0.45 + 0.55 * Math.abs(Math.cos(2.5 * a)); spin(Math.cos(a) * r, Math.sin(a) * r, i % 4 === 0); }
  else if (shape === 'smile') { const m = Math.round(n * 0.62); for (let i = 0; i < m; i++) { const a = (i / m) * TAU; put(Math.cos(a), Math.sin(a)); } const e = Math.max(3, Math.round(n * 0.08)); for (const s of [-1, 1]) for (let i = 0; i < e; i++) put(s * 0.36 + rnd(-0.05, 0.05), -0.28 + rnd(-0.1, 0.1), true); const w = n - m - e * 2; for (let i = 0; i < w; i++) { const a = 0.35 + (i / Math.max(1, w - 1)) * (Math.PI - 0.7); put(Math.cos(a) * 0.56, Math.sin(a) * 0.56, true); } }
  else if (shape === 'ring') { const m = Math.round(n * 0.55); const tilt = rnd(0.25, 0.5); const lean = rnd(-0.6, 0.6); for (let i = 0; i < m; i++) { const a = (i / m) * TAU; const x = Math.cos(a) * 1.05; const y = Math.sin(a) * tilt; put(x * Math.cos(lean) - y * Math.sin(lean), x * Math.sin(lean) + y * Math.cos(lean), true); } ball(n - m, 0.58); }
  else if (shape === 'palm') { const m = 9; for (let i = 0; i < n; i++) { const a = ((i % m) / m) * TAU + turn; const r = 0.35 + 0.65 * (Math.floor(i / m) / Math.ceil(n / m)); put(Math.cos(a) * r + rnd(-0.02, 0.02), Math.sin(a) * r + rnd(-0.02, 0.02), i % 3 === 0); } }
  else if (shape === 'double' || shape === 'king') { ball(Math.round(n * 0.64), 1); ball(Math.round(n * 0.36), 0.52, true); }
  else ball(n, 1);
  return out;
}

export class Blaze {
  private x = new Float32Array(N0); private y = new Float32Array(N0); private px = new Float32Array(N0); private py = new Float32Array(N0); private vx = new Float32Array(N0); private vy = new Float32Array(N0);
  private age = new Float32Array(N0); private ms = new Float32Array(N0); private size = new Float32Array(N0); private fall = new Float32Array(N0); private drag = new Float32Array(N0); private col = new Uint8Array(N0); /** 1 반짝이 · 2 끝에 톡톡 터진다 */ private kind = new Uint8Array(N0);
  private n = 0; private quiet = 0; private blank = true; private owe = 0;
  readonly layer: HTMLCanvasElement; private lg: G | null;
  /** 터질 때 번쩍: 자리 · 크기 · 색 · 남은 만큼 */
  flash: { x: number; y: number; r: number; c: number; left: number }[] = [];
  private glow = new Map<number, HTMLCanvasElement>(); private bins: number[][] = Array.from({ length: TINT.length * 3 }, () => []);
  /** cap 조각의 수 (연출 단계) · heads 밝은 머리도 그리나 · grey 흑백 */
  constructor(public cap: number, public heads: boolean, readonly grey = false, private mk: () => HTMLCanvasElement = () => document.createElement('canvas')) { this.layer = mk(); this.lg = this.layer.getContext?.('2d') ?? null; }
  get count() { return this.n; }
  tint(c: number) { return (this.grey ? GREY : TINT)[c] ?? '#fff'; }
  clear() { this.n = 0; this.flash = []; if (this.lg) this.lg.clearRect(0, 0, this.layer.width, this.layer.height); this.blank = true; }
  private add(x: number, y: number, vx: number, vy: number, ms: number, size: number, c: number, fall: number, drag: number, kind = 0) {
    if (this.n >= Math.min(N0, this.cap)) return; const i = this.n++;
    this.x[i] = this.px[i] = x; this.y[i] = this.py[i] = y; this.vx[i] = vx; this.vy[i] = vy; this.age[i] = 0; this.ms[i] = ms; this.size[i] = size; this.col[i] = c; this.fall[i] = fall; this.drag[i] = drag; this.kind[i] = kind;
  }
  /** 터진다. R 은 화면 px 반지름, c 는 색 (9 는 무지개) */
  burst(x: number, y: number, R: number, c: number, shape: Shape, o: { share?: number; flash?: boolean } = {}) {
    const share = (o.share ?? 1) * Math.min(1, this.cap / 1_100); const big = shape === 'king' || shape === 'willow'; const n = Math.max(12, Math.round((big ? 210 : shape === 'peony' || shape === 'mum' ? 90 : 120) * share));
    const rainbow = c > 8; const base = rainbow ? 0 : c; const mate = rainbow ? 5 : MATE[c]; const w = Math.max(1.1, Math.min(3.2, R / 48)); const list = points(shape, n);
    list.forEach(([dx, dy, second], i) => {
      const col = rainbow ? (second ? 5 : i % 5) : shape === 'willow' ? (second || i % 5 === 0 ? 5 : 6) : second ? mate : base; const slow = shape === 'willow'; const drag = slow ? 1.9 : shape === 'mum' ? 2.3 : DRAG;
      this.add(x, y, dx * R * drag, dy * R * drag, (slow ? 2_300 : shape === 'mum' || shape === 'palm' ? 1_500 : 1_250) * rnd(0.8, 1.15), w * (shape === 'palm' ? 1.5 : 1), col, R * (slow ? 0.55 : 0.3), drag, shape === 'king' ? 2 : slow || i % 6 === 0 ? 1 : 0);
    });
    if (o.flash !== false) { this.flash.push({ x, y, r: R * 1.5, c: rainbow ? 5 : base, left: 1 }); if (this.flash.length > 6) this.flash.shift(); }
  }
  /** 푸시식: 힘없이 흩어진다 */
  puff(x: number, y: number, R: number, c: number) { for (let i = 0; i < 10; i++) this.add(x, y, rnd(-1, 1) * R, rnd(-0.6, 0.5) * R, rnd(300, 620), 1.1, c > 8 ? 5 : c, R * 0.9, 1.8); }
  /** 올라가는 꼬리에서 떨어지는 불똥 */
  spark(x: number, y: number, c: number, k: number) { this.add(x, y, rnd(-1, 1) * 9 * k, rnd(0.2, 1) * 14 * k, rnd(260, 520), rnd(0.8, 1.5), Math.random() < 0.5 ? 6 : c > 8 ? 5 : c, 26 * k, 1.5, 1); }
  /** 반짝이 한 줌 (등불 · 손끝) */
  glitter(x: number, y: number, R: number, c: number, n = 14) { const m = Math.max(4, Math.round(n * Math.min(1, this.cap / 1_100))); for (let i = 0; i < m; i++) { const a = rnd(0, TAU); const v = R * rnd(0.6, 2.2); this.add(x, y, Math.cos(a) * v, Math.sin(a) * v, rnd(420, 900), rnd(0.9, 1.8), i % 3 ? c : 5, R * 0.8, 2.2, 1); } }

  step(dt: number) {
    const s = dt / 1000; for (const f of this.flash) f.left -= dt / 420; this.flash = this.flash.filter((f) => f.left > 0);
    this.quiet = this.n ? 0 : this.quiet + dt;
    for (let i = 0; i < this.n; i++) {
      this.age[i] += dt;
      if (this.age[i] >= this.ms[i]) { if (this.kind[i] === 2 && Math.random() < 0.55) { const x = this.x[i]; const y = this.y[i]; this.drop(i); for (let k = 0; k < 2; k++) this.add(x, y, rnd(-60, 60), rnd(-60, 60), rnd(160, 340), 1.3, 5, 40, 3, 1); } else this.drop(i); i--; continue; }
      const k = Math.exp(-this.drag[i] * s); const move = this.drag[i] > 0 ? (1 - k) / this.drag[i] : s;
      this.px[i] = this.x[i]; this.py[i] = this.y[i]; this.x[i] += this.vx[i] * move; this.y[i] += this.vy[i] * move; this.vx[i] *= k; this.vy[i] = this.vy[i] * k + this.fall[i] * s;
    }
  }
  private drop(i: number) { const j = --this.n; if (i === j) return; for (const a of [this.x, this.y, this.px, this.py, this.vx, this.vy, this.age, this.ms, this.size, this.fall, this.drag, this.col, this.kind]) a[i] = a[j]; }

  /** 꼬리 그림판을 dt 만큼 지우고 새로 움직인 만큼 긋는다. q 는 그림판의 촘촘함 (화면 px 하나에 점 몇 개) */
  paint(w: number, h: number, q: number, dt: number) {
    const g = this.lg; const L = this.layer; if (!g) return; const W = Math.max(1, Math.round(w * q)); const H = Math.max(1, Math.round(h * q)); if (L.width !== W || L.height !== H) { L.width = W; L.height = H; this.blank = true; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    // 아주 옅은 자국은 끝내 안 지워지니, 조용해지면 한 번에 비운다
    if (!this.n) { if (!this.blank) { if (this.quiet > 700) { g.clearRect(0, 0, W, H); this.blank = true; } else this.fade(g, W, H, dt); } return; }
    this.fade(g, W, H, dt); this.blank = false; g.setTransform(q, 0, 0, q, 0, 0); g.globalCompositeOperation = 'source-over'; g.lineCap = 'round'; // 겹쳐도 제 색이 남게 (더하면 하얗게 탄다)
    for (const b of this.bins) b.length = 0;
    for (let i = 0; i < this.n; i++) { const p = this.age[i] / this.ms[i]; if (this.kind[i] === 1 && p > 0.35 && Math.random() < 0.4) continue; this.bins[this.col[i] * 3 + (p < 0.45 ? 0 : p < 0.75 ? 1 : 2)].push(i); }
    this.bins.forEach((b, j) => {
      if (!b.length) return; g.strokeStyle = this.tint(Math.floor(j / 3)); g.globalAlpha = [1, 0.7, 0.36][j % 3]; let sum = 0; g.beginPath();
      for (const i of b) { sum += this.size[i]; g.moveTo(this.px[i], this.py[i]); g.lineTo(this.x[i] + 0.01, this.y[i]); } g.lineWidth = (sum / b.length) * 1.7; g.stroke();
    });
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  /** 조금씩 자주 지우면 옅은 자국이 반올림에 걸려 안 지워진다: 모아서 한 번에 */
  private fade(g: G, W: number, H: number, more: number) { this.owe += more; if (this.owe < 30) return; const dt = this.owe; this.owe = 0; g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.fillStyle = `rgba(0,0,0,${Math.min(0.9, 1 - Math.exp(-dt / 150)).toFixed(3)})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }

  /** 동그랗게 번지는 빛 한 장 (색마다 한 번만 만든다) */
  halo(c: number): HTMLCanvasElement {
    let m = this.glow.get(c); if (m) return m; m = this.mk(); m.width = m.height = 96; const g = m.getContext?.('2d'); if (g) { const s = g.createRadialGradient(48, 48, 0, 48, 48, 48); s.addColorStop(0, this.tint(c)); s.addColorStop(0.35, `${this.tint(c)}66`); s.addColorStop(1, `${this.tint(c)}00`); g.fillStyle = s; g.fillRect(0, 0, 96, 96); } this.glow.set(c, m); return m;
  }
  /** 화면에 얹는다: 번쩍임 · 꼬리 · 밝은 머리 */
  draw(g: G, w: number, h: number) {
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const f of this.flash) { g.globalAlpha = 0.6 * f.left * f.left; const r = f.r * (1.25 - 0.25 * f.left); g.drawImage(this.halo(f.c), f.x - r, f.y - r, r * 2, r * 2); }
    g.globalAlpha = 1; if (!this.blank && this.layer.width > 1) g.drawImage(this.layer, 0, 0, w, h);
    if (this.heads) { g.fillStyle = '#ffffff'; g.beginPath(); for (let i = 0; i < this.n; i++) { const p = this.age[i] / this.ms[i]; if (p > 0.55 || (i & 1 && this.n > 700)) continue; const r = this.size[i] * 0.5 * (1 - p); g.moveTo(this.x[i] + r, this.y[i]); g.arc(this.x[i], this.y[i], r, 0, TAU); } g.globalAlpha = 0.6; g.fill(); }
    g.restore();
  }
}

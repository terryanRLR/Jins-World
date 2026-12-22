// 미니게임 그림 조각: 불똥 · 파편 · 물결 · 떠오르는 글자. 캔버스 하나에 한꺼번에 그린다.
// 연출 설정이 「가볍게」면 조각을 확 줄인다 (fullFx).
type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a); // 그림에만 쓰는 무작위

interface Bit { x: number; y: number; vx: number; vy: number; age: number; ms: number; s: number; c: string; k: 'dot' | 'shard' | 'ring' | 'text' | 'spark'; g: number; a: number; w: number; text?: string }

export class Particles {
  private bits: Bit[] = [];
  /** 흔들림 (화면 칸) */
  shake = 0;
  constructor(public full = true) {}
  get size() { return this.bits.length; }
  clear() { this.bits = []; this.shake = 0; }
  private add(b: Bit) { if (this.bits.length < 420) this.bits.push(b); }
  /** 사방으로 튄다 */
  burst(x: number, y: number, colors: string[], n: number, speed: number, o: { ms?: number; size?: number; shard?: boolean; gravity?: number; from?: number; to?: number } = {}) {
    const k = this.full ? n : Math.ceil(n / 4);
    for (let i = 0; i < k; i++) {
      const a = rnd(o.from ?? 0, o.to ?? TAU); const v = speed * rnd(0.3, 1);
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, ms: (o.ms ?? 600) * rnd(0.6, 1.2), s: (o.size ?? 1.2) * rnd(0.6, 1.3), c: colors[i % colors.length], k: o.shard ? 'shard' : 'dot', g: o.gravity ?? 0, a: rnd(0, TAU), w: rnd(-8, 8) });
    }
  }
  /** 뒤로 흘리는 불꽃 하나 */
  trail(x: number, y: number, c: string, size: number, vx = 0, vy = 0, ms = 380) {
    if (this.full) this.add({ x, y, vx: vx + rnd(-3, 3), vy, age: 0, ms, s: size, c, k: 'spark', g: 0, a: 0, w: 0 });
  }
  ring(x: number, y: number, c: string, r: number, ms = 420) { this.add({ x, y, vx: 0, vy: 0, age: 0, ms, s: r, c, k: 'ring', g: 0, a: 0, w: 0 }); }
  /** 가까이에 떠 있던 글자는 지우고 새로 띄운다 (빨리 맞히면 겹쳐서 안 읽힌다) */
  text(x: number, y: number, text: string, c: string, size: number, ms = 850) { this.bits = this.bits.filter((b) => b.k !== 'text' || Math.abs(b.x - x) > size * 3 || Math.abs(b.y - y) > size * 2.2); this.add({ x, y, vx: 0, vy: -size * 1.6, age: 0, ms, s: size, c, k: 'text', g: 0, a: 0, w: 0, text }); }
  quake(v: number) { if (this.full) this.shake = Math.max(this.shake, v); }
  step(dt: number) {
    const s = dt / 1000;
    this.shake = this.shake < 0.05 ? 0 : this.shake * Math.exp(-6 * s);
    for (const b of this.bits) { b.age += dt; b.vy += b.g * s; b.x += b.vx * s; b.y += b.vy * s; if (b.k !== 'text') { b.vx *= 1 - 1.6 * s; b.vy *= 1 - 1.6 * s; } b.a += b.w * s; }
    this.bits = this.bits.filter((b) => b.age < b.ms);
  }
  draw(g: G) {
    for (const b of this.bits) {
      const p = b.age / b.ms;
      g.globalAlpha = b.k === 'text' ? Math.min(1, p / 0.08) * Math.min(1, (1 - p) / 0.3) : 1 - p * p;
      if (b.k === 'dot' || b.k === 'spark') { g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y, Math.max(0.01, b.s * (1 - 0.7 * p)), 0, TAU); g.fill(); }
      else if (b.k === 'shard') { g.fillStyle = b.c; g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.beginPath(); g.moveTo(-b.s, b.s * 0.6); g.lineTo(b.s, b.s * 0.3); g.lineTo(-b.s * 0.1, -b.s); g.fill(); g.restore(); }
      else if (b.k === 'ring') { g.strokeStyle = b.c; g.lineWidth = b.s * 0.16 * (1 - p) + 0.2; g.beginPath(); g.arc(b.x, b.y, b.s * (0.25 + 0.9 * (1 - (1 - p) ** 3)), 0, TAU); g.stroke(); }
      else {
        const z = p < 0.12 ? 0.5 + 5 * p : 1.1 - 0.1 * Math.min(1, (p - 0.12) * 6);
        g.font = `900 ${b.s * z}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = b.s * 0.22; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.65)'; g.strokeText(b.text!, b.x, b.y); g.fillStyle = b.c; g.fillText(b.text!, b.x, b.y);
      }
    }
    g.globalAlpha = 1;
  }
  /** 화면 흔들림만큼 옮긴다 (그리기 전에) */
  jolt(g: G) { if (this.shake > 0) g.translate(rnd(-1, 1) * this.shake, rnd(-1, 1) * this.shake); }
}

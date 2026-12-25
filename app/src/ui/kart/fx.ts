// 장보기 카트의 화려한 것: 튀는 조각 · 바퀴 자국 · 바닥 고리 · 만화 글자 · 꽃가루 · 불꽃놀이 · 꽃잎과 눈 · 양파 눈물.
// 셈(engine/kart)에는 아무 힘도 없다. 설정에서 연출을 「가볍게」 하면 이 파일의 것은 거의 안 나온다 (KartGame 이 부르지 않는다).
import type { Theme } from './themes';
import { FONT, TAU, blob } from './pics';
import { NEAR, depthOf, face, sideOf, sxOf, syOf, type Eye, type G, type P3 } from './view3d';

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; ms: number; of: number; r: number; c: string; down: number }
interface Ring { x: number; y: number; ms: number; of: number; r: number; c: string }
interface Word { x: number; y: number; z: number; ms: number; text: string; c: string; tilt: number }
interface Skid { a: P3; b: P3; ms: number }
interface Scrap { x: number; y: number; vx: number; vy: number; ms: number; c: string; spin: number }
interface Shell { x: number; y: number; ms: number; c: string; r: number }
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const BRIGHT = ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#da77f2', '#ffa94d', '#ffffff'];
const SKID_MS = 2_600;

export class Fx {
  private bits: Bit[] = []; private rings: Ring[] = []; private words: Word[] = []; private skids: Skid[] = []; private scraps: Scrap[] = []; private shells: Shell[] = []; private last = new Map<string, { a: P3; b: P3 }>(); private shellAt = 0;
  /** 화면이 번쩍 (0~1) */
  flash = 0; flashC = '255,255,255';
  step(dt: number, w: number, h: number): void {
    const s = dt / 1000; for (const b of this.bits) { b.ms += dt; b.x += b.vx * s; b.y += b.vy * s; b.z = Math.max(0.05, b.z + b.vz * s); b.vz -= b.down * s; } this.bits = this.bits.filter((b) => b.ms < b.of).slice(-160);
    for (const l of [this.rings, this.words, this.skids, this.shells]) for (const x of l) x.ms += dt; this.rings = this.rings.filter((x) => x.ms < x.of); this.words = this.words.filter((x) => x.ms < 850); this.skids = this.skids.filter((x) => x.ms < SKID_MS).slice(-140); this.shells = this.shells.filter((x) => x.ms < 1_300);
    for (const c of this.scraps) { c.ms += dt; c.vy += 420 * s; c.vy = Math.min(c.vy, 190); c.vx *= 1 - 0.9 * s; c.x += (c.vx + Math.sin(c.ms / 180 + c.spin) * 40) * s; c.y += c.vy * s; } this.scraps = this.scraps.filter((c) => c.ms < 4_500 && c.y < h + 20); this.flash = Math.max(0, this.flash - dt / 260); void w;
  }
  burst(x: number, y: number, z: number, c: string[], n: number, k = 1, down = 11): void { for (let i = 0; i < n; i++) { const a = Math.random() * TAU; const v = rnd(2, 7) * k; this.bits.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(1.5, 6.5) * k, ms: 0, of: rnd(420, 820), r: rnd(0.09, 0.22) * k, c: c[i % c.length], down }); } }
  /** 뒤로 흩날리는 조각 (빨라질 때) */
  trail(x: number, y: number, z: number, vx: number, vy: number, c: string): void { this.bits.push({ x: x + rnd(-0.3, 0.3), y: y + rnd(-0.3, 0.3), z, vx: vx + rnd(-1.4, 1.4), vy: vy + rnd(-1.4, 1.4), vz: rnd(0.4, 2.2), ms: 0, of: rnd(260, 480), r: rnd(0.1, 0.2), c, down: 2 }); }
  ring(x: number, y: number, c: string, r = 4, of = 420): void { this.rings.push({ x, y, ms: 0, of, r, c }); }
  word(x: number, y: number, z: number, text: string, c: string): void { this.words = [...this.words.filter((q) => q.text !== text || q.ms > 200), { x, y, z, ms: 0, text, c, tilt: rnd(-0.2, 0.2) }].slice(-5); }
  bang(rgb: string, k = 0.6): void { this.flash = k; this.flashC = rgb; }
  confetti(w: number, h: number, n = 90): void { for (let i = 0; i < n; i++) { const e = i % 2 ? 0 : w; this.scraps.push({ x: e, y: h * 0.62, vx: (e ? -1 : 1) * rnd(60, w * 0.95), vy: -rnd(260, h * 0.95), ms: 0, c: BRIGHT[i % BRIGHT.length], spin: Math.random() * TAU }); } }
  /** 하늘에 불꽃놀이: 부르는 동안 계속 터진다 (x 는 0~1, y 는 지평선 위 0~1) */
  fireworks(clock: number, every: number): void { if (clock < this.shellAt) return; this.shellAt = clock + rnd(every * 0.6, every * 1.4); this.shells.push({ x: rnd(0.08, 0.92), y: rnd(0.12, 0.72), ms: 0, c: BRIGHT[Math.floor(Math.random() * 6)], r: rnd(0.7, 1.2) }); }
  /** 미끄러지는 카트의 뒷바퀴 자국. on 이 아니면 줄을 끊는다 */
  skid(id: string, on: boolean, x: number, y: number, a: number): void {
    if (!on) { this.last.delete(id); return; } const c = Math.cos(a); const s = Math.sin(a); const P = (u: number): P3 => [x - c * 0.75 + s * u, y - s * 0.75 - c * u, 0.012]; const now = { a: P(-0.7), b: P(0.7) }; const was = this.last.get(id); if (was && Math.hypot(was.a[0] - now.a[0], was.a[1] - now.a[1]) < 0.7) return; if (was && Math.hypot(was.a[0] - now.a[0], was.a[1] - now.a[1]) < 4) this.skids.push({ a: was.a, b: now.a, ms: 0 }, { a: was.b, b: now.b, ms: 0 }); this.last.set(id, now);
  }

  /** 하늘 다음 · 바닥 앞 */
  sky(g: G, e: Eye): void { for (const s of this.shells) { const q = s.ms / 1_300; const x = s.x * e.w; const y = s.y * e.hy; const R = Math.min(e.w, e.h) * 0.17 * s.r * (1 - (1 - Math.min(1, q * 1.7)) ** 3); g.globalAlpha = Math.max(0, 1 - q * q); for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; for (const k of [1, 0.62]) blob(g, x + Math.cos(a) * R * k, y + Math.sin(a) * R * k + q * q * 26, (k === 1 ? 2.6 : 1.8) * s.r, i % 3 ? s.c : '#fff'); } if (q < 0.16) blob(g, x, y, 15 * s.r * (1 - q * 5), '#fff'); g.globalAlpha = 1; } }
  /** 바닥 위 · 서 있는 것 아래 */
  ground(g: G, e: Eye): void {
    for (const k of this.skids) { const f = depthOf(e, k.a[0], k.a[1]); if (f < -1 || f > 60) continue; const dx = k.b[0] - k.a[0]; const dy = k.b[1] - k.a[1]; const l = Math.hypot(dx, dy) || 1; const nx = (-dy / l) * 0.11; const ny = (dx / l) * 0.11; face(g, e, [[k.a[0] - nx, k.a[1] - ny, 0.012], [k.a[0] + nx, k.a[1] + ny, 0.012], [k.b[0] + nx, k.b[1] + ny, 0.012], [k.b[0] - nx, k.b[1] - ny, 0.012]], `rgba(25,20,35,${(0.5 * (1 - k.ms / SKID_MS)).toFixed(2)})`); }
    for (const r of this.rings) { const q = r.ms / r.of; const R = r.r * (1 - (1 - q) ** 2) + 0.4; const f = depthOf(e, r.x, r.y); if (f < NEAR + R * 0.3 || f > 70) continue; g.globalAlpha = 1 - q; face(g, e, Array.from({ length: 18 }, (_, i): P3 => [r.x + Math.cos((i / 18) * TAU) * R, r.y + Math.sin((i / 18) * TAU) * R, 0.03]), null, r.c, Math.max(1.5, (e.f / f) * 0.2 * (1 - q))); g.globalAlpha = 1; }
  }
  /** 서 있는 것 위 */
  world(g: G, e: Eye): void {
    for (const b of this.bits) { const d = depthOf(e, b.x, b.y); if (d < 0.6 || d > 80) continue; g.globalAlpha = Math.min(1, 2 * (1 - b.ms / b.of)); blob(g, sxOf(e, sideOf(e, b.x, b.y), d), syOf(e, b.z, d), Math.min(e.w * 0.018 + 3, (b.r * e.f) / d), b.c); } g.globalAlpha = 1;
    for (const w of this.words) { const d = depthOf(e, w.x, w.y); if (d < 1.5 || d > 70) continue; const q = w.ms / 850; const pop = q < 0.16 ? 0.4 + (q / 0.16) * 0.85 : 1.25 - Math.min(0.25, (q - 0.16) * 1.5); const z = Math.max(20, Math.min(62, (e.f / d) * 1.1)) * pop; g.save(); g.translate(Math.max(60, Math.min(e.w - 60, sxOf(e, sideOf(e, w.x, w.y), d))), syOf(e, w.z + q * 1.2, d)); g.rotate(w.tilt); g.globalAlpha = q > 0.7 ? (1 - q) / 0.3 : 1; g.font = `900 ${z}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = z * 0.24; g.strokeStyle = '#2b2136'; g.strokeText(w.text, 0, 0); g.fillStyle = w.c; g.fillText(w.text, 0, 0); g.restore(); }
  }
  /** 맨 위 */
  screen(g: G, w: number, h: number): void {
    if (this.flash > 0) { g.fillStyle = `rgba(${this.flashC},${(this.flash * 0.55).toFixed(2)})`; g.fillRect(-20, -20, w + 40, h + 40); }
    for (const c of this.scraps) { g.save(); g.translate(c.x, c.y); g.rotate(c.ms / 260 + c.spin); g.scale(1, Math.cos(c.ms / 120 + c.spin)); g.globalAlpha = Math.min(1, (4_500 - c.ms) / 800); g.fillStyle = c.c; g.fillRect(-4.5, -3, 9, 6); g.restore(); }
  }
}

/** 날리는 꽃잎 · 눈 · 반딧불. 카트가 빠를수록 옆으로 흩어진다 (자리는 시각에서 셈해서 기억할 것이 없다) */
export function drawAir(g: G, th: Theme, w: number, h: number, hy: number, clock: number, run: number, turn: number): void {
  if (!th.air) return; const n = th.air === 'snow' ? 46 : th.air === 'petal' ? 26 : 16;
  for (let i = 0; i < n; i++) {
    const q = ((run * (0.011 + (i % 5) * 0.002) + clock / (th.air === 'snow' ? 5_200 : 7_500) + i * 0.618) % 1 + 1) % 1; const a = i * 2.399 + 0.4; const r = (0.04 + q * q * 0.95) * Math.max(w, h) * 0.75; const x = w / 2 + Math.cos(a) * r - turn * 90 * q + Math.sin(clock / 700 + i) * 8; const y = hy + h * 0.08 + Math.sin(a) * r * 0.8 + q * 30; const z = 0.6 + q * 3.4; const al = Math.min(1, q * 4) * (1 - q * 0.45);
    if (th.air === 'snow') { g.globalAlpha = al * 0.9; blob(g, x, y, z, '#fff'); } else if (th.air === 'glow') { g.globalAlpha = al * (0.35 + 0.35 * Math.sin(clock / 260 + i * 2)); blob(g, x, y, z * 1.7, '#ffe066'); g.globalAlpha *= 0.35; blob(g, x, y, z * 4, '#ffe066'); }
    else { g.globalAlpha = al * 0.95; g.fillStyle = i % 3 ? '#ffc9da' : '#ff9fbe'; g.save(); g.translate(x, y); g.rotate(clock / 500 + i); g.beginPath(); g.ellipse(0, 0, z * 1.7, z * (0.5 + 0.45 * Math.abs(Math.sin(clock / 330 + i))), 0, 0, TAU); g.fill(); g.restore(); }
  }
  g.globalAlpha = 1;
}
/** 달리는 줄무늬와 가장자리 빛 */
export function drawSpeed(g: G, w: number, h: number, hy: number, clock: number, k: number, rgb: string): void {
  if (k <= 0.02) return; const R = Math.max(w, h); const cy = hy + h * 0.1; g.lineCap = 'round';
  for (let i = 0; i < 30; i++) { const a = i * 2.399; const q = (clock / (190 + (i % 4) * 40) + i * 0.37) % 1; const x = Math.cos(a) * w * 0.5; const y = Math.sin(a) * h * 0.52; const r0 = 0.55 + q * 0.5; const r1 = r0 + 0.1 + 0.16 * q; g.strokeStyle = `rgba(${i % 3 ? '255,255,255' : rgb},${(0.75 * k * Math.min(1, q * 3) * (1 - q * 0.4)).toFixed(2)})`; g.lineWidth = 1.4 + q * 3.4; g.beginPath(); g.moveTo(w / 2 + x * r0, cy + y * r0); g.lineTo(w / 2 + x * r1, cy + y * r1); g.stroke(); }
  const v = g.createRadialGradient(w / 2, h * 0.55, R * 0.3, w / 2, h * 0.55, R * 0.72); v.addColorStop(0, `rgba(${rgb},0)`); v.addColorStop(1, `rgba(${rgb},${(0.42 * k).toFixed(2)})`); g.fillStyle = v; g.fillRect(-20, -20, w + 40, h + 40);
}
/** 양파 눈물: 화면이 흐려지고 물방울이 흐른다. 가운데 길은 어렴풋이 보인다 */
export function drawTears(g: G, w: number, h: number, clock: number, left: number, full: boolean): void {
  const k = Math.min(1, left / 700); const v = g.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.12, w / 2, h * 0.45, Math.max(w, h) * 0.62); v.addColorStop(0, `rgba(226,244,255,${0.22 * k})`); v.addColorStop(0.5, `rgba(206,234,250,${0.6 * k})`); v.addColorStop(1, `rgba(180,220,245,${0.9 * k})`); g.fillStyle = v; g.fillRect(-20, -20, w + 40, h + 40); if (!full) return;
  for (let i = 0; i < 15; i++) { const x = ((i * 0.618) % 1) * w; const q = (clock / (1_300 + (i % 4) * 260) + i * 0.29) % 1; const y = q * h * 1.1 - 20; const r = 9 + (i % 4) * 5; g.globalAlpha = 0.65 * k; g.fillStyle = '#d6efff'; g.beginPath(); g.ellipse(x, y, r * 0.72, r * (1.1 + q * 0.7), 0, 0, TAU); g.fill(); blob(g, x - r * 0.22, y - r * 0.35, r * 0.2, '#fff'); } g.globalAlpha = 1;
}

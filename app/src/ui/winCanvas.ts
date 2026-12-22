// 승자 연출 그림: 칩이 날아가고 · 색종이 · 불꽃놀이 · 칩 비. 직접 그린 것만 쓴다 (남의 그림 없음).
// 모든 조각의 자리는 「시각 t 에 어디」로 바로 셈한다 → 폰이 느려서 화면을 몇 장 건너뛰어도 느려지지 않고, 같은 씨앗이면 같은 그림.
import { rngNext } from '../engine/rng';
import type { WinLevel } from '../engine/winShow';

export interface Pt { x: number; y: number }
export interface Scene {
  w: number;
  h: number;
  level: WinLevel;
  /** 연출 길이 (ms) */
  ms: number;
  /** me 금색 · other 이긴 사람 색 · split 민트 · caught 보라 */
  tone: 'me' | 'other' | 'split' | 'caught' | 'final';
  /** 이긴 사람 색 */
  color: string;
  stars: Pt[];
  /** 칩이 가는 길. n = 칩 수의 몫 */
  flows: { from: Pt; to: Pt }[];
  seed: number;
}
type Ctx2 = CanvasRenderingContext2D;
export type MakeCanvas = (w: number, h: number) => HTMLCanvasElement;

/** 단계마다 조각 수. 오래된 폰이면 그리는 쪽에서 반만 그린다 */
export const AMOUNT: Record<WinLevel, { chips: number; confetti: number; rain: number; fireworks: number; rays: boolean; edge: boolean }> = {
  1: { chips: 7, confetti: 0, rain: 0, fireworks: 0, rays: false, edge: false },
  2: { chips: 14, confetti: 14, rain: 0, fireworks: 0, rays: false, edge: false },
  3: { chips: 24, confetti: 56, rain: 0, fireworks: 0, rays: true, edge: false },
  4: { chips: 36, confetti: 96, rain: 0, fireworks: 3, rays: true, edge: true },
  5: { chips: 46, confetti: 120, rain: 44, fireworks: 6, rays: true, edge: true },
};

export const CHIP_COLORS = ['#2fb380', '#2f7de1', '#8a5cf0', '#f0533f', '#f2b01e'];
const PALETTE: Record<Scene['tone'], string[]> = {
  me: ['#ffe066', '#ff922b', '#ffffff', '#ff6b8b', '#63e6be'],
  final: ['#ffe066', '#ff922b', '#ffffff', '#ff6b8b', '#74c0fc'],
  other: ['#ffffff', '#ffe066', '#dee2e6'],
  split: ['#63e6be', '#c3fae8', '#ffffff', '#ffe066'],
  caught: ['#b197fc', '#845ef7', '#dee2e6'],
};

const TAU = Math.PI * 2;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const outCubic = (v: number) => 1 - (1 - v) ** 3;
const inOut = (v: number) => (v < 0.5 ? 2 * v * v : 1 - (2 - 2 * v) ** 2 / 2);

/** 배틀칩 한 닢 (옆 줄무늬 · 안쪽 테 · 별) */
export function chipSprite(mk: MakeCanvas, color: string): HTMLCanvasElement {
  const c = mk(64, 64);
  const g = c.getContext('2d') as Ctx2;
  g.translate(32, 32);
  g.fillStyle = 'rgba(0,0,0,.35)';
  g.beginPath(); g.arc(0, 2.5, 29, 0, TAU); g.fill();
  g.fillStyle = color;
  g.beginPath(); g.arc(0, 0, 28, 0, TAU); g.fill();
  g.fillStyle = '#fff';
  for (let i = 0; i < 8; i++) {
    g.beginPath(); g.arc(0, 0, 28, (i * TAU) / 8 - 0.17, (i * TAU) / 8 + 0.17); g.arc(0, 0, 21, (i * TAU) / 8 + 0.17, (i * TAU) / 8 - 0.17, true); g.fill();
  }
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2;
  g.beginPath(); g.arc(0, 0, 18.5, 0, TAU); g.stroke();
  const shine = g.createLinearGradient(-20, -24, 18, 24);
  shine.addColorStop(0, 'rgba(255,255,255,.5)'); shine.addColorStop(0.45, 'rgba(255,255,255,0)'); shine.addColorStop(1, 'rgba(0,0,0,.22)');
  g.fillStyle = shine; g.beginPath(); g.arc(0, 0, 28, 0, TAU); g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 5 : 11.5; const a = -Math.PI / 2 + (i * TAU) / 10; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.fill();
  return c;
}

/** 부드러운 빛 한 점 */
export function glowSprite(mk: MakeCanvas, color: string): HTMLCanvasElement {
  const c = mk(64, 64);
  const g = c.getContext('2d') as Ctx2;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(0.25, color); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.globalAlpha = 0.95; g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return c;
}

/** 이긴 사람 뒤에서 도는 빛살 */
function raySprite(mk: MakeCanvas, color: string): HTMLCanvasElement {
  const c = mk(320, 320);
  const g = c.getContext('2d') as Ctx2;
  g.translate(160, 160);
  g.fillStyle = color;
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12; const wide = i % 2 ? 0.07 : 0.13;
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 160, a - wide, a + wide); g.closePath(); g.fill();
  }
  g.globalCompositeOperation = 'destination-in';
  const r = g.createRadialGradient(0, 0, 18, 0, 0, 160);
  r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(0.22, 'rgba(0,0,0,.9)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(-160, -160, 320, 320);
  return c;
}

/** t(ms) 의 한 장면을 그린다. half 면 조각을 반만 (느린 폰) */
export type Draw = (g: Ctx2, t: number, half?: boolean) => void;

export function makeShow(sc: Scene, mk: MakeCanvas): Draw {
  let rs = (sc.seed >>> 0) || 1;
  const rnd = () => { const r = rngNext(rs); rs = r.state; return r.value; };
  const between = (a: number, b: number) => a + rnd() * (b - a);
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const { w, h, level, ms, stars } = sc;
  const n = AMOUNT[level];
  const small = Math.min(w, h);
  const colors = sc.tone === 'other' ? [sc.color, sc.color, ...PALETTE.other] : PALETTE[sc.tone];
  const main = sc.tone === 'other' ? sc.color : colors[0];
  const edge = sc.tone === 'other' ? '#ffe066' : main; // 이긴 사람 색이 빨강이면 경고처럼 보여서 가장자리는 늘 금색

  const chipImg = CHIP_COLORS.slice(0, Math.max(2, level)).map((c) => chipSprite(mk, c));
  const glow = colors.map((c) => glowSprite(mk, c));
  const rays = n.rays ? raySprite(mk, main) : null;
  const flowMs = Math.min(720, ms * 0.5);

  // ── 칩 날아가기: 처음 60% 동안 나눠서 출발 ──
  const count = sc.flows.length ? Math.max(n.chips, sc.flows.length * 2) : 0;
  const chips = Array.from({ length: count }, (_, i) => {
    const f = sc.flows[i % sc.flows.length];
    const dist = Math.hypot(f.to.x - f.from.x, f.to.y - f.from.y);
    return {
      f, at: (Math.max(0, ms * 0.72 - flowMs) * i) / count + between(0, 40), dur: flowMs * between(0.8, 1),
      img: pick(chipImg), size: between(20, 28) * (level >= 4 ? 1.15 : 1), lift: between(0.18, 0.42) * dist + 26, side: between(-40, 40),
      spin: between(1.5, 4), ox: between(-12, 12), oy: between(-9, 9), g: pick(glow),
    };
  });

  // ── 색종이: 3단계까지는 이긴 사람 자리에서, 4단계부터는 양쪽 아래에서 쏘아 올린다 ──
  const papers = Array.from({ length: n.confetti }, (_, i) => {
    const cannon = level >= 4 && i % 3 !== 0;
    const left = i % 2 === 0;
    const s = stars[i % Math.max(1, stars.length)] ?? { x: w / 2, y: h * 0.3 };
    const o = cannon ? { x: left ? -6 : w + 6, y: h * 0.86 } : s;
    const a = cannon ? (left ? between(-1.35, -0.75) : Math.PI + between(0.75, 1.35)) : between(-Math.PI, 0);
    const v = cannon ? between(1.2, 2.5) * h : between(0.35, 1) * small;
    return { o, vx: Math.cos(a) * v * (cannon ? 0.62 : 1), vy: Math.sin(a) * v, at: (cannon ? 260 : 120) + between(0, 160) + (cannon && level === 5 && i % 5 === 0 ? 1100 : 0), c: pick(colors), sw: between(5, 9), sh: between(8, 14), rot: between(0, TAU), spin: between(-7, 7), flip: between(4, 9), fall: between(70, 150) };
  });

  // ── 불꽃놀이: 화면 위쪽 절반, 카드가 적은 곳 ──
  const works = Array.from({ length: n.fireworks }, (_, i) => ({
    x: w * (0.14 + 0.72 * ((i * 0.618 + between(0, 0.15)) % 1)), y: h * between(0.1, 0.3), at: 420 + (i * Math.max(300, ms - 1500)) / Math.max(1, n.fireworks) + between(0, 120),
    r: small * between(0.2, 0.32), g: pick(glow), dots: Array.from({ length: 22 }, (_, k) => ({ a: (k * TAU) / 22 + between(-0.08, 0.08), v: k % 2 ? between(0.85, 1) : between(0.45, 0.6) })),
  }));

  // ── 칩 비 (잭팟) ──
  const rain = Array.from({ length: n.rain }, (_, i) => ({
    x: w * ((i * 0.618 + between(0, 0.06)) % 1), at: 500 + between(0, Math.max(200, ms - 1900)), dur: between(1000, 1500), size: between(16, 30), spin: between(1, 3), img: pick(chipImg), sway: between(-24, 24),
  }));

  const spark = (g: Ctx2, img: HTMLCanvasElement, x: number, y: number, size: number, alpha: number) => {
    if (alpha <= 0.02) return;
    g.globalAlpha = Math.min(1, alpha);
    g.drawImage(img, x - size / 2, y - size / 2, size, size);
  };
  const coin = (g: Ctx2, img: HTMLCanvasElement, x: number, y: number, size: number, turn: number, tilt: number, alpha: number) => {
    const sx = Math.max(0.16, Math.abs(Math.cos(turn)));
    const c = Math.cos(tilt); const s = Math.sin(tilt);
    g.globalAlpha = alpha;
    g.save();
    g.transform(c * sx, s * sx, -s, c, x, y);
    g.drawImage(img, -size / 2, -size / 2, size, size);
    g.restore();
  };

  return (g, t, half) => {
    const step = half ? 2 : 1;
    const end = clamp01((ms - t) / 320); // 끝날 때 부드럽게 사라진다
    if (end <= 0) return;

    // 가장자리 빛 (대박부터)
    if (n.edge) {
      const a = (0.34 + 0.22 * Math.sin(t / 130)) * clamp01(t / 260) * end;
      const d = small * 0.13;
      g.globalAlpha = a;
      for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, d, 0, 0, 0, d, h], [w, 0, w - d, 0, w - d, 0, d, h], [0, 0, 0, d, 0, 0, w, d], [0, h, 0, h - d, 0, h - d, w, d]]) {
        const l = g.createLinearGradient(x0, y0, x1, y1);
        l.addColorStop(0, edge); l.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = l; g.fillRect(rx, ry, rw, rh);
      }
    }

    // 이긴 사람 뒤 빛살과 물결
    for (const s of stars) {
      if (rays) {
        const size = small * (level === 5 ? 1.05 : level === 4 ? 0.85 : 0.62) * outCubic(clamp01(t / 420));
        g.globalAlpha = 0.34 * end;
        g.save(); g.translate(s.x, s.y); g.rotate(t / 1700); g.drawImage(rays, -size / 2, -size / 2, size, size); g.restore();
      }
      for (let i = 0; i < Math.min(3, level); i++) {
        const p = clamp01((t - 80 - i * 190) / 620);
        if (p <= 0 || p >= 1) continue;
        g.globalAlpha = (1 - p) * 0.8 * end; g.strokeStyle = main; g.lineWidth = 5 * (1 - p) + 1;
        g.beginPath(); g.arc(s.x, s.y, 20 + outCubic(p) * (34 + level * 14), 0, TAU); g.stroke();
      }
    }

    // 불꽃놀이
    for (const f of works) {
      const p = (t - f.at) / 1000;
      if (p < -0.28 || p > 1.05) continue;
      if (p < 0) { spark(g, f.g, f.x, f.y + (h * 0.45) * (-p / 0.28) ** 1.4, 12, 0.9 * end); continue; }
      if (p < 0.14) spark(g, f.g, f.x, f.y, f.r * 1.5 * (1 - p / 0.14), 0.8 * end);
      const d = outCubic(clamp01(p / 0.75));
      for (let k = 0; k < f.dots.length; k += step) {
        const o = f.dots[k];
        const fade = clamp01((1.02 - p) / 0.5) * (p > 0.55 && k % 3 === 0 ? 0.45 + 0.55 * Math.abs(Math.sin(t / 45 + k)) : 1);
        spark(g, f.g, f.x + Math.cos(o.a) * f.r * o.v * d, f.y + Math.sin(o.a) * f.r * o.v * d + 46 * p * p, 13 - 5 * p, fade * end);
      }
    }

    // 색종이
    for (let i = 0; i < papers.length; i += step) {
      const p = papers[i];
      const s = (t - p.at) / 1000;
      if (s <= 0) continue;
      const k = 2.6;
      const e = (1 - Math.exp(-k * s)) / k;
      const x = p.o.x + p.vx * e + Math.sin(s * 3 + p.rot) * 9;
      const y = p.o.y + p.fall * s + (p.vy - p.fall) * e;
      if (y > h + 20 || x < -20 || x > w + 20) continue;
      g.globalAlpha = clamp01(s / 0.08) * end; g.fillStyle = p.c;
      const flip = Math.cos(s * p.flip); const a = p.rot + s * p.spin; const c = Math.cos(a); const z = Math.sin(a);
      g.save(); g.transform(c, z, -z * flip, c * flip, x, y); g.fillRect(-p.sw / 2, -p.sh / 2, p.sw, p.sh); g.restore();
    }

    // 칩 비
    for (let i = 0; i < rain.length; i += step) {
      const r = rain[i];
      const p = (t - r.at) / r.dur;
      if (p <= 0 || p >= 1) continue;
      coin(g, r.img, r.x + r.sway * p, -30 + (h + 60) * (0.35 * p + 0.65 * p * p), r.size, r.spin * p * TAU, 0.3, 0.92 * end);
    }

    // 칩 날아가기 → 닿으면 반짝
    for (let i = 0; i < chips.length; i += step) {
      const c = chips[i];
      const p = (t - c.at) / c.dur;
      if (p <= 0) continue;
      const tx = c.f.to.x + c.ox; const ty = c.f.to.y + c.oy;
      if (p < 1) {
        const q = inOut(p);
        const mx = (c.f.from.x + tx) / 2 + c.side; const my = Math.min(c.f.from.y, ty) - c.lift;
        const u = 1 - q;
        const x = u * u * c.f.from.x + 2 * u * q * mx + q * q * tx;
        const y = u * u * c.f.from.y + 2 * u * q * my + q * q * ty;
        coin(g, c.img, x, y, c.size * (0.75 + 0.45 * Math.sin(p * Math.PI)), p * c.spin * Math.PI, c.side / 90, clamp01(p / 0.1) * end);
      } else {
        const a = (t - c.at - c.dur) / 260;
        if (a < 1) spark(g, c.g, tx, ty, 14 + 34 * a, (1 - a) * 0.9 * end);
      }
    }
    g.globalAlpha = 1;
  };
}

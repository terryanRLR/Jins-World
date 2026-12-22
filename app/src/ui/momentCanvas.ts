// 게임 중 연출 그림: 굴러가는 입체 주사위 · 날아가는 카드와 칩 · 불똥 · 자리 옆 짧은 말. 직접 그린 것만 쓴다.
// 조각마다 「시각 t 에 어디」로 바로 셈한다 → 폰이 느려서 몇 장 건너뛰어도 늦어지지 않는다.
import { isJoker, isRed, rankOf, RANK_LABEL, suitOf, SUIT_LABEL, COLOR_JOKER, type Card } from '../engine/cards';
import { BOUNCES } from '../engine/moments';
import { CHIP_COLORS, chipSprite, type MakeCanvas, type Pt } from './winCanvas';

type G = CanvasRenderingContext2D;
export interface Box { x: number; y: number; w: number; h: number }
/** 화면에 떠 있는 조각 하나. at 부터 ms 동안 */
export interface Piece { at: number; ms: number; draw: (g: G, p: number) => void }

const TAU = Math.PI * 2;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const outCubic = (v: number) => 1 - (1 - v) ** 3;
const inOut = (v: number) => (v < 0.5 ? 2 * v * v : 1 - (2 - 2 * v) ** 2 / 2);
const rnd = Math.random; // 그림에만 쓰는 무작위 (규칙 코드의 시드 난수와 상관없다)
const between = (a: number, b: number) => a + rnd() * (b - a);

// ═══ 미리 그려 두는 그림 ═══

const store = new Map<string, HTMLCanvasElement>();
const cached = (key: string, make: () => HTMLCanvasElement) => { let c = store.get(key); if (!c) { c = make(); store.set(key, c); } return c; };

function round(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

/** 카드 한 장 (앞면이면 숫자와 모양, 아니면 줄무늬 뒷면). 화면의 카드와 같은 색 */
function cardSprite(mk: MakeCanvas, c?: Card): HTMLCanvasElement {
  return cached(`c${c ?? 'b'}`, () => {
    const cv = mk(84, 120); const g = cv.getContext('2d') as G;
    round(g, 2, 2, 80, 116, 12); g.fillStyle = '#fff'; g.fill();
    if (c === undefined) {
      g.save(); round(g, 7, 7, 70, 106, 8); g.clip(); g.fillStyle = '#c92a2a'; g.fillRect(0, 0, 84, 120);
      g.strokeStyle = '#e8590c'; g.lineWidth = 6; g.globalAlpha = 0.55;
      for (let i = -120; i < 100; i += 16) { g.beginPath(); g.moveTo(i, 120); g.lineTo(i + 120, 0); g.stroke(); }
      g.restore();
      return cv;
    }
    g.fillStyle = isRed(c) ? '#c92a2a' : '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (isJoker(c)) {
      g.font = '900 44px sans-serif'; g.fillStyle = c === COLOR_JOKER ? '#7048e8' : '#333'; g.fillText('★', 42, 46);
      g.font = '900 19px sans-serif'; g.fillText('조커', 42, 88);
    } else {
      g.font = '900 46px sans-serif'; g.fillText(RANK_LABEL[rankOf(c)], 42, 40);
      g.font = '900 42px sans-serif'; g.fillText(SUIT_LABEL[suitOf(c)], 42, 86);
    }
    return cv;
  });
}

const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]],
  5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
};
/** 주사위 한 면 (밝기 셋) */
function faceSprite(mk: MakeCanvas, n: number, shade: number): HTMLCanvasElement {
  return cached(`d${n}${shade}`, () => {
    const cv = mk(64, 64); const g = cv.getContext('2d') as G;
    round(g, 0, 0, 64, 64, 9); g.fillStyle = ['#ffffff', '#dfe5e1', '#b9c3bd'][shade]; g.fill();
    g.fillStyle = n === 1 ? '#e03131' : '#222';
    for (const [x, y] of PIPS[n]) { g.beginPath(); g.arc(32 + x * 17, 32 + y * 17, n === 1 ? 9 : 6.5, 0, TAU); g.fill(); }
    return cv;
  });
}

// ═══ 조각 ═══

type V3 = [number, number, number];
/** 축 k(길이 1) 둘레로 a 만큼 돌린다 */
function turn(v: V3, k: V3, a: number): V3 {
  const c = Math.cos(a); const s = Math.sin(a); const d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c);
  return [v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d, v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d, v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d];
}

/** 구르다 n 이 앞을 보고 딱 서는 주사위. 마주 보는 면의 합은 7 */
export function die(mk: MakeCanvas, n: number, from: Pt, to: Box, at: number, ms: number): Piece {
  const near = [1, 2, 3, 4, 5, 6].filter((x) => x !== n && x !== 7 - n);
  const [r, u] = [near[0], near.find((x) => x !== near[0] && x !== 7 - near[0])!];
  const faces: [number, V3, V3, V3][] = [ // 눈 · 바깥쪽 · 그림의 오른쪽 · 그림의 아래쪽
    [n, [0, 0, 1], [1, 0, 0], [0, 1, 0]], [7 - n, [0, 0, -1], [-1, 0, 0], [0, 1, 0]],
    [r, [1, 0, 0], [0, 0, -1], [0, 1, 0]], [7 - r, [-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [u, [0, -1, 0], [1, 0, 0], [0, 0, 1]], [7 - u, [0, 1, 0], [1, 0, 0], [0, 0, -1]],
  ];
  const cx = to.x + to.w / 2; const cy = to.y + to.h / 2;
  const a = between(0, TAU); const z = between(-0.35, 0.35); const len = Math.hypot(1, z);
  const axis: V3 = [Math.cos(a) / len, Math.sin(a) / len, z / len];
  const spin = between(2.4, 3.6) * Math.PI * (rnd() < 0.5 ? 1 : -1);
  const high = Math.max(34, Math.min(90, Math.hypot(cx - from.x, cy - from.y) * 0.45)) * between(0.85, 1.15);
  return {
    at, ms,
    draw(g, p) {
      const q = outCubic(p);
      const k = BOUNCES.findIndex((b) => p <= b); const b0 = k <= 0 ? 0 : BOUNCES[k - 1]; const b1 = BOUNCES[Math.max(0, k)];
      const f = clamp01((p - b0) / (b1 - b0)); const up = 4 * f * (1 - f) * [1, 0.42, 0.16, 0.05][Math.max(0, k)];
      const x = from.x + (cx - from.x) * q; const ground = from.y + (cy - from.y) * q;
      const size = to.w * (1 + 0.34 * up + 0.12 * (1 - q)); const y = ground - high * up;
      g.globalAlpha = 0.3 * (1 - 0.6 * up); g.fillStyle = '#000';
      g.beginPath(); g.ellipse(x + 2, ground + to.h * 0.42, size * (0.56 - 0.18 * up), size * 0.16, 0, 0, TAU); g.fill();
      const ang = spin * (1 - p) ** 1.7;
      g.globalAlpha = 1;
      for (const [v, nn, ux, uy] of faces) {
        const d = turn(nn, axis, ang); if (d[2] <= 0.02) continue;
        const rx = turn(ux, axis, ang); const ry = turn(uy, axis, ang); const h = size / 2;
        g.save();
        g.transform(rx[0], rx[1], ry[0], ry[1], x + d[0] * h, y + d[1] * h);
        g.drawImage(faceSprite(mk, v, d[2] > 0.8 ? 0 : d[1] < -0.1 || d[2] > 0.5 ? 1 : 2), -h - 0.4, -h - 0.4, size + 0.8, size + 0.8);
        g.restore();
      }
    },
  };
}

/** 카드 한 장이 휙. face 가 없으면 뒷면 */
export function flyCard(mk: MakeCanvas, from: Pt, to: Pt, o: { at: number; ms: number; w: number; endW?: number; face?: Card; fade?: boolean; tilt?: number }): Piece {
  const img = cardSprite(mk, o.face); const spin = between(-1, 1) * 1.6; const tilt = o.tilt ?? between(-0.14, 0.14);
  const lift = Math.min(46, Math.hypot(to.x - from.x, to.y - from.y) * 0.16);
  return {
    at: o.at, ms: o.ms,
    draw(g, p) {
      const q = o.fade ? outCubic(p) : inOut(p); const w = o.w + ((o.endW ?? o.w) - o.w) * q;
      g.globalAlpha = Math.min(1, p / 0.12) * (o.fade ? 1 - p ** 2 : 1);
      g.save(); g.translate(from.x + (to.x - from.x) * q, from.y + (to.y - from.y) * q - lift * Math.sin(Math.PI * q)); g.rotate(spin * (1 - q) + tilt * q);
      const s = 1 + 0.22 * Math.sin(Math.PI * q);
      g.drawImage(img, (-w * s) / 2, (-w * s * 120) / 84 / 2, w * s, (w * s * 120) / 84); g.restore();
    },
  };
}

/** 배틀칩 한 닢 */
export function flyChip(mk: MakeCanvas, from: Pt, to: Pt, at: number, ms: number, i: number): Piece {
  const img = cached(`p${i % CHIP_COLORS.length}`, () => chipSprite(mk, CHIP_COLORS[i % CHIP_COLORS.length]));
  const end = { x: to.x + between(-20, 20), y: to.y + between(-8, 8) }; const lift = between(20, 54); const size = between(20, 26); const spin = between(1, 2.5);
  return {
    at, ms: ms + 180,
    draw(g, p0) {
      const p = clamp01((p0 * (ms + 180)) / ms); const q = inOut(p); const fade = clamp01((1 - p0) * 5);
      const flat = p < 1 ? Math.max(0.2, Math.abs(Math.cos(p * spin * Math.PI))) : 1;
      g.globalAlpha = Math.min(1, p / 0.1) * fade;
      g.save(); g.translate(from.x + (end.x - from.x) * q, from.y + (end.y - from.y) * q - lift * Math.sin(Math.PI * q)); g.scale(1, flat);
      g.drawImage(img, -size / 2, -size / 2, size, size); g.restore();
    },
  };
}

/** 톡 닿은 자리의 물결 */
export function ring(c: Pt, color: string, at: number, r = 44): Piece {
  return { at, ms: 380, draw(g, p) { g.globalAlpha = (1 - p) * 0.75; g.strokeStyle = color; g.lineWidth = 5 * (1 - p) + 1; g.beginPath(); g.arc(c.x, c.y, 10 + r * outCubic(p), 0, TAU); g.stroke(); } };
}

/** 사방으로 튀는 조각 (불똥 · 깨진 조각) */
export function burst(c: Pt, colors: string[], n: number, at: number, r = 70, shard = false): Piece {
  const bits = Array.from({ length: n }, (_, i) => ({ a: (i * TAU) / n + between(-0.25, 0.25), v: between(0.45, 1) * r, s: shard ? between(6, 13) : between(3, 6), c: colors[i % colors.length], w: between(-6, 6) }));
  return {
    at, ms: shard ? 620 : 460,
    draw(g, p) {
      const q = outCubic(p); g.globalAlpha = 1 - p * p;
      for (const b of bits) {
        const x = c.x + Math.cos(b.a) * b.v * q; const y = c.y + Math.sin(b.a) * b.v * q + (shard ? 70 : 24) * p * p;
        g.fillStyle = b.c;
        if (shard) { g.save(); g.translate(x, y); g.rotate(b.w * p); g.beginPath(); g.moveTo(-b.s, b.s * 0.6); g.lineTo(b.s * 0.9, b.s * 0.3); g.lineTo(-b.s * 0.1, -b.s); g.fill(); g.restore(); }
        else { g.beginPath(); g.arc(x, y, b.s * (1 - 0.6 * p), 0, TAU); g.fill(); }
      }
    },
  };
}

/** 휙 날아가는 칼바람 (공격) */
export function slash(from: Pt, to: Pt, color: string, at: number): Piece {
  const a = Math.atan2(to.y - from.y, to.x - from.x); const len = Math.hypot(to.x - from.x, to.y - from.y);
  return {
    at, ms: 300,
    draw(g, p) {
      const head = len * outCubic(clamp01(p * 1.5)); const tail = len * outCubic(clamp01(p * 1.5 - 0.5));
      g.globalAlpha = 1 - p * p; g.save(); g.translate(from.x, from.y); g.rotate(a);
      for (const [w, c] of [[15, color], [6, '#fff']] as const) { g.fillStyle = c; g.beginPath(); g.moveTo(tail, 0); g.quadraticCurveTo((head + tail) / 2, -w, head + 12, 0); g.quadraticCurveTo((head + tail) / 2, w * 0.45, tail, 0); g.fill(); }
      g.restore();
    },
  };
}

/** 자리 옆에 떠오르는 짧은 말. 화면 밖으로 안 나가게 W 안에 맞춘다 */
export function tag(c: Pt, text: string, color: string, at: number, W: number, still = false): Piece {
  let w = 0;
  return {
    at, ms: 950,
    draw(g, p) {
      g.font = '900 19px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      w ||= g.measureText(text).width + 24;
      const x = Math.min(W - w / 2 - 4, Math.max(w / 2 + 4, c.x)); const y = Math.max(22, c.y - 30 - (still ? 6 : 16 * outCubic(p)));
      const s = still ? 1 : p < 0.16 ? 0.5 + 3.4 * p : 1 + 0.05 * Math.max(0, 1 - (p - 0.16) * 8);
      g.globalAlpha = clamp01(p / 0.08) * clamp01((1 - p) / 0.22);
      g.save(); g.translate(x, y); g.scale(s, s);
      round(g, -w / 2, -17, w, 34, 17); g.fillStyle = color; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
      g.fillStyle = '#fff'; g.fillText(text, 0, 1); g.restore();
    },
  };
}

// ⛳ 미니 골프 (오빠가 고름 2026-12-23): 뒤로 당겼다 놓아서 공을 굴리고, 벽에 튕겨 구멍에 넣는다. 적게 치는 사람이 위.
// 각자 폰에서 한다. 같은 시드면 모두 같은 홀을 같은 차례로 치고, 움직이는 문과 풍차도 go 시작부터 똑같이 돈다.
// 홀은 모두 우리가 직접 놓았다 (100 × 140 칸, 아래에서 위로). 시드가 좌우를 뒤집어서 같은 홀도 다르게 보인다.
// 2026-12-29 에 더한 홀의 파는 사람처럼 조금 떨리는 손으로 마흔 번 쳐 본 평균에 맞췄고, 그 안에 꼭 들어가는지는 모든 홀을 시험이 찾아본다.
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import { picker, type Pick } from './pick';

export const GW = 100;
export const GH = 140;
export const BALL = 2.1;
/** 벽의 반 두께 */
export const WALL = 1.6;
/** 가장 센 힘의 빠르기 · 잔디와 모래에서 느려지는 정도 · 벽에 튕기고 남는 빠르기 */
export const SPEED = 128;
export const GRASS = 46;
export const SANDY = 190;
export const WALL_BOUNCE = 0.78;
export const DOT_BOUNCE = 1.02;
export const POW_MIN = 6;
export const STEP_MS = 4;
/** 한 홀에 많아야 이만큼. 이만큼 치고도 못 넣으면 다음 홀로 */
export const SHOT_MAX = 8;

type L4 = [number, number, number, number];
/** slide: 벽이 (dx, dy) 만큼 왔다 갔다. spin: 가운데에서 도는 막대 (r 은 반 길이) */
export type Gate = { k: 'slide'; at: L4; dx: number; dy: number; ms: number; off?: number } | { k: 'spin'; x: number; y: number; r: number; ms: number };
export interface Hole {
  name: string; par: number; tee: [number, number]; cup: [number, number];
  walls?: L4[]; /** 통통 튕기는 방울 [x, y, 반지름] */ dots?: [number, number, number][];
  /** 모래 · 연못: 둥근 자리 [x, y, 가로 반, 세로 반] */ sand?: L4[]; water?: L4[];
  /** 비탈 [x, y, 너비, 높이, 미는 힘 x, y] */ slopes?: [number, number, number, number, number, number][];
  gates?: Gate[];
}

const EASY: Hole[] = [
  { name: '첫 나들이', par: 2, tee: [50, 124], cup: [50, 24], walls: [[0, 78, 34, 78], [66, 78, 100, 78]] },
  { name: '꺾인 길', par: 2, tee: [22, 122], cup: [24, 24], walls: [[0, 70, 58, 70]] },
  { name: '통통 방울', par: 2, tee: [50, 124], cup: [50, 20], dots: [[50, 74, 8], [24, 50, 6], [76, 50, 6]] },
  { name: '모래 웅덩이', par: 2, tee: [50, 124], cup: [50, 24], sand: [[50, 66, 24, 13]] },
  { name: '깔때기', par: 2, tee: [24, 122], cup: [50, 18], walls: [[0, 62, 38, 36], [100, 62, 62, 36]] },
  { name: '동그란 연못', par: 2, tee: [50, 124], cup: [50, 24], water: [[50, 72, 18, 12]] },
  { name: '대문', par: 2, tee: [76, 122], cup: [24, 22], walls: [[0, 58, 40, 58], [64, 58, 100, 58]] },
  { name: '미끄럼틀', par: 2, tee: [50, 124], cup: [50, 22], slopes: [[28, 48, 44, 40, 0, -26]] },
  { name: '방울 대문', par: 2, tee: [36, 124], cup: [62, 22], dots: [[28, 72, 9], [74, 72, 9]] },
  { name: '모래 두 접시', par: 2, tee: [30, 124], cup: [74, 22], sand: [[28, 62, 17, 11], [76, 70, 15, 10]] },
  { name: '말굽길', par: 3, tee: [24, 120], cup: [76, 116], walls: [[50, 66, 50, 140]] },
  { name: '세모 지붕', par: 2, tee: [50, 124], cup: [50, 24], walls: [[28, 66, 50, 46], [50, 46, 72, 66]] },
  { name: '구석 연못 둘', par: 2, tee: [24, 122], cup: [78, 24], water: [[24, 46, 15, 12], [80, 92, 14, 12]] },
  { name: '꽃병', par: 2, tee: [70, 122], cup: [50, 20], walls: [[34, 10, 34, 40], [66, 10, 66, 40], [34, 40, 20, 56], [66, 40, 80, 56]] },
  { name: '방울 사다리', par: 2, tee: [78, 122], cup: [24, 22], dots: [[78, 86, 6], [50, 62, 7], [26, 46, 6]] },
  { name: '옆바람', par: 2, tee: [62, 124], cup: [42, 24], slopes: [[0, 56, 100, 32, 16, 0]] },
];
const NORMAL: Hole[] = [
  { name: '지그재그', par: 3, tee: [20, 124], cup: [80, 20], walls: [[0, 94, 62, 94], [38, 52, 100, 52]] },
  { name: '풍차 마을', par: 2, tee: [50, 124], cup: [50, 22], walls: [[0, 72, 25, 72], [75, 72, 100, 72]], gates: [{ k: 'spin', x: 50, y: 72, r: 20, ms: 3_600 }] },
  { name: '미닫이문', par: 2, tee: [50, 124], cup: [50, 22], walls: [[0, 66, 30, 66], [70, 66, 100, 66]], gates: [{ k: 'slide', at: [32, 66, 50, 66], dx: 18, dy: 0, ms: 2_600 }] },
  { name: '비탈길', par: 2, tee: [70, 124], cup: [26, 22], slopes: [[0, 48, 100, 40, 30, 0]] },
  { name: '징검다리', par: 3, tee: [50, 124], cup: [50, 18], water: [[22, 76, 20, 13], [78, 76, 20, 13]], dots: [[50, 42, 6]] },
  { name: '모래와 방울', par: 2, tee: [20, 122], cup: [80, 22], sand: [[54, 62, 20, 12]], dots: [[30, 84, 6], [74, 88, 6], [56, 36, 6]] },
  { name: '달팽이집', par: 5, tee: [14, 126], cup: [51, 62], walls: [[28, 34, 28, 140], [28, 34, 74, 34], [74, 34, 74, 94]] },
  { name: '깔때기 연못', par: 2, tee: [50, 124], cup: [50, 18], walls: [[22, 44, 40, 34], [78, 44, 60, 34]], water: [[50, 78, 22, 9]] },
  { name: '쌍둥이 연못', par: 2, tee: [28, 124], cup: [72, 20], water: [[24, 72, 22, 14], [84, 72, 13, 14]] },
  { name: '회전문', par: 3, tee: [26, 122], cup: [74, 22], walls: [[0, 62, 32, 62], [68, 62, 100, 62]], gates: [{ k: 'spin', x: 50, y: 62, r: 13, ms: 3_200 }] },
  { name: '꼬부랑길', par: 5, tee: [16, 20], cup: [84, 120], walls: [[34, 0, 34, 96], [66, 44, 66, 140]] },
  { name: '오르막', par: 2, tee: [44, 124], cup: [64, 20], slopes: [[0, 58, 100, 32, 0, 20]], sand: [[26, 42, 14, 9]] },
  { name: '방울 골목', par: 2, tee: [50, 124], cup: [50, 18], walls: [[34, 34, 34, 92], [66, 34, 66, 92]], dots: [[50, 64, 7], [50, 38, 5]] },
  { name: '미닫이 두 짝', par: 2, tee: [50, 124], cup: [50, 22], walls: [[0, 64, 16, 64], [84, 64, 100, 64]], gates: [{ k: 'slide', at: [18, 64, 34, 64], dx: 14, dy: 0, ms: 3_000 }, { k: 'slide', at: [82, 64, 66, 64], dx: -14, dy: 0, ms: 3_000 }] },
  { name: '섬마을', par: 3, tee: [50, 126], cup: [50, 28], water: [[20, 34, 14, 16], [80, 34, 14, 16], [50, 66, 17, 8]] },
  { name: '바둑돌 밭', par: 3, tee: [50, 124], cup: [50, 20], dots: [[30, 92, 5], [50, 92, 5], [70, 92, 5], [40, 68, 5], [60, 68, 5], [28, 44, 5], [50, 44, 5], [72, 44, 5]] },
  { name: '흔들 비탈', par: 2, tee: [50, 124], cup: [50, 20], slopes: [[0, 82, 100, 24, 24, 0], [0, 42, 100, 24, -24, 0]] },
  { name: '우물 안', par: 2, tee: [50, 124], cup: [50, 54], walls: [[32, 68, 68, 68], [32, 40, 32, 68], [68, 40, 68, 68]] },
  { name: '외나무다리', par: 2, tee: [24, 122], cup: [50, 20], water: [[22, 70, 21, 20], [78, 70, 21, 20]] },
  { name: '엇갈린 담', par: 4, tee: [18, 124], cup: [20, 22], walls: [[0, 100, 44, 100], [56, 76, 100, 76], [0, 52, 44, 52]] },
];
const HARD: Hole[] = [
  { name: '쌍둥이 풍차', par: 3, tee: [50, 124], cup: [50, 20], walls: [[44, 74, 56, 74]], gates: [{ k: 'spin', x: 24, y: 74, r: 18, ms: 3_000 }, { k: 'spin', x: 76, y: 74, r: 18, ms: 2_600 }], dots: [[50, 44, 6]] },
  { name: '연못 돌아가기', par: 3, tee: [80, 124], cup: [76, 26], water: [[64, 74, 40, 13]], sand: [[14, 44, 13, 10]] },
  { name: '문 둘', par: 3, tee: [50, 126], cup: [50, 18], walls: [[0, 92, 26, 92], [74, 92, 100, 92], [0, 54, 26, 54], [74, 54, 100, 54]], gates: [{ k: 'slide', at: [28, 92, 48, 92], dx: 24, dy: 0, ms: 2_300 }, { k: 'slide', at: [28, 54, 48, 54], dx: 24, dy: 0, ms: 2_900, off: 0.5 }] },
  { name: '비탈과 연못', par: 2, tee: [30, 124], cup: [28, 20], slopes: [[0, 44, 100, 46, 38, 0]], water: [[92, 64, 12, 22]] },
  { name: '방울 숲', par: 3, tee: [50, 126], cup: [50, 18], dots: [[50, 98, 6], [26, 82, 6], [74, 82, 6], [50, 66, 6], [26, 48, 6], [74, 48, 6], [50, 36, 5]] },
  { name: '바늘구멍', par: 4, tee: [20, 124], cup: [84, 20], walls: [[0, 86, 42, 86], [58, 86, 100, 86], [18, 50, 100, 50]], sand: [[50, 68, 12, 7]] },
  { name: '미로', par: 4, tee: [16, 126], cup: [16, 20], walls: [[0, 104, 72, 104], [28, 74, 100, 74], [0, 44, 72, 44]], gates: [{ k: 'slide', at: [86, 44, 86, 60], dx: 0, dy: -30, ms: 2_800 }] },
  { name: '풍차 셋', par: 3, tee: [50, 126], cup: [50, 20], gates: [{ k: 'spin', x: 50, y: 94, r: 17, ms: 3_200 }, { k: 'spin', x: 24, y: 58, r: 15, ms: 2_600 }, { k: 'spin', x: 76, y: 58, r: 15, ms: 2_900 }] },
  { name: '섬 건너기', par: 3, tee: [50, 126], cup: [50, 18], water: [[50, 92, 30, 9], [16, 54, 18, 10], [84, 54, 18, 10]], dots: [[50, 54, 6]] },
  { name: '소라껍데기', par: 5, tee: [86, 18], cup: [50, 76], walls: [[70, 0, 70, 106], [30, 106, 70, 106], [30, 46, 30, 106]] },
  { name: '얼음 미끄럼', par: 3, tee: [22, 126], cup: [80, 20], slopes: [[0, 74, 50, 34, 0, -34], [50, 40, 50, 36, -28, 0]], water: [[16, 52, 16, 9]], walls: [[42, 32, 100, 32]] },
  { name: '엇박자 문', par: 4, tee: [40, 126], cup: [60, 18], walls: [[0, 96, 20, 96], [62, 96, 100, 96], [0, 56, 38, 56], [80, 56, 100, 56]], gates: [{ k: 'slide', at: [22, 96, 40, 96], dx: 20, dy: 0, ms: 2_300 }, { k: 'slide', at: [40, 56, 58, 56], dx: 20, dy: 0, ms: 2_800, off: 0.4 }] },
  { name: '물레방아', par: 3, tee: [30, 124], cup: [66, 20], water: [[15, 70, 18, 11], [85, 70, 18, 11]], gates: [{ k: 'spin', x: 50, y: 70, r: 9, ms: 2_600 }] },
  { name: '통통 대포', par: 3, tee: [50, 126], cup: [50, 16], dots: [[50, 82, 11], [20, 58, 9], [80, 58, 9], [50, 38, 7]] },
  { name: '사막', par: 3, tee: [30, 124], cup: [72, 20], sand: [[34, 88, 24, 11], [78, 64, 20, 12], [32, 42, 22, 11]], dots: [[62, 38, 5], [84, 38, 5]] },
  { name: '바늘귀 둘', par: 4, tee: [80, 124], cup: [22, 18], walls: [[0, 94, 16, 94], [36, 94, 100, 94], [0, 52, 64, 52], [84, 52, 100, 52]], sand: [[50, 73, 14, 8]] },
  { name: '절벽길', par: 3, tee: [20, 124], cup: [22, 22], slopes: [[0, 48, 72, 52, 30, 0]], water: [[88, 74, 11, 28]], walls: [[0, 36, 52, 36]] },
  { name: '열쇠 구멍', par: 3, tee: [24, 124], cup: [80, 22], walls: [[0, 54, 41, 54], [59, 54, 100, 54], [41, 54, 41, 34], [59, 54, 59, 34]], dots: [[50, 78, 6]] },
  { name: '시소 언덕', par: 2, tee: [76, 124], cup: [74, 20], slopes: [[0, 56, 50, 44, 0, -30], [50, 56, 50, 44, 0, 34]], walls: [[50, 56, 50, 100]], gates: [{ k: 'slide', at: [36, 36, 58, 36], dx: 32, dy: 0, ms: 2_600 }] },
  { name: '빗자루 둘', par: 2, tee: [50, 126], cup: [50, 18], gates: [{ k: 'slide', at: [14, 84, 40, 84], dx: 46, dy: 0, ms: 3_000 }, { k: 'slide', at: [60, 52, 86, 52], dx: -46, dy: 0, ms: 2_600 }], dots: [[50, 34, 5]] },
];
export const HOLES: Record<MiniLevel, Hole[]> = { easy: EASY, normal: NORMAL, hard: HARD };

const PLAN: Record<MiniLevel, { n: number; ms: number; cup: number; catch: number; peek: number }> = {
  easy: { n: 4, ms: 100_000, cup: 4.8, catch: 96, peek: 1 }, normal: { n: 5, ms: 120_000, cup: 4.1, catch: 80, peek: 0.62 }, hard: { n: 5, ms: 120_000, cup: 3.6, catch: 64, peek: 0.36 },
};
/** n 홀 수 · cup 구멍 반지름 · catch 이보다 빠르면 구멍을 지나친다 · peek 미리 보이는 길(갈 거리의 몇 배) */
export const golfPlan = (lv: MiniLevel) => PLAN[lv];

const flip4 = (v: L4): L4 => [GW - v[0], v[1], GW - v[2], v[3]]; const flipOval = (v: L4): L4 => [GW - v[0], v[1], v[2], v[3]];
export const mirrorHole = (h: Hole): Hole => ({
  ...h, tee: [GW - h.tee[0], h.tee[1]], cup: [GW - h.cup[0], h.cup[1]], walls: h.walls?.map(flip4), dots: h.dots?.map(([x, y, r]) => [GW - x, y, r]), sand: h.sand?.map(flipOval), water: h.water?.map(flipOval),
  slopes: h.slopes?.map(([x, y, w, t, ax, ay]) => [GW - x - w, y, w, t, -ax, ay]), gates: h.gates?.map((g) => (g.k === 'spin' ? { ...g, x: GW - g.x } : { ...g, at: flip4(g.at), dx: -g.dx })),
});
/** 이번 판의 홀들: 난이도 묶음에서 섞어 뽑고, 쉬운 홀(파가 작은 홀)부터 */
export function golfSet(seed: number, lv: MiniLevel): Hole[] {
  const p = picker(seed); return p.shuffle(HOLES[lv]).slice(0, PLAN[lv].n).map((h) => (p.chance(0.5) ? mirrorHole(h) : h)).sort((a, b) => a.par - b.par);
}
/** 그 시드로 나오는 홀의 번호 (golfSet 과 같은 섞기). 요즘 나온 홀을 피할 때 본다 */
export const golfPicks = (seed: number, lv: MiniLevel): number[] => picker(seed).shuffle(HOLES[lv].map((_, i) => i)).slice(0, PLAN[lv].n);

/** 바깥 울타리 */
const FENCE: L4[] = [[0, 0, GW, 0], [GW, 0, GW, GH], [GW, GH, 0, GH], [0, GH, 0, 0]];
/** 움직이는 것이 t(ms) 에 있는 자리 */
export function gateAt(g: Gate, t: number): L4 {
  const ph = (((t / g.ms + (g.k === 'slide' ? g.off ?? 0 : 0)) % 1) + 1) % 1;
  if (g.k === 'spin') { const a = ph * Math.PI * 2; const x = Math.cos(a) * g.r; const y = Math.sin(a) * g.r; return [g.x - x, g.y - y, g.x + x, g.y + y]; }
  // 부드럽게 갔다가 온다
  const u = (1 - Math.cos(ph * Math.PI * 2)) / 2; return [g.at[0] + g.dx * u, g.at[1] + g.dy * u, g.at[2] + g.dx * u, g.at[3] + g.dy * u];
}
export const inOval = (v: L4, x: number, y: number) => { const dx = (x - v[0]) / v[2]; const dy = (y - v[1]) / v[3]; return dx * dx + dy * dy < 1; };

export interface Ball { x: number; y: number; vx: number; vy: number }
export type GolfEvent = { type: 'wall'; v: number; x: number; y: number } | { type: 'dot'; i: number; x: number; y: number } | { type: 'sand' } | { type: 'water'; x: number; y: number } | { type: 'rim' } | { type: 'cup'; v: number } | { type: 'stop' };
export const isMoving = (b: Ball) => b.vx !== 0 || b.vy !== 0;
export function strike(b: Ball, dx: number, dy: number, pow: number) { const l = Math.hypot(dx, dy) || 1; const v = (SPEED * Math.max(POW_MIN, Math.min(100, pow))) / 100; b.vx = (dx / l) * v; b.vy = (dy / l) * v; }

/** 선에서 가장 가까운 점까지: 닿았으면 밀어내고 튕긴다 */
function bump(b: Ball, w: L4, thick: number, keep: number): number {
  const ex = w[2] - w[0]; const ey = w[3] - w[1]; const l2 = ex * ex + ey * ey; const t = l2 > 0 ? Math.max(0, Math.min(1, ((b.x - w[0]) * ex + (b.y - w[1]) * ey) / l2)) : 0;
  const dx = b.x - (w[0] + ex * t); const dy = b.y - (w[1] + ey * t); const d = Math.sqrt(dx * dx + dy * dy); const r = BALL + thick; if (d >= r || d < 1e-6) return 0;
  const nx = dx / d; const ny = dy / d; b.x += nx * (r - d); b.y += ny * (r - d); const v = b.vx * nx + b.vy * ny; if (v >= 0) return 0; b.vx -= (1 + keep) * v * nx; b.vy -= (1 + keep) * v * ny; return -v;
}
/** 4ms 한 걸음. t 는 go 시작부터 ms. 공이 서거나 빠지면 그 일이 나온다 */
export function golfStep(h: Hole, lv: MiniLevel, b: Ball, t: number, sink: { sand: boolean; rim: number }): GolfEvent[] {
  const out: GolfEvent[] = []; const s = STEP_MS / 1000; const P = PLAN[lv]; let v = Math.hypot(b.vx, b.vy); if (v === 0) return out;
  const sand = !!h.sand?.some((o) => inOval(o, b.x, b.y)); if (sand && !sink.sand) out.push({ type: 'sand' }); sink.sand = sand;
  let slope = false; for (const [x, y, w, k, ax, ay] of h.slopes ?? []) if (b.x > x && b.x < x + w && b.y > y && b.y < y + k) { b.vx += ax * s; b.vy += ay * s; slope = true; }
  v = Math.hypot(b.vx, b.vy); const slow = (sand ? SANDY : GRASS) * s; if (v <= slow) { b.vx = 0; b.vy = 0; if (!slope || v <= slow) out.push({ type: 'stop' }); return out; }
  b.vx *= (v - slow) / v; b.vy *= (v - slow) / v; b.x += b.vx * s; b.y += b.vy * s;
  const hit = (w: L4, thick: number) => { const k = bump(b, w, thick, WALL_BOUNCE); if (k > 4) out.push({ type: 'wall', v: k, x: b.x, y: b.y }); };
  for (const w of FENCE) hit(w, 0); for (const w of h.walls ?? []) hit(w, WALL); for (const g of h.gates ?? []) hit(gateAt(g, t), WALL);
  h.dots?.forEach(([x, y, r], i) => { const k = bump(b, [x, y, x, y], r, DOT_BOUNCE); if (k > 3) out.push({ type: 'dot', i, x: b.x, y: b.y }); });
  if (h.water?.some((o) => inOval(o, b.x, b.y))) { out.push({ type: 'water', x: b.x, y: b.y }); b.vx = 0; b.vy = 0; return out; }
  const cx = h.cup[0] - b.x; const cy = h.cup[1] - b.y; const d = Math.hypot(cx, cy); v = Math.hypot(b.vx, b.vy);
  if (d < P.cup) {
    if (v < P.catch) { b.x = h.cup[0]; b.y = h.cup[1]; b.vx = 0; b.vy = 0; out.push({ type: 'cup', v }); return out; }
    // 너무 빠르면 테두리에 걸려 조금 휘고 느려진다
    if (sink.rim <= 0) { out.push({ type: 'rim' }); b.vx = b.vx * 0.86 + (cx / Math.max(d, 0.5)) * 7; b.vy = b.vy * 0.86 + (cy / Math.max(d, 0.5)) * 7; } sink.rim = 60;
  } else sink.rim -= 1;
  return out;
}
/** 서 있는 공을 움직이는 문이 밀고 지나간다. 밀렸으면 true */
export function shove(h: Hole, b: Ball, t: number): boolean {
  const x = b.x; const y = b.y; for (const g of h.gates ?? []) bump(b, gateAt(g, t), WALL, 0); for (const w of h.walls ?? []) bump(b, w, WALL, 0);
  b.x = Math.max(BALL, Math.min(GW - BALL, b.x)); b.y = Math.max(BALL, Math.min(GH - BALL, b.y)); b.vx = 0; b.vy = 0; return b.x !== x || b.y !== y;
}
/** 멈출 때까지 한 번에 굴려 본다 (NPC 흉내와 시험). 물에 빠지면 치던 자리로 */
export function rollOut(h: Hole, lv: MiniLevel, from: { x: number; y: number }, dx: number, dy: number, pow: number, t: number): { x: number; y: number; in: boolean; wet: boolean; ms: number } {
  const b: Ball = { x: from.x, y: from.y, vx: 0, vy: 0 }; strike(b, dx, dy, pow); const sink = { sand: false, rim: 0 };
  for (let ms = 0; ms < 12_000; ms += STEP_MS) for (const e of golfStep(h, lv, b, t + ms, sink)) { if (e.type === 'cup') return { x: b.x, y: b.y, in: true, wet: false, ms }; if (e.type === 'water') return { x: from.x, y: from.y, in: false, wet: true, ms }; if (e.type === 'stop') return { x: b.x, y: b.y, in: false, wet: false, ms }; }
  return { x: b.x, y: b.y, in: false, wet: false, ms: 12_000 };
}
/** 미리 보이는 길: 가만히 있는 벽과 방울에 튕기는 것까지 */
export function peekPath(h: Hole, lv: MiniLevel, from: { x: number; y: number }, dx: number, dy: number, pow: number, t: number): [number, number][] {
  const b: Ball = { x: from.x, y: from.y, vx: 0, vy: 0 }; strike(b, dx, dy, pow); const v = Math.hypot(b.vx, b.vy); const far = Math.min(150, ((v * v) / (2 * GRASS)) * PLAN[lv].peek); const out: [number, number][] = [[b.x, b.y]]; const sink = { sand: false, rim: 0 }; let went = 0; let mark = 0;
  for (let ms = 0; ms < 4_000 && went < far; ms += STEP_MS) { const x = b.x; const y = b.y; const ev = golfStep(h, lv, b, t, sink); went += Math.hypot(b.x - x, b.y - y); if (went - mark >= 3) { mark = went; out.push([b.x, b.y]); } if (ev.some((e) => e.type === 'stop' || e.type === 'cup' || e.type === 'water')) break; }
  return out;
}

// ── 점수 ──
/** 홀마다 친 수 (못 넣은 홀은 여덟) */
export const golfTotal = (shots: number[], n: number) => Array.from({ length: n }, (_, i) => Math.min(SHOT_MAX, shots[i] ?? SHOT_MAX)).reduce((a, b) => a + b, 0);
/** 결과 숫자: 친 수 × 10000 + 걸린 시간(0.1초). 작을수록 위. 친 수가 같으면 빨리 끝낸 사람 */
export const golfPack = (total: number, ms: number) => total * 10_000 + Math.max(0, Math.min(9_999, Math.round(ms / 100)));
export const golfShots = (v: number) => Math.floor(v / 10_000);
/** 파에 견준 이름 */
export const shotName = (shots: number, par: number) => (shots === 1 ? '홀인원!' : shots <= par - 2 ? '이글!' : shots === par - 1 ? '버디!' : shots === par ? '파!' : shots === par + 1 ? '보기' : '쏙!');
/** NPC: 홀마다 파를 가운데로 치는 수를 뽑는다. 어려운 NPC 일수록 파보다 적게 */
export function golfNpc(n: NpcLevel, lv: MiniLevel, holes: Hole[], p: Pick): number {
  const mean = { easy: 1.15, normal: 0.35, hard: -0.35 }[n] + (lv === 'hard' ? 0.35 : lv === 'easy' ? -0.15 : 0); let ms = 0;
  const shots = holes.map((h) => { const s = Math.max(1, Math.min(SHOT_MAX, Math.round(h.par + mean + (p.num(-1, 1) + p.num(-1, 1)) * 0.85))); ms += s * p.num(4_600, 7_400) + 1_800; return s; });
  return golfPack(golfTotal(shots, holes.length), Math.min(PLAN[lv].ms, ms));
}

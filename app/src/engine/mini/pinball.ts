// 🌕 달나라 핀볼: 판 하나의 셈. 화면도 방도 모른다. 90초 동안 저마다 제 폰에서 하고 점수로 겨룬다 (공을 놓쳐도 떨어지는 사람은 없다).
// 판은 가로 100 · 세로 150칸이고 y 는 아래로 간다. 정해진 박자(PB_DT)로만 돌려서 느린 폰에서도 똑같이 튄다.
// 판은 셋이고 씨앗으로 정해져서 모두 같은 판을 받는다 (BOARDS). 방망이와 아래쪽은 셋이 똑같아서 손맛은 그대로다.
// 별 다섯을 다 켜거나 글자 셋 길을 다 지나면 「상대 방해」 하나가 남에게 간다: 구름 · 꼬마 방망이 · 회오리. 몇 초짜리 하나씩만 걸리고, 걸린 동안은 점수가 1.5배라 만회할 수 있다.
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import type { Pick } from './pick';
import { PLAIN, type Span } from './span';

export const PB_MS = 90_000;
export const PB_DT = 1 / 480;
export const PB_W = 100;
export const PB_H = 150;
export const BALL_R = 2.2;
/** 마지막에 뜨는 보름달: 점수가 두 배 */
export const FULL_MS = 15_000;
/** 달이 공을 들고 있다가 저절로 떨어뜨리는 때 */
export const HOLD_MS = 3_000;
/** 놓친 뒤 다시 달이 뜰 때까지 */
export const DRAIN_MS = 1_100;
export const PB_SCORE_MAX = 999_990;
export const POINT = { bump: 100, sling: 30, star: 200, stars: 2_000, lane: 150, dal: 1_000, hole: 500, spin: 40, mill: 60, two: 1_500 } as const;
export const MULT_MAX = 5;
/** 방해가 걸려 있는 시간 · 끝나고 쉬는 시간 · 끝나기 이만큼 전부터는 새로 안 걸린다 */
export const JAM_MS = 6_000;
export const JAM_REST_MS = 5_000;
export const JAM_LAST_MS = 10_000;
/** 방해를 다시 보낼 때까지 */
export const SEND_REST_MS = 6_000;
export type Jam = 1 | 2 | 3;
export const JAMS: Record<Jam, { title: string; emoji: string; text: string }> = {
  1: { title: '구름', emoji: '☁️', text: '구름이 판을 가려요' },
  2: { title: '꼬마 방망이', emoji: '🥢', text: '방망이가 짧아져요' },
  3: { title: '회오리', emoji: '🌀', text: '바람이 공을 밀어요' },
};

const by = <T,>(lv: MiniLevel, a: T, b: T, c: T) => (lv === 'easy' ? a : lv === 'hard' ? c : b);
export interface PbPlan { g: number; len: number; save: number }
export const pbPlan = (lv: MiniLevel): PbPlan => ({ g: by(lv, 92, 112, 138), len: by(lv, 18, 17, 16.2), save: by(lv, 10_000, 7_000, 4_500) });

// ═══ 판 ═══
/** 벽과 난간: [x1, y1, x2, y2, 굵기, 튀는 정도] */
export type Seg = [number, number, number, number, number, number];
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number): Seg[] => Array.from({ length: n }, (_, i) => { const p = (k: number) => a0 + ((a1 - a0) * k) / n; return [cx + r * Math.cos(p(i)), cy + r * Math.sin(p(i)), cx + r * Math.cos(p(i + 1)), cy + r * Math.sin(p(i + 1)), 0.6, 0.45] as Seg; });
const mirror = (s: Seg[]): Seg[] => s.map(([a, b, c, d, t, e]) => [PB_W - a, b, PB_W - c, d, t, e]);
/** 셋이 같이 쓰는 벽 · 옆구리 · 방망이로 내려오는 길 */
const LEFT: Seg[] = [[3, 28, 3, 152, 0.6, 0.45], ...arc(25, 28, 22, Math.PI, Math.PI * 1.5, 7), [10, 100, 10, 118, 0.7, 0.35], [10, 118, 29, 131.4, 0.7, 0.2], [17, 100, 17, 112.5, 0.8, 0.35], [17, 112.5, 28.5, 120.5, 0.8, 0.35]];
const FRAME: Seg[] = [...LEFT, ...mirror(LEFT), [25, 6, 75, 6, 0.6, 0.45]];
/** 옆구리에서 튕겨 내는 줄 (왼쪽 · 오른쪽) */
export const KICKS: Seg[] = [[17, 100, 28.5, 120.5, 0.8, 0.6], [83, 100, 71.5, 120.5, 0.8, 0.6]];
export type BoardId = 0 | 1 | 2;
/** 떡 (둥근 튕개). sway 만큼 좌우로 떠다니는 것도 있다: 한 번 오가는 데 ms */
export interface Bump { x: number; y: number; r: number; sway?: number; ms?: number }
/** 굴: 빠지면 잠깐 뒤에 out 에서 나온다. [x, y, 옆 빠르기, 거기에 더 붙는 만큼, 아래 빠르기, 더 붙는 만큼] */
export interface Hole { x: number; y: number; r: number; out: [number, number, number, number, number, number] }
export interface Board {
  id: BoardId; name: string; emoji: string; /** 시작할 때 한 줄 */ tip: string;
  /** 위쪽 길 셋의 글자와, 다 모으면 되는 낱말 */ word: string; said: string; /** 굴을 부르는 이름 */ den: string;
  segs: Seg[]; bumps: Bump[];
  /** 별 다섯. 점이면 기둥, 줄이면 벽에 붙은 과녁 */
  stars: Seg[]; lanes: [number, number][]; holes: Hole[];
  /** 바람개비: x0 ~ x1 사이에서 y 를 지나면 돈다 */
  spin: { x0: number; x1: number; y: number } | null;
  /** 은하수: y0 ~ y1 안에서는 물살에 옆으로 떠내려간다 (ms 마다 물살이 바뀐다) */
  river: { y0: number; y1: number; push: number; ms: number } | null;
  /** 물레방아: 가운데에서 도는 막대. len 은 가운데에서 끝까지, w 는 도는 빠르기(라디안/초) */
  mill: { x: number; y: number; len: number; w: number } | null;
  /** NPC 가 얻는 점수의 배수: 로봇으로 재서 첫 판과 맞춘다 */
  npc: number;
}
const posts = (at: [number, number, number][]): Seg[] => at.map(([x, y0, y1]) => [x, y0, x, y1, 1, 0.45]);
export const BOARDS: Board[] = [
  { id: 0, name: '달토끼 떡방앗간', emoji: '🐰', tip: '떡 셋 사이로 공을 몰아요', word: 'ㄷㅏㄹ', said: '달', den: '🐰 토끼굴',
    segs: [...FRAME, [15, 40, 15, 49, 0.8, 0.5], ...posts([[29, 23, 31], [43, 23, 31], [57, 23, 31], [71, 23, 31]])],
    bumps: [{ x: 33, y: 52, r: 6.6 }, { x: 67, y: 52, r: 6.6 }, { x: 50, y: 66, r: 7 }],
    stars: [[4.4, 62, 4.4, 69, 1, 0.55], [4.4, 78, 4.4, 85, 1, 0.55], [50, 88, 50, 88, 2.8, 0.75], [95.6, 62, 95.6, 69, 1, 0.55], [95.6, 78, 95.6, 85, 1, 0.55]],
    lanes: [[36, 27], [50, 27], [64, 27]], holes: [{ x: 91, y: 44, r: 3.4, out: [87, 45, -58, -34, -14, 30] }], spin: { x0: 0, x1: 14.5, y: 44.5 }, river: null, mill: null, npc: 1 },
  { id: 1, name: '은하수 뱃놀이', emoji: '⛵', tip: '물살이 공을 옆으로 실어 가요', word: 'ㅂㅕㄹ', said: '별', den: '🌀 소용돌이',
    segs: [...FRAME, [85, 40, 85, 49, 0.8, 0.5], ...posts([[29, 26, 34], [43, 20, 28], [57, 20, 28], [71, 26, 34]])],
    bumps: [{ x: 50, y: 45, r: 6, sway: 22, ms: 7_200 }, { x: 50, y: 82, r: 6, sway: -24, ms: 8_600 }, { x: 50, y: 63, r: 7 }],
    stars: [[4.4, 80, 4.4, 87, 1, 0.55], [28, 64, 28, 64, 2.8, 0.75], [50, 95, 50, 95, 2.6, 0.75], [72, 64, 72, 64, 2.8, 0.75], [95.6, 80, 95.6, 87, 1, 0.55]],
    lanes: [[36, 30], [50, 24], [64, 30]], holes: [{ x: 9, y: 44, r: 3.4, out: [91, 62, -52, -30, -10, 20] }], spin: { x0: 85.5, x1: 100, y: 44.5 }, river: { y0: 55, y1: 74, push: 120, ms: 6_400 }, mill: null, npc: 0.68 },
  { id: 2, name: '달 뒤편 동굴', emoji: '🍄', tip: '굴 둘은 이어져 있어요', word: 'ㄱㅜㄹ', said: '굴', den: '🕳️ 동굴',
    segs: [...FRAME, [3, 58, 13, 64, 0.8, 0.4], [97, 58, 87, 64, 0.8, 0.4], ...posts([[29, 23, 31], [43, 23, 31], [57, 23, 31], [71, 23, 31]])],
    bumps: [{ x: 29, y: 82, r: 5.6 }, { x: 71, y: 82, r: 5.6 }, { x: 50, y: 88, r: 5.6 }],
    stars: [[4.4, 74, 4.4, 81, 1, 0.55], [31, 46, 31, 46, 2.8, 0.75], [50, 40, 50, 40, 2.8, 0.75], [69, 46, 69, 46, 2.8, 0.75], [95.6, 74, 95.6, 81, 1, 0.55]],
    lanes: [[36, 27], [50, 27], [64, 27]], holes: [{ x: 90, y: 49, r: 3.2, out: [14, 50, 50, 32, -14, 26] }, { x: 10, y: 49, r: 3.2, out: [86, 50, -50, -32, -14, 26] }], spin: null, river: null, mill: { x: 50, y: 62, len: 12, w: 2.4 }, npc: 0.72 },
];
/** 이 씨앗의 판. 심판도 폰도 이것으로 정한다 */
export const boardOf = (seed: number): BoardId => ((Math.abs(Math.floor(seed)) % 3) as BoardId);
/** 떠다니는 떡의 지금 자리 */
export const bumpX = (q: Bump, t: number) => q.x + (q.sway ? q.sway * Math.sin((t / q.ms!) * Math.PI * 2) : 0);
/** 물살의 세기와 쪽 (−1 왼쪽 ~ 1 오른쪽) */
export const riverAt = (b: Board, t: number) => (b.river ? Math.sin((t / b.river.ms) * Math.PI * 2) : 0);
/** 물레방아 막대 */
export const millSeg = (m: NonNullable<Board['mill']>, t: number): Seg => { const a = (t / 1000) * m.w; const x = Math.cos(a) * m.len; const y = Math.sin(a) * m.len; return [m.x - x, m.y - y, m.x + x, m.y + y, 1.3, 0.5]; };
export const PIVOT: [number, number][] = [[29.5, 132], [70.5, 132]];
/** 이보다 많이 지치면 힘이 빠진다. 한 번 치면 1, 1초에 1.5씩 식는다 */
export const TIRED = 3.4;
const REST = 0.52; const UP = -0.54; const TURN = 19; const BACK = 11; const FAT = 1.7;
export const flipLen = (r: PbRun, lv: MiniLevel) => pbPlan(lv).len * (r.jam?.k === 2 ? 0.74 : 1);
/** 방망이 끝 자리 */
export const flipTip = (side: 0 | 1, a: number, len: number): [number, number] => [PIVOT[side][0] + (side ? -1 : 1) * Math.cos(a) * len, PIVOT[side][1] + Math.sin(a) * len];
/** 달이 떠 있는 자리 */
export const moonX = (t: number) => 50 + 25 * Math.sin(t / 620);
export const MOON_Y = 13;

export interface Ball { x: number; y: number; vx: number; vy: number; /** 토끼굴 안이면 나오는 때 (−1 밖) */ hole: number; /** 어느 굴에 빠졌나 */ by?: number; /** 양옆 튕김판 사이에서 몇 번 이어서 튕겼나: 많이 튕길수록 약해진다 (끝없이 오가지 않게) */ kk?: number; slow: number }
export interface PbRun {
  board: BoardId;
  /** 셈한 때 (go 부터 ms) */
  t: number;
  score: number;
  mult: number;
  balls: Ball[];
  /** 달이 공을 들고 있으면 저절로 떨어뜨릴 때, 아니면 −1 */
  hold: number;
  /** 떨어뜨린 때: 바로 놓치면 봐준다 */
  dropAt: number;
  /** 놓친 공 */
  lost: number;
  flip: [number, number];
  press: [boolean, boolean];
  /** 방망이가 지친 만큼: 마구 치면 느려진다 */
  heat: [number, number];
  stars: boolean[];
  lanes: boolean[];
  holes: number;
  /** 바람개비가 도는 빠르기 */
  spin: number; spun: number;
  /** 지금 걸린 방해 · 줄 서 있는 것 · 이때까지는 새로 안 걸린다 */
  jam: { k: Jam; from: number; to: number } | null;
  wait: Jam[];
  calm: number;
  sentAt: number;
  sent: number;
  /** 돌발 규칙 「공이 우르르」: 달이 공을 둘씩 떨어뜨린다 */
  many: boolean;
  rng: number;
  /** 이번 판의 길이 */
  end: number;
}
export type PbEvent =
  | { type: 'bump' | 'kick' | 'star' | 'lane'; i: number; x: number; y: number; n: number }
  | { type: 'stars' | 'dal' | 'hole' | 'out' | 'two' | 'wall' | 'spin' | 'mill'; x: number; y: number; n: number }
  | { type: 'drain' | 'save' | 'drop' | 'moon'; x: number; y: number; n: number }
  | { type: 'jam' | 'free' | 'send'; k: Jam };

export const startPinball = (seed: number, score = 0, t = 0, board: BoardId = boardOf(seed), many = false, sp: Span = PLAIN): PbRun => ({ end: sp.ms || PB_MS, many, board, t, score, mult: 1, balls: [], hold: t + HOLD_MS, dropAt: 0, lost: 0, flip: [REST, REST], press: [false, false], heat: [0, 0], stars: BOARDS[board].stars.map(() => false), lanes: BOARDS[board].lanes.map(() => false), holes: 0, spin: 0, spun: 0, jam: null, wait: [], calm: 0, sentAt: -99_999, sent: 0, rng: (seed >>> 0) || 1 });
const rnd = (r: PbRun) => { r.rng = (Math.imul(r.rng, 1664525) + 1013904223) >>> 0; return r.rng / 4294967296; };
/** 보름달이 떴나: 끝나기 15초 전부터. 긴 판에서는 1분마다 10초씩 더 뜬다 */
export const isFull = (t: number, end = PB_MS) => t >= end - FULL_MS || (end > PB_MS && t % 60_000 >= 50_000);
/** 지금 점수에 곱하는 것 */
export const multOf = (r: PbRun) => r.mult * (isFull(r.t, r.end) ? 2 : 1) * (r.jam ? 1.5 : 1);
const add = (r: PbRun, n: number) => { const v = Math.round((n * multOf(r)) / 10) * 10; r.score = Math.min(PB_SCORE_MAX, r.score + v); return v; };

/** 달이 들고 있는 공을 떨어뜨린다 */
export function dropBall(r: PbRun): PbEvent[] {
  if (r.hold < 0 || r.t < 0) return []; const x = moonX(r.t); r.hold = -1; r.dropAt = r.t; r.balls.push({ x, y: MOON_Y + 4, vx: Math.cos(r.t / 620) * 14 + (rnd(r) - 0.5) * 4, vy: 8, hole: -1, slow: 0 }); if (r.many && r.balls.length < 2) r.balls.push({ x: x < 50 ? x + 14 : x - 14, y: MOON_Y + 4, vx: (rnd(r) - 0.5) * 16, vy: 4, hole: -1, slow: 0 }); return [{ type: 'drop', x, y: MOON_Y, n: 0 }];
}
/** 방망이를 누르고 뗀다. 막 두드리면 지친다 */
export function press(r: PbRun, i: 0 | 1, on: boolean): boolean { if (r.press[i] === on) return false; r.press[i] = on; if (on) r.heat[i] = Math.min(TIRED + 1.6, r.heat[i] + 1); return on; }
/** 방해가 왔다. 하나 걸리고 하나까지만 줄을 선다 */
export function catchJam(r: PbRun, k: number): boolean { if (r.t > r.end - JAM_LAST_MS || r.wait.length >= 1) return false; r.wait.push(((Math.max(1, Math.round(k)) - 1) % 3 + 1) as Jam); return true; }

/** 줄 하나와 부딪히기. 움직이는 방망이면 turn 은 도는 빠르기(라디안/초)와 축 */
function hit(b: Ball, s: Seg, turn?: { w: number; x: number; y: number }): { v: number; nx: number; ny: number } | null {
  const [x1, y1, x2, y2, fat, e] = s; const dx = x2 - x1; const dy = y2 - y1; const L = dx * dx + dy * dy; const k = L ? Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.y - y1) * dy) / L)) : 0; const px = x1 + dx * k; const py = y1 + dy * k; let nx = b.x - px; let ny = b.y - py; const far = nx * nx + ny * ny; const R = BALL_R + fat; if (far >= R * R) return null;
  const d = Math.sqrt(far) || 1e-6; nx /= d; ny /= d; b.x = px + nx * R; b.y = py + ny * R; const ux = turn ? -turn.w * (py - turn.y) : 0; const uy = turn ? turn.w * (px - turn.x) : 0; const vn = (b.vx - ux) * nx + (b.vy - uy) * ny; if (vn >= 0) return null; const j = (1 + (-vn < 14 ? 0 : e)) * vn; b.vx -= j * nx; b.vy -= j * ny; return { v: -vn, nx, ny };
}
/** 튕개: 적어도 이만큼은 세게 튕겨 낸다 */
const kick = (b: Ball, h: { nx: number; ny: number }, v: number) => { const vn = b.vx * h.nx + b.vy * h.ny; if (vn < v) { b.vx += (v - vn) * h.nx; b.vy += (v - vn) * h.ny; } };
const TOP = 250;

/** 한 박자 */
function beat(r: PbRun, lv: MiniLevel, out: PbEvent[], calm: boolean): void {
  const plan = pbPlan(lv); const B = BOARDS[r.board]; const before = r.t; r.t += PB_DT * 1000; const { t } = r;
  if (!isFull(before, r.end) && isFull(t, r.end)) out.push({ type: 'moon', x: 50, y: 40, n: t >= r.end - FULL_MS ? 2 : 1 });
  if (r.jam && t >= r.jam.to) { out.push({ type: 'free', k: r.jam.k }); r.jam = null; r.calm = t + JAM_REST_MS; }
  if (!r.jam && r.wait.length && t >= r.calm) { const k = r.wait.shift()!; r.jam = { k, from: t, to: Math.min(r.end, t + JAM_MS) }; out.push({ type: 'jam', k }); }
  if (r.hold >= 0 && t >= r.hold) out.push(...dropBall(r));
  const ship = () => { if (calm || t - r.sentAt < SEND_REST_MS || t >= r.end - JAM_LAST_MS) return; r.sentAt = t; r.sent += 1; out.push({ type: 'send', k: (Math.floor(rnd(r) * 3) + 1) as Jam }); };
  // 방망이
  const len = flipLen(r, lv); const w: [number, number] = [0, 0];
  for (const i of [0, 1] as const) { const a = r.flip[i]; r.heat[i] = Math.max(0, r.heat[i] - 1.5 * PB_DT); const to = r.press[i] ? Math.max(UP, a - TURN * (r.heat[i] > TIRED ? 0.42 : 1) * PB_DT) : Math.min(REST, a + BACK * PB_DT); r.flip[i] = to; w[i] = ((to - a) / PB_DT) * (i ? -1 : 1); }
  r.spin *= 1 - 1.1 * PB_DT; if (Math.abs(r.spin) < 0.6) r.spin = 0; if (r.spin) { r.spun += Math.abs(r.spin) * PB_DT; if (r.spun >= 1) { r.spun -= 1; out.push({ type: 'spin', x: B.spin ? (B.spin.x0 < 50 ? 9 : 91) : 50, y: B.spin?.y ?? 44,  n: add(r, POINT.spin) }); } }
  const flow = B.river ? riverAt(B, t) * B.river.push : 0; const mill = B.mill && millSeg(B.mill, t);
  const wind = r.jam?.k === 3 ? Math.sin((t - r.jam.from) / 420) * 95 : 0; const gone: Ball[] = [];
  for (const b of r.balls) {
    if (b.hole >= 0) { if (t < b.hole) continue; const [ox, oy, vx, dx, vy, dy] = B.holes[b.by ?? 0].out; b.hole = -1; b.x = ox; b.y = oy; b.vx = vx + rnd(r) * dx; b.vy = vy + rnd(r) * dy; b.slow = 0; out.push({ type: 'out', x: b.x, y: b.y, n: 0 }); continue; }
    b.vy += plan.g * PB_DT; b.vx += wind * PB_DT; if (B.river && b.y > B.river.y0 && b.y < B.river.y1) b.vx += flow * PB_DT; const sp = Math.hypot(b.vx, b.vy); if (sp > TOP) { b.vx *= TOP / sp; b.vy *= TOP / sp; } const y0 = b.y; b.x += b.vx * PB_DT; b.y += b.vy * PB_DT;
    for (const s of B.segs) { const h = hit(b, s); if (h && h.v > 26) out.push({ type: 'wall', x: b.x, y: b.y, n: h.v }); }
    if (mill && B.mill) { const h = hit(b, mill, { w: B.mill.w, x: B.mill.x, y: B.mill.y }); if (h && h.v > 14) out.push({ type: 'mill', x: b.x, y: b.y, n: add(r, POINT.mill) }); }
    B.bumps.forEach((o, i) => { const x = bumpX(o, t); const { y, r: q } = o; const h = hit(b, [x, y, x, y, q, 0.5]); if (h) { kick(b, h, 92); b.vx += (rnd(r) - 0.5) * 6; out.push({ type: 'bump', i, x: x + h.nx * q, y: y + h.ny * q, n: add(r, POINT.bump) }); } });
    if (b.y < 88) b.kk = 0;
    KICKS.forEach((s, i) => { const h = hit(b, s); if (h && h.ny < 0 && h.v > 9) { b.kk = (b.kk ?? 0) + 1; kick(b, h, 88 * Math.max(0.4, 1 - Math.max(0, b.kk - 5) * 0.09)); out.push({ type: 'kick', i, x: b.x, y: b.y, n: add(r, POINT.sling) }); } });
    B.stars.forEach((s, i) => { const h = hit(b, s); if (!h || h.v < 5) return; const lit = r.stars[i]; r.stars[i] = true; out.push({ type: 'star', i, x: b.x, y: b.y, n: add(r, lit ? 50 : POINT.star) }); if (!r.stars.every(Boolean)) return;
      r.stars = r.stars.map(() => false); out.push({ type: 'stars', x: 50, y: 80, n: add(r, POINT.stars) }); ship(); });
    B.lanes.forEach(([x, y], i) => { if (r.lanes[i] || Math.abs(b.x - x) > 5 || (y0 - y) * (b.y - y) > 0 || y0 === b.y) return; r.lanes[i] = true; out.push({ type: 'lane', i, x, y, n: add(r, POINT.lane) }); if (r.lanes.every(Boolean)) { r.lanes = r.lanes.map(() => false); out.push({ type: 'dal', x: 50, y: 36, n: add(r, POINT.dal) }); r.mult = Math.min(MULT_MAX, r.mult + 1); ship(); } });
    if (B.spin && b.x > B.spin.x0 && b.x < B.spin.x1 && (y0 - B.spin.y) * (b.y - B.spin.y) <= 0 && y0 !== b.y) r.spin = Math.max(-16, Math.min(16, r.spin + b.vy / 9));
    for (const i of [0, 1] as const) { const [px, py] = PIVOT[i]; const [tx, ty] = flipTip(i, r.flip[i], len); const h = hit(b, [px, py, tx, ty, FAT, 0.32], { w: w[i], x: px, y: py }); if (h && h.v > 60) out.push({ type: 'wall', x: b.x, y: b.y, n: h.v * 0.5 }); }
    B.holes.forEach((o, i) => {
      const hx = b.x - o.x; const hy = b.y - o.y; if (b.hole >= 0 || hx * hx + hy * hy >= o.r * o.r) return;
      b.hole = t + 900; b.by = i; b.x = o.x; b.y = o.y; b.vx = b.vy = 0; r.holes += 1; out.push({ type: 'hole', x: b.x, y: b.y, n: add(r, POINT.hole) });
      if (r.holes % 3 === 0 && r.balls.length < 2) { r.hold = t + HOLD_MS; out.push({ type: 'two', x: 50, y: 30, n: add(r, POINT.two) }); }
    });
    // 어디 얹혀서 안 움직이면 톡 쳐 준다 (방망이를 들고 얹어 두는 것은 재주라 조금 봐준다)
    b.slow = Math.hypot(b.vx, b.vy) < 5 ? b.slow + PB_DT * 1000 : 0; if (b.slow > (b.y > 115 ? 4_000 : 900)) { b.slow = 0; b.vx += (rnd(r) - 0.5) * 70; b.vy -= 45 + rnd(r) * 25; }
    if (b.y > PB_H + 3 || b.x < -4 || b.x > PB_W + 4 || b.y < -4 || !Number.isFinite(b.x + b.y)) gone.push(b);
  }
  // 두 공이 서로 부딪히기
  if (r.balls.length > 1) { const [a, b] = r.balls; const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.hypot(dx, dy) || 1e-6; if (d < BALL_R * 2 && a.hole < 0 && b.hole < 0) { const nx = dx / d; const ny = dy / d; const o = (BALL_R * 2 - d) / 2; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o; const v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny; if (v > 0) { a.vx -= v * nx; a.vy -= v * ny; b.vx += v * nx; b.vy += v * ny; } } }
  for (const b of gone) {
    r.balls = r.balls.filter((x) => x !== b); if (r.balls.length || r.hold >= 0) continue;
    if (t - r.dropAt < plan.save) { r.hold = t + HOLD_MS; out.push({ type: 'save', x: b.x, y: PB_H, n: 0 }); } else { r.lost += 1; r.mult = Math.max(1, r.mult - 1); r.hold = t + DRAIN_MS + HOLD_MS; out.push({ type: 'drain', x: b.x, y: PB_H, n: 0 }); }
  }
}
/** to(ms)까지 돌린다. calm 이면 방해를 안 보낸다 */
export function stepPinball(r: PbRun, lv: MiniLevel, to: number, calm = false): PbEvent[] { const out: PbEvent[] = []; const end = Math.min(r.end, to); while (r.t + PB_DT * 1000 <= end) beat(r, lv, out, calm); return out; }
/** 달이 떠서 떨어뜨릴 수 있나 (놓친 뒤에는 조금 쉰다) */
export const canDrop = (r: PbRun) => r.hold >= 0 && r.t >= r.hold - HOLD_MS && r.t < r.end;

/** 쳐 보는 로봇: 시험과 NPC 점수를 맞출 때 쓴다. 공이 방망이에 닿을 듯하면 친다. slip = 헛손질 (0 ~ 1) */
export function botPress(r: PbRun, lv: MiniLevel, slip: number, mem: { until: [number, number]; miss: [number, number] }, rand: () => number): void {
  const len = flipLen(r, lv); if (canDrop(r) && rand() < 0.01) dropBall(r);
  for (const i of [0, 1] as const) {
    if (r.t < mem.until[i]) continue; press(r, i, false); if (r.t < mem.miss[i]) continue;
    for (const b of r.balls) { if (b.hole >= 0 || b.vy < 0) continue; const [px, py] = PIVOT[i]; const dx = (b.x - px) * (i ? -1 : 1); const gap = py + dx * Math.tan(REST) - b.y; if (dx < len * 0.3 || dx > len + 2 || gap < -3 || gap > 5 + b.vy * 0.045) continue; if (rand() < slip) { mem.miss[i] = r.t + 260; continue; } if (dx < len * 0.5 && rand() < 0.75) continue; press(r, i, true); mem.until[i] = r.t + 150; }
  }
}

// ═══ NPC ═══ 심판은 NPC 의 공까지 굴리지 않는다: 로봇으로 재 본 만큼 점수를 조금씩 올린다
/** 90초에 이만큼쯤 (방해 없이) */
export const pbNpcTotal = (lv: MiniLevel, n: NpcLevel): number => ({ easy: { easy: 14_000, normal: 21_000, hard: 29_000 }, normal: { easy: 12_000, normal: 18_000, hard: 25_000 }, hard: { easy: 9_000, normal: 14_000, hard: 20_000 } }[lv][n]);
export const PB_NPC_MS = 1_700;
/** 한 걸음에 얻는 점수. 놓쳐서 0 일 때도 있고 크게 터질 때도 있다. 보름달에는 두 배 */
export function pbNpcGain(lv: MiniLevel, n: NpcLevel, at: number, jam: number, p: Pick, seed = 0, end = PB_MS): number {
  const steps = PB_MS / PB_NPC_MS; const base = (pbNpcTotal(lv, n) * BOARDS[boardOf(seed)].npc) / steps / 1.17; const luck = p.chance(0.2) ? 0 : p.chance(0.1) ? p.num(2.6, 4.2) : p.num(0.35, 1.45);
  // 방해를 받으면 손은 느려지지만 점수가 1.5배라 조금만 준다
  return Math.round((base * (1 + Math.min(0.35, Math.max(0, at - 90_000) / 400_000)) * luck * (isFull(at, end) ? 2 : 1) * (jam ? 0.8 : 1)) / 10) * 10;
}
/** 별을 다 켜서 방해를 보내는 사이 */
export const pbNpcSend = (n: NpcLevel, p: Pick) => p.int(...({ easy: [22_000, 38_000], normal: [16_000, 30_000], hard: [12_000, 24_000] }[n] as [number, number]));

// 🎣 얼음낚시 (오빠 요청 2026-12-31): 찌가 쑥 들어가는 순간 채고, 줄이 안 끊어지게 밀당해서 끌어올린다. 가끔 엄청 큰 놈이 문다.
// 손가락 하나로 다 한다: 톡 = 채기, 꾹 = 감기, 떼기 = 풀기. 물고기가 힘쓸 때 감고 있으면 줄이 끊어진다.
// 모두 같은 호수다: 몇 번째에 무엇이 언제 무는지, 언제 힘쓰는지가 시드에 다 들어 있다. NPC 도 같은 셈으로 진짜 낚는다.
// 물고기 이름 말고는 (호수 할아버지 · 얼음용 · 판 넷) 모두 우리가 지었다.
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import { boardOf } from './boards';
import { picker, type Pick } from './pick';
import { PLAIN, manyFor, type Span } from './span';

export const FI_MS = 90_000;
/** 셈은 이만큼씩 끊어서 한다 (ms). 느린 폰에서도 똑같다 */
export const FI_DT = 1000 / 60;

export type FishId = 'smelt' | 'gold' | 'crucian' | 'trout' | 'rainbow' | 'burbot' | 'boot' | 'chest' | 'catfish' | 'sturgeon' | 'carp' | 'dragon';
export interface Fish {
  name: string;
  /** 크기 (cm) */
  cm: [number, number];
  /** 점수 (작은 놈 ~ 큰 놈) */
  pts: [number, number];
  /** 꾸준히 감으면 몇 초 걸리나 */
  heft: number;
  /** 줄을 얼마나 세게 당기나 */
  pow: number;
  /** 쉬는 시간 · 힘쓰는 시간 (ms). 없으면 힘을 안 쓴다 */
  rest?: [number, number];
  burst?: [number, number];
  /** 엄청 큰 놈 */
  giant?: boolean;
  /** 찌가 들어가 있는 시간을 이만큼 곱한다 */
  quick?: number;
}
export const FISH: Record<FishId, Fish> = {
  smelt: { name: '빙어', cm: [9, 15], pts: [20, 26], heft: 1.2, pow: 0.8 },
  gold: { name: '황금 빙어', cm: [12, 18], pts: [90, 110], heft: 1.5, pow: 1.05, rest: [900, 1_300], burst: [450, 650], quick: 0.72 },
  crucian: { name: '붕어', cm: [18, 32], pts: [34, 46], heft: 1.7, pow: 0.9, rest: [1_300, 1_900], burst: [500, 750] },
  trout: { name: '산천어', cm: [28, 45], pts: [52, 70], heft: 2.1, pow: 1, rest: [1_000, 1_600], burst: [650, 950] },
  rainbow: { name: '무지개송어', cm: [42, 65], pts: [74, 96], heft: 2.6, pow: 1.1, rest: [900, 1_500], burst: [750, 1_150] },
  burbot: { name: '모캐', cm: [55, 88], pts: [96, 124], heft: 3.3, pow: 1.05, rest: [1_300, 2_000], burst: [1_000, 1_500] },
  boot: { name: '낡은 장화', cm: [27, 27], pts: [5, 5], heft: 1.6, pow: 0.75 },
  chest: { name: '보물 상자', cm: [40, 40], pts: [130, 130], heft: 3.2, pow: 1.3 },
  catfish: { name: '호수 할아버지', cm: [165, 210], pts: [300, 330], heft: 3.8, pow: 1.05, rest: [1_500, 2_300], burst: [1_200, 1_800], giant: true },
  sturgeon: { name: '은빛 철갑상어', cm: [190, 260], pts: [310, 350], heft: 3.8, pow: 1.1, rest: [1_300, 2_100], burst: [1_100, 1_700], giant: true },
  carp: { name: '황금 잉어', cm: [120, 160], pts: [330, 360], heft: 3.3, pow: 1.15, rest: [1_000, 1_700], burst: [900, 1_300], giant: true },
  dragon: { name: '얼음용', cm: [500, 720], pts: [450, 500], heft: 3.9, pow: 1.15, rest: [1_200, 1_900], burst: [1_200, 1_700], giant: true },
};
export const isGiant = (id: FishId) => !!FISH[id].giant;
/** 장화와 상자는 물고기가 아니다: 「가장 큰 놈」에 안 낀다 */
export const isFish = (id: FishId) => id !== 'boot' && id !== 'chest';

export interface FiPlan {
  /** 찌가 들어가 있는 시간 · 이 안에 채면 「딱!」 */
  win: number; just: number;
  /** 가짜 입질: 물고기마다 많아야 몇 번 · 그럴 확률 */
  fakes: number; fake: number;
  /** 감을 때 팽팽해지는 빠르기 · 놓을 때 풀리는 빠르기 (초마다) */
  rise: number; fall: number;
  /** 끝까지 팽팽한 채로 이만큼 버틴다 · 이만큼 늘어져 있으면 바늘이 빠진다 (ms) */
  grace: number; slack: number;
  /** 물고기가 힘쓰는 시간을 곱한다 */
  wild: number;
}
const PLAN: Record<MiniLevel, FiPlan> = {
  easy: { win: 1_700, just: 520, fakes: 0, fake: 0, rise: 0.42, fall: 1.1, grace: 1_000, slack: Infinity, wild: 0.75 },
  normal: { win: 1_000, just: 330, fakes: 2, fake: 0.45, rise: 0.56, fall: 1.05, grace: 560, slack: 2_600, wild: 1 },
  hard: { win: 720, just: 240, fakes: 3, fake: 0.62, rise: 0.68, fall: 1, grace: 340, slack: 1_700, wild: 1.15 },
};
export const fishPlan = (lv: MiniLevel) => PLAN[lv];
/** 가짜 입질 하나가 찌를 흔드는 시간 */
export const FAKE_MS = 300;
/** 힘쓰기 전에 이만큼 먼저 부르르 떤다 */
export const WARN_MS = 420;
export const LAND_MS = 850;
export const GIANT_MS = 3_000;
export const LOST_MS = 800;
/** 이어서 낚을 때마다 점수가 10분의 1씩 는다 (절반까지) */
export const chainBonus = (pts: number, chain: number) => pts + Math.round(pts * 0.1 * Math.min(5, Math.max(0, chain - 1)));

export interface Bite {
  id: FishId; cm: number; pts: number;
  /** 그림자가 바늘까지 오는 때 · 가짜 입질 · 진짜로 무는 때 (찌를 던진 뒤 ms) */
  come: number; fakes: number[]; at: number; win: number;
  /** 힘쓰는 때 [부터, 까지] (채고 나서 ms) */
  runs: [number, number][];
  /** 오는 쪽 */
  side: 1 | -1;
}
export interface Lake { bd: number; list: Bite[]; /** 엄청 큰 놈과 그놈이 오는 때 (시작하고 ms) */ giants: { from: number; b: Bite }[]; huge: boolean; /** 이번 판의 길이 */ ms: number }

type Mix = [FishId, number][];
/** 앞 · 가운데 · 뒤에 무는 것 (수는 얼마나 자주) */
const MIX: Mix[][] = [
  [[['smelt', 6], ['crucian', 4]], [['smelt', 2], ['crucian', 4], ['trout', 4], ['boot', 1]], [['crucian', 2], ['trout', 4], ['rainbow', 4], ['burbot', 2], ['gold', 1]]],
  [[['smelt', 6], ['gold', 3]], [['smelt', 3], ['gold', 3], ['trout', 3]], [['gold', 3], ['trout', 3], ['rainbow', 4]]],
  [[['smelt', 4], ['crucian', 5]], [['crucian', 3], ['trout', 5], ['burbot', 2]], [['trout', 3], ['rainbow', 4], ['burbot', 4]]],
  [[['smelt', 5], ['boot', 3], ['crucian', 2]], [['boot', 3], ['chest', 2], ['crucian', 3], ['trout', 2]], [['chest', 3], ['boot', 2], ['trout', 3], ['rainbow', 3]]],
];
/** 돌발 규칙 「큰 놈만 문다」 */
const BIG: Mix = [['trout', 2], ['rainbow', 5], ['burbot', 5]];
const GIANTS: Mix = [['catfish', 4], ['sturgeon', 4], ['carp', 4], ['dragon', 3]];
const draw = (p: Pick, m: Mix): FishId => { let n = p.int(1, m.reduce((a, [, k]) => a + k, 0)); for (const [id, k] of m) { n -= k; if (n <= 0) return id; } return m[0][0]; };

function bite(p: Pick, id: FishId, lv: MiniLevel, bd: number): Bite {
  const F = FISH[id]; const L = PLAN[lv]; const u = p.num(0, 1); const size = (r: [number, number]) => Math.round(r[0] + (r[1] - r[0]) * u);
  const come = F.giant ? 2_300 : p.int(600, 1_300); const fakes: number[] = []; let t = come + p.int(200, 700);
  // 눈보라에는 어느 난이도에서나 찌가 더 흔들린다
  const most = L.fakes + (bd === 2 ? 1 : 0); const k = bd === 2 ? Math.max(0.55, L.fake) + 0.12 : L.fake;
  for (let i = 0; i < most && !F.giant && p.chance(k); i++) { fakes.push(t); t += FAKE_MS + p.int(260, 800); }
  const runs: [number, number][] = []; if (F.rest && F.burst) for (let at = p.int(...F.rest) * 0.8 + 350; at < 40_000;) { const len = p.int(...F.burst) * L.wild; runs.push([Math.round(at), Math.round(at + len)]); at += len + p.int(...F.rest); }
  return { id, cm: size(F.cm), pts: size(F.pts), come, fakes, at: t + p.int(150, 600), win: Math.round(L.win * (F.quick ?? 1) * (F.giant ? 1.6 : 1)), runs, side: p.chance(0.5) ? 1 : -1 };
}
/** 이만큼 넉넉히 만들어 둔다: 90초에 다 못 낚는다 */
const LIST = 48;
export function makeLake(seed: number, lv: MiniLevel, huge = false, sp: Span = PLAIN): Lake {
  const p = picker(seed); const bd = boardOf('fishing', seed); const mix = MIX[bd]; const ms = sp.ms || FI_MS;
  // 긴 판: 열네 마리 뒤부터는 여덟 마리마다 물때가 바뀌어서 다른 호수의 물고기가 섞여 온다
  const tide = (i: number) => (ms <= FI_MS || i < 14 ? mix[i < 3 ? 0 : i < 7 ? 1 : 2] : MIX[(bd + 1 + Math.floor((i - 14) / 8)) % MIX.length][i % 8 < 3 ? 1 : 2]);
  const list = Array.from({ length: manyFor(LIST, FI_MS, sp) }, (_, i) => bite(p, huge ? draw(p, BIG) : draw(p, tide(i)), lv, bd));
  // 목숨제: 갈수록 찌가 빨리 도로 올라온다
  if (sp.life) list.forEach((b, i) => { b.win = Math.round(b.win * Math.max(0.6, 1 - i * 0.012)); });
  const from0 = huge ? [9_000 + p.int(0, 3_000), 36_000 + p.int(0, 4_000), 59_000 + p.int(0, 3_000)] : [46_000 + p.int(0, 9_000)];
  // 짧은 판이면 큰 놈도 그만큼 일찍, 긴 판이면 1분쯤마다 또 온다
  const from = from0.map((x) => Math.round(x * Math.min(1, ms / FI_MS))); if (ms > FI_MS) for (let at = from[from.length - 1]; (at += huge ? p.int(24_000, 29_000) : p.int(46_000, 58_000)) < ms - 20_000;) from.push(at);
  let was: FishId | '' = ''; const giants = from.map((at) => { let id = draw(p, GIANTS); while (id === was) id = draw(p, GIANTS); was = id; return { from: at, b: bite(p, id, lv, bd) }; });
  return { bd, list, giants, huge, ms };
}

export type FiEvent =
  | { type: 'cast' } | { type: 'omen'; b: Bite } | { type: 'come' } | { type: 'fake' } | { type: 'dive' }
  | { type: 'strike'; just: boolean } | { type: 'early' } | { type: 'lure' } | { type: 'lost'; why: Lost; gain: number }
  | { type: 'warn' } | { type: 'burst' } | { type: 'calm' } | { type: 'crack'; n: number }
  | { type: 'land'; b: Bite; gain: number; chain: number } | { type: 'end' };
/** 놀람 · 늦음 · 줄 끊김 · 바늘 빠짐 */
export type Lost = 'scare' | 'late' | 'snap' | 'slip';
export interface FiRun {
  /** 시작하고 지난 ms · 지금 단계가 시작되고 지난 ms */
  t: number; ms: number; mode: 'wait' | 'fight' | 'land' | 'lost' | 'end';
  b: Bite; /** 다음에 무는 것 · 다음 큰 놈 */ i: number; g: number;
  /** 줄의 팽팽함 0 ~ 1 · 남은 거리 1 ~ 0 */
  pull: number; far: number; hot: number; loose: number; why: Lost; /** 큰 놈이 얼음을 몇 번 갈랐나 */ split: number;
  score: number; n: number; chain: number; /** 가장 큰 놈 (cm) */ best: number; bestId: FishId | ''; bag: FishId[];
}
export function startFishing(lake: Lake, t = 0): FiRun {
  const r: FiRun = { t, ms: 0, mode: 'wait', b: lake.list[0], i: 1, g: 0, pull: 0, far: 1, hot: 0, loose: 0, why: 'late', split: 0, score: 0, n: 0, chain: 0, best: 0, bestId: '', bag: [] };
  while (lake.giants[r.g] && lake.giants[r.g].from < t - 12_000) r.g++; return r;
}
/** 큰 놈은 끌어올릴 시간이 남았을 때만 온다 */
const GIANT_LAST = 18_000;
function cast(lake: Lake, r: FiRun, out: FiEvent[]): void {
  const G = lake.giants[r.g]; r.mode = 'wait'; r.ms = 0; r.pull = 0; r.far = 1; r.hot = r.loose = r.split = 0;
  if (G && r.t >= G.from && r.t < lake.ms - GIANT_LAST) { r.g++; r.b = G.b; out.push({ type: 'omen', b: G.b }); return; }
  r.b = lake.list[r.i % lake.list.length]; r.i++; out.push({ type: 'cast' });
}
function lose(r: FiRun, why: Lost): FiEvent {
  // 큰 놈은 놓쳐도 끌어올린 만큼 조금 준다
  const gain = r.mode === 'fight' && isGiant(r.b.id) ? Math.round(60 * (1 - r.far)) : 0;
  r.score += gain; r.mode = 'lost'; r.ms = 0; r.why = why; r.chain = 0; r.pull = 0; return { type: 'lost', why, gain };
}
export function inRun(r: FiRun): boolean { if (r.mode !== 'fight') return false; const q = r.b.runs; for (let i = 0; i < q.length; i++) if (r.ms >= q[i][0] && r.ms < q[i][1]) return true; return false; }
export const inWarn = (r: FiRun): boolean => r.mode === 'fight' && r.b.runs.some(([a]) => r.ms >= a - WARN_MS && r.ms < a);
/** 찌가 물속에 있나 */
export const isUnder = (r: FiRun): boolean => r.mode === 'wait' && r.ms >= r.b.at && r.ms < r.b.at + r.b.win;

/** 손가락을 댄 순간: 채기 */
export function tapFishing(r: FiRun, lv: MiniLevel): FiEvent | null {
  if (r.mode !== 'wait') return null; const b = r.b;
  if (r.ms < b.come) return { type: 'lure' }; // 아직 아무도 없다: 미끼만 살랑
  if (r.ms < b.at) {
    // 쉬움은 물고기가 놀라서 잠깐 물러날 뿐이다
    if (lv === 'easy' || isGiant(b.id)) { r.b = { ...b, fakes: b.fakes.filter((x) => x < r.ms), at: Math.max(b.at, r.ms + 700) + 350 }; return { type: 'early' }; }
    return lose(r, 'scare');
  }
  const just = r.ms - b.at <= PLAN[lv].just; r.mode = 'fight'; r.ms = 0; r.pull = 0.4; r.far = just ? 0.82 : 1; return { type: 'strike', just };
}
const passed = (r: FiRun, dt: number, at: number) => r.ms >= at && r.ms - dt < at;
/** 한 걸음 (dt ms). held 는 꾹 누르고 있나 */
export function stepFishing(lake: Lake, r: FiRun, held: boolean, lv: MiniLevel, dt = FI_DT): FiEvent[] {
  const out: FiEvent[] = []; if (r.mode === 'end') return out; r.t += dt; r.ms += dt; const b = r.b; const L = PLAN[lv]; const F = FISH[b.id];
  if (r.t >= lake.ms) { r.score = fishEnd(r); r.mode = 'end'; out.push({ type: 'end' }); return out; }
  if (r.mode === 'wait') {
    if (passed(r, dt, b.come)) out.push({ type: 'come' }); for (let i = 0; i < b.fakes.length; i++) if (passed(r, dt, b.fakes[i])) out.push({ type: 'fake' }); if (passed(r, dt, b.at)) out.push({ type: 'dive' });
    if (r.ms >= b.at + b.win) out.push(lose(r, 'late')); return out;
  }
  if (r.mode === 'land') { if (r.ms >= (F.giant ? GIANT_MS : LAND_MS)) cast(lake, r, out); return out; }
  if (r.mode === 'lost') { if (r.ms >= LOST_MS) cast(lake, r, out); return out; }
  // ── 밀당 ──
  const s = dt / 1000; const wild = inRun(r);
  for (let i = 0; i < b.runs.length; i++) { const a = b.runs[i][0], e = b.runs[i][1]; if (passed(r, dt, a - WARN_MS)) out.push({ type: 'warn' }); if (passed(r, dt, a)) out.push({ type: 'burst' }); if (passed(r, dt, e)) out.push({ type: 'calm' }); }
  // 팽팽할수록 빨리 감긴다: 아슬아슬하게 버티는 사람이 빠르다
  if (held) { r.pull += L.rise * F.pow * (wild ? 2.5 : 1) * s; r.far -= ((0.5 + 0.9 * r.pull) / F.heft) * (wild ? 0.12 : 1) * s; } else if (wild) { r.pull += Math.sign(0.42 - r.pull) * Math.min(0.9 * s, Math.abs(0.42 - r.pull)); r.far += 0.035 * F.pow * s; } else { r.pull -= L.fall * s; r.far += 0.02 * s; }
  r.pull = Math.max(0, Math.min(1, r.pull)); r.far = Math.min(1, r.far);
  r.hot = r.pull >= 1 ? r.hot + dt : Math.max(0, r.hot - dt * 2); r.loose = r.pull <= 0.01 ? r.loose + dt : 0;
  if (F.giant && r.split < 2 && r.far <= [0.66, 0.33][r.split]) out.push({ type: 'crack', n: ++r.split });
  if (r.far <= 0) {
    r.chain++; const gain = chainBonus(b.pts, r.chain); r.score += gain; r.n++; r.bag.push(b.id); if (isFish(b.id) && b.cm > r.best) { r.best = b.cm; r.bestId = b.id; }
    r.mode = 'land'; r.ms = 0; r.far = 0; out.push({ type: 'land', b, gain, chain: r.chain }); return out;
  }
  if (r.hot >= L.grace) out.push(lose(r, 'snap')); else if (r.loose >= L.slack) out.push(lose(r, 'slip'));
  return out;
}
/** 끝났을 때의 점수: 끌어올리던 놈은 온 만큼의 절반을 준다 */
export const fishEnd = (r: FiRun): number => r.score + (r.mode === 'fight' ? Math.round(r.b.pts * (1 - r.far) * 0.5) : 0);
/** 결과 숫자 = 점수 × 1000 + 가장 큰 놈 (cm) */
export const fishPack = (score: number, best: number) => Math.round(score) * 1000 + Math.min(999, Math.round(best));

/** 나올 수 있는 가장 큰 결과. passed = 시작하고 지난 ms. 돌발 규칙(큰 놈만)까지 넉넉히 */
export function fishMax(passed: number): number {
  // 가장 빠른 놈: 오는 데 1초 + 감는 데 heft ÷ 1.4 의 0.82 + 올리는 데 0.95초. 점수는 이어 낚기로 1.5배까지
  const rate = Math.max(...(Object.keys(FISH) as FishId[]).map((k) => { const F = FISH[k]; return (F.pts[1] * 1.5) / (F.giant ? 2.5 + (F.heft / 1.4) * 0.82 + 3 : 1.1 + (F.heft / 1.4) * 0.82 + 0.95); }));
  return fishPack(Math.ceil((Math.max(0, passed) / 1000) * rate), 999);
}

// ── NPC: 사람처럼 늦게 알아채고, 가끔 속고, 가끔 욕심낸다. 셈은 사람과 똑같다 ──
export interface Hand { /** 채는 데 걸리는 ms · 들쭉날쭉 */ react: number; sd: number; /** 가짜에 속을 확률 */ fool: number; /** 이만큼 팽팽하면 놓고, 이만큼 풀리면 다시 감는다 */ hi: number; lo: number; /** 힘쓰는 것을 알아채는 ms · 못 알아챌 확률 */ see: number; miss: number; /** 큰 놈이 힘쓸 때 욕심내서 안 놓을 확률 */ greed?: number }
export const HANDS: Record<NpcLevel, Hand> = {
  easy: { react: 560, sd: 190, fool: 0.24, hi: 0.72, lo: 0.2, see: 520, miss: 0.2, greed: 0.12 },
  normal: { react: 450, sd: 130, fool: 0.13, hi: 0.8, lo: 0.34, see: 370, miss: 0.1, greed: 0.06 },
  hard: { react: 330, sd: 80, fool: 0.03, hi: 0.91, lo: 0.55, see: 210, miss: 0.02, greed: 0.02 },
};
export function playFishing(lake: Lake, lv: MiniLevel, h: Hand, p: Pick): FiRun {
  const r = startFishing(lake); let held = false; let tapAt = Infinity; let from = Infinity; let till = 0; let blind = false; let hi = h.hi;
  const wob = (v: number, sd: number) => v + (p.num(-1, 1) + p.num(-1, 1)) * sd;
  while (r.mode !== 'end') {
    // 아무 일도 없는 기다림은 시계만 돌린다 (stepFishing 이 하는 일과 똑같다. 600번씩 돌리는 시험이 빨라진다)
    if (r.mode !== 'fight') {
      const b = r.b; let next = r.mode === 'land' ? (FISH[b.id].giant ? GIANT_MS : LAND_MS) : LOST_MS;
      if (r.mode === 'wait') { next = Math.min(tapAt, b.at + b.win); for (const x of [b.come, b.at, ...b.fakes]) if (x > r.ms && x < next) next = x; }
      while (r.ms + FI_DT * 2 < next && r.t + FI_DT * 2 < lake.ms) { r.t += FI_DT; r.ms += FI_DT; }
    }
    let hit: FiEvent | null = null; if (r.mode === 'wait' && r.ms >= tapAt) { tapAt = Infinity; hit = tapFishing(r, lv); if (hit?.type === 'strike') { held = true; from = Infinity; till = 0; hi = wob(h.hi, 0.05); } }
    const evs = stepFishing(lake, r, held && r.mode === 'fight', lv); if (hit) evs.unshift(hit);
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i];
      if (e.type === 'cast' || e.type === 'omen') { held = false; tapAt = Infinity; } else if (e.type === 'fake' && p.chance(h.fool)) tapAt = r.ms + Math.max(150, wob(h.react, h.sd)); else if (e.type === 'dive') tapAt = r.ms + Math.max(150, wob(h.react, h.sd));
      else if (e.type === 'warn') { blind = p.chance(h.miss); if (isGiant(r.b.id) && p.chance(h.greed ?? 0)) { blind = true; hi = 2; } from = r.ms + Math.max(120, wob(h.see, 90)); } else if (e.type === 'calm') { till = r.ms + Math.max(100, wob(h.see, 90)); from = Infinity; }
    }
    if (r.mode !== 'fight') continue;
    // 힘쓰는 것을 알아챈 동안은 놓는다
    const wild = !blind && (r.ms >= from || r.ms < till); if (wild) { held = false; continue; } if (held && r.pull >= hi) { held = false; hi = Math.min(0.99, wob(h.hi, 0.05)); } else if (!held && r.pull <= h.lo) held = true;
  }
  return r;
}
export function fishNpc(lake: Lake, n: NpcLevel, lv: MiniLevel, p: Pick): number { const r = playFishing(lake, lv, HANDS[n], p); return fishPack(r.score, r.best); }

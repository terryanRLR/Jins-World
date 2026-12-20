// 추이니우 계산 (설계안 1-2): 부르기가 맞는지 · 주사위 세기 · 확률 · NPC 생각.
// NPC 는 공개된 것(부르기 기록 · 주사위 총 개수)과 내 주사위만 받는다. 남의 컵을 몰래 보지 않는다.
import { rngNext } from './rng';
import type { NpcLevel } from './types';

/** 하우스룰 중 세기와 부르기에 영향을 주는 것 */
export interface BidRules {
  zhai: boolean; // 짜이: 「짜이!」를 붙이면 1이 만능이 아니다
  fly: boolean; // 페이: 짜이를 풀고 개수를 2배 이상으로
  shunzi: boolean; // 순쯔: 1-2-3-4-5 면 0개
  baozi: boolean; // 바오쯔: 5개가 다 같으면 1개 더
}

export interface Bid {
  seat: string;
  count: number;
  face: number;
  /** 짜이로 부름 (1이 만능 아님) */
  zhai: boolean;
}

/** 같은 개수에서 눈의 높이: 2 < 3 < 4 < 5 < 6 < 1 */
export const faceRank = (f: number) => (f === 1 ? 7 : f);

/** 1이 만능으로 세지는가: 짜이가 아니고, 1을 부른 게 아닐 때 */
export const isWild = (face: number, zhai: boolean) => !zhai && face !== 1;

/** 한 사람 컵에서 부른 눈이 몇 개로 치는지 */
export function countIn(dice: number[], face: number, zhai: boolean, r: BidRules): number {
  if (r.shunzi && dice.length === 5 && [...dice].sort().join('') === '12345') return 0;
  const wild = isWild(face, zhai);
  if (r.baozi && dice.length === 5 && dice.every((d) => d === dice[0])) {
    const v = dice[0];
    return v === face || (wild && v === 1) ? 6 : 0;
  }
  return dice.filter((d) => d === face || (wild && d === 1)).length;
}

/** prev 다음에 bid 를 부를 수 있는가 (prev 가 없으면 첫 부르기) */
export function canBid(prev: Bid | null, bid: { count: number; face: number; zhai: boolean }, r: BidRules, firstMin: number, maxCount: number): boolean {
  const { count, face, zhai } = bid;
  if (!Number.isInteger(count) || !Number.isInteger(face) || face < 1 || face > 6) return false;
  if (count < 1 || count > maxCount) return false;
  if (zhai && !r.zhai) return false;
  if (!prev) return count >= firstMin;
  const higher = count > prev.count || (count === prev.count && faceRank(face) > faceRank(prev.face));
  if (prev.zhai && !zhai) {
    // 짜이 다음에는 짜이만. 페이를 켰으면 개수를 2배 이상 불러서 풀 수 있다
    return r.fly && count >= prev.count * 2;
  }
  return higher;
}

/** 이 눈 · 짜이로 부를 수 있는 가장 작은 개수 (없으면 null) */
export function minCount(prev: Bid | null, face: number, zhai: boolean, r: BidRules, firstMin: number, maxCount: number): number | null {
  for (let c = 1; c <= maxCount; c++) if (canBid(prev, { count: c, face, zhai }, r, firstMin, maxCount)) return c;
  return null;
}

/** 이항분포: n 개 중 확률 p 로 k 개 이상 나올 확률 */
export function atLeast(n: number, p: number, k: number): number {
  if (k <= 0) return 1;
  if (k > n) return 0;
  let sum = 0;
  let term = Math.pow(1 - p, n); // P(X=0)
  for (let i = 0; i <= n; i++) {
    if (i >= k) sum += term;
    term = term * ((n - i) / (i + 1)) * (p / (1 - p));
  }
  return Math.min(1, Math.max(0, sum));
}

/** 남의 주사위 하나가 부른 눈으로 칠 확률 */
export const oneProb = (face: number, zhai: boolean) => (isWild(face, zhai) ? 1 / 3 : 1 / 6);

// ── NPC ──
export interface NpcInput {
  me: string;
  myDice: number[];
  totalDice: number;
  /** 이번 판 부르기 기록 (공개) */
  bids: Bid[];
  rules: BidRules;
  firstMin: number;
  maxCount: number;
  pi: boolean;
}

export type NpcChoice =
  | { type: 'bid'; count: number; face: number; zhai: boolean }
  | { type: 'kai'; pi: boolean };

interface LevelCfg {
  /** 확률을 볼 때 섞는 흔들림 (실수) */
  noise: number;
  /** 카이 쪽으로 기우는 정도: 부른 게 맞을 확률이 이것보다 낮으면 카이를 생각한다 */
  kaiBelow: number;
  /** 남이 부른 눈은 그 사람이 가지고 있을 거라고 읽는 정도 (사람 버릇) */
  read: number;
  /** 1이 만능인 걸 가끔 잊는다 */
  forgetWild: number;
  /** 허세: 내가 없는 눈을 부르는 비율 */
  bluff: number;
}

export const NPC_CFG: Record<NpcLevel, LevelCfg> = {
  easy: { noise: 0.3, kaiBelow: 0.22, read: 0, forgetWild: 0.5, bluff: 0 },
  normal: { noise: 0.18, kaiBelow: 0.4, read: 0, forgetWild: 0, bluff: 0.05 },
  hard: { noise: 0, kaiBelow: 0.4, read: 0.5, forgetWild: 0, bluff: 0.05 },
};

/** NPC 가 보기에 bid 가 맞을 확률 */
export function believe(input: NpcInput, bid: { count: number; face: number; zhai: boolean }, level: NpcLevel, forget = false): number {
  const cfg = NPC_CFG[level];
  const mine = countIn(input.myDice, bid.face, bid.zhai, input.rules);
  const p = forget ? 1 / 6 : oneProb(bid.face, bid.zhai);
  let unknown = input.totalDice - input.myDice.length;
  // 남이 마지막으로 부른 눈은 그 사람 컵에 하나쯤 있을 거라고 읽는다: 그 주사위 하나는 맞을 확률이 더 높다
  const hints: number[] = [];
  if (cfg.read > 0) {
    const last = new Map<string, Bid>();
    for (const b of input.bids) if (b.seat !== input.me) last.set(b.seat, b);
    for (const b of last.values()) {
      const same = b.face === bid.face || (isWild(bid.face, bid.zhai) && b.face === 1);
      if (same && unknown > 0) {
        unknown -= 1;
        hints.push(cfg.read + (1 - cfg.read) * p);
      }
    }
  }
  const need = bid.count - mine;
  if (hints.length === 0) return atLeast(unknown, p, need);
  // 읽은 주사위가 k 개 맞을 확률을 나눠서 더한다
  let dist = [1];
  for (const q of hints) {
    const next = new Array(dist.length + 1).fill(0);
    dist.forEach((v, k) => { next[k] += v * (1 - q); next[k + 1] += v * q; });
    dist = next;
  }
  return dist.reduce((sum, v, k) => sum + v * atLeast(unknown, p, need - k), 0);
}

/** NPC 한 수. 순수 함수: 같은 입력 · 같은 rng 면 같은 결과 */
export function npcDecide(input: NpcInput, level: NpcLevel, rng: number): { choice: NpcChoice; rng: number } {
  const cfg = NPC_CFG[level];
  let r = rng;
  const roll = () => { const x = rngNext(r); r = x.state; return x.value; };
  const forget = roll() < cfg.forgetWild;
  const fuzz = (p: number) => Math.min(1, Math.max(0, p + (roll() * 2 - 1) * cfg.noise));
  const prev = input.bids[input.bids.length - 1] ?? null;

  // 부를 수 있는 것 중 가장 그럴듯한 것 (개수는 가장 작게)
  const cands: { bid: { count: number; face: number; zhai: boolean }; p: number; mine: number }[] = [];
  for (const zhai of input.rules.zhai ? [false, true] : [false]) {
    for (let face = 1; face <= 6; face++) {
      const c = minCount(prev, face, zhai, input.rules, input.firstMin, input.maxCount);
      if (c === null) continue;
      const bid = { count: c, face, zhai };
      cands.push({ bid, p: fuzz(believe(input, bid, level, forget)), mine: countIn(input.myDice, face, zhai, input.rules) });
    }
  }
  let best = cands[0] ?? null;
  for (const c of cands) if (!best || c.p > best.p + 1e-9) best = c;

  // 허세: 내가 거의 없는 눈을 그럴듯하게 (너무 무리하지 않는 선에서)
  if (best && cfg.bluff > 0 && roll() < cfg.bluff) {
    const fake = cands.filter((c) => c.mine === 0 && c.p > 0.3);
    if (fake.length > 0) best = fake[Math.floor(roll() * fake.length)];
  }

  if (prev) {
    const pPrev = fuzz(believe(input, prev, level, forget));
    const doubt = 1 - pPrev;
    if (!best || (pPrev < cfg.kaiBelow && doubt > best.p)) {
      const pi = input.pi && pPrev < 0.12 && level !== 'easy';
      return { choice: { type: 'kai', pi }, rng: r };
    }
  }
  if (!best) return { choice: { type: 'kai', pi: false }, rng: r };
  return { choice: { type: 'bid', ...best.bid }, rng: r };
}

/** 피를 받았을 때 판피(×4)로 받아칠까: 내 부르기가 맞을 것 같으면 */
export function npcFanpi(input: NpcInput, level: NpcLevel, rng: number): { fanpi: boolean; rng: number } {
  const prev = input.bids[input.bids.length - 1];
  const x = rngNext(rng);
  if (!prev || level === 'easy') return { fanpi: x.value < 0.2, rng: x.state };
  const p = believe(input, prev, level);
  return { fanpi: p > (level === 'hard' ? 0.6 : 0.7), rng: x.state };
}

/** 시간이 다 됐을 때 내는 가장 무난한 부르기: 내가 가장 많이 가진 눈으로 가장 작게 */
export function safeBid(input: NpcInput): { count: number; face: number; zhai: boolean } | null {
  const prev = input.bids[input.bids.length - 1] ?? null;
  let best: { count: number; face: number; zhai: boolean; p: number } | null = null;
  for (const zhai of prev?.zhai ? [true] : [false]) {
    for (let face = 1; face <= 6; face++) {
      const c = minCount(prev, face, zhai, input.rules, input.firstMin, input.maxCount);
      if (c === null) continue;
      const p = believe(input, { count: c, face, zhai }, 'normal');
      if (!best || p > best.p) best = { count: c, face, zhai, p };
    }
  }
  return best ? { count: best.count, face: best.face, zhai: best.zhai } : null;
}

// 도둑잡기 셈 (확장안 3-3): 덱 · 짝 · 짝 버리기 · NPC 고르기
// 순수 함수만. 규칙 코드(thief.ts) · NPC · 시험이 같이 쓴다.
import { type Card, BW_JOKER, COLOR_JOKER, FULL_52, cardOf, isJoker, isRed, rankOf } from './cards';
import { rngInt } from './rng';
import type { NpcLevel } from './types';

/** 짝: rank = 같은 숫자 두 장 · color = 같은 숫자에 같은 색 (♠♣ 끼리, ♥♦ 끼리) */
export type PairMode = 'rank' | 'color';
/** 도둑 카드: joker = 조커를 넣는다 · queen = 서양식, Q 한 장을 뺀다 (남은 Q 한 장이 도둑) */
export type Variant = 'joker' | 'queen';

export const Q_RANK = 11;
export const K_RANK = 12;
/** 서양식에서 빼는 카드: ♣Q (도둑 둘이면 ♣K 도) */
export const REMOVED_Q = cardOf(3, Q_RANK);
export const REMOVED_K = cardOf(3, K_RANK);

/** 두 장이 짝인가 (조커는 짝이 없다) */
export function isPair(a: Card, b: Card, mode: PairMode): boolean {
  if (a === b || isJoker(a) || isJoker(b)) return false;
  if (rankOf(a) !== rankOf(b)) return false;
  return mode === 'rank' || isRed(a) === isRed(b);
}

/** 이 판의 덱 (섞기 전). thieves = 도둑 카드 수 (1 또는 2) */
export function thiefDeck(variant: Variant, thieves: 1 | 2): Card[] {
  if (variant === 'queen') {
    const gone = thieves === 2 ? [REMOVED_Q, REMOVED_K] : [REMOVED_Q];
    return FULL_52.filter((c) => !gone.includes(c));
  }
  return thieves === 2 ? [...FULL_52, BW_JOKER, COLOR_JOKER] : [...FULL_52, BW_JOKER];
}

/** 손패에서 짝을 모두 버린다 (앞에서부터 찾는다). 남은 손패는 순서를 지킨다 */
export function discardPairs(hand: Card[], mode: PairMode): { hand: Card[]; pairs: Card[][] } {
  const rest = [...hand];
  const pairs: Card[][] = [];
  for (let i = 0; i < rest.length; i++) {
    const j = rest.findIndex((c, k) => k > i && isPair(rest[i], c, mode));
    if (j < 0) continue;
    pairs.push([rest[i], rest[j]]);
    rest.splice(j, 1);
    rest.splice(i, 1);
    i--;
  }
  return { hand: rest, pairs };
}

/** 카드 묶음 안에 짝이 하나라도 있나 (없으면 판이 끝난다: 남은 건 도둑 카드뿐) */
export function anyPair(cards: Card[], mode: PairMode): boolean {
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) if (isPair(cards[i], cards[j], mode)) return true;
  }
  return false;
}

/** 도둑일 수 있는 카드 (NPC 가 자기 손에서 본다): 조커, 서양식이면 Q (도둑 둘이면 K 도) */
export function isThiefCandidate(c: Card, variant: Variant, thieves: 1 | 2): boolean {
  if (variant === 'joker') return isJoker(c);
  return rankOf(c) === Q_RANK || (thieves === 2 && rankOf(c) === K_RANK);
}

// ── NPC (확장안 3-2) ──
// 뽑기는 원래 운이다. 차이는 「방금 짝 없이 들어온 카드」 표시를 읽느냐, 내 손을 섞어서 숨기느냐에서 난다.
// 짝 없이 들어온 카드는 그 사람 손에도, 그 카드를 내준 사람 손에도 짝이 없다는 뜻이라
// 도둑 카드가 아니면 대개 내 짝이다 (셋이 하면 꼭 내 짝).
// - 쉬움: 아무거나 뽑고, 섞지 않는다
// - 보통: 아무거나 뽑고, 도둑일 수 있는 카드를 받으면 반쯤 섞는다
// - 어려움: 도둑 카드가 다 내 손에 있거나 남들 손에 도둑 카드가 드물면 표시된 카드를 뽑고, 들어온 카드가 표시되면 늘 섞는다
export interface PickView {
  /** 뽑을 사람 손패 장수 */
  count: number;
  /** 그 사람 손에서 짝 없이 방금 들어온 카드 자리 (없으면 −1) */
  tag: number;
  /** 도둑 카드가 모두 내 손에 있다 (그러면 표시된 카드는 꼭 짝이다) */
  allMine: boolean;
  /** 남들 손에 있는 카드 중 도둑 카드 비율 (어림) */
  risk: number;
}

/** 어려움 NPC 가 표시된 카드를 뽑는 도둑 카드 비율 기준 (1,000판 시험으로 고름) */
export const TAG_RISK = 0.2;

export function npcPick(v: PickView, level: NpcLevel, rng0: number): { i: number; rng: number } {
  const n = Math.max(1, v.count);
  if (level === 'hard' && v.tag >= 0 && v.tag < n && (v.allMine || v.risk < TAG_RISK)) return { i: v.tag, rng: rng0 };
  const r = rngInt(rng0, 0, n - 1);
  return { i: r.value, rng: r.state };
}

/** 뽑은 뒤 내 손을 섞을까. tagged = 짝 없이 들어와 표시된 카드 (없으면 −1) */
export function npcShuffle(tagged: Card, level: NpcLevel, candidate: boolean, rng0: number): { yes: boolean; rng: number } {
  if (tagged < 0 || level === 'easy') return { yes: false, rng: rng0 };
  if (level === 'hard') return { yes: true, rng: rng0 };
  if (!candidate) return { yes: false, rng: rng0 };
  const r = rngInt(rng0, 0, 1);
  return { yes: r.value === 1, rng: r.state };
}

// 블랙잭 셈 (설계안 1-3, 6): 카드 · 점수 · 기본 전략표 · 카드 세기(하이로우) · NPC 고르기
// 순수 함수만. 규칙 코드(blackjack.ts) · NPC · 시험이 같이 쓴다.
import { rngInt, shuffle } from './rng';
import type { NpcLevel } from './types';

/** 카드 한 장 = 0 이상 숫자. 벌이 여러 개라 52로 나눈 나머지가 카드 모양이다 */
export type Card = number;

// 글자는 공통 카드(cards.ts)와 같다. 블랙잭은 벌이 여러 개라 번호를 52로 나눈 나머지로 본다
import { RANK_LABEL, SUIT_LABEL } from './cards';
export { RANK_LABEL, SUIT_LABEL };

/** 0 = A, 1 = 2 … 9 = 10, 10 = J, 11 = Q, 12 = K */
export const rankOf = (c: Card) => (c % 52) % 13;
export const suitOf = (c: Card) => Math.floor((c % 52) / 13);
export const isRed = (c: Card) => suitOf(c) === 1 || suitOf(c) === 2;
export const cardLabel = (c: Card) => `${RANK_LABEL[rankOf(c)]}${SUIT_LABEL[suitOf(c)]}`;

/** 카드 점수. A 는 11 (handValue 가 넘치면 1로 낮춘다) */
export function pointOf(c: Card): number {
  const r = rankOf(c);
  if (r === 0) return 11;
  return r >= 9 ? 10 : r + 1;
}

export interface HandValue {
  total: number;
  /** A 를 11로 세고 있으면 소프트 */
  soft: boolean;
}

export function handValue(cards: Card[]): HandValue {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    const p = pointOf(c);
    if (p === 11) aces++;
    total += p;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 };
}

/** 처음 두 장으로 21 (스플릿한 손은 블랙잭이 아니다: 규칙 코드에서 따로 거른다) */
export const isBlackjack = (cards: Card[]) => cards.length === 2 && handValue(cards).total === 21;

/** 새 신발(카드 통): 벌 수만큼 섞는다 */
export function newShoe(decks: number, rng: number): { shoe: Card[]; rng: number } {
  const all = Array.from({ length: 52 * decks }, (_, i) => i);
  const s = shuffle(all, rng);
  return { shoe: s.items, rng: s.state };
}

/** 하이로우: 2~6 은 +1, 7~9 는 0, 10 · 그림 · A 는 −1 */
export function hiLo(c: Card): number {
  const p = pointOf(c);
  if (p >= 10) return -1;
  return p <= 6 ? 1 : 0;
}

/** 진짜 셈 = 지금까지 본 카드 셈 ÷ 남은 벌 수 (반 벌 아래로는 반 벌로 친다) */
export function trueCount(rc: number, cardsLeft: number): number {
  return rc / Math.max(0.5, cardsLeft / 52);
}

export type Move = 'hit' | 'stand' | 'double' | 'split' | 'surrender';

export interface MoveOptions {
  canDouble: boolean;
  canSplit: boolean;
  canSurrender: boolean;
  /** 딜러가 소프트 17에서 받는가 */
  h17: boolean;
}

const isPair = (cards: Card[]) => cards.length === 2 && pointOf(cards[0]) === pointOf(cards[1]);

/**
 * 기본 전략표 (여러 벌 · 더블 스플릿 됨 · 늦은 항복). 내 패 × 딜러 보이는 카드.
 * 더블을 못 하면 「더블」 자리는 받기, 소프트 18 은 멈춤으로 바꾼다.
 */
export function basicMove(cards: Card[], up: Card, o: MoveOptions): Move {
  const d = pointOf(up); // 2 ~ 11 (A)
  const v = handValue(cards);
  const t = v.total;
  const dbl = (fallback: Move): Move => (o.canDouble && cards.length === 2 ? 'double' : fallback);

  if (o.canSplit && isPair(cards)) {
    const p = pointOf(cards[0]);
    const split =
      p === 11 || p === 8 ? true
        : p === 2 || p === 3 || p === 7 ? d <= 7
          : p === 4 ? d === 5 || d === 6
            : p === 6 ? d <= 6
              : p === 9 ? d <= 9 && d !== 7
                : false; // 5 · 10 은 나누지 않는다
    if (split) return 'split';
  }

  if (o.canSurrender && cards.length === 2 && !v.soft) {
    const eights = isPair(cards) && pointOf(cards[0]) === 8;
    if (t === 16 && d >= 9 && !eights) return 'surrender';
    if (t === 15 && (d === 10 || (o.h17 && d === 11))) return 'surrender';
    if (o.h17 && t === 17 && d === 11) return 'surrender';
  }

  if (v.soft) {
    if (t >= 20) return 'stand';
    if (t === 19) return o.h17 && d === 6 ? dbl('stand') : 'stand';
    if (t === 18) {
      if (d >= 9) return 'hit';
      if (d >= 3 && d <= 6) return dbl('stand');
      if (d === 2 && o.h17) return dbl('stand');
      return 'stand';
    }
    if (t === 17) return d >= 3 && d <= 6 ? dbl('hit') : 'hit';
    if (t === 15 || t === 16) return d >= 4 && d <= 6 ? dbl('hit') : 'hit';
    if (t === 13 || t === 14) return d >= 5 && d <= 6 ? dbl('hit') : 'hit';
    return 'hit';
  }

  if (t >= 17) return 'stand';
  if (t >= 13) return d <= 6 ? 'stand' : 'hit';
  if (t === 12) return d >= 4 && d <= 6 ? 'stand' : 'hit';
  if (t === 11) return d <= 10 || o.h17 ? dbl('hit') : 'hit';
  if (t === 10) return d <= 9 ? dbl('hit') : 'hit';
  if (t === 9) return d >= 3 && d <= 6 ? dbl('hit') : 'hit';
  return 'hit';
}

/**
 * 어려움: 기본 전략표에 카드 세기를 더한다 (진짜 셈에 따라 몇 군데를 바꾼다, 「일러스트리어스 18」 중 자주 나오는 것).
 */
export function countedMove(cards: Card[], up: Card, o: MoveOptions, tc: number): Move {
  const base = basicMove(cards, up, o);
  if (base === 'surrender') return base;
  const d = pointOf(up);
  const v = handValue(cards);
  const t = v.total;
  if (o.canSplit && isPair(cards) && pointOf(cards[0]) === 10) {
    if ((d === 5 && tc >= 5) || (d === 6 && tc >= 4)) return 'split';
    return 'stand';
  }
  if (v.soft) return base;
  const canDbl = o.canDouble && cards.length === 2;
  if (t === 16 && d === 10 && tc >= 0) return 'stand';
  if (t === 16 && d === 9 && tc >= 5) return 'stand';
  if (t === 15 && d === 10 && tc >= 4) return 'stand';
  if (t === 13 && ((d === 2 && tc <= -1) || (d === 3 && tc <= -2))) return 'hit';
  if (t === 12) {
    if ((d === 2 && tc >= 3) || (d === 3 && tc >= 2)) return 'stand';
    if ((d === 4 && tc < 0) || (d === 5 && tc <= -2) || (d === 6 && tc <= -1)) return 'hit';
  }
  if (canDbl && t === 11 && d === 11 && tc >= 1) return 'double';
  if (canDbl && t === 10 && d >= 10 && tc >= 4) return 'double';
  if (canDbl && t === 9 && ((d === 2 && tc >= 1) || (d === 7 && tc >= 3))) return 'double';
  return base;
}

/** 쉬움: 15 이하면 받고, 16부터 멈춘다. 더블 · 스플릿 · 항복은 안 한다 */
export function easyMove(cards: Card[]): Move {
  return handValue(cards).total <= 15 ? 'hit' : 'stand';
}

/** NPC 가 보는 것: 내 패 · 딜러 보이는 카드 · 지금까지 공개된 카드 셈 · 남은 카드 수 (모두 공개 정보) */
export interface BjNpcInput {
  cards: Card[];
  up: Card;
  rc: number;
  cardsLeft: number;
  options: MoveOptions;
}

export function npcMove(input: BjNpcInput, level: NpcLevel): Move {
  if (level === 'easy') return easyMove(input.cards);
  if (level === 'normal') return basicMove(input.cards, input.up, input.options);
  return countedMove(input.cards, input.up, input.options, trueCount(input.rc, input.cardsLeft));
}

/** 거는 크기로 고를 수 있는 배틀칩 */
export const BETS = [10, 20, 50, 100, 200];
export const MIN_BET = BETS[0];

/** 가진 배틀칩 안에서 가장 가까운 거는 크기 */
export function fitBet(want: number, have: number): number {
  const ok = BETS.filter((b) => b <= Math.max(have, MIN_BET));
  let best = ok[0] ?? MIN_BET;
  for (const b of ok) if (b <= want) best = b;
  return best;
}

/**
 * NPC 거는 크기 (설계안 6-1 대담함): 쉬움은 조금씩 들쭉날쭉, 보통은 늘 50,
 * 어려움은 남은 덱이 유리할수록(진짜 셈이 클수록) 크게 건다.
 */
export function npcBet(level: NpcLevel, rc: number, cardsLeft: number, have: number, rng: number): { bet: number; rng: number } {
  if (level === 'easy') {
    const r = rngInt(rng, 0, 1);
    return { bet: fitBet(r.value === 0 ? 10 : 20, have), rng: r.state };
  }
  if (level === 'normal') return { bet: fitBet(50, have), rng };
  const tc = trueCount(rc, cardsLeft);
  const want = tc >= 4 ? 200 : tc >= 3 ? 100 : tc >= 2 ? 50 : 10;
  return { bet: fitBet(want, have), rng };
}

/** 보험: 어려움만, 진짜 셈이 3 이상일 때 (10 이 많이 남았을 때) */
export function npcInsure(level: NpcLevel, rc: number, cardsLeft: number): boolean {
  return level === 'hard' && trueCount(rc, cardsLeft) >= 3;
}

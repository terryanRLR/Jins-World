// 대부호 셈 (확장안 3-2): 카드 세기 · 낼 수 있는 묶음 · NPC. 순수 함수만.
// 세기: 3 < 4 < … < K < A < 2, 조커는 한 장으로 내면 무엇보다 세고, 묶음에서는 아무 숫자 대신.
// 혁명 중에는 세기가 뒤집힌다 (조커 한 장은 그래도 가장 셈).
import { type Card, isJoker, rankOf } from './cards';
import type { NpcLevel } from './types';
import { rngNext } from './rng';

/** 3 = 0 … K = 10, A = 11, 2 = 12. 조커 = 13 */
export const power = (c: Card) => (isJoker(c) ? 13 : (rankOf(c) + 11) % 13);
export const JOKER_POWER = 13;

export interface Play {
  /** 묶음 숫자의 세기 (조커만 한 장이면 13) */
  power: number;
  count: number;
}

/** 이 카드들이 하나의 묶음인가: 조커 빼고 모두 같은 숫자. 묶음의 세기 */
export function playOf(cards: Card[]): Play | null {
  if (cards.length === 0 || cards.length > 4 + 1) return null;
  const real = cards.filter((c) => !isJoker(c));
  if (real.length === 0) return cards.length === 1 ? { power: JOKER_POWER, count: 1 } : null;
  const p = power(real[0]);
  if (real.some((c) => power(c) !== p)) return null;
  if (cards.length > 5) return null;
  return { power: p, count: cards.length };
}

/** a 가 b 를 이기나 (같은 장수에서). 혁명이면 거꾸로. 조커 한 장은 늘 이긴다 */
export function beats(a: Play, b: Play, rev: boolean): boolean {
  if (a.count !== b.count) return false;
  if (b.power === JOKER_POWER) return false;
  if (a.power === JOKER_POWER) return true;
  return rev ? a.power < b.power : a.power > b.power;
}

/** 손패에서 낼 수 있는 묶음 모두 (table 이 없으면 아무 묶음). 조커는 한 장으로 또는 묶음에 한 장 끼워서 */
export function legalPlays(hand: Card[], table: Play | null, rev: boolean): Card[][] {
  const jokers = hand.filter(isJoker);
  const byPower = new Map<number, Card[]>();
  for (const c of hand) if (!isJoker(c)) byPower.set(power(c), [...(byPower.get(power(c)) ?? []), c]);
  const out: Card[][] = [];
  const ok = (cards: Card[]) => {
    const p = playOf(cards);
    if (!p) return;
    if (table && !beats(p, table, rev)) return;
    out.push(cards);
  };
  for (const [, cs] of byPower) {
    for (let n = 1; n <= cs.length; n++) ok(cs.slice(0, n));
    if (jokers.length > 0) for (let n = 1; n <= cs.length; n++) ok([...cs.slice(0, n), jokers[0]]);
  }
  if (jokers.length > 0) ok([jokers[0]]);
  return out;
}

/** 손패 정렬: 약한 것부터 (혁명이면 거꾸로 보이게 하지 않는다: 늘 같은 순서가 찾기 쉽다) */
export const sortHand = (hand: Card[]) => [...hand].sort((a, b) => power(a) - power(b) || a - b);

export interface NpcView {
  hand: Card[];
  table: Play | null;
  rev: boolean;
  /** 남은 사람들의 손패 장수 (나 빼고) */
  others: number[];
}

/**
 * NPC 가 낼 묶음 (null = 패스).
 * - 쉬움: 낼 수 있는 것 중 아무거나 (가끔 그냥 패스)
 * - 보통: 가장 약한 묶음. 묶음을 깨지 않는 것 먼저, 조커 · 가장 센 카드는 손이 적을 때까지 아낀다
 * - 어려움: 보통 + 처음 낼 때는 장수가 많은 약한 묶음부터 털고, 약한 손이면 혁명, 손이 거의 비면 센 것으로 끊는다
 */
export function npcPlay(v: NpcView, level: NpcLevel, rng0: number): { cards: Card[] | null; rng: number } {
  let rng = rng0;
  const plays = legalPlays(v.hand, v.table, v.rev);
  if (plays.length === 0) return { cards: null, rng };
  const strength = (p: Play) => (p.power === JOKER_POWER ? 100 : v.rev ? 12 - p.power : p.power);
  const groupSize = (cards: Card[]) => {
    const real = cards.find((c) => !isJoker(c));
    return real === undefined ? 1 : v.hand.filter((c) => !isJoker(c) && power(c) === power(real)).length;
  };
  if (level === 'easy') {
    const r = rngNext(rng);
    rng = r.state;
    if (v.table && r.value < 0.25) return { cards: null, rng };
    const r2 = rngNext(rng);
    rng = r2.state;
    return { cards: plays[Math.floor(r2.value * plays.length)], rng };
  }
  const few = v.hand.length <= 3;
  const noJoker = plays.filter((p) => !p.some(isJoker));
  // 조커 · 가장 센 카드는 아낀다 (손이 적으면 쓴다)
  let pool = few ? plays : noJoker.filter((p) => strength(playOf(p)!) < 11 || v.hand.length <= 5);
  if (pool.length === 0) {
    if (v.table) return { cards: null, rng }; // 아끼느라 패스
    pool = plays;
  }
  // 묶음을 깨지 않는 것 (가진 장수를 다 내는 것) 먼저
  const whole = pool.filter((p) => p.filter((c) => !isJoker(c)).length === groupSize(p));
  const cand = whole.length > 0 ? whole : pool;
  if (level === 'hard') {
    // 약한 손이면 혁명 (4장 묶음)
    const quads = plays.filter((p) => p.length >= 4);
    const weak = v.hand.filter((c) => !isJoker(c) && (v.rev ? power(c) >= 8 : power(c) <= 4)).length;
    if (quads.length > 0 && !v.rev && weak >= v.hand.length / 2) return { cards: quads[0], rng };
    // 손이 거의 비었으면 가장 센 것으로 끊고 마지막을 낸다
    if (few && v.table) {
      const best = [...plays].sort((a, b) => strength(playOf(b)!) - strength(playOf(a)!))[0];
      return { cards: best, rng };
    }
    // 처음 낼 때: 약한 것 중 장수가 많은 묶음부터 (한 번에 많이 턴다)
    if (!v.table) {
      const sorted = [...cand].sort((a, b) => strength(playOf(a)!) - strength(playOf(b)!) || b.length - a.length);
      const low = sorted.filter((p) => strength(playOf(p)!) <= strength(playOf(sorted[0])!) + 2);
      return { cards: low.sort((a, b) => b.length - a.length)[0], rng };
    }
  }
  const sorted = [...cand].sort((a, b) => strength(playOf(a)!) - strength(playOf(b)!) || a.length - b.length);
  return { cards: sorted[0], rng };
}

/** 바칠 카드 (가장 센 것부터 n 장) */
export function bestCards(hand: Card[], n: number): Card[] {
  return [...hand].sort((a, b) => power(b) - power(a) || b - a).slice(0, n);
}
/** 돌려줄 카드 (가장 약한 것부터 n 장) */
export function worstCards(hand: Card[], n: number): Card[] {
  return [...hand].sort((a, b) => power(a) - power(b) || a - b).slice(0, n);
}

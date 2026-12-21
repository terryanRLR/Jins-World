// 훌라 셈 (확장안 3-4): 등록 묶음 검사 · 붙이기 · 점수 · 버린 카드 쓰는 법 · NPC 판단.
// 순수 함수만. 카드 번호는 engine/cards.ts (0~51, 52 · 53 조커).
import { type Card, isJoker, rankOf, suitOf } from './cards';
import { rngInt } from './rng';
import type { NpcLevel } from './types';

export interface MeldRules {
  /** 조커를 아무 카드 대신 쓴다 */
  jokers: boolean;
  /** Q-K-A 도 이어진 것으로 */
  wrap: boolean;
  /** 7은 한 장만으로도 등록 */
  seven: boolean;
}

export interface Meld {
  id: number;
  owner: string;
  cards: Card[];
  /** 7 한 장으로 시작한 묶음: 같은 숫자 · 같은 모양 이어진 것이면 두 장부터 붙일 수 있다 */
  solo7: boolean;
}

/** 남은 카드 점수: A = 1, 2~10 = 숫자, J · Q · K = 10, 조커 = 20 */
export function cardPoints(c: Card): number {
  if (isJoker(c)) return 20;
  const r = rankOf(c);
  return r >= 10 ? 10 : r + 1;
}
export const handPoints = (cards: Card[]) => cards.reduce((a, c) => a + cardPoints(c), 0);

/** 같은 숫자 3~4장 (조커 포함 4장까지) */
export function isSet(cards: Card[], min = 3): boolean {
  if (cards.length < min || cards.length > 4) return false;
  const real = cards.filter((c) => !isJoker(c));
  if (real.length === 0) return false;
  return real.every((c) => rankOf(c) === rankOf(real[0])) && new Set(real).size === real.length;
}

/** 같은 모양 이어진 것 (조커가 빈칸을 채운다). A 는 아래쪽만, wrap 이면 K 다음 A 도 */
export function isRun(cards: Card[], wrap: boolean, min = 3): boolean {
  if (cards.length < min) return false;
  const real = cards.filter((c) => !isJoker(c));
  if (real.length === 0) return false;
  const suit = suitOf(real[0]);
  if (!real.every((c) => suitOf(c) === suit)) return false;
  const tryRanks = (ranks: number[], top: number) => {
    if (new Set(ranks).size !== ranks.length) return false;
    const lo = Math.min(...ranks);
    const hi = Math.max(...ranks);
    const gaps = hi - lo + 1 - ranks.length;
    const jokers = cards.length - ranks.length;
    // 빈칸을 다 채우고, 남는 조커는 끝에 붙는데 A 아래 · 맨 위를 넘으면 안 된다
    return gaps <= jokers && cards.length <= top + 1;
  };
  const ranks = real.map(rankOf);
  if (tryRanks(ranks, 12)) return true;
  // Q-K-A: A 를 14번째로
  return wrap && ranks.includes(0) && tryRanks(ranks.map((r) => (r === 0 ? 13 : r)), 13);
}

/** 새로 등록할 수 있는 묶음인가 */
export function isMeld(cards: Card[], r: MeldRules): boolean {
  if (!r.jokers && cards.some(isJoker)) return false;
  if (r.seven && cards.length === 1 && !isJoker(cards[0]) && rankOf(cards[0]) === 6) return true;
  return isSet(cards) || isRun(cards, r.wrap);
}

/** 이 묶음에 카드들을 붙일 수 있는가 */
export function canAttach(meld: Meld, cards: Card[], r: MeldRules): boolean {
  if (cards.length === 0) return false;
  if (!r.jokers && cards.some(isJoker)) return false;
  const all = [...meld.cards, ...cards];
  if (isSet(all) || isRun(all, r.wrap)) return true;
  // 7 한 장 묶음은 두 장부터: 같은 숫자 (4장까지) · 같은 모양 이어진 것
  return meld.solo7 && (isSet(all, 2) || isRun(all, r.wrap, 2));
}

/** 묶음을 보기 좋게 늘어놓는다 (같은 숫자는 모양 순, 이어진 것은 숫자 순, 조커는 빈칸에) */
export function sortMeld(cards: Card[], wrap: boolean): Card[] {
  const real = cards.filter((c) => !isJoker(c)).sort((a, b) => rankOf(a) - rankOf(b) || a - b);
  const jokers = cards.filter(isJoker);
  if (jokers.length === 0 || real.length === 0) return real.concat(jokers);
  if (real.every((c) => rankOf(c) === rankOf(real[0]))) return real.concat(jokers);
  // 이어진 것: 빈칸에 조커
  const hi = (c: Card) => (wrap && rankOf(c) === 0 && real.some((x) => rankOf(x) >= 11) ? 13 : rankOf(c));
  const sorted = [...real].sort((a, b) => hi(a) - hi(b));
  const out: Card[] = [];
  const js = [...jokers];
  for (let i = 0; i < sorted.length; i++) {
    out.push(sorted[i]);
    if (i + 1 < sorted.length) for (let g = hi(sorted[i]) + 1; g < hi(sorted[i + 1]) && js.length; g++) out.push(js.shift()!);
  }
  return out.concat(js);
}

/** 손패에서 만들 수 있는 묶음 모두 (손은 8장 안팎이라 다 찾아볼 수 있다) */
export function allMelds(hand: Card[], r: MeldRules): Card[][] {
  const out: Card[][] = [];
  const n = hand.length;
  if (n > 14) return out;
  for (let mask = 1; mask < 1 << n; mask++) {
    const pick: Card[] = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) pick.push(hand[i]);
    if (isMeld(pick, r)) out.push(pick);
  }
  return out;
}

/**
 * 겹치지 않게 묶음을 골라 가장 많은 점수를 내는 방법.
 * min = 첫 등록 최소 점수 (아직 등록 안 했으면 고른 묶음 하나하나가 넘어야 한다)
 */
export function bestMelds(hand: Card[], r: MeldRules, min = 0): Card[][] {
  const melds = allMelds(hand, r).filter((m) => handPoints(m) >= min);
  let best: Card[][] = [];
  let bestPts = -1;
  const go = (i: number, used: Set<Card>, chosen: Card[][], pts: number) => {
    if (pts > bestPts || (pts === bestPts && chosen.length < best.length)) { best = [...chosen]; bestPts = pts; }
    for (let k = i; k < melds.length; k++) {
      const m = melds[k];
      if (m.some((c) => used.has(c))) continue;
      for (const c of m) used.add(c);
      chosen.push(m);
      go(k + 1, used, chosen, pts + handPoints(m));
      chosen.pop();
      for (const c of m) used.delete(c);
    }
  };
  go(0, new Set(), [], 0);
  return best;
}

/** 손패 카드를 하나씩 기존 묶음에 붙이는 방법 (붙일 수 있는 것 모두, 한 장씩) */
export function attachMoves(hand: Card[], melds: Meld[], r: MeldRules): { card: Card; to: number }[] {
  const out: { card: Card; to: number }[] = [];
  for (const c of hand) {
    const m = melds.find((x) => canAttach(x, [c], r));
    if (m) out.push({ card: c, to: m.id });
  }
  return out;
}

/** 버린 카드 하나를 가져와 바로 쓰는 법: 새 묶음(손패 카드와 함께) 또는 붙이기 */
export interface UseCard { cards: Card[]; to?: number }
export function usesOf(card: Card, hand: Card[], melds: Meld[], r: MeldRules, registered: boolean, min = 0): UseCard[] {
  const out: UseCard[] = [];
  for (const m of allMelds([...hand, card], r)) {
    if (!m.includes(card)) continue;
    if (!registered && handPoints(m) < min) continue;
    out.push({ cards: m.filter((c) => c !== card) });
  }
  if (registered) for (const m of melds) if (canAttach(m, [card], r)) out.push({ cards: [], to: m.id });
  // 많이 내는 것부터
  return out.sort((a, b) => b.cards.length - a.cards.length || handPoints(b.cards) - handPoints(a.cards));
}

// ── NPC ──

/** 남은 카드가 앞으로 묶음이 될 가능성 (같은 숫자 · 같은 모양 가까운 카드 수) */
export function potential(c: Card, hand: Card[]): number {
  if (isJoker(c)) return 99;
  let p = 0;
  for (const x of hand) {
    if (x === c) continue;
    if (isJoker(x)) { p += 1; continue; }
    if (rankOf(x) === rankOf(c)) p += 2;
    else if (suitOf(x) === suitOf(c) && Math.abs(rankOf(x) - rankOf(c)) <= 2) p += Math.abs(rankOf(x) - rankOf(c)) === 1 ? 2 : 1;
  }
  return p;
}

/** 아직 안 보인 카드 중에 이 카드와 묶일 수 있는 것 (같은 숫자 · 같은 모양 ±2). seen = 버린 더미 · 등록 묶음 */
export function liveCount(c: Card, hand: Card[], seen: Set<Card>): number {
  if (isJoker(c)) return 99;
  let n = 0;
  for (let s = 0; s < 4; s++) {
    for (let d = -2; d <= 2; d++) {
      const rk = rankOf(c) + d;
      if (rk < 0 || rk > 12) continue;
      if (d !== 0 && s !== suitOf(c)) continue;
      const x = s * 13 + rk;
      if (x === c || seen.has(x) || hand.includes(x)) continue;
      n += d === 0 ? 2 : Math.abs(d) === 1 ? 2 : 1;
    }
  }
  return n;
}

/**
 * 버릴 카드. 보통은 묶일 가능성이 낮은 카드부터, 어려움은 아직 안 보인 카드까지 세고(남이 버리거나 등록한 카드는 다시 안 온다)
 * 남이 바로 쓸 수 있는 카드(붙일 수 있는 것)는 피한다
 */
export function npcDiscard(hand: Card[], melds: Meld[], r: MeldRules, level: NpcLevel, rng0: number, seen: Set<Card> = new Set()): { card: Card; rng: number } {
  if (hand.length === 1) return { card: hand[0], rng: rng0 };
  if (level === 'easy') {
    // 가장 높은 카드 (같으면 아무거나)
    const top = Math.max(...hand.map(cardPoints));
    const pool = hand.filter((c) => cardPoints(c) === top && !isJoker(c));
    const list = pool.length ? pool : hand;
    const k = rngInt(rng0, 0, list.length - 1);
    return { card: list[k.value], rng: k.state };
  }
  const score = (c: Card) => {
    let s = potential(c, hand) * 10 - cardPoints(c);
    if (level === 'hard') {
      s += liveCount(c, hand, seen);
      if (melds.some((m) => canAttach(m, [c], r))) s += 25; // 남이 땡큐 · 붙이기로 쓸 수 있다
    }
    return s;
  };
  const sorted = [...hand].sort((a, b) => score(a) - score(b) || cardPoints(b) - cardPoints(a) || a - b);
  return { card: sorted[0], rng: rng0 };
}

/** 버린 카드를 가져갈까 (내 차례) */
export function npcTake(card: Card, hand: Card[], melds: Meld[], r: MeldRules, registered: boolean, min: number, level: NpcLevel): UseCard | null {
  const uses = usesOf(card, hand, melds, r, registered, min);
  if (uses.length === 0) return null;
  if (level === 'easy') return null; // 쉬움은 늘 덱에서
  return uses[0];
}

/** 땡큐 할까 (남의 차례). ms = 누를 때까지 (0 이면 안 함) */
export function npcThanks(card: Card, hand: Card[], melds: Meld[], r: MeldRules, registered: boolean, min: number, level: NpcLevel, rng0: number):
  { use: UseCard | null; ms: number; rng: number } {
  const uses = usesOf(card, hand, melds, r, registered, min);
  const p = rngInt(rng0, 0, 99);
  const want = level === 'easy' ? 30 : level === 'normal' ? 55 : 95;
  if (uses.length === 0 || p.value >= want) return { use: null, ms: 0, rng: p.state };
  const t = rngInt(p.state, level === 'hard' ? 500 : 900, level === 'hard' ? 1400 : 2400);
  return { use: uses[0], ms: t.value, rng: t.state };
}

/** 스톱할까: 내 점수가 아주 낮고, 남들이 아직 여러 장 들고 있을 때 */
export function npcStop(myPts: number, otherCounts: number[], level: NpcLevel): boolean {
  if (level === 'easy') return false;
  const lim = level === 'hard' ? 5 : 3;
  return myPts <= lim && otherCounts.every((n) => n >= 2);
}

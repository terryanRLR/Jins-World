// 세븐 (7 늘어놓기) 셈 (확장안 3-2 표): 낼 수 있는 카드 · NPC 판단. 순수 함수만.
// 판에는 모양마다 7부터 위아래로 이어진다. 같은 모양 바로 옆 숫자가 판에 있으면 낼 수 있다.
import { type Card, rankOf, suitOf, cardOf } from './cards';
import { rngInt } from './rng';
import type { NpcLevel } from './types';

export const SEVEN = 6; // rankOf 로 7

/** 모양 s 의 줄 끝: 7부터 위 · 아래로 판에 이어진 마지막 숫자 (7이 없으면 null) */
export function rowEnds(s: number, board: Card[]): { lo: number; hi: number } | null {
  const has = (r: number) => board.includes(cardOf(s, r));
  if (!has(SEVEN)) return null;
  let lo = SEVEN;
  let hi = SEVEN;
  while (lo > 0 && has(lo - 1)) lo--;
  while (hi < 12 && has(hi + 1)) hi++;
  return { lo, hi };
}

/** 이 카드를 지금 낼 수 있나: 7이거나, 같은 모양 줄 끝 바로 다음 숫자 (빠진 사람 카드는 판에 미리 놓여 있다가 줄이 닿으면 이어진다) */
export function canPlay(c: Card, board: Card[]): boolean {
  if (board.includes(c)) return false;
  const r = rankOf(c);
  if (r === SEVEN) return true;
  const e = rowEnds(suitOf(c), board);
  return !!e && (r === e.hi + 1 || r === e.lo - 1);
}

export const playable = (hand: Card[], board: Card[]) => hand.filter((c) => canPlay(c, board));

/**
 * 이 카드를 내면 좋은 정도.
 * mine = 내 손에서 그 방향으로 더 있는 카드 수 (내가 나중에 낼 길이 열린다),
 * opens = 내 다음 카드까지 사이에 있는 남의 카드 수 (남에게 길을 열어 준다)
 */
export function playInfo(c: Card, hand: Card[], board: Card[]): { mine: number; opens: number } {
  const r = rankOf(c);
  const s = suitOf(c);
  if (r === SEVEN) return { mine: 0, opens: 0 };
  const d = r > SEVEN ? 1 : -1;
  let mine = 0;
  let opens = 0;
  let gapOpen = true;
  for (let k = r + d; k >= 0 && k <= 12; k += d) {
    const x = cardOf(s, k);
    if (board.includes(x)) continue;
    if (hand.includes(x)) { mine++; gapOpen = false; continue; }
    if (gapOpen) opens++;
  }
  return { mine, opens };
}

/**
 * NPC: 낼 카드 (null = 패스).
 * 쉬움 = 낼 수 있으면 아무거나, 보통 = 내 길을 여는 카드부터 · 남에게 길을 덜 여는 카드,
 * 어려움 = 보통 + 남만 좋아지는 카드뿐이면 패스를 아껴 쓰며 막는다
 */
export function npcPlay(hand: Card[], board: Card[], passLeft: number, level: NpcLevel, rng0: number): { card: Card | null; rng: number } {
  const can = playable(hand, board);
  if (can.length === 0) return { card: null, rng: rng0 };
  if (level === 'easy') {
    const k = rngInt(rng0, 0, can.length - 1);
    return { card: can[k.value], rng: k.state };
  }
  const scored = can.map((c) => {
    const p = playInfo(c, hand, board);
    const score = level === 'hard' ? p.mine * 3 - p.opens : p.mine * 2 - p.opens * 0.5;
    return { c, score, p };
  }).sort((a, b) => b.score - a.score || Math.abs(rankOf(b.c) - SEVEN) - Math.abs(rankOf(a.c) - SEVEN) || a.c - b.c);
  const best = scored[0];
  // 어려움: 남에게 길만 열어 주는 카드뿐이고, 패스가 넉넉하고, 손이 아직 많으면 버틴다
  if (level === 'hard' && best.p.mine === 0 && best.p.opens >= 2 && passLeft >= 2 && hand.length >= 3) return { card: null, rng: rng0 };
  return { card: best.c, rng: rng0 };
}

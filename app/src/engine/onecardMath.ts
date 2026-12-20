// 원카드 셈 (설계안 1-4, 6): 카드 · 낼 수 있는지 · 공격 장수 · NPC 고르기
// 순수 함수만. 규칙 코드(onecard.ts) · NPC · 시험이 같이 쓴다.
import { rngInt, shuffle } from './rng';
import type { NpcLevel } from './types';

/** 카드 한 장. 0~51 은 보통 카드 (13으로 나눈 몫이 모양, 나머지가 숫자), 52 = 흑백 조커, 53 = 컬러 조커 */
export type Card = number;

export const BW_JOKER = 52;
export const COLOR_JOKER = 53;
export const DECK_SIZE = 54;

export const RANK_LABEL = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUIT_LABEL = ['♠', '♥', '♦', '♣'];
export const SUIT_NAME = ['스페이드', '하트', '다이아', '클로버'];

export const isJoker = (c: Card) => c >= 52;
/** 0 = A, 1 = 2 … 9 = 10, 10 = J, 11 = Q, 12 = K. 조커는 −1 */
export const rankOf = (c: Card) => (isJoker(c) ? -1 : c % 13);
/** 0 ♠ · 1 ♥ · 2 ♦ · 3 ♣. 조커는 −1 */
export const suitOf = (c: Card) => (isJoker(c) ? -1 : Math.floor(c / 13));
export const isRed = (c: Card) => c === COLOR_JOKER || suitOf(c) === 1 || suitOf(c) === 2;
export function cardLabel(c: Card): string {
  if (c === BW_JOKER) return '흑백 조커';
  if (c === COLOR_JOKER) return '컬러 조커';
  return `${SUIT_LABEL[suitOf(c)]}${RANK_LABEL[rankOf(c)]}`;
}

export const A = 0;
export const TWO = 1;
export const THREE = 2;
export const SEVEN = 6;
export const J = 10;
export const Q = 11;
export const K = 12;

export function newDeck(rng: number): { deck: Card[]; rng: number } {
  const s = shuffle(Array.from({ length: DECK_SIZE }, (_, i) => i), rng);
  return { deck: s.items, rng: s.state };
}

/** 규칙 코드가 넘겨주는 「지금 켜진 규칙」 (스위치를 셈하기 쉬운 모양으로) */
export interface OcRules {
  /** 공격 장수: [A, 2, 흑백 조커, 컬러 조커] */
  atk: [number, number, number, number];
  spadeA: boolean;
  block3: boolean;
  multi: boolean;
  noJokerBlock: boolean;
  j: boolean;
  q: boolean;
  k: boolean;
  seven: boolean;
}

export const VANILLA_RULES: OcRules = {
  atk: [3, 2, 5, 7], spadeA: false, block3: false, multi: false, noJokerBlock: false,
  j: true, q: true, k: true, seven: true,
};

/** 공격 카드면 먹일 장수, 아니면 0 */
export function attackOf(c: Card, r: OcRules): number {
  if (c === BW_JOKER) return r.atk[2];
  if (c === COLOR_JOKER) return r.atk[3];
  if (rankOf(c) === A) return r.spadeA && suitOf(c) === 0 ? Math.max(5, r.atk[0]) : r.atk[0];
  if (rankOf(c) === TWO) return r.atk[1];
  return 0;
}

/** 공격 카드의 세기: 2 → A → 흑백 조커 → 컬러 조커 (막기는 같은 세기나 더 센 것으로) */
export function strengthOf(c: Card): number {
  if (c === COLOR_JOKER) return 4;
  if (c === BW_JOKER) return 3;
  if (rankOf(c) === A) return 2;
  if (rankOf(c) === TWO) return 1;
  return 0;
}

/** 바닥 상태: 맨 위 카드 · 지금 내야 하는 모양(−1 이면 아무거나) · 쌓인 공격 장수 */
export interface Table {
  top: Card;
  suit: number;
  attack: number;
}

/** 이 카드 한 장을 지금 낼 수 있나 */
export function canPlay(c: Card, t: Table, r: OcRules): boolean {
  if (t.attack > 0) {
    const ts = strengthOf(t.top);
    if (isJoker(t.top)) {
      // 조커 공격은 더 센 조커로만. 「조커 막기 금지」면 못 막는다
      return !r.noJokerBlock && strengthOf(c) > ts;
    }
    if (isJoker(c)) return true;
    const cr = rankOf(c);
    const tr = rankOf(t.top);
    if (cr === tr && strengthOf(c) > 0) return true; // 같은 숫자 (2 에 2, A 에 A)
    if (tr === TWO && cr === A && suitOf(c) === suitOf(t.top)) return true; // 2 에 같은 모양 A
    if (tr === TWO && cr === THREE && r.block3 && suitOf(c) === suitOf(t.top)) return true; // 3으로 막기
    return false;
  }
  if (isJoker(c)) return true;
  if (t.suit === -1) return true;
  if (suitOf(c) === t.suit) return true;
  return !isJoker(t.top) && rankOf(c) === rankOf(t.top);
}

/** 여러 장을 한꺼번에 낼 때: 첫 장이 낼 수 있고, 나머지는 같은 숫자 (조커는 한 장씩만) */
export function canPlayMany(cards: Card[], t: Table, r: OcRules): boolean {
  if (cards.length === 0) return false;
  if (new Set(cards).size !== cards.length) return false;
  if (cards.length > 1) {
    if (!r.multi) return false;
    if (cards.some(isJoker)) return false;
    if (!cards.every((c) => rankOf(c) === rankOf(cards[0]))) return false;
  }
  return canPlay(cards[0], t, r);
}

/** 낸 카드들이 하는 일 */
export interface Effect {
  /** 새 공격 장수 (막으면 0) */
  attack: number;
  /** 다음 사람으로 넘어가는 칸 수 (J 마다 1 더) */
  steps: number;
  /** 방향을 바꾸나 (Q 가 홀수 장) */
  reverse: boolean;
  /** 한 번 더 내나 (K) */
  again: boolean;
  /** 모양을 고르나 (7) */
  pickSuit: boolean;
}

export function effectOf(cards: Card[], t: Table, r: OcRules): Effect {
  const rank = rankOf(cards[0]);
  const blocked = t.attack > 0 && rank === THREE && r.block3;
  const atk = cards.reduce((a, c) => a + attackOf(c, r), 0);
  const n = cards.length;
  return {
    attack: blocked ? 0 : t.attack + atk,
    steps: 1 + (r.j && rank === J ? n : 0),
    reverse: r.q && rank === Q && n % 2 === 1,
    again: r.k && rank === K,
    pickSuit: r.seven && rank === SEVEN,
  };
}

/** 내 손에서 낼 수 있는 것들 (한 장씩. 「같은 숫자 한꺼번에」면 묶음도) */
export function legalPlays(hand: Card[], t: Table, r: OcRules): Card[][] {
  const singles = hand.filter((c) => canPlay(c, t, r)).map((c) => [c]);
  if (!r.multi) return singles;
  const out = [...singles];
  for (const [c] of singles) {
    if (isJoker(c)) continue;
    const same = hand.filter((x) => x !== c && !isJoker(x) && rankOf(x) === rankOf(c));
    if (same.length > 0) out.push([c, ...same]);
  }
  return out;
}

// ── NPC (설계안 1-4, 6) ──
export interface NpcView {
  hand: Card[];
  table: Table;
  rules: OcRules;
  /** 다음 사람 손패 장수 */
  nextCount: number;
  /** 다음 사람이 지금까지 낸 모양별 장수 (공개된 것) */
  nextPlayed: number[];
  /** 다음 사람이 그 모양 앞에서 카드를 먹은 적이 있으면 1 (그 모양이 없을 것 같다. 공개된 것) */
  nextLacks: number[];
}

export type NpcChoice = { type: 'play'; cards: Card[]; suit?: number } | { type: 'draw' };

function suitCounts(hand: Card[]): number[] {
  const n = [0, 0, 0, 0];
  for (const c of hand) if (!isJoker(c)) n[suitOf(c)]++;
  return n;
}

/** 7 로 바꿀 모양 */
export function npcSuit(rest: Card[], level: NpcLevel, nextPlayed: number[], rng: number, nextLacks: number[] = [0, 0, 0, 0]): { suit: number; rng: number } {
  if (level === 'easy') {
    const r = rngInt(rng, 0, 3);
    return { suit: r.value, rng: r.state };
  }
  const mine = suitCounts(rest);
  let best = 0;
  let bestScore = -Infinity;
  for (let s = 0; s < 4; s++) {
    // 어려움: 내가 많이 가진 모양 중에서, 다음 사람이 적게 낸 모양
    const score = mine[s] * 10 - (level === 'hard' ? nextPlayed[s] * 3 - nextLacks[s] * 25 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return { suit: best, rng };
}

function score(play: Card[], v: NpcView, level: NpcLevel): number {
  const c = play[0];
  const rank = rankOf(c);
  const r = v.rules;
  const rest = v.hand.filter((x) => !play.includes(x));
  const counts = suitCounts(rest);
  const atk = play.reduce((a, x) => a + attackOf(x, r), 0);
  const special = (r.j && rank === J) || (r.q && rank === Q) || (r.k && rank === K) || (r.seven && rank === SEVEN);
  let s = 0;
  if (rest.length === 0) return 10_000; // 다 내면 이긴다
  if (v.table.attack > 0) {
    // 막을 때는 약한 것부터 (3 으로 막기가 가장 싸다)
    if (rank === THREE) return 500;
    return 400 - strengthOf(c) * 20 + play.length;
  }
  // 많이 남은 모양으로 판을 끌고 간다
  if (!isJoker(c)) s += counts[suitOf(c)] * 6;
  s += play.length * 4;
  if (atk > 0) s -= level === 'hard' ? 25 : 30; // 공격 카드는 아낀다
  if (isJoker(c)) s -= 40; // 조커는 막기용으로 가장 아낀다
  if (r.k && rank === K) s += 12; // 한 장 더
  if (r.seven && rank === SEVEN) s -= 8; // 7 은 막힐 때를 위해 둔다
  if (level === 'hard') {
    const danger = v.nextCount <= 2;
    if (danger && atk > 0) s += 60 + atk * 5; // 다음 사람이 곧 끝나면 공격
    if (danger && r.j && rank === J) s += 50;
    if (!danger && special && rank !== K) s -= 2;
    // 다음 사람이 없어 보이는 모양으로 바꿔 놓는다
    const after = isJoker(play[play.length - 1]) ? -1 : suitOf(play[play.length - 1]);
    if (after >= 0 && v.nextLacks[after]) s += 15;
  }
  return s;
}

export function npcDecide(v: NpcView, level: NpcLevel, rng0: number): { choice: NpcChoice; rng: number } {
  let rng = rng0;
  const plays = legalPlays(v.hand, v.table, v.rules);
  if (plays.length === 0) return { choice: { type: 'draw' }, rng };
  let pick: Card[];
  if (level === 'easy') {
    // 쉬움: 낼 수 있는 것 중 아무거나 (묶음은 잘 안 본다)
    const singles = plays.filter((p) => p.length === 1);
    const r = rngInt(rng, 0, singles.length - 1);
    rng = r.state;
    pick = singles[r.value];
  } else {
    let best = plays[0];
    let bestScore = -Infinity;
    for (const p of plays) {
      const sc = score(p, v, level);
      if (sc > bestScore) {
        bestScore = sc;
        best = p;
      }
    }
    // 보통: 막을 수 있어도 공격을 아끼려다 먹는 일은 없다. 다만 조커뿐이면 공격이 작을 때 그냥 먹는다
    if (level === 'normal' && v.table.attack > 0 && v.table.attack <= 2 && best.every(isJoker) && v.hand.length > 3) {
      return { choice: { type: 'draw' }, rng };
    }
    pick = best;
  }
  if (v.rules.seven && rankOf(pick[0]) === SEVEN) {
    const rest = v.hand.filter((x) => !pick.includes(x));
    const s = npcSuit(rest, level, v.nextPlayed, rng, v.nextLacks);
    return { choice: { type: 'play', cards: pick, suit: s.suit }, rng: s.rng };
  }
  return { choice: { type: 'play', cards: pick }, rng };
}

/** 원카드 외치기 · 잡기 반응 시간 (ms). 0 이면 안 누른다 */
export function npcCallDelay(own: boolean, level: NpcLevel, rng0: number): { ms: number; rng: number } {
  const t: Record<NpcLevel, { own: [number, number, number]; catch: [number, number, number] }> = {
    // [누를 확률 %, 가장 빠름, 가장 느림]
    easy: { own: [80, 1000, 2200], catch: [30, 2000, 4000] },
    normal: { own: [95, 700, 1400], catch: [50, 1500, 3000] },
    hard: { own: [100, 400, 900], catch: [85, 1200, 2200] },
  };
  const [p, lo, hi] = own ? t[level].own : t[level].catch;
  const roll = rngInt(rng0, 1, 100);
  if (roll.value > p) return { ms: 0, rng: roll.state };
  const d = rngInt(roll.state, lo, hi);
  return { ms: d.value, rng: d.state };
}

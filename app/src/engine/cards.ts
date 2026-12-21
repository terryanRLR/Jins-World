// 공통 카드 (확장안 3-1): 카드 번호 · 글자 · 덱 · 짝. 카드게임 규칙 코드가 같이 쓴다.
// 카드 한 장은 숫자 하나: 0~51 은 보통 카드 (13으로 나눈 몫이 모양, 나머지가 숫자), 52 = 흑백 조커, 53 = 컬러 조커.
// 순수 함수만.
import { shuffle } from './rng';

export type Card = number;

export const BW_JOKER = 52;
export const COLOR_JOKER = 53;

export const RANK_LABEL = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUIT_LABEL = ['♠', '♥', '♦', '♣'];
export const SUIT_NAME = ['스페이드', '하트', '다이아', '클로버'];

export const isJoker = (c: Card) => c >= 52;
/** 0 = A, 1 = 2 … 9 = 10, 10 = J, 11 = Q, 12 = K. 조커는 −1 */
export const rankOf = (c: Card) => (isJoker(c) ? -1 : c % 13);
/** 0 ♠ · 1 ♥ · 2 ♦ · 3 ♣. 조커는 −1 */
export const suitOf = (c: Card) => (isJoker(c) ? -1 : Math.floor(c / 13));
export const isRed = (c: Card) => c === COLOR_JOKER || suitOf(c) === 1 || suitOf(c) === 2;
/** 모양 · 숫자로 카드 번호 */
export const cardOf = (suit: number, rank: number): Card => suit * 13 + rank;

export function cardLabel(c: Card): string {
  if (c === BW_JOKER) return '흑백 조커';
  if (c === COLOR_JOKER) return '컬러 조커';
  return `${SUIT_LABEL[suitOf(c)]}${RANK_LABEL[rankOf(c)]}`;
}

/** 보통 카드 52장 */
export const FULL_52: Card[] = Array.from({ length: 52 }, (_, i) => i);

/** 섞은 덱 */
export function shuffled(cards: Card[], rng: number): { deck: Card[]; rng: number } {
  const s = shuffle(cards, rng);
  return { deck: s.items, rng: s.state };
}

/**
 * 모두에게 한 장씩 돌려 나눈다 (덱 앞에서부터). 남는 장수는 앞사람부터 한 장씩 더 받는다.
 * 돌려주는 손패 순서 = 받은 순서.
 */
export function dealAll(deck: Card[], seats: string[]): Record<string, Card[]> {
  const hands: Record<string, Card[]> = {};
  for (const x of seats) hands[x] = [];
  deck.forEach((c, i) => hands[seats[i % seats.length]].push(c));
  return hands;
}

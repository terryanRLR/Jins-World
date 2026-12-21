// 거짓말 카드 셈 (확장안 3-2): 진짜인지 · 덜 쓸모 있는 카드 · 「말이 될 확률」 · NPC 고르기
// 순수 함수만. 규칙 코드(liar.ts) · NPC · 시험이 같이 쓴다.
import { type Card, isJoker, rankOf } from './cards';
import { rngInt, rngNext } from './rng';
import type { NpcLevel } from './types';

/** 한 번에 낼 수 있는 가장 많은 장수 */
export const MAX_PLAY = 4;

/** 이 카드가 말한 숫자로 진짜인가 (조커는 만능이 켜져 있을 때만 덱에 있다) */
export const isTrue = (c: Card, rank: number) => isJoker(c) || rankOf(c) === rank;

/** 낸 카드가 모두 진짜인가 */
export const allTrue = (cards: Card[], rank: number) => cards.every((c) => isTrue(c, rank));

/** 숫자 rank 를 내가 말하려면 내 차례가 몇 번 더 와야 하나 (지금 말할 숫자 now, 한 바퀴 players 명). 1~13 */
export function turnsUntil(rank: number, myNext: number, players: number): number {
  for (let k = 0; k < 13; k++) if ((myNext + players * k) % 13 === rank) return k + 1;
  return 13; // players 가 13의 배수일 때 (8명까지라 없다)
}

/** 거짓으로 낼 카드: 내가 그 숫자를 말할 차례가 가장 먼 것부터 (조커는 끝까지 아낀다) */
export function spareCards(hand: Card[], myNext: number, players: number): Card[] {
  const score = (c: Card) => (isJoker(c) ? -1 : turnsUntil(rankOf(c), myNext, players));
  return [...hand].sort((a, b) => score(b) - score(a) || a - b);
}

// ── NPC (확장안 3-2, 설계안 6-1 허세 · 카이 판단) ──
// 내기: 진짜가 있으면 다 낸다. 없으면 내가 그 숫자를 말할 차례가 가장 먼 카드로 거짓말 (쉬움은 아무 카드).
//       어려움은 가끔 진짜에 한 장 얹거나, 거짓을 두 장 낸다.
// 외치기: 셋 다 「말이 안 되는 장수」(내 손 · 내가 넣은 것만으로 그 숫자가 모자람)면 외친다 (쉬움은 반만).
//       보통은 마지막 카드를 낼 때 40%. 어려움은 그 사람이 지난번 더미를 가져간 뒤 같은 숫자를 또 말하면
//       (그때 다 냈을 테니) 90%, 마지막 한 장이면 60%. 어려움은 더미에 먼저 쌓인 남의 말도 센다.
// 사람 손은 무작위가 아니라서(진짜는 다 내 버린다) 확률표보다 「또 말했나」가 훨씬 잘 맞았다 (시뮬레이션).
export interface PlayView {
  hand: Card[];
  /** 지금 말할 숫자 */
  rank: number;
  /** 내 다음 차례에 말할 숫자 (이번 다음) */
  myNext: number;
  players: number;
}

export function npcPlay(v: PlayView, level: NpcLevel, rng0: number): { cards: Card[]; rng: number } {
  let rng = rng0;
  const trues = v.hand.filter((c) => isTrue(c, v.rank)).slice(0, MAX_PLAY);
  const rest = v.hand.filter((c) => !trues.includes(c));
  if (level === 'easy') {
    if (trues.length > 0) return { cards: trues, rng };
    const r = rngInt(rng, 0, v.hand.length - 1);
    return { cards: [v.hand[r.value]], rng: r.state };
  }
  const spare = spareCards(rest, v.myNext, v.players);
  if (trues.length > 0) {
    // 어려움: 진짜가 적고 남는 카드가 있으면 가끔(15%) 한 장 슬쩍 더
    if (level === 'hard' && trues.length < 3 && spare.length > 1) {
      const r = rngNext(rng);
      rng = r.state;
      if (r.value < 0.15) return { cards: [...trues, spare[0]], rng };
    }
    return { cards: trues, rng };
  }
  // 진짜가 없으면 거짓말: 내가 말할 차례가 먼 카드부터 (어려움은 손이 많으면 가끔 두 장)
  if (level === 'hard' && spare.length > 4) {
    const r = rngNext(rng);
    rng = r.state;
    if (r.value < 0.2) return { cards: spare.slice(0, 2), rng };
  }
  return { cards: spare.slice(0, 1), rng };
}

export interface CallView {
  /** 말한 장수 */
  n: number;
  /** 낸 사람이 내기 전에 들고 있던 장수 */
  before: number;
  /** 낸 사람이 다 냈나 (이번에 안 잡으면 끝) */
  last: boolean;
  /** 그 숫자(만능 조커 포함)로 덱에 있는 장수 */
  ofRank: number;
  /** 내 손의 그 숫자(조커 포함) */
  mine: number;
  /** 내가 더미에 넣은 것 중 그 숫자 (나는 안다) */
  minePile: number;
  /** 남이 먼저 더미에 「그 숫자」라고 넣은 장수 (공개된 말. 어려움만 센다) */
  pileOthers: number;
  /** 낸 사람이 더미를 가져간 뒤로 이 숫자를 벌써 말한 적이 있다 (어려움만 센다) */
  again: boolean;
}

/** 말이 안 되는 장수인가: 내가 아는 것만으로 그 숫자가 모자라면 꼭 거짓말 */
export function impossible(v: CallView): boolean {
  const left = Math.max(0, v.ofRank - v.mine - v.minePile - v.pileOthers);
  return v.n > left || v.n > v.before;
}

/** 거짓말! 을 외칠까. 외치면 몇 ms 뒤에 누를지 (0 이면 안 외친다) */
export function npcCall(v: CallView, level: NpcLevel, rng0: number): { ms: number; rng: number } {
  const sure = impossible(v);
  let want: number; // 외칠 확률 %
  if (level === 'easy') want = sure ? 50 : 6;
  else if (level === 'normal') want = sure ? 100 : v.last ? 40 : 4;
  else want = sure ? 100 : v.again ? 90 : v.last && v.n === 1 ? 60 : 3;
  const roll = rngInt(rng0, 1, 100);
  if (roll.value > want) return { ms: 0, rng: roll.state };
  const t: Record<NpcLevel, [number, number]> = { easy: [1500, 3500], normal: [1000, 2500], hard: [700, 1800] };
  const d = rngInt(roll.state, t[level][0], t[level][1]);
  return { ms: d.value, rng: d.state };
}

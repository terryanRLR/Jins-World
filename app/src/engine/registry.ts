import { practice } from './practice';
import { dice } from './dice';
import { chuiniu } from './chuiniu';
import { blackjack } from './blackjack';
import { onecard } from './onecard';
import { minigames } from './minigames';
import { thief } from './thief';
import { liar } from './liar';
import type { BaseState, GameRules } from './types';
import { withRuleCards } from './ruleCards';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyRules = GameRules<BaseState, any, any>;

// 진짜 게임은 룰 카드(설계안 7-2)로 감싼다. 연습 주사위는 확인용이라 그대로
export const GAMES: Record<string, AnyRules> = {
  dice: withRuleCards(dice) as unknown as AnyRules,
  chuiniu: withRuleCards(chuiniu) as unknown as AnyRules,
  blackjack: withRuleCards(blackjack) as unknown as AnyRules,
  onecard: withRuleCards(onecard) as unknown as AnyRules,
  minigames: withRuleCards(minigames) as unknown as AnyRules,
  thief: withRuleCards(thief) as unknown as AnyRules,
  liar: withRuleCards(liar) as unknown as AnyRules,
  practice: practice as unknown as AnyRules,
};

/** 룰 카드처럼 모든 게임에 걸친 규칙이 바뀌면 올린다 */
const SHARED_RULES_VERSION = 1;

/** 대기실 게임 목록. ready 가 false 면 「곧 나와요」로 보인다. */
export const GAME_LIST: { id: string; title: string; emoji: string; ready: boolean }[] = [
  { id: 'dice', title: '주사위 마당', emoji: '🎲', ready: true },
  { id: 'chuiniu', title: '추이니우', emoji: '🥤', ready: true },
  { id: 'blackjack', title: '블랙잭', emoji: '🂡', ready: true },
  { id: 'onecard', title: '원카드', emoji: '🃏', ready: true },
  { id: 'thief', title: '도둑잡기', emoji: '🦹', ready: true },
  { id: 'liar', title: '거짓말 카드', emoji: '🤥', ready: true },
  { id: 'minigames', title: '미니게임 마당', emoji: '⚡', ready: true },
  { id: 'practice', title: '연습 주사위', emoji: '🎯', ready: true },
];

/** 「🎲 주사위 마당」 같은 게임 이름 (모르는 id 면 그대로) */
export function gameTitleOf(id: string): string {
  const g = GAME_LIST.find((x) => x.id === id);
  return g ? `${g.emoji} ${g.title}` : id;
}

/** 방 안 폰들이 같은 규칙으로 도는지 확인하는 값 */
export const RULES_VERSION = Object.values(GAMES).reduce((sum, g) => sum + g.rulesVersion, SHARED_RULES_VERSION);

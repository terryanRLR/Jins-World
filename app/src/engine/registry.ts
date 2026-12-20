import { practice } from './practice';
import { dice } from './dice';
import { chuiniu } from './chuiniu';
import { blackjack } from './blackjack';
import { onecard } from './onecard';
import { minigames } from './minigames';
import type { BaseState, GameRules } from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyRules = GameRules<BaseState, any, any>;

export const GAMES: Record<string, AnyRules> = {
  dice: dice as unknown as AnyRules,
  chuiniu: chuiniu as unknown as AnyRules,
  blackjack: blackjack as unknown as AnyRules,
  onecard: onecard as unknown as AnyRules,
  minigames: minigames as unknown as AnyRules,
  practice: practice as unknown as AnyRules,
};

/** 대기실 게임 목록. ready 가 false 면 「곧 나와요」로 보인다. */
export const GAME_LIST: { id: string; title: string; emoji: string; ready: boolean }[] = [
  { id: 'dice', title: '주사위 마당', emoji: '🎲', ready: true },
  { id: 'chuiniu', title: '추이니우', emoji: '🥤', ready: true },
  { id: 'blackjack', title: '블랙잭', emoji: '🂡', ready: true },
  { id: 'onecard', title: '원카드', emoji: '🃏', ready: true },
  { id: 'minigames', title: '미니게임 마당', emoji: '⚡', ready: true },
  { id: 'practice', title: '연습 주사위', emoji: '🎯', ready: true },
];

/** 방 안 폰들이 같은 규칙으로 도는지 확인하는 값 */
export const RULES_VERSION = Object.values(GAMES).reduce((sum, g) => sum + g.rulesVersion, 0);

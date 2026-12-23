// 세븐 포커 처음 고르기 (4장 중 1장 버리고 1장 보이기): 카드를 누를 때마다 고른 것이 어떻게 바뀌나.
// 「정했어요」를 누르기 전까지는 폰 안에만 있어서, 몇 번을 바꿔도 다른 사람은 모른다.
import type { Card } from '../engine/cards';

export interface PickChoice {
  /** 버릴 카드 */
  drop: Card | null;
  /** 모두에게 보일 카드 */
  show: Card | null;
}

export const NO_PICK: PickChoice = { drop: null, show: null };

/** 카드 하나를 눌렀을 때. 고른 카드를 다시 누르면 되돌린다 (버릴 카드도, 보일 카드도). four = 4장 받고 1장 버리기 */
export function tapCard(p: PickChoice, c: Card, four: boolean): PickChoice {
  if (four && c === p.drop) return { ...p, drop: null };
  // 보이려던 카드를 버리기로 하면 보일 카드는 다시 고른다
  if (four && p.drop === null) return { drop: c, show: p.show === c ? null : p.show };
  return { ...p, show: p.show === c ? null : c };
}

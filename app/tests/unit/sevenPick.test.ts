import { describe, expect, it } from 'vitest';
import { NO_PICK, tapCard, type PickChoice } from '../../src/ui/sevenPick';
import { sevenpoker } from '../../src/engine/sevenpoker';
import { isError, type Ctx, type SeatInfo } from '../../src/engine/types';

const [A, B, C] = [3, 17, 29];
const taps = (cards: number[], four = true): PickChoice => cards.reduce((p, c) => tapCard(p, c, four), NO_PICK);

describe('세븐 포커 · 처음 고르기 (화면)', () => {
  it('첫 카드는 버림, 둘째 카드는 보임', () => {
    expect(taps([A])).toEqual({ drop: A, show: null });
    expect(taps([A, B])).toEqual({ drop: A, show: B });
  });
  it('버린 카드를 다시 누르면 되돌린다 (가족 피드백)', () => {
    expect(taps([A, A])).toEqual(NO_PICK);
    expect(taps([A, A, B])).toEqual({ drop: B, show: null });
  });
  it('보일 카드까지 고른 뒤에 되돌려도 보일 카드는 그대로 두고 버릴 카드만 다시 고른다', () => {
    expect(taps([A, B, A])).toEqual({ drop: null, show: B });
    expect(taps([A, B, A, C])).toEqual({ drop: C, show: B });
    // 보이려던 카드를 버리면 보일 카드도 다시
    expect(taps([A, B, A, B])).toEqual({ drop: B, show: null });
  });
  it('보일 카드도 다시 누르면 되돌리고, 다른 카드를 누르면 바뀐다', () => {
    expect(taps([A, B, B])).toEqual({ drop: A, show: null });
    expect(taps([A, B, C])).toEqual({ drop: A, show: C });
  });
  it('3장 받는 규칙에서는 보일 카드만 고른다', () => {
    expect(taps([A], false)).toEqual({ drop: null, show: A });
    expect(taps([A, A], false)).toEqual(NO_PICK);
    expect(taps([A, B], false)).toEqual({ drop: null, show: B });
  });
  it('어떤 순서로 눌러도 버릴 카드와 보일 카드가 겹치지 않고, 다 골랐으면 규칙이 받아 준다', () => {
    const seats: SeatInfo[] = ['a', 'b'].map((id) => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false }));
    const ctx: Ctx = { now: 0, seats };
    const st = sevenpoker.init({}, ctx, 11);
    const hand = st.hands.a;
    expect(hand).toHaveLength(4);
    for (let n = 0; n < 4 ** 6; n++) {
      let p = NO_PICK;
      for (let k = 0, x = n; k < 6; k++, x = Math.floor(x / 4)) p = tapCard(p, hand[x % 4], true);
      if (p.drop !== null) expect(p.drop).not.toBe(p.show);
      if (p.drop === null || p.show === null) continue;
      expect(isError(sevenpoker.apply(st, 'a', { type: 'pick', discard: p.drop, open: p.show }, ctx))).toBe(false);
    }
  });
});

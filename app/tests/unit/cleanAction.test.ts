// 세븐 포커 「버림 없이 3장」: 「정했어요」가 discard: undefined 를 실어 보내서 Firebase 가 쓰기를 거절하던 문제
import { describe, expect, it } from 'vitest';
import { cleanForDb } from '../../src/net/clean';
import { sevenpoker } from '../../src/engine/sevenpoker';
import { isError, type Ctx, type SeatInfo } from '../../src/engine/types';

const hasUndefined = (v: unknown): boolean =>
  v === undefined || (!!v && typeof v === 'object' && Object.values(v as object).some(hasUndefined));

describe('보내는 행동에서 undefined 칸 빼기', () => {
  it('undefined 칸은 빠지고 나머지는 그대로', () => {
    const a = cleanForDb({ type: 'pick', discard: undefined, open: 12, deep: { x: undefined, y: 0 }, list: [1, undefined] });
    expect(a).toEqual({ type: 'pick', open: 12, deep: { y: 0 }, list: [1, null] });
    expect(hasUndefined(a)).toBe(false);
    expect(cleanForDb({ type: 'roll' })).toEqual({ type: 'roll' });
  });
  it('세븐 포커 버림 없이 3장: discard 가 없어도 고르기가 된다', () => {
    const seat = (id: string): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false });
    const seats = [seat('a'), seat('b')];
    const ctx: Ctx = { now: 0, seats };
    const st = sevenpoker.init({ four: 'off' } as never, ctx, 5);
    expect(st.phase).toBe('pick');
    const card = st.hands.a[0];
    const sent = cleanForDb({ type: 'pick', discard: undefined, open: card });
    const r = sevenpoker.apply(st, 'a', sent as never, ctx);
    if (isError(r)) throw new Error(r.error);
    expect(r.picked.a).toBe(true);
    expect(r.open.a).toEqual([card]);
  });
});

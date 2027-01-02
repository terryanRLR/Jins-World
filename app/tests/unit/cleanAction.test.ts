// 세븐 포커 「버림 없이 3장」: 「정했어요」가 discard: undefined 를 실어 보내서 Firebase 가 쓰기를 거절하던 문제
import { describe, expect, it } from 'vitest';
import { cleanForDb, packAction, unpackAction } from '../../src/net/clean';
import { liarfind } from '../../src/engine/liarfind';
import { bodytalk } from '../../src/engine/bodytalk';
import { mafia } from '../../src/engine/mafia';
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

// 라이어 찾기 투표와 달밤 마피아 고르기가 온라인에서만 늘 「다른 사람을 골라요」가 되던 문제 (0.68.1): 고른 사람 칸(seat)을 보낸 사람 표시가 덮었다
describe('사람을 고르는 행동이 방을 거쳐도 그대로다', () => {
  const sent = (a: object, by: string) => unpackAction(JSON.parse(JSON.stringify({ ...packAction(a as Record<string, unknown>, by, 'uid1'), at: 1 })));
  it('보낸 사람과 고른 사람이 따로 간다', () => {
    expect(packAction({ type: 'vote', seat: 'b', x: undefined }, 'a', 'u')).toEqual({ type: 'vote', who: 'b', seat: 'a', uid: 'u' });
    for (const a of [{ type: 'vote', seat: 'b' }, { type: 'say', k: 'cop', seat: 'c', bad: false }, { type: 'done' }, { type: 'vote', seat: '-' }]) expect(sent(a, 'a')).toEqual(a);
  });
  it('몸으로 말해요: 맞힌 사람 고르기와 고치기', () => {
    const seats: SeatInfo[] = ['a', 'b', 'c'].map((id) => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false })); const ctx: Ctx = { now: 0, seats };
    const st = { ...bodytalk.init({}, ctx, 5), phase: 'play' as const, actor: 'a', word: 1, n: 1, deadline: 9_000 }; const r = bodytalk.apply(st, 'a', sent({ type: 'hit', n: 1, seat: 'b' }, 'a') as never, ctx); if (isError(r)) throw new Error(r.error); expect(r.done).toMatchObject([{ ok: true, who: 'b' }]);
    const f = bodytalk.apply({ ...r, phase: 'review' }, 'b', sent({ type: 'fix', i: 0, ok: true, seat: 'c' }, 'b') as never, ctx); if (isError(f)) throw new Error(f.error); expect(f.done[0].who).toBe('c');
  });
  it('라이어 찾기 투표 · 달밤 마피아 밤과 투표', () => {
    const seats: SeatInfo[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false })); const ctx: Ctx = { now: 0, seats };
    const lf = { ...liarfind.init({}, ctx, 5), phase: 'vote' as const }; const v = liarfind.apply(lf, 'a', sent({ type: 'vote', seat: 'b' }, 'a') as never, ctx); if (isError(v)) throw new Error(v.error); expect(v.votes).toEqual({ a: 'b' });
    const mf = mafia.init({}, ctx, 5); const n = mafia.apply({ ...mf, phase: 'night', roles: { ...mf.roles, a: 'citizen' } }, 'a', sent({ type: 'pick', seat: 'b' }, 'a') as never, ctx); if (isError(n)) throw new Error(n.error); expect(n.picks).toEqual({ a: 'b' });
    const w = mafia.apply({ ...mf, phase: 'vote' }, 'a', sent({ type: 'vote', seat: 'c' }, 'a') as never, ctx); if (isError(w)) throw new Error(w.error); expect(w.votes).toEqual({ a: 'c' });
  });
});

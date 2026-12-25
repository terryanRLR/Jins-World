// 연승 불꽃 (설계안 7-5)
import { describe, expect, it } from 'vitest';
import { applyRound, fireLevel, roundWinners, fixFire } from '../../src/engine/streak';
import { emptyRecord, funStats, tally } from '../../src/engine/record';
import type { BaseState } from '../../src/engine/types';

const NAMES = { a: '아빠', b: '엄마', c: '진' };
type St = BaseState & Record<string, unknown>;
const st = (participants: string[], extra: Record<string, unknown> = {}) => ({ game: 'dice', log: [], participants, ...extra }) as St;

describe('연승 불꽃', () => {
  it('판 결과 줄만 고른다', () => {
    expect(roundWinners({ at: 1, kind: 'dwin', seats: ['a'], n: 50 })).toEqual(['a']);
    expect(roundWinners({ at: 1, kind: 'carry', n: 50 })).toEqual([]);
    expect(roundWinners({ at: 1, kind: 'cres', seats: ['b', 'a'], n: 3 })).toEqual(['b']);
    expect(roundWinners({ at: 1, kind: 'bjres', seats: [], n: 19 })).toEqual([]);
    expect(roundWinners({ at: 1, kind: 'round', n: 2 })).toBeNull();
    expect(roundWinners({ at: 1, kind: 'loan', seats: ['a'] })).toBeNull();
  });

  it('이기면 +1, 지면 0, 2연승 넘게 하다 지면 불이 꺼진다 (끊은 사람 = 그 판 1등)', () => {
    const s: Record<string, number> = {};
    expect(applyRound(s, ['a'], ['a', 'b'], 1)).toEqual([]);
    expect(applyRound(s, ['a'], ['a', 'b'], 2)).toEqual([]);
    expect(s).toEqual({ a: 2 });
    expect(applyRound(s, ['b'], ['a', 'b'], 3)).toEqual([{ at: 3, out: 'a', n: 2, by: ['b'] }]);
    expect(s).toEqual({ a: 0, b: 1 });
    // 판에 안 낀 사람은 그대로
    applyRound(s, ['b'], ['b', 'c'], 4);
    expect(s.a).toBe(0);
    expect(s.b).toBe(2);
    // 아무도 못 이긴 판 (딜러 승 · 이월)
    expect(applyRound(s, [], ['b', 'c'], 5)).toEqual([{ at: 5, out: 'b', n: 2, by: [] }]);
  });

  it('아무도 안 끊은 일은 Firebase 가 빈 목록을 지워서 온다: 그래도 화면이 읽을 수 있는 모양으로', () => {
    expect(fixFire({ at: 5, out: 'b', n: 2 })).toEqual({ at: 5, out: 'b', n: 2, by: [] });
    expect(fixFire({ at: 5, out: 'b', n: 2, by: ['a'] })?.by).toEqual(['a']);
    expect(fixFire(null)).toBeNull(); expect(fixFire(undefined)).toBeNull();
  });

  it('불 크기: 2연승 작게 · 3~4 중간 · 5부터 크게', () => {
    expect([1, 2, 3, 4, 5, 9].map(fireLevel)).toEqual([0, 1, 2, 2, 3, 3]);
  });

  it('오늘의 기록에 연승 · 불 끈 사람 · 최고 연승 · 명장면이 남는다', () => {
    const rec = emptyRecord(0);
    for (let i = 1; i <= 3; i++) tally(rec, [{ at: i, kind: 'dwin', seats: ['a'], n: 50 }], st(['a', 'b', 'c']), NAMES);
    expect(rec.streak.a).toBe(3);
    tally(rec, [{ at: 9, kind: 'dwin', seats: ['c'], n: 50 }], st(['a', 'b', 'c']), NAMES);
    expect(rec.streak).toEqual({ a: 0, c: 1 });
    expect(rec.fire).toEqual({ at: 9, out: 'a', n: 3, by: ['c'] });
    const fun = Object.fromEntries(funStats(rec).map((f) => [f.key, f]));
    expect(fun.best).toMatchObject({ seat: 'a', n: 3 });
    expect(fun.putout).toMatchObject({ seat: 'c', n: 1 });
    expect(rec.hl.some((h) => h.t === '🧯 진이(가) 아빠의 3연승을 끊음')).toBe(true);
  });

  it('1연승은 최고 연승 통계에 안 나온다', () => {
    const rec = emptyRecord(0);
    tally(rec, [{ at: 1, kind: 'dwin', seats: ['a'], n: 50 }], st(['a', 'b']), NAMES);
    expect(funStats(rec).find((f) => f.key === 'best')).toBeUndefined();
  });
});

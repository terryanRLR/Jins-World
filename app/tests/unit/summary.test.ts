import { describe, expect, it } from 'vitest';
import { missedSince } from '../../src/ui/summary';

describe('놓친 일 요약', () => {
  const names = { a: '엄마', b: '아빠' };
  const log = [
    { at: 100, kind: 'round', n: 1 },
    { at: 200, kind: 'proxyRoll', seats: ['b'], n: 7 },
    { at: 300, kind: 'win', seats: ['a'], n: 11 },
    { at: 400, kind: 'round', n: 2 },
  ];
  it('비운 뒤의 일만 사람 말로', () => {
    expect(missedSince(log, 150, names)).toEqual(['아빠 대신 NPC가 굴림 (7)', '🏆 엄마 승리 (합 11)', '2라운드 시작']);
  });
  it('최대 개수만 남기고, 기록이 없으면 빈 목록', () => {
    expect(missedSince(log, 0, names, 2)).toHaveLength(2);
    expect(missedSince(undefined, 0, names)).toEqual([]);
  });
  it('블랙잭 기록', () => {
    const bj = [
      { at: 10, kind: 'bjnat', seats: ['a'] },
      { at: 20, kind: 'bjres', seats: ['a'], n: 23 },
      { at: 30, kind: 'dbj' },
      { at: 40, kind: 'bjres', seats: [], n: 0 },
      { at: 50, kind: 'bjres', seats: [], n: 19 },
      { at: 60, kind: 'shuffle' },
    ];
    expect(missedSince(bj, 0, names)).toEqual(['🂡 엄마 블랙잭!', '딜러 버스트 💥 · 🏆 엄마', '딜러 블랙잭 😱', '딜러 19 · 딜러 승', '🔀 카드를 다시 섞었어요']);
  });
});

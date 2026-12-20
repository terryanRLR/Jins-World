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
  it('원카드 기록', () => {
    const oc = [
      { at: 10, kind: 'oatk', seats: ['a'], n: 3 },
      { at: 20, kind: 'otake', seats: ['b'], n: 3 },
      { at: 30, kind: 'ocatch', seats: ['b', 'a'] },
      { at: 40, kind: 'ocall', seats: ['a'] },
      { at: 45, kind: 'oshuffle' },
      { at: 50, kind: 'obust', seats: ['b'], n: 21 },
      { at: 60, kind: 'owin', seats: ['a'], n: 100 },
    ];
    expect(missedSince(oc, 0, names, 10)).toEqual([
      '⚔️ 엄마 공격! (3장)', '아빠 공격 받아서 3장 먹음', '🫵 아빠이(가) 엄마 원카드를 잡음 (1장 벌칙)',
      '☝️ 엄마 원카드!', '💥 아빠 파산 (21장)', '🏆 엄마 다 냈다! +100 🪙',
    ]);
  });
  it('미니게임 기록', () => {
    const m = [
      { at: 10, kind: 'mround', n: 2 },
      { at: 20, kind: 'mfalse', seats: ['b'] },
      { at: 30, kind: 'mres', seats: ['a'], n: 2 },
      { at: 40, kind: 'mboom', seats: ['b'] },
      { at: 50, kind: 'mmiss', seats: ['b'] },
      { at: 60, kind: 'mfinal', seats: ['a', 'b'] },
    ];
    expect(missedSince(m, 0, names, 10)).toEqual(['⚡ 2판 시작', '🚦 아빠 부정출발!', '🏆 엄마 (2판)', '💣 아빠 펑!', '🏁 미니게임 1등 엄마, 아빠']);
  });
});

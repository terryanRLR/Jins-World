// 오류 막이 (ui/Guard.tsx) · 심판이 터지는 행동을 버리나
import { describe, expect, it } from 'vitest';
import { roundWinners } from '../../src/engine/streak';
import { GAMES } from '../../src/engine/registry';
import { Guard } from '../../src/ui/Guard';

describe('오류 막이', () => {
  it('지켜보는 값이 바뀌면 스스로 다시 그려 본다. 안 바뀌면 그대로 막고 있는다', () => {
    const P = (on: string) => ({ name: '연승', on, children: null });
    expect(Guard.getDerivedStateFromProps(P('1'), { bad: true, on: '1' })).toBeNull();
    expect(Guard.getDerivedStateFromProps(P('2'), { bad: true, on: '1' })).toEqual({ bad: false, on: '2' });
  });
});

describe('규칙 코드는 이상한 행동에도 안 터진다', () => {
  // 누가 옛 버전이거나 장난으로 이상한 것을 보내도, 받은 심판 폰이 멈추면 모두의 게임이 선다
  const junk = [null, -1, 0, 1, 999, 1e12, 0.5, '', 'a', '사과', 'A', 'x'.repeat(300), [], [1, 2], [null], {}, { a: 1 }, true, [[1, 2]], '1.2.3'];
  const types = ['roll', 'keep', 'reroll', 'play', 'draw', 'bid', 'call', 'raise', 'fold', 'pick', 'vote', 'choose', 'done', 'answer', 'submit', 'guess', 'press', 'ring', 'line', 'word', 'ink', 'at', 'hit', 'stand', 'bet', 'go', 'stop', 'card', 'rest', 'back', 'topic', 'use', '이상한것'];
  const fields = ['card', 'cards', 'n', 'i', 'id', 'seat', 'text', 'face', 'count', 'x', 'y', 'ms', 'v', 'ink', 'word', 'suit', 'line', 'p'];
  it.each(Object.keys(GAMES))('%s', (game) => {
    const R = GAMES[game]; let seed = 7; let now = 1_800_000_000_000;
    const rnd = (n: number) => { seed = (seed * 1_103_515_245 + 12_345) & 0x7fffffff; return seed % n; };
    const seats = ['A', 'B', 'C', 'D'].map((id) => ({ id, isNpc: id === 'D', role: 'player' as const, awayMs: 0, brb: false }));
    const ctx = () => ({ now, seats, chips: {} }); const wash = (s: unknown) => R.normalize(JSON.parse(JSON.stringify(s)));
    let st = wash(R.init(R.defaultSettings, ctx(), 5));
    for (let i = 0; i < 400; i++) {
      now += 500; st = wash(R.tick(st, ctx()) ?? st);
      for (let k = 0; k < 3; k++) {
        const a: Record<string, unknown> = { type: types[rnd(types.length)] }; for (let q = 0; q < 3; q++) a[fields[rnd(fields.length)]] = junk[rnd(junk.length)];
        const r = R.apply(st, 'ABC'[rnd(3)], a as never, ctx()); if (!('error' in r)) st = wash(r);
      }
    }
    expect(st.game).toBe(game);
  }, 30_000);
});

it('내 낱말을 그려 줘 1등도 이긴 판으로 친다 (연승 · 우리 집 챔피언)', () => { expect(roundWinners({ at: 1, kind: 'mwwin', seats: ['a'], n: 9 })).toEqual(['a']); });

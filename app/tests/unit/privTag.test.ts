import { describe, expect, it } from 'vitest';
import { GAMES } from '../../src/engine/registry';
import type { SeatInfo } from '../../src/engine/types';
import { privOf, tagPriv } from '../../src/net/privTag';

describe('손패에 붙는 판 번호', () => {
  it('지금 판의 손패만 준다. 붙였던 번호는 떼고 준다', () => {
    const p = tagPriv({ round: 1, hand: [53, 3] }, 7);
    expect(privOf(p, 7)).toEqual({ round: 1, hand: [53, 3] });
    expect(privOf(p, 8)).toBeNull(); // 다음 게임이 시작됐는데 손패는 아직 전 게임 것
    expect(privOf(p, undefined)).toBeNull();
  });
  it('손패가 없거나, 옛 버전 폰이 심판이라 번호가 없으면 그대로', () => {
    expect(tagPriv(null, 7)).toBeNull(); expect(privOf(null, 7)).toBeNull();
    expect(privOf({ round: 1, hand: [3] }, 7)).toEqual({ round: 1, hand: [3] });
  });
  it('어느 게임의 손패도 session 이라는 이름을 따로 쓰지 않는다', () => {
    const seats: SeatInfo[] = ['s1', 's2', 's3', 's4'].map((id) => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false }));
    for (const [id, g] of Object.entries(GAMES)) {
      let st = g.init({}, { now: 1_000_000, seats } as never, 5) as never;
      for (let t = 0; t < 12; t++) { st = (g.tick(st, { now: 1_000_000 + t * 1000, seats } as never) ?? st) as never; const pv = g.privateView(st, 's1'); if (pv) { expect(pv, id).not.toHaveProperty('session'); expect(Array.isArray(pv), id).toBe(false); } }
    }
  });
});

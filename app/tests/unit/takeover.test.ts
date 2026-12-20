import { describe, expect, it } from 'vitest';
import { awayMs, decideTakeover, reclaimableSeats } from '../../src/net/takeover';

const players = {
  s1: { uid: 'u1', joinedAt: 1 },
  s2: { uid: 'u2', joinedAt: 2 },
  s3: { uid: 'u3', joinedAt: 3 },
  n1: { uid: 'npc', isNpc: true, joinedAt: 0 },
};

describe('자리 비움', () => {
  it('보고 있으면 0, 뒤로 보내면 그때부터, 끊기면 끊긴 때부터', () => {
    expect(awayMs({ online: true, at: 0 }, 100)).toBe(0);
    expect(awayMs({ online: true, at: 0, awayAt: 40 }, 100)).toBe(60);
    expect(awayMs({ online: false, at: 70 }, 100)).toBe(30);
    expect(awayMs(undefined, 100)).toBeGreaterThan(1e12);
  });
});

describe('심판 · 방장 넘겨받기', () => {
  const ref = { seat: 's1', uid: 'u1' };
  const host = { seat: 's1', uid: 'u1' };
  it('심판이 5초 넘게 없으면, 화면을 보는 사람 중 가장 먼저 온 사람만 가져간다', () => {
    const presence = { u1: { online: false, at: 0 }, u2: { online: true }, u3: { online: true } };
    expect(decideTakeover({ ref, host, players, presence, now: 6000, myUid: 'u2' })).toEqual({ ref: true, host: false });
    expect(decideTakeover({ ref, host, players, presence, now: 6000, myUid: 'u3' })).toEqual({ ref: false, host: false });
    expect(decideTakeover({ ref, host, players, presence, now: 31_000, myUid: 'u2' })).toEqual({ ref: true, host: true });
  });
  it('심판이 잠깐(5초 안) 비운 건 기다린다', () => {
    const presence = { u1: { online: true, awayAt: 1000 }, u2: { online: true } };
    expect(decideTakeover({ ref, host, players, presence, now: 4000, myUid: 'u2' }).ref).toBe(false);
  });
  it('가장 먼저 온 사람이 화면을 안 보고 있으면 다음 사람이 가져간다', () => {
    const presence = { u1: { online: false, at: 0 }, u2: { online: true, awayAt: 10 }, u3: { online: true } };
    expect(decideTakeover({ ref, host, players, presence, now: 9000, myUid: 'u3' }).ref).toBe(true);
  });
});

describe('자리 되찾기 목록', () => {
  it('주인이 10초 넘게 비운 사람 자리만 (NPC 빼고, 내 자리 빼고)', () => {
    const presence = { u1: { online: false, at: 0 }, u2: { online: true }, u3: { online: true, awayAt: 5000 } };
    expect(reclaimableSeats(players, presence, 12_000, 'u9')).toEqual(['s1']);
    expect(reclaimableSeats(players, presence, 16_000, 'u9')).toEqual(['s1', 's3']);
    expect(reclaimableSeats(players, presence, 16_000, 'u1')).toEqual(['s3']);
  });
});

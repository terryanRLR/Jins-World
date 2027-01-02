import { describe, expect, it } from 'vitest';
import { awayMs, decideTakeover, hostSeatOf, reclaimableSeats } from '../../src/net/takeover';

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
  it('화면을 끈 뒤에 연결이 끊겨도, 화면을 끈 때부터 이어서 센다', () => {
    expect(awayMs({ online: false, at: 70, awayAt: 10 }, 100)).toBe(90);
    expect(awayMs({ online: false, at: 70, awayAt: 80 }, 100)).toBe(30);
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

describe('방장은 사람에게만 넘어간다 (0.90.0)', () => {
  const host = { seat: 's1', uid: 'u1' };
  const on = { online: true };
  const who = (o: Partial<Parameters<typeof decideTakeover>[0]> & { players: Record<string, { uid: string; isNpc?: boolean; role?: string; joinedAt?: number }> }) =>
    ['u1', 'u2', 'u3', 'npc', 'w1'].filter((myUid) => decideTakeover({ ref: host, host, presence: {}, now: 1000, ...o, myUid }).host);
  it('나가기를 누르면 기다리지 않고 바로, NPC 와 구경꾼을 건너뛰고 먼저 온 사람에게', () => {
    const { s1: _gone, ...left } = players;
    const room = { ...left, w: { uid: 'w1', role: 'spectator', joinedAt: 0 } };
    const presence = { u1: { online: false, at: 1000 }, u2: on, u3: on, w1: on, npc: on };
    expect(who({ players: room, presence })).toEqual(['u2']);
    expect(decideTakeover({ ref: host, host, players: room, presence, now: 1000, myUid: 'u2' }).ref).toBe(true);
  });
  it('인터넷이 끊기면 30초, 화면을 끄면 30초를 기다린다', () => {
    const cut = { u1: { online: false, at: 0 }, u2: on, u3: on };
    expect(who({ players, presence: cut, now: 29_000 })).toEqual([]);
    expect(who({ players, presence: cut, now: 31_000 })).toEqual(['u2']);
    const dark = { u1: { online: true, awayAt: 0 }, u2: on, u3: on };
    expect(who({ players, presence: dark, now: 29_000 })).toEqual([]);
    expect(who({ players, presence: dark, now: 31_000 })).toEqual(['u2']);
  });
  it('구경꾼은 앉은 사람이 아무도 없을 때만 맡는다', () => {
    const room = { n1: players.n1, s2: players.s2, w: { uid: 'w1', role: 'spectator', joinedAt: 0 } };
    expect(who({ players: room, presence: { u2: on, w1: on } })).toEqual(['u2']);
    expect(who({ players: room, presence: { u2: { online: false, at: 0 }, w1: on } })).toEqual(['w1']);
  });
  it('NPC 만 남으면 아무도 안 맡고, 사람이 돌아오면 그 사람이 맡는다', () => {
    expect(who({ players: { n1: players.n1 }, presence: { npc: on } })).toEqual([]);
    expect(who({ players: { n1: players.n1, s3: players.s3 }, presence: { u1: { online: false, at: 0 }, u3: on } })).toEqual(['u3']);
  });
  it('방장이 다른 폰으로 제 자리에 돌아오면 다시 방장이다', () => {
    const moved = { ...players, s1: { uid: 'u9', joinedAt: 1 } };
    const presence = { u1: { online: false, at: 900 }, u9: on, u2: on, u3: on };
    expect(decideTakeover({ ref: host, host, players: moved, presence, now: 1000, myUid: 'u9' }).host).toBe(true);
    expect(decideTakeover({ ref: host, host, players: moved, presence, now: 1000, myUid: 'u2' }).host).toBe(false);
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

describe('👑 를 붙일 자리', () => {
  it('방장이 나갔다 와서 새 자리에 앉으면 새 자리', () => {
    expect(hostSeatOf({ seat: 'old', uid: 'u2' }, players)).toBe('s2');
    expect(hostSeatOf({ seat: 's1', uid: 'u1' }, players)).toBe('s1');
  });
  it('적힌 자리에 다른 사람이 앉아 있어도 방장 본인을 찾는다', () => {
    expect(hostSeatOf({ seat: 's1', uid: 'u3' }, players)).toBe('s3');
  });
  it('NPC 에게는 안 붙이고, 방장이 자리에 없으면 적힌 자리 그대로', () => {
    expect(hostSeatOf({ seat: 's9', uid: 'npc' }, players)).toBe('s9');
    expect(hostSeatOf({ seat: 's2', uid: 'gone' }, players)).toBe('s2');
    expect(hostSeatOf(undefined, players)).toBeUndefined();
  });
});

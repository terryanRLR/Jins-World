import { describe, expect, it } from 'vitest';
import { practice, ROLL_MS, RESULT_MS, type PracticeState } from '../../src/engine/practice';
import { isError, type Ctx, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[]): Ctx => ({ now, seats });

describe('연습 주사위', () => {
  const seats = [seat('a'), seat('b'), seat('n', { isNpc: true })];

  it('시작하면 1라운드 굴리기 단계이고, 관전자는 빠진다', () => {
    const s = practice.init({}, ctx(1000, [...seats, seat('w', { role: 'spectator' })]), 9);
    expect(s.round).toBe(1);
    expect(s.phase).toBe('roll');
    expect(s.participants).toEqual(['a', 'b', 'n']);
  });

  it('모두 굴리면 결과가 나오고 가장 큰 합이 1점', () => {
    let s = practice.init({}, ctx(0, seats), 5);
    s = practice.tick(s, ctx(2500, seats)) ?? s; // NPC는 0.8~2초 안에 굴린다
    expect(s.rolls.n).toBeDefined();
    for (const id of ['a', 'b']) {
      const r = practice.apply(s, id, { type: 'roll' }, ctx(3000, seats));
      if (isError(r)) throw new Error(r.error);
      s = r;
    }
    expect(s.phase).toBe('result');
    const best = Math.max(...s.participants.map((p) => s.rolls[p][0] + s.rolls[p][1]));
    for (const w of s.winners) expect(s.rolls[w][0] + s.rolls[w][1]).toBe(best);
    expect(Object.values(s.scores).reduce((x, y) => x + y, 0)).toBe(s.winners.length);
  });

  it('두 번 굴리기와 참가 안 한 사람의 굴리기는 막는다', () => {
    let s = practice.init({}, ctx(0, seats), 1);
    const r1 = practice.apply(s, 'a', { type: 'roll' }, ctx(10, seats));
    if (isError(r1)) throw new Error(r1.error);
    s = r1;
    expect(practice.apply(s, 'a', { type: 'roll' }, ctx(20, seats))).toEqual({ error: '벌써 굴렸어요' });
    expect(practice.apply(s, 'z', { type: 'roll' }, ctx(20, seats))).toEqual({ error: '이번 판은 다음부터 참가해요' });
  });

  it('10초 넘게 자리를 비운 사람은 대리로 굴린다', () => {
    let s = practice.init({}, ctx(0, seats), 3);
    const away = [seat('a'), seat('b', { awayMs: 11_000 }), seat('n', { isNpc: true })];
    s = practice.tick(s, ctx(100, away)) ?? s;
    expect(s.rolls.b).toBeDefined();
    expect(s.proxied).toContain('b');
    expect(s.rolls.a).toBeUndefined();
  });

  it('제한시간이 끝나면 남은 사람을 대리로 굴리고 결과로 넘어간다', () => {
    const s0 = practice.init({}, ctx(0, seats), 3);
    const s = practice.tick(s0, ctx(ROLL_MS, seats))!;
    expect(s.phase).toBe('result');
    expect(s.proxied.sort()).toEqual(['a', 'b']);
  });

  it('결과 뒤 다음 라운드. 🚽 누른 사람은 다음 판부터 빠진다', () => {
    const s0 = practice.init({}, ctx(0, seats), 3);
    const s1 = practice.tick(s0, ctx(ROLL_MS, seats))!;
    const brb = [seat('a', { brb: true }), seat('b'), seat('n', { isNpc: true })];
    const s2 = practice.tick(s1, ctx(ROLL_MS + RESULT_MS, brb))!;
    expect(s2.round).toBe(2);
    expect(s2.participants).toEqual(['b', 'n']);
  });

  it('아무도 없으면 기다렸다가 사람이 오면 시작한다', () => {
    const s0 = practice.init({}, ctx(0, []), 3);
    expect(s0.phase).toBe('wait');
    expect(practice.tick(s0, ctx(500, []))).toBeNull();
    const s1 = practice.tick(s0, ctx(600, [seat('a')]))!;
    expect(s1.phase).toBe('roll');
  });

  it('Firebase가 빈칸을 지워도 normalize가 채운다', () => {
    const s0 = practice.init({}, ctx(0, seats), 3);
    const stored = JSON.parse(JSON.stringify({ ...s0, rolls: undefined, proxied: undefined, winners: undefined }));
    const back: PracticeState = practice.normalize(stored);
    expect(back.rolls).toEqual({});
    expect(back.proxied).toEqual([]);
    expect(practice.publicView(back)).not.toHaveProperty('rng');
  });
});

// 큰 수 대결 · 주사위 1개 (오빠 요청 2026-12-21): 계산법 룰렛 없이 눈이 큰 사람이 이긴다
import { describe, expect, it } from 'vitest';
import { dice, PLAY_MS, type DiceSettings, type DiceState } from '../../src/engine/dice';
import { applyCard, cardsFor } from '../../src/engine/ruleCards';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';
import { act, advance, pendingHumans, startLocal, type LocalSeat, type LocalSession } from '../../src/local/session';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[], chips?: Ctx['chips']): Ctx => ({ now, seats, chips });
const two = [seat('a'), seat('b')];
const start = (s: Partial<DiceSettings>, seats = two, seed = 7) => dice.init(s, ctx(0, seats), seed);

function ok(r: ReturnType<typeof dice.apply>): DiceState {
  if (isError(r)) throw new Error(r.error);
  return r;
}

describe('큰 수 대결 · 주사위 1개', () => {
  it('룰렛 없이 눈으로 겨룬다 (계산법은 합 = 눈 그대로). 2개 · 3개는 그대로 룰렛', () => {
    for (let seed = 1; seed < 30; seed++) {
      const st = start({ mode: 'big', dice: 1, ops: 'all' }, two, seed);
      expect(st.s.dice).toBe(1);
      expect(st.op).toBe('sum');
    }
    const ops = new Set<string>();
    for (let seed = 1; seed < 60; seed++) ops.add(start({ mode: 'big', dice: 2, ops: 'all' }, two, seed).op);
    expect(ops.size).toBeGreaterThan(1);
  });

  it('굴리면 하나, 다시 굴리기도 하나. 바닐라 1번 쓰면 끝', () => {
    let st = start({ mode: 'big', dice: 1 });
    st = ok(dice.apply(st, 'a', { type: 'roll' }, ctx(10, two)));
    expect(st.players.a.dice).toHaveLength(1);
    expect(st.players.a.done).toBe(false);
    expect(isError(dice.apply(st, 'a', { type: 'reroll', keep: [false, false] }, ctx(20, two)))).toBe(true);
    expect(isError(dice.apply(st, 'a', { type: 'reroll', keep: [true] }, ctx(20, two)))).toBe(true);
    st = ok(dice.apply(st, 'a', { type: 'reroll', keep: [false] }, ctx(20, two)));
    expect(st.players.a.dice).toHaveLength(1);
    expect(st.players.a.done).toBe(true);
  });

  it('눈이 큰 사람이 판돈을 다 가져간다 (나눠 갖기 스위치면 같은 눈끼리 나눔)', () => {
    for (let seed = 1; seed < 40; seed++) {
      let st = start({ mode: 'big', dice: 1, tie: 'split', rerolls: 0 }, two, seed);
      st = ok(dice.apply(st, 'a', { type: 'roll' }, ctx(10, two)));
      st = ok(dice.apply(st, 'b', { type: 'roll' }, ctx(20, two)));
      expect(st.phase).toBe('result');
      const a = st.players.a.dice[0];
      const b = st.players.b.dice[0];
      const want = a > b ? ['a'] : b > a ? ['b'] : ['a', 'b'];
      expect([...st.winners].sort()).toEqual(want);
    }
  });

  it('시간이 다 되면 안 굴린 사람은 대신 굴린다', () => {
    const st = start({ mode: 'big', dice: 1 });
    const next = dice.tick(st, ctx(PLAY_MS.big + 1, two))!;
    expect(next.phase === 'result' || next.phase === 'tiebreak').toBe(true);
    expect(next.players.a.dice).toHaveLength(1);
  });

  it('대기실: 주사위 1개면 계산법 스위치를 숨긴다', () => {
    const shown = (s: Partial<DiceSettings>) => {
      const cur = { ...dice.defaultSettings, ...s } as unknown as Record<string, unknown>;
      return (dice.settingsSchema ?? []).filter((d) => !d.showIf || d.showIf(cur)).map((d) => d.key);
    };
    expect(shown({ mode: 'big', dice: 1 })).not.toContain('ops');
    expect(shown({ mode: 'big', dice: 2 })).toContain('ops');
    expect(shown({ mode: 'big', dice: 1 })).toContain('rerolls');
  });

  it('룰 카드 「주사위 3개 고정」은 1개도 3개로 바꾼다', () => {
    const st = start({ mode: 'big', dice: 1 });
    const s = st.s as unknown as Record<string, unknown>;
    expect(cardsFor('dice', s).some((c) => c.id === 'dc-three')).toBe(true);
    expect(applyCard('dc-three', 'dice', s).dice).toBe(3);
  });

  // 남의 주사위를 안 봐도 순서가 지켜진다. 주사위 1개는 쉬움과 보통이 거의 같아서 어려움이 앞서는지만 본다
  it.each([[1, 4000], [3, 700]] as const)('NPC 끼리 (주사위 %i개, %i판): 어려울수록 많이 딴다', (n, games) => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    const npcs = levels.map((l) => seat(`n-${l}`, { isNpc: true, npcLevel: l }));
    const gain: Record<string, number> = {};
    for (let g = 0; g < games; g++) {
      let st = dice.init({ mode: 'big', dice: n, rounds: 5 }, ctx(0, npcs), 3000 + g);
      let now = 0;
      for (let i = 0; i < 400 && st.phase !== 'final'; i++) {
        now += 500;
        st = dice.tick(st, ctx(now, npcs)) ?? st;
      }
      expect(st.phase).toBe('final');
      for (const x of Object.keys(st.bank)) gain[x] = (gain[x] ?? 0) + st.bank[x].n - st.bank[x].debt - 1000;
    }
    if (n > 1) expect(gain['n-easy']).toBeLessThan(gain['n-normal']);
    expect(gain['n-easy']).toBeLessThan(gain['n-hard']);
    expect(gain['n-normal']).toBeLessThan(gain['n-hard']);
  }, 20_000);

  it('폰 하나 모드에서 끝까지 된다', () => {
    const human = (id: string): LocalSeat => ({ id, name: id, face: '🐻', bg: '#fff', color: '#fff', isNpc: false });
    const seats: LocalSeat[] = [human('L0'), human('L1'), { ...human('L2'), isNpc: true, npcLevel: 'hard' }];
    let s: LocalSession = startLocal('dice', seats, { mode: 'big', dice: 1 }, 5);
    const st = () => s.full as unknown as DiceState;
    for (let i = 0; i < 20_000 && st().phase !== 'final'; i++) {
      const p = pendingHumans(s);
      if (p.length === 0) { s = advance(s, 250); continue; }
      const me = st().players[p[0]];
      const a = me.dice.length === 0 ? { type: 'roll' } : me.dice[0] < 4 ? { type: 'reroll', keep: [false] } : { type: 'stand' };
      const r = act(s, p[0], a);
      if ('error' in r) throw new Error(r.error);
      s = r;
    }
    expect(st().phase).toBe('final');
    expect(st().s.dice).toBe(1);
  });
});

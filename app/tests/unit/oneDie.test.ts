// 주사위 하나 (확장안 2장): 맞히기 질문 늘림 · 한 방 대결
import { describe, expect, it } from 'vitest';
import {
  dice, fixSettings, guessAnswer, guessChoices, questionsFor, DICE_DEFAULTS, PLAY_MS, RESULT_MS, TIE_MS,
  type DiceSettings, type DiceState, type GuessQ,
} from '../../src/engine/dice';
import { rollDie, rngInt } from '../../src/engine/rng';
import { applyCard, cardsFor } from '../../src/engine/ruleCards';
import { isError, shownValue, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';
import { act, advance, pendingHumans, startLocal, type LocalSeat, type LocalSession } from '../../src/local/session';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[], chips?: Ctx['chips']): Ctx => ({ now, seats, chips });
const two = [seat('a'), seat('b')];
const three = [seat('a'), seat('b'), seat('c')];

function ok(r: ReturnType<typeof dice.apply>): DiceState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
const start = (s: Partial<DiceSettings>, seats = two, seed = 7) => dice.init(s, ctx(0, seats), seed);
const total = (st: DiceState) => Object.values(st.bank).reduce((x, c) => x + c.n, 0) + st.pot + st.carry;
/** 가족 대출로 들어온 것을 뺀 배틀칩 합 */
const net = (st: DiceState) => total(st) - Object.values(st.bank).reduce((x, c) => x + c.debt, 0);

describe('주사위 1개 · 스위치', () => {
  it('맞히기 · 큰 수 대결은 1개를 고를 수 있다. 목표 숫자에서 1개면 2개로 고친다', () => {
    expect(start({ mode: 'big', dice: 1 }).s.dice).toBe(1);
    expect(start({ mode: 'target', dice: 1 }).shared).toHaveLength(2);
    expect(start({ mode: 'guess', dice: 1 }).s.dice).toBe(1);
  });
  it('구간 · 눈 하나 질문은 주사위 1개에서만. 2개 이상이면 룰렛으로 고친다', () => {
    expect(fixSettings({ ...DICE_DEFAULTS, mode: 'guess', dice: 2, q: 'face' }).q).toBe('roulette');
    expect(fixSettings({ ...DICE_DEFAULTS, mode: 'guess', dice: 1, q: 'face' }).q).toBe('face');
    expect(fixSettings({ ...DICE_DEFAULTS, mode: 'guess', dice: 3, q: 'oddeven' }).q).toBe('oddeven');
  });
  it('대기실은 지금 모드에 맞는 칸만 보이고, 숨은 값이면 첫 칸을 켠 것으로 보인다 (규칙 코드와 같다)', () => {
    const shown = (s: Partial<DiceSettings>) => {
      const cur = { ...DICE_DEFAULTS, ...s } as unknown as Record<string, unknown>;
      return (dice.settingsSchema ?? []).filter((d) => !d.showIf || d.showIf(cur));
    };
    const keys = (s: Partial<DiceSettings>) => shown(s).map((d) => d.key);
    expect(keys({ mode: 'duel' })).toEqual(['mode', 'dir', 'tie', 'rounds', 'bet']);
    expect(keys({ mode: 'guess', dice: 1 })).toEqual(['mode', 'dice', 'q', 'rounds', 'bet']);
    expect(shown({ mode: 'big', dice: 1 }).find((d) => d.key === 'dice')!.options.map((o) => o.value)).toEqual([1, 2, 3]);
    const diceDef = shown({ mode: 'target', dice: 1 }).find((d) => d.key === 'dice')!;
    expect(diceDef.options.map((o) => o.value)).toEqual([2, 3]);
    expect(shownValue(diceDef, { dice: 1 })).toBe(fixSettings({ ...DICE_DEFAULTS, mode: 'target', dice: 1 }).dice);
    const qDef = shown({ mode: 'guess', dice: 2, q: 'zone' }).find((d) => d.key === 'q')!;
    expect(shownValue(qDef, { q: 'zone' })).toBe('roulette');
    expect(shown({ mode: 'guess', dice: 1 }).find((d) => d.key === 'q')!.options).toHaveLength(5);
  });
  it('규칙이 바뀌어서 rulesVersion 을 올렸다', () => {
    expect(dice.rulesVersion).toBeGreaterThanOrEqual(2);
  });
});

describe('맞히기 · 주사위 1개', () => {
  it('정답: 홀짝 · 큼(4~6)/작음(1~3) · 구간 · 눈 하나', () => {
    const want: Record<GuessQ, string[]> = {
      oddeven: ['odd', 'even', 'odd', 'even', 'odd', 'even'],
      highlow: ['low', 'low', 'low', 'high', 'high', 'high'],
      zone: ['z12', 'z12', 'z34', 'z34', 'z56', 'z56'],
      face: ['1', '2', '3', '4', '5', '6'],
    };
    for (const q of questionsFor(1)) {
      expect([1, 2, 3, 4, 5, 6].map((v) => guessAnswer(q, [v])), q).toEqual(want[q]);
      for (const a of want[q]) expect(guessChoices(q, 1)).toContain(a);
    }
    expect(guessChoices('highlow', 1)).not.toContain('exact');
    expect(questionsFor(2)).toEqual(['oddeven', 'highlow']);
  });
  it('10만 번 굴리면 답마다 나오는 비율이 맞다 (홀짝 1/2 · 큼작음 1/2 · 구간 1/3 · 눈 1/6)', () => {
    const N = 100_000;
    let r = 12345;
    const count: Record<string, number> = {};
    for (let i = 0; i < N; i++) {
      const d = rollDie(r);
      r = d.state;
      for (const q of questionsFor(1)) {
        const k = `${q}:${guessAnswer(q, [d.value])}`;
        count[k] = (count[k] ?? 0) + 1;
      }
    }
    for (const q of questionsFor(1)) {
      const cs = guessChoices(q, 1);
      for (const c of cs) expect(Math.abs(count[`${q}:${c}`] / N - 1 / cs.length), `${q}:${c}`).toBeLessThan(0.01);
    }
  });
  it('질문을 고정하면 그 질문만, 룰렛이면 네 질문이 모두 나온다 (2개면 둘만)', () => {
    for (const q of questionsFor(1)) expect(start({ mode: 'guess', dice: 1, q }).question).toBe(q);
    const seen = (n: 1 | 2) => new Set(Array.from({ length: 200 }, (_, i) => start({ mode: 'guess', dice: n }, two, i).question));
    expect([...seen(1)].sort()).toEqual(['face', 'highlow', 'oddeven', 'zone']);
    expect([...seen(2)].sort()).toEqual(['highlow', 'oddeven']);
  });
  it('고를 수 없는 답은 막고, 결과 전까지 숨긴다. 주사위는 1개만 나온다', () => {
    let st = start({ mode: 'guess', dice: 1, q: 'face' });
    expect(isError(dice.apply(st, 'a', { type: 'pick', choice: '7' }, ctx(1, two)))).toBe(true);
    expect(isError(dice.apply(st, 'a', { type: 'pick', choice: 'odd' }, ctx(1, two)))).toBe(true);
    st = ok(dice.apply(st, 'a', { type: 'pick', choice: '3' }, ctx(1, two)));
    expect((dice.publicView(st) as DiceState).players.a.pick).toBe('hidden');
    expect(dice.privateView(st, 'a')).toMatchObject({ pick: '3' });
    st = ok(dice.apply(st, 'b', { type: 'pick', choice: '5' }, ctx(2, two)));
    expect(st.phase).toBe('result');
    expect(st.shared).toHaveLength(1);
    const ans = String(st.shared[0]);
    expect(st.winners).toEqual(['a', 'b'].filter((x) => st.players[x].pick === ans));
    expect(isError(dice.apply(start({ mode: 'guess', dice: 1, q: 'highlow' }), 'a', { type: 'pick', choice: 'exact' }, ctx(1, two)))).toBe(true);
  });
  it('질문마다 2만5천 라운드: 맞힌 사람끼리 정확히 나누고, 못 맞히면 이월, 배틀칩은 그대로', () => {
    const order = ['a', 'b', 'c'];
    for (const q of questionsFor(1)) {
      let st = start({ mode: 'guess', dice: 1, q, rounds: 10 }, three, 99);
      let r = 7;
      let now = 0;
      let rounds = 0;
      let carries = 0;
      let wins = 0;
      let expected = net(st);
      const choices = guessChoices(q, 1);
      while (rounds < 25_000) {
        if (st.phase === 'final') {
          // 새 판: 판 끝에 남은 이월은 사라진다 (지금 규칙 그대로)
          st = dice.init({ mode: 'guess', dice: 1, q, rounds: 10 }, ctx(now, three, st.bank), r);
          expected = net(st);
        }
        const before = st.pot + st.carry;
        const chipsBefore = Object.fromEntries(order.map((x) => [x, st.bank[x].n]));
        for (const x of order) {
          const c = rngInt(r, 0, choices.length - 1);
          r = c.state;
          st = ok(dice.apply(st, x, { type: 'pick', choice: choices[c.value] }, ctx(now, three)));
        }
        rounds++;
        expect(st.phase).toBe('result');
        const ans = guessAnswer(q, st.shared);
        const right = order.filter((x) => st.players[x].pick === ans);
        expect(st.winners).toEqual(right);
        if (right.length === 0) {
          carries++;
          expect(st.carry).toBe(before);
        } else {
          wins++;
          const each = Math.floor(before / right.length);
          for (const x of order) expect(st.bank[x].n - chipsBefore[x]).toBe(right.includes(x) ? each : 0);
          expect(st.carry).toBe(before - each * right.length);
        }
        expect(net(st)).toBe(expected);
        now += RESULT_MS;
        st = dice.tick(st, ctx(now, three)) ?? st;
      }
      // 셋이 아무렇게나 고르면 아무도 못 맞힐 확률 = (1 − 1/답 수)^3
      const miss = (1 - 1 / choices.length) ** 3;
      expect(Math.abs(carries / rounds - miss), q).toBeLessThan(0.02);
      expect(wins + carries).toBe(rounds);
    }
  });
});

describe('한 방 대결', () => {
  it('주사위 하나를 한 번만 굴린다. 다시 굴리기는 없다', () => {
    let st = start({ mode: 'duel', rerolls: 2 });
    expect(['high', 'low']).toContain(st.dir);
    st = ok(dice.apply(st, 'a', { type: 'roll' }, ctx(1, two)));
    expect(st.players.a.dice).toHaveLength(1);
    expect(st.players.a.done).toBe(true);
    expect(isError(dice.apply(st, 'a', { type: 'reroll', keep: [false] }, ctx(2, two)))).toBe(true);
    expect(isError(dice.apply(st, 'b', { type: 'pick', choice: 'odd' }, ctx(2, two)))).toBe(true);
  });
  it('룰렛이 큰 수 · 작은 수를 모두 내고, 스위치로 고정할 수 있다', () => {
    const dirs = new Set(Array.from({ length: 50 }, (_, i) => start({ mode: 'duel' }, two, i).dir));
    expect([...dirs].sort()).toEqual(['high', 'low']);
    expect(start({ mode: 'duel', dir: 'low' }).dir).toBe('low');
    expect(start({ mode: 'duel', dir: 'high' }).dir).toBe('high');
  });
  it('큰 수가 이길 때는 가장 큰 눈, 작은 수가 이길 때는 가장 작은 눈이 다 가져간다', () => {
    for (const dir of ['high', 'low'] as const) {
      let found = 0;
      for (let seed = 1; seed < 300 && found < 5; seed++) {
        let st = start({ mode: 'duel', dir, tie: 'split' }, three, seed);
        for (const x of ['a', 'b', 'c']) st = ok(dice.apply(st, x, { type: 'roll' }, ctx(1, three)));
        expect(st.phase).toBe('result');
        const vs = ['a', 'b', 'c'].map((x) => st.players[x].dice[0]);
        const best = dir === 'high' ? Math.max(...vs) : Math.min(...vs);
        expect(st.winners).toEqual(['a', 'b', 'c'].filter((x) => st.players[x].dice[0] === best));
        expect(total(st)).toBe(3000);
        if (st.winners.length === 1) found++;
      }
      expect(found).toBe(5);
    }
  });
  it('1등 동점은 그 사람들끼리 주사위 하나씩 다시 굴린다', () => {
    for (let seed = 1; seed < 500; seed++) {
      let st = start({ mode: 'duel' }, two, seed);
      st = ok(dice.apply(st, 'a', { type: 'roll' }, ctx(1, two)));
      st = ok(dice.apply(st, 'b', { type: 'roll' }, ctx(2, two)));
      if (st.phase !== 'tiebreak') continue;
      let now = 2;
      for (let i = 0; i < 5 && st.phase === 'tiebreak'; i++) {
        now += TIE_MS;
        st = dice.tick(st, ctx(now, two)) ?? st;
        for (const d of Object.values(st.tieRolls)) expect(d).toHaveLength(1);
      }
      expect(st.phase).toBe('result');
      expect(total(st)).toBe(2000);
      return;
    }
    throw new Error('동점 시드를 못 찾음');
  });
  it('시간이 다 되면 안 굴린 사람 대신 굴린다', () => {
    let st = start({ mode: 'duel' });
    st = ok(dice.apply(st, 'a', { type: 'roll' }, ctx(1, two)));
    st = dice.tick(st, ctx(PLAY_MS.duel, two))!;
    expect(st.players.b.dice).toHaveLength(1);
    expect(['result', 'tiebreak']).toContain(st.phase);
  });
  it('룰 카드 「작은 수가 이김」: 다음 판 내내 작은 수가 이긴다', () => {
    expect(cardsFor('dice', DICE_DEFAULTS as unknown as Record<string, unknown>).map((c) => c.id)).toContain('dc-low');
    const s = applyCard('dc-low', 'dice', { mode: 'duel' }) as Partial<DiceSettings>;
    let st = start(s, two, 3);
    let now = 0;
    for (let i = 0; i < 40 && st.phase !== 'final'; i++) {
      expect(st.dir).toBe('low');
      now += PLAY_MS.duel + RESULT_MS + TIE_MS * 4;
      st = dice.tick(st, ctx(now, two)) ?? st;
    }
  });
  it('normalize 가 이기는 쪽 빈칸을 채운다', () => {
    const st = start({ mode: 'duel' });
    const back = dice.normalize(JSON.parse(JSON.stringify({ ...st, dir: undefined, s: { mode: 'duel' } })));
    expect(back.dir).toBe('');
    expect(back.s.dir).toBe('roulette');
    expect(back.s.q).toBe('roulette');
  });
});

describe('NPC 1,000판 (주사위 1개)', () => {
  const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
  const npcs = levels.map((l) => seat(`n-${l}`, { isNpc: true, npcLevel: l }));
  function play(s: Partial<DiceSettings>, games: number) {
    const gain: Record<string, number> = {};
    for (let g = 0; g < games; g++) {
      let st = dice.init({ ...s, rounds: 5 }, ctx(0, npcs), 1000 + g);
      let now = 0;
      for (let i = 0; i < 400 && st.phase !== 'final'; i++) {
        now += 500;
        st = dice.tick(st, ctx(now, npcs)) ?? st;
        expect(total(st) + 0).toBe(3000);
      }
      expect(st.phase).toBe('final');
      for (const x of Object.keys(st.bank)) gain[x] = (gain[x] ?? 0) + st.bank[x].n - st.bank[x].debt - 1000;
    }
    return gain;
  }
  it('한 방 대결 · 맞히기(룰렛 질문)를 NPC 셋이 끝까지 한다. 운 게임이라 난이도 차이는 없다', () => {
    for (const s of [{ mode: 'duel' as const }, { mode: 'guess' as const, dice: 1 as const }]) {
      const gain = play(s, 1000);
      const sum = Object.values(gain).reduce((a, b) => a + b, 0);
      // 이월이 판 끝에 남을 수 있어서 합은 0 이하. 한 사람이 크게 기울지 않는다 (판당 평균 ±10 안쪽)
      expect(sum).toBeLessThanOrEqual(0);
      for (const v of Object.values(gain)) expect(Math.abs(v / 1000)).toBeLessThan(10);
    }
  });
});

describe('폰 하나 모드 (주사위 1개)', () => {
  const human = (id: string): LocalSeat => ({ id, name: id, face: '🐻', bg: '#fff', color: '#fff', isNpc: false });
  const seats: LocalSeat[] = [human('L0'), human('L1'), { ...human('L2'), isNpc: true, npcLevel: 'normal' }];
  function run(settings: Record<string, unknown>) {
    let s: LocalSession = startLocal('dice', seats, settings, 5);
    const st = () => s.full as unknown as DiceState;
    let turns = 0;
    for (let i = 0; i < 20_000 && st().phase !== 'final'; i++) {
      const p = pendingHumans(s);
      if (p.length === 0) { s = advance(s, 250); continue; }
      const q = st().question as GuessQ;
      const a = st().s.mode === 'guess' ? { type: 'pick', choice: guessChoices(q, 1)[0] } : { type: 'roll' };
      const r = act(s, p[0], a);
      if ('error' in r) throw new Error(r.error);
      s = r;
      turns++;
    }
    expect(st().phase).toBe('final');
    expect(turns).toBeGreaterThan(0);
  }
  it('한 방 대결과 주사위 1개 맞히기가 끝까지 된다', () => {
    run({ mode: 'duel' });
    run({ mode: 'guess', dice: 1, q: 'face' });
  });
});

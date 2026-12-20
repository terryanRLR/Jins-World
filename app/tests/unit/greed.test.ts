// 다 같이 욕심 주사위 (확장안 2-2)
import { describe, expect, it } from 'vitest';
import { dice, greedShares, GREED_MAX_ROUNDS, PLAY_MS, RESULT_MS, type DiceSettings, type DiceState } from '../../src/engine/dice';
import { greedHold, npcGreed } from '../../src/engine/diceMath';
import { applyCard } from '../../src/engine/ruleCards';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';
import { act, advance, pendingHumans, startLocal, type LocalSeat, type LocalSession } from '../../src/local/session';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[], chips?: Ctx['chips']): Ctx => ({ now, seats, chips });
const three = [seat('a'), seat('b'), seat('c')];

function ok(r: ReturnType<typeof dice.apply>): DiceState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
const start = (s: Partial<DiceSettings> = {}, seats = three, seed = 7) => dice.init({ mode: 'greed', ...s }, ctx(0, seats), seed);
const total = (st: DiceState) => Object.values(st.bank).reduce((x, c) => x + c.n, 0) + st.pot + st.carry;
/** 꽝이 아닌 첫 굴림이 나오는 시드 */
function seedWith(test: (st: DiceState) => boolean, s: Partial<DiceSettings> = {}, seats = three): DiceState {
  for (let seed = 1; seed < 2000; seed++) {
    const st = start(s, seats, seed);
    if (test(st)) return st;
  }
  throw new Error('시드를 못 찾음');
}

describe('욕심 주사위 · 시작', () => {
  it('처음에 거는 배틀칩 × 5 를 한 번만 걸고, 바로 첫 굴림이 나온다', () => {
    const st = start();
    expect(st.pot).toBe(150);
    expect(st.bank.a.n).toBe(950);
    expect(st.gRolls).toHaveLength(1);
    expect(st.shared).toHaveLength(1);
    expect(st.gTotal).toEqual({ a: 0, b: 0, c: 0 });
  });
  it('첫 굴림이 꽝이면 모두 0점으로 라운드가 바로 끝난다', () => {
    const st = seedWith((x) => x.shared[0] === 1);
    expect(st.phase).toBe('result');
    for (const x of ['a', 'b', 'c']) expect(st.players[x]).toMatchObject({ out: 'bust', run: 0 });
    expect(st.winners).toEqual([]);
  });
  it('스위치: 목표 · 꽝 눈. 라운드 · 동점 스위치는 안 보인다', () => {
    const cur = { ...dice.defaultSettings, mode: 'greed' } as unknown as Record<string, unknown>;
    const keys = (dice.settingsSchema ?? []).filter((d) => !d.showIf || d.showIf(cur)).map((d) => d.key);
    expect(keys).toEqual(['mode', 'goal', 'bad', 'bet']);
    expect(start({ goal: 30, bad: 6 }).s).toMatchObject({ goal: 30, bad: 6 });
  });
});

describe('욕심 주사위 · 한 라운드', () => {
  it('나온 눈은 안 멈춘 모두에게 더해지고, 멈춘 사람은 저금한다', () => {
    let st = seedWith((x) => x.phase === 'play');
    const v1 = st.shared[0];
    expect(st.players.a.run).toBe(v1);
    st = ok(dice.apply(st, 'a', { type: 'bank' }, ctx(1, three)));
    expect(st.gTotal.a).toBe(v1);
    expect(st.players.a.out).toBe('stop');
    expect(isError(dice.apply(st, 'a', { type: 'go' }, ctx(2, three)))).toBe(true);
    expect(isError(dice.apply(st, 'a', { type: 'bank' }, ctx(2, three)))).toBe(true);
    // 남은 둘이 「계속」을 누르면 바로 다음 굴림
    st = ok(dice.apply(st, 'b', { type: 'go' }, ctx(3, three)));
    expect(isError(dice.apply(st, 'b', { type: 'go' }, ctx(3, three)))).toBe(true);
    st = ok(dice.apply(st, 'c', { type: 'go' }, ctx(4, three)));
    expect(st.gRolls).toHaveLength(2);
    const v2 = st.shared[0];
    if (v2 === 1) {
      expect(st.players.b).toMatchObject({ out: 'bust', run: 0 });
      expect(st.phase).toBe('result');
      expect(st.winners).toEqual(['a']);
    } else {
      expect(st.players.b.run).toBe(v1 + v2);
      expect(st.players.a.run).toBe(v1); // 멈춘 사람은 그대로
      expect(st.gTotal.a).toBe(v1);
    }
  });
  it('시간 안에 안 고르면 「계속」으로 친다', () => {
    let st = seedWith((x) => x.phase === 'play');
    st = dice.tick(st, ctx(PLAY_MS.greed, three))!;
    expect(st.gRolls).toHaveLength(2);
  });
  it('꽝이 나오면 안 멈춘 사람만 0점, 저금한 것은 남는다. 모두 멈추거나 꽝이면 라운드 끝', () => {
    for (let seed = 1; seed < 3000; seed++) {
      let st = start({}, three, seed);
      if (st.phase !== 'play') continue;
      st = ok(dice.apply(st, 'a', { type: 'bank' }, ctx(1, three)));
      const banked = st.gTotal.a;
      let now = 1;
      while (st.phase === 'play') {
        for (const x of ['b', 'c']) if (!st.players[x].out && !st.players[x].done) st = ok(dice.apply(st, x, { type: 'go' }, ctx(++now, three)));
      }
      expect(st.phase).toBe('result');
      expect(st.shared[0]).toBe(1);
      expect(st.players.b).toMatchObject({ out: 'bust', run: 0 });
      expect(st.gTotal).toEqual({ a: banked, b: 0, c: 0 });
      return;
    }
    throw new Error('시드를 못 찾음');
  });
  it('「멈춤」은 점수가 있어야, 다른 모드 행동은 막는다', () => {
    const st = seedWith((x) => x.phase === 'play');
    expect(isError(dice.apply(st, 'a', { type: 'roll' }, ctx(1, three)))).toBe(true);
    expect(isError(dice.apply(st, 'a', { type: 'pick', choice: 'odd' }, ctx(1, three)))).toBe(true);
  });
  it('룰 카드 「6이 꽝」: 6이 나오면 꽝, 1은 1점', () => {
    const s = applyCard('dc-six', 'dice', { mode: 'greed' }) as Partial<DiceSettings>;
    expect(s.bad).toBe(6);
    const six = seedWith((x) => x.shared[0] === 6, s);
    expect(six.phase).toBe('result');
    const one = seedWith((x) => x.shared[0] === 1, s);
    expect(one.phase).toBe('play');
    expect(one.players.a.run).toBe(1);
  });
});

describe('욕심 주사위 · 끝과 배틀칩', () => {
  it('순위대로 나눈다: 셋이면 2 : 1 : 0, 같은 점수는 몫을 합쳐 똑같이, 부스러기는 1등에게', () => {
    expect(greedShares({ a: 50, b: 30, c: 10 }, 150).pay).toEqual({ a: 100, b: 50, c: 0 });
    expect(greedShares({ a: 50, b: 50, c: 10 }, 150).pay).toEqual({ a: 75, b: 75, c: 0 });
    expect(greedShares({ a: 50, b: 10, c: 10 }, 150).pay).toEqual({ a: 100, b: 25, c: 25 });
    expect(greedShares({ a: 9, b: 9 }, 100).pay).toEqual({ a: 50, b: 50 });
    expect(greedShares({ a: 60, b: 1 }, 100)).toEqual({ pay: { a: 100, b: 0 }, first: ['a'] });
    const r = greedShares({ a: 70, b: 40, c: 20, d: 0 }, 101);
    expect(Object.values(r.pay).reduce((x, y) => x + y, 0)).toBe(101);
    expect(r.pay.a).toBeGreaterThan(r.pay.b);
  });
  it('라운드가 끝났을 때 누가 목표에 닿았으면 판이 끝나고, 판돈을 순위대로 나눈다', () => {
    let st = start({ goal: 30 });
    let now = 0;
    for (let i = 0; i < 2000 && st.phase !== 'final'; i++) {
      // 모두 10점 넘으면 멈춤
      if (st.phase === 'play') {
        for (const x of ['a', 'b', 'c']) {
          const p = st.players[x];
          if (p.out || p.done) continue;
          st = ok(dice.apply(st, x, { type: (p.run ?? 0) >= (x === 'a' ? 12 : 8) ? 'bank' : 'go' }, ctx(now, three)));
          if (st.phase !== 'play') break;
        }
      } else {
        now += RESULT_MS;
        st = dice.tick(st, ctx(now, three)) ?? st;
      }
      expect(total(st)).toBe(3000);
    }
    expect(st.phase).toBe('final');
    expect(Math.max(...Object.values(st.gTotal))).toBeGreaterThanOrEqual(30);
    expect(st.pot).toBe(0);
    expect(total(st)).toBe(3000);
    const best = Math.max(...Object.values(st.gTotal));
    expect(st.winners).toEqual(Object.keys(st.gTotal).filter((x) => st.gTotal[x] === best).sort());
    expect(st.log.filter((l) => l.kind === 'dwin')).toHaveLength(1);
  });
  it(`아무도 안 멈춰도 ${GREED_MAX_ROUNDS}라운드가 지나면 끝난다`, () => {
    let st = start();
    let now = 0;
    for (let i = 0; i < 10_000 && st.phase !== 'final'; i++) {
      now += PLAY_MS.greed;
      st = dice.tick(st, ctx(now, three)) ?? st;
    }
    expect(st.phase).toBe('final');
    expect(st.round).toBe(GREED_MAX_ROUNDS);
    expect(st.payout).toEqual({ a: 50, b: 50, c: 50 }); // 모두 0점: 돌려받는다
  });
  it('가운데에 들어온 사람은 처음 라운드에 걸고 0점부터', () => {
    let st = start({}, [seat('a'), seat('b')]);
    const four = [seat('a'), seat('b'), seat('d')];
    let now = 0;
    while (st.phase !== 'result') { now += PLAY_MS.greed; st = dice.tick(st, ctx(now, four.slice(0, 2))) ?? st; }
    st = dice.tick(st, ctx(now + RESULT_MS, four))!;
    expect(st.participants).toEqual(['a', 'b', 'd']);
    expect(st.pot).toBe(150);
    expect(st.gTotal.d).toBe(0);
  });
  it('normalize 가 빈칸을 채운다', () => {
    const st = start();
    const back = dice.normalize(JSON.parse(JSON.stringify({ ...st, gTotal: undefined, gRolls: undefined })));
    expect(back.gTotal).toEqual({});
    expect(back.gRolls).toEqual([]);
  });
});

describe('욕심 주사위 NPC', () => {
  it('쉬움은 아무 때나, 보통은 15점, 어려움은 기대값 문턱(꽝 1 → 20, 꽝 6 → 15)', () => {
    expect(greedHold(1)).toBe(20);
    expect(greedHold(6)).toBe(15);
    expect(npcGreed('normal', 14, 0, 50, 0, 1, 1).stop).toBe(false);
    expect(npcGreed('normal', 15, 0, 50, 0, 1, 1).stop).toBe(true);
    expect(npcGreed('hard', 18, 0, 50, 0, 1, 1).stop).toBe(false);
    expect(npcGreed('hard', 20, 0, 50, 0, 1, 1).stop).toBe(true);
    expect(npcGreed('hard', 5, 45, 50, 0, 1, 1).stop).toBe(true); // 목표에 닿으면 멈춤
    expect(npcGreed('hard', 25, 0, 50, 45, 1, 1).stop).toBe(false); // 누가 곧 끝내면 크게 노림
    expect(npcGreed('easy', 0, 0, 50, 0, 1, 1).stop).toBe(false);
  });
  const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
  const npcs = levels.map((l) => seat(l, { isNpc: true, npcLevel: l }));
  it('NPC 셋 1,000판: 1등 횟수가 쉬움 < 보통 < 어려움, 배틀칩 합은 그대로', () => {
    for (const bad of [1, 6] as const) {
      const first: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
      for (let g = 0; g < 1000; g++) {
        let st = dice.init({ mode: 'greed', bad }, ctx(0, npcs), 5000 + g);
        let now = 0;
        for (let i = 0; i < 20_000 && st.phase !== 'final'; i++) {
          now += 500;
          st = dice.tick(st, ctx(now, npcs)) ?? st;
        }
        expect(st.phase).toBe('final');
        expect(total(st)).toBe(3000);
        for (const w of st.winners) first[w] += 1 / st.winners.length;
      }
      expect(first.easy, `꽝 ${bad}`).toBeLessThan(first.normal);
      expect(first.normal, `꽝 ${bad}`).toBeLessThan(first.hard);
    }
  });
  it('자리 비운 사람은 NPC(보통)가 대신 고른다', () => {
    const seats = [seat('a', { awayMs: 20_000 }), seat('b')];
    let st = seedWith((x) => x.phase === 'play', {}, seats);
    st = dice.tick(st, ctx(3000, seats))!;
    expect(st.players.a.done).toBe(true);
    expect(st.players.a.proxy).toBe(true);
  });
});

describe('욕심 주사위 · 폰 하나 모드', () => {
  const human = (id: string): LocalSeat => ({ id, name: id, face: '🐻', bg: '#fff', color: '#fff', isNpc: false });
  it('사람 둘 + NPC 하나로 끝까지 된다. 사람이 고르는 동안은 시계가 멈춘다', () => {
    const seats: LocalSeat[] = [human('L0'), human('L1'), { ...human('L2'), isNpc: true, npcLevel: 'hard' }];
    let s: LocalSession = startLocal('dice', seats, { mode: 'greed', goal: 30 }, 4);
    const st = () => s.full as unknown as DiceState;
    let decisions = 0;
    for (let i = 0; i < 50_000 && st().phase !== 'final'; i++) {
      const p = pendingHumans(s);
      if (p.length === 0) { s = advance(s, 250); continue; }
      const clock = s.clock;
      s = advance(s, 5000);
      expect(s.clock).toBe(clock);
      const run = st().players[p[0]].run ?? 0;
      const r = act(s, p[0], { type: run >= 10 ? 'bank' : 'go' });
      if ('error' in r) throw new Error(r.error);
      s = r;
      decisions++;
    }
    expect(st().phase).toBe('final');
    expect(decisions).toBeGreaterThan(0);
  });
});

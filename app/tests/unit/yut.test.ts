import { describe, expect, it } from 'vitest';
import { castOf, doMove, movesOf, newMan, npcMove, odds, OUT, SPOT, toss, walk, type Cast, type Man, type Men } from '../../src/engine/yutMath';
import { AUTO_MS, YUT_DEFAULTS, makeSides, optionsOf, seatOfTurn, sideOf, THROW_MS, yut, type YutSettings, type YutState } from '../../src/engine/yut';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const wash = (s: unknown) => { // Firebase 처럼 빈 배열 · 빈 묶음을 지웠다가 되돌린다
  const drop = (v: unknown): unknown => { if (Array.isArray(v)) return v.length ? v.map(drop) : undefined; if (v && typeof v === 'object') { const e = Object.entries(v).map(([k, x]) => [k, drop(x)]).filter(([, x]) => x !== undefined && x !== null); return e.length ? Object.fromEntries(e) : undefined; } return v; };
  return yut.normalize(JSON.parse(JSON.stringify(drop(s) ?? {})));
};
const npc = (id: string, l: NpcLevel = 'normal'): SeatInfo => ({ id, isNpc: true, role: 'player', awayMs: 0, brb: false, npcLevel: l });
const man = (id: string, awayMs = 0): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs, brb: false });
/** 지나온 길까지 맞게 말을 놓는다 */
const put = (...steps: Cast[]): Man => steps.reduce<Man>((m, v) => walk(m, v)!.man, newMan());
const go = (m: Man, v: Cast) => walk(m, v)!.path;

describe('윷가락', () => {
  it('배가 몇 개인가로 도 · 개 · 걸 · 윷 · 모, 표시된 가락 혼자면 빽도', () => {
    expect(castOf([false, true, false, false], true)).toBe(1); expect(castOf([true, false, false, false], true)).toBe(-1); expect(castOf([true, false, false, false], false)).toBe(1);
    expect(castOf([true, true, false, false], true)).toBe(2); expect(castOf([true, true, false, true], true)).toBe(3); expect(castOf([true, true, true, true], true)).toBe(4); expect(castOf([false, false, false, false], true)).toBe(5);
  });
  it('만 번 던지면 셈한 확률과 비슷하다', () => {
    const P = odds(true); expect(Object.values(P).reduce((a, b) => a + b, 0)).toBeCloseTo(1); let rng = 7; const n: Record<string, number> = {};
    for (let i = 0; i < 10_000; i++) { const t = toss(rng, true); rng = t.rng; expect(castOf(t.flat, true)).toBe(t.v); n[t.v] = (n[t.v] ?? 0) + 1; }
    for (const [v, p] of Object.entries(P)) expect(Math.abs(n[v] / 10_000 - p)).toBeLessThan(0.02);
    expect(P['4']).toBeGreaterThan(P['5']); expect(P['2']).toBeGreaterThan(P['1']);
  });
});

describe('말판의 길', () => {
  it('자리는 스물아홉이고 서로 겹치지 않는다', () => {
    const p = Object.values(SPOT); expect(p.length).toBe(29);
    for (let i = 0; i < p.length; i++) for (let k = i + 1; k < p.length; k++) expect(Math.hypot(p[i].x - p[k].x, p[i].y - p[k].y)).toBeGreaterThan(0.15);
  });
  it('바깥으로 한 바퀴: 참먹이에 딱 서면 아직 안 나고, 지나쳐야 난다', () => {
    const m = put(4, 4, 4, 4, 4); // 4 8 12 16 20
    expect(m.at).toBe(20); expect(go(m, 1)).toEqual([OUT]); expect(go(put(4, 4, 4, 4, 3), 1)).toEqual([20]); expect(go(put(4, 4, 4, 4, 3), 5)).toEqual([20, OUT]);
  });
  it('모서리에 딱 서야 지름길. 지나가면 바깥 길', () => {
    expect(go(put(5), 3)).toEqual([21, 22, 23]); expect(go(put(4), 3)).toEqual([5, 6, 7]); expect(go(put(4, 4, 2), 4)).toEqual([26, 27, 23, 28]);
  });
  it('방: 딱 서면 나가는 길로, 지나가면 오던 길 그대로', () => {
    expect(go(put(5, 3), 4)).toEqual([28, 29, 20, OUT]); expect(go(put(5, 2), 5)).toEqual([23, 24, 25, 15, 16]); expect(go(put(5, 5), 3)).toEqual([15, 16, 17]); expect(go(put(5, 5, 1), 5)).toEqual([16, 17, 18, 19, 20]);
    expect(go(put(4, 4, 2, 2), 2)).toEqual([23, 28]);
  });
  it('빽도는 지나온 길로 한 칸. 첫 칸에서 물러나면 참먹이, 집에 있는 말은 못 쓴다', () => {
    expect(walk(newMan(), -1)).toBeNull(); expect(put(1, -1).at).toBe(20); expect(go(put(1, -1), 1)).toEqual([OUT]);
    expect(put(5, 5, -1).at).toBe(24); expect(put(5, 3, -1).at).toBe(22); expect(put(4, 4, 2, 3, -1).at).toBe(27); expect(put(5, 1, -1).at).toBe(5); expect(put(5, 5, 1, -1).at).toBe(25);
    for (let seed = 1; seed < 400; seed++) { let m = newMan(); let rng = seed; for (let i = 0; i < 30 && m.at !== OUT; i++) { const t = toss(rng, true); rng = t.rng; const w = walk(m, t.v); if (w) { m = w.man; if (m.at !== OUT) { expect(SPOT[m.at], `${m.at}`).toBeTruthy(); expect(m.trail[m.trail.length - 1]).toBe(m.at); } } } }
  });
});

describe('업기와 잡기', () => {
  const A = put(3); const B = put(2);
  it('같은 편과 만나면 업고 같이 간다. 업힌 말은 한 덩이로만 고른다', () => {
    const men: Men = [[A, B, newMan(), newMan()], [newMan(), newMan(), newMan(), newMan()]]; const mv = movesOf(men, 0, [1]).find((m) => m.men.join() === '1')!; const r = doMove(men, 0, mv);
    expect(r.stacked).toBe(true); expect(movesOf(r.men, 0, [2]).map((m) => m.men.join())).toEqual(['0,1', '2']); const far = doMove(r.men, 0, movesOf(r.men, 0, [2])[0]); expect(far.men[0].slice(0, 2).map((m) => m.at)).toEqual([5, 5]);
  });
  it('남의 말은 업힌 것까지 모두 집으로', () => {
    const men: Men = [[B, newMan()], [A, A]]; const r = doMove(men, 0, movesOf(men, 0, [1])[0]); expect(r.caught).toEqual([[1, 0], [1, 1]]); expect(r.men[1].map((m) => m.at)).toEqual([0, 0]); expect(r.men[0][0].at).toBe(3);
  });
  it('다 나간 말끼리는 안 잡는다', () => {
    const men: Men = [[put(4, 4, 4, 4, 4)], [{ at: OUT, trail: [] }]]; const r = doMove(men, 0, movesOf(men, 0, [1])[0]); expect(r.caught).toEqual([]); expect(r.men[1][0].at).toBe(OUT);
  });
  it('어려움 NPC 는 잡을 수 있으면 잡고, 끝낼 수 있으면 끝낸다', () => {
    const men: Men = [[put(2), put(4, 4)], [put(5), newMan()]]; for (let s = 1; s < 20; s++) expect(npcMove(men, 0, [3], 'hard', true, true, s).move!.to).toBe(5);
    const last: Men = [[put(4, 4, 4, 4, 3)], [put(5)]]; expect(npcMove(last, 0, [2], 'hard', true, true, 1).move!.to).toBe(OUT);
  });
});

function start(seats: SeatInfo[], set: Partial<YutSettings> = {}, seed = 5) { const ctx = { now: 1000, seats }; return wash(yut.init(set, ctx, seed)); }
/** 결과를 정해 놓은 상태 */
const fix = (st: YutState, more: Partial<YutState>): YutState => ({ ...st, ...more });

describe('차례', () => {
  const two = [man('A'), man('B')];
  it('첫 차례는 씨앗이 고르고, 편은 번갈아 온다', () => {
    const first = new Set(Array.from({ length: 12 }, (_, i) => start(two, {}, i + 1).turn)); expect([...first].sort()).toEqual(['A', 'B']);
    const s = [['A', 'C'], ['B', 'D', 'E']]; expect([0, 1, 2, 3, 4, 5, 6].map((n) => seatOfTurn(s, n))).toEqual(['A', 'B', 'C', 'D', 'A', 'E', 'C']);
  });
  it('두 편: 사람이 양쪽에 고르게 나뉘고 같은 편은 말을 같이 쓴다', () => {
    expect(makeSides('team', [npc('N1'), man('A'), npc('N2'), man('B')])).toEqual([['A', 'N1'], ['B', 'N2']]);
    const st = start([man('A'), man('B'), man('C'), man('D')], { mode: 'team' }); expect(st.sides.length).toBe(2); expect(st.men.length).toBe(2); expect(sideOf(st, 'A')).toBe(sideOf(st, 'C'));
  });
  it('남의 차례에는 못 하고, 던지기 전에 말을 못 옮긴다', () => {
    const st = start(two); const other = st.turn === 'A' ? 'B' : 'A'; const ctx = { now: 2000, seats: two };
    expect(isError(yut.apply(st, other, { type: 'throw' }, ctx))).toBe(true); expect(isError(yut.apply(st, st.turn, { type: 'move', i: 0, m: 0 }, ctx))).toBe(true); expect(isError(yut.apply(st, 'Z', { type: 'throw' }, ctx))).toBe(true); expect(isError(yut.apply(st, st.turn, null as never, ctx))).toBe(true);
  });
  it('윷과 모는 한 번 더 던지고, 다 던진 다음 고른다', () => {
    let big = 0; let small = 0;
    for (let seed = 1; seed < 80; seed++) {
      const st = start(two, {}, seed); const a = wash(yut.apply(st, st.turn, { type: 'throw' }, { now: 2000, seats: two })); const v = a.last!.v;
      if (v >= 4) { big++; expect(a.phase).toBe('throw'); expect(a.turn).toBe(st.turn); expect(a.throws).toBe(1); expect(a.got).toEqual([v]); }
      else if (v > 0) { small++; expect(a.phase).toBe('move'); expect(a.throws).toBe(0); }
      else { expect(a.turn).not.toBe(st.turn); expect(a.got).toEqual([]); } // 나간 말이 없는데 빽도
      expect(a.readyAt).toBeGreaterThanOrEqual(2000 + THROW_MS);
    }
    expect(big).toBeGreaterThan(3); expect(small).toBeGreaterThan(30);
  });
  const mid = (more: Partial<YutState> = {}, set: Partial<YutSettings> = {}) => fix(start(two, set, 3), { phase: 'move', throws: 0, turn: 'A', turnNo: 0, acts: 1, ...more });
  it('쓸 결과와 말을 아무 차례로나 고른다', () => {
    const st = mid({ got: [4, 2] }); const a = wash(yut.apply(st, 'A', { type: 'move', i: 1, m: 3 }, { now: 3000, seats: two })); expect(a.men[0].map((m) => m.at).sort()).toEqual([0, 0, 0, 2]); expect(a.got).toEqual([4]); expect(a.phase).toBe('move');
    const b = wash(yut.apply(a, 'A', { type: 'move', i: 0, m: a.men[0].findIndex((m) => m.at === 2) }, { now: 4000, seats: two })); expect(b.men[0].some((m) => m.at === 6)).toBe(true); expect(b.turn).toBe('B'); expect(b.phase).toBe('throw');
  });
  it('잡으면 한 번 더 (끄면 안 준다)', () => {
    const men: Men = [[put(2), newMan(), newMan(), newMan()], [put(4), newMan(), newMan(), newMan()]];
    const on = wash(yut.apply(mid({ got: [2], men }), 'A', { type: 'move', i: 0, m: 0 }, { now: 3000, seats: two })); expect(on.phase).toBe('throw'); expect(on.turn).toBe('A'); expect(on.moved!.caught).toEqual([{ side: 1, man: 0 }]);
    const off = wash(yut.apply(mid({ got: [2], men }, { again: 'off' }), 'A', { type: 'move', i: 0, m: 0 }, { now: 3000, seats: two })); expect(off.turn).toBe('B');
  });
  it('남은 것이 빽도뿐이고 나간 말이 없으면 넘어간다', () => {
    const men: Men = [[put(4, 4, 4, 4, 4), newMan()], [newMan(), newMan()]]; const st = wash(yut.apply(mid({ got: [1, -1], men }, { pieces: 2 }), 'A', { type: 'move', i: 0, m: 0 }, { now: 3000, seats: two })); expect(st.men[0][0].at).toBe(OUT); expect(st.turn).toBe('B'); expect(st.got).toEqual([]);
  });
  it('마지막 말이 나면 판이 끝나고 진 사람이 저마다 낸다. 칩의 합은 그대로', () => {
    const men: Men = [[put(4, 4, 4, 4, 4), { at: OUT, trail: [] }], [newMan(), newMan()]]; const st = wash(yut.apply(mid({ got: [2, 3], men }, { pieces: 2, stake: 100 }), 'A', { type: 'move', i: 0, m: 0 }, { now: 3000, seats: two }));
    expect(st.phase).toBe('result'); expect(st.winners).toEqual(['A']); expect(st.payout).toEqual({ A: 100, B: -100 }); expect(st.bank.A.n + st.bank.B.n).toBe(2000);
  });
  it('시간이 다 되면 대신 하고, 고를 것이 하나면 저절로 옮긴다', () => {
    const st = start(two, {}, 3); expect(yut.tick(st, { now: st.deadline - 1, seats: two })).toBeNull(); expect(yut.tick(st, { now: st.deadline, seats: two })!.last).not.toBeNull();
    const one = mid({ got: [2], readyAt: 3000, deadline: 23_000 }); expect(optionsOf(one).length).toBe(1); expect(yut.tick(one, { now: 3000, seats: two })).toBeNull(); expect(yut.tick(one, { now: 3000 + AUTO_MS, seats: two })!.moved!.seat).toBe('A');
  });
  it('나간 사람 자리는 대리가 하고 표시가 남는다', () => {
    const gone = [man('A', 60_000), man('B', 60_000)]; let st = start(two, {}, 3); st = wash(yut.tick(st, { now: st.npcAt, seats: gone })); expect(Object.keys(st.proxy).length).toBe(1);
  });
  it('낙: 켜면 가끔 꽝이고, 결과가 안 쌓인다', () => {
    let nak = 0; for (let seed = 1; seed < 200; seed++) { const st = start(two, { nak: 'on' }, seed); const a = wash(yut.apply(st, st.turn, { type: 'throw' }, { now: 2000, seats: two })); if (a.last!.nak) { nak++; expect(a.turn).not.toBe(st.turn); expect(a.got).toEqual([]); } } expect(nak).toBeGreaterThan(4); expect(nak).toBeLessThan(30);
  });
});

function playOut(levels: NpcLevel[], set: Partial<YutSettings>, seed: number) {
  const seats = levels.map((l, i) => npc(`N${i}`, l)); let now = 1000; let st = wash(yut.init(set, { now, seats }, seed)); let n = 0;
  while (st.phase !== 'result' && n++ < 30_000) { now = Math.max(now + 1, st.npcAt); const x = yut.tick(st, { now, seats }); if (x) { st = n % 5 ? yut.normalize(x) : wash(x); for (const [i, list] of st.men.entries()) { expect(list.length).toBe(st.s.pieces); for (const m of list) if (m.at && m.at !== OUT) expect(st.men.every((o, k) => k === i || o.every((q) => q.at !== m.at))).toBe(true); } } }
  return st;
}
describe('끝까지', () => {
  it.each([[2, {}], [3, {}], [4, { mode: 'team' }], [5, { mode: 'team', nak: 'on' }], [8, { pieces: 2 }], [8, {}], [2, { back: 'off', again: 'off', pieces: 3 }]] as [number, Partial<YutSettings>][])('%i명 %j: 늘 이긴 편이 나오고 칩의 합이 같다', (n, set) => {
    for (let seed = 1; seed <= 6; seed++) { const st = playOut(Array(n).fill('normal'), set, seed * 101); expect(st.phase).toBe('result'); expect(st.winners).toEqual(st.sides.find((x) => x.includes(st.winners[0]))); expect(Object.values(st.payout).reduce((a, b) => a + b, 0)).toBe(0); }
  });
  it('NPC 는 어려움 > 보통 > 쉬움', () => {
    const rate = (a: NpcLevel, b: NpcLevel, n: number) => { let w = 0; for (let s = 1; s <= n; s++) { const st = playOut(s % 2 ? [a, b] : [b, a], {}, s * 7919); if (st.winners[0] === (s % 2 ? 'N0' : 'N1')) w++; } return w / n; };
    expect(rate('hard', 'easy', 120)).toBeGreaterThan(0.65); expect(rate('normal', 'easy', 120)).toBeGreaterThan(0.6);
  });
  it('같은 씨앗이면 똑같은 판', () => { expect(playOut(['hard', 'normal', 'easy'], {}, 77)).toEqual(playOut(['hard', 'normal', 'easy'], {}, 77)); });
  it('공개 화면에 다음 난수가 없다', () => { expect(yut.publicView(start([man('A'), man('B')]))).not.toHaveProperty('rng'); expect(YUT_DEFAULTS.pieces).toBe(4); });
});

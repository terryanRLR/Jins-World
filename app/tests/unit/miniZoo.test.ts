// 🐾 동물 톡톡 대결: 판의 셈(맞추기 · 폭죽 · 무지개 · 밤송이), 막히지 않기, 심판(누구에게 · 대리 · 마지막 한 사람), 공평함, 난이도.
import { describe, expect, it } from 'vitest';
import { SEND_MAX, boxesOf, closedRest } from '../../src/engine/mini/battle';
import { picker } from '../../src/engine/mini/pick';
import {
  ANIMALS, BURR_DROP, BURR_GAP, BURR_QUEUE, GUST_BIG, GUST_ID, GUST_MS, POWER_MAX, SWEEP_MS, ZOO_MS, ZOO_SCORE_MS, ZOO_STEP_MS, ZOO_SWAP_MS, burrsIn, burrsWaiting, catchBurrs, comboPower, comboScore, fixZoo, gustAt, gustSize, playZoo, rebuildZoo, startZoo, stepPower, stepScore, stepZoo, zooCan, zooMix, zooMoves, zooPick, zooPlan, zooRuns, type ZooRun,
} from '../../src/engine/mini/zoo';
import { KINDS, MINI_LEVELS, SOLO_KINDS, groupOf } from '../../src/engine/miniMath';
import { DUEL_LAST_MS, INTRO_MS, SCORE_LAST_MS, minigames, type MiniAction, type MiniState } from '../../src/engine/minigames';
import { AWAY_PROXY_MS, isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const npc = (id: string, npcLevel: NpcLevel) => seat(id, { isNpc: true, npcLevel });
const P = ['a', 'b', 'c']; const people = P.map((x) => seat(x));
const wash = (s: MiniState) => minigames.normalize(JSON.parse(JSON.stringify(s)));
const start = (seats = people, level: MiniState['s']['level'] = 'normal', seed = 5, o: Partial<MiniState['s']> = { life: 'life' }) => wash(minigames.tick(minigames.init({ twist: 'off', pick: 'zoo', rounds: 1, level, ...o }, { now: 0, seats }, seed), { now: INTRO_MS, seats })!);
const act = (st: MiniState, who: string, a: MiniAction, now: number, seats = people) => { const r = minigames.apply(st, who, a, { now, seats }); if (isError(r)) throw new Error(r.error); return wash(r); };
/** 쉬움(6×6) 판을 그려서 만든다 */
const board = (...rows: string[]): ZooRun => ({ ...startZoo(3, 'easy'), cells: rows.join('') });
const CALM = ['abcabc', 'bcabca', 'cabcab', 'abcabc', 'bcabca', 'cabcab'];
const full = (run: ZooRun) => expect(run.cells).toMatch(/^[a-gA-G*#]+$/);

describe('🐾 판', () => {
  it('처음에는 맞아 있는 것이 없고 할 것은 있다. 같은 시드면 모두 같은 판', () => {
    for (const lv of MINI_LEVELS) for (let s = 1; s < 60; s++) { const run = startZoo(s, lv); const { n, kinds, hearts } = zooPlan(lv); expect(run.cells.length).toBe(n * n); expect(zooRuns(run.cells, n)).toEqual([]); expect(zooMoves(run.cells, n).length).toBeGreaterThan(0); expect(new Set(run.cells).size).toBeLessThanOrEqual(kinds); expect(run.hp).toBe(hearts); expect(startZoo(s, lv)).toEqual(run); }
    expect(zooPlan('hard').kinds).toBe(ANIMALS.length); expect(startZoo(1, 'normal').cells).not.toBe(startZoo(2, 'normal').cells);
  });
  it('셋이 나란해질 때만 바꿀 수 있고, 밤송이는 못 움직인다', () => {
    const run = board('aabccd', ...CALM.slice(1)); expect(zooCan(run.cells, 1, 2, 6)).toBe(false); expect(zooCan(run.cells, 0, 1, 6)).toBe(false); expect(zooCan(run.cells, 0, 7, 6)).toBe(false);
    const up = board('aacdde', 'bdadee', ...CALM.slice(2)); expect(zooCan(up.cells, 2, 8, 6)).toBe(true); const stuck = board('aa#dde', 'bdadee', ...CALM.slice(2)); expect(zooCan(stuck.cells, 2, 8, 6)).toBe(false);
    expect(playZoo(stuck, 3, 'easy', 2, 8, 100)).toBeNull();
  });
  it('셋을 맞추면 터지고 새 동물이 채운다. 내려오는 동안은 못 바꾼다', () => {
    const run = board('aacdde', 'bdadee', ...CALM.slice(2)); const m = playZoo(run, 3, 'easy', 2, 8, 1_000)!; expect(m.steps[0]).toMatchObject({ eat: [0, 1, 2], chain: 1, burrs: [], made: [] }); full(run); expect(run.combo).toBe(1); expect(run.free).toBe(1_000 + ZOO_SWAP_MS + m.steps.length * ZOO_STEP_MS);
    const next = zooMoves(run.cells, 6)[0]; expect(playZoo(run, 3, 'easy', ...next, run.free - 1)).toBeNull(); expect(playZoo(run, 3, 'easy', ...next, run.free)!.combo).toBe(2);
    const late = zooMoves(run.cells, 6)[0]; expect(playZoo(run, 3, 'easy', ...late, run.free + zooPlan('easy').combo + 1)!.combo).toBe(1);
  });
  it('어디서 내려왔는지가 맞다: 있던 것은 전 자리에서, 새것은 판 위에서', () => {
    for (let s = 1; s < 40; s++) { const run = startZoo(s, 'normal'); const m = playZoo(run, s, 'normal', ...zooMoves(run.cells, 7)[0], 0)!; for (const st of m.steps) st.after.split('').forEach((c, i) => { const r = st.from[i]; if (r >= 0 && !st.made.some((x) => x.at === r * 7 + (i % 7))) expect(st.before[r * 7 + (i % 7)]).toBe(c); expect(r).toBeLessThanOrEqual(Math.floor(i / 7)); }); }
  });
  it('넷이면 폭죽, 다섯이면 무지개가 생긴다', () => {
    const four = board('aacade', 'bdadee', ...CALM.slice(2)); expect(playZoo(four, 3, 'easy', 2, 8, 0)!.steps[0].made).toEqual([{ at: 2, c: 'A' }]);
    const five = board('aacaae', 'bdadee', ...CALM.slice(2)); expect(playZoo(five, 3, 'easy', 2, 8, 0)!.steps[0].made).toEqual([{ at: 2, c: '*' }]);
  });
  it('폭죽은 둘레 여덟 칸을 터뜨리고 밤송이도 깬다. 무지개는 바꾼 동물을 모두 부른다', () => {
    const bang = board('bcdbcd', 'aacdbc', 'd#Acd#', 'bcdbcd', 'cdbcdb', 'dbcdbc'); const b = playZoo(bang, 3, 'easy', 8, 14, 0)!; expect(b.steps[0].bangs).toEqual([8]); expect(b.steps[0].burrs).toEqual([13]); expect(b.steps[0].eat.length).toBeGreaterThanOrEqual(8);
    const rain = board('b*dbcd', 'cadabc', 'dbacd#', 'bcabcd', 'cdbcdb', 'dbcdbc'); const k = [...rain.cells].filter((c) => c === 'b').length; const r = playZoo(rain, 3, 'easy', 1, 0, 0)!; expect(r.steps[0].eat.length).toBe(k + 1); full(rain);
  });
  it('셋만 맞추면 힘이 없고, 이어서 · 크게 · 연속으로 터뜨릴수록 세다', () => {
    const e = (n: number) => Array(n).fill(0); expect(stepPower({ chain: 1, eat: e(3) })).toBe(0); expect(stepPower({ chain: 1, eat: e(4) })).toBe(1); expect(stepPower({ chain: 2, eat: e(3) })).toBe(1); expect(stepPower({ chain: 3, eat: e(6) })).toBe(4); expect(stepPower({ chain: 9, eat: e(20) })).toBe(6);
    expect([1, 2, 3, 5, 6, 30].map(comboPower)).toEqual([0, 0, 1, 1, 2, 2]); expect(POWER_MAX).toBeLessThanOrEqual(SEND_MAX);
  });
});

describe('🐾 밤송이', () => {
  it('막을 틈을 준 뒤에 떨어진다. 한 번에 떨어지는 수와 줄 선 수에는 끝이 있고, 폭죽과 무지개는 비켜 간다', () => {
    const run = board('A*' + CALM[0].slice(2), ...CALM.slice(1)); for (let i = 0; i < 9; i++) catchBurrs(run, { n: 4, at: 1_000, id: i }); expect(burrsWaiting(run)).toBe(BURR_QUEUE);
    const { warn } = zooPlan('easy'); expect(stepZoo(run, 3, 'easy', 1_000 + warn - 1)).toEqual([]); const e = stepZoo(run, 3, 'easy', 1_000 + warn); expect(e[0]).toMatchObject({ type: 'burr' }); expect(burrsIn(run.cells)).toBe(BURR_DROP); expect(run.cells.slice(0, 2)).toBe('A*');
    const twin = board('A*' + CALM[0].slice(2), ...CALM.slice(1)); for (let i = 0; i < 9; i++) catchBurrs(twin, { n: 4, at: 1_000, id: i }); stepZoo(twin, 3, 'easy', 1_000 + warn); expect(twin.cells).toBe(run.cells);
  });
  it('크게 터뜨리면 오는 밤송이부터 막고 남은 것만 보낸다. 응원은 둘을 막는다', () => {
    const run = board('aacaae', 'bdadee', ...CALM.slice(2)); catchBurrs(run, { n: 1, at: 0, id: 0 }); const m = playZoo(run, 3, 'easy', 2, 8, 0)!; expect(m.power).toBeGreaterThanOrEqual(1); expect(m.block).toBe(1); expect(m.send).toBe(m.power - 1); expect(run.q).toEqual([]); expect(run.sent).toBe(m.send);
    const calm = startZoo(3, 'easy'); catchBurrs(calm, { n: -1, at: 0, id: 1 }); catchBurrs(calm, { n: 3, at: 0, id: 2 }); expect(burrsWaiting(calm)).toBe(1); catchBurrs(calm, { n: -1, at: 0, id: 3 }); expect(burrsWaiting(calm)).toBe(0);
  });
  it('옆에서 터뜨리면 깨진다', () => { const run = board('aacdde', '#dadee', ...CALM.slice(2)); expect(playZoo(run, 3, 'easy', 2, 8, 0)!.steps[0].burrs).toEqual([6]); });
  it('가득 차면 하트를 잃고 새 숲에서 이어 한다. 마지막 하트면 떠난다', () => {
    const { cap } = zooPlan('easy'); const cells = '#'.repeat(cap) + CALM.join('').slice(cap); const run = { ...board(cells), hp: 2 }; catchBurrs(run, { n: 1, at: 0, id: 0 }); const e = stepZoo(run, 3, 'easy', 9_000); expect(e.map((x) => x.type)).toEqual(['burr', 'tidy']); expect(run.hp).toBe(1); expect(burrsIn(run.cells)).toBe(0); expect(zooMoves(run.cells, 6).length).toBeGreaterThan(0);
    const last = { ...board(cells), hp: 1 }; catchBurrs(last, { n: 1, at: 0, id: 0 }); expect(stepZoo(last, 3, 'easy', 9_000).at(-1)).toEqual({ type: 'out' }); expect(last.out).toBe(9_000); expect(stepZoo(last, 3, 'easy', 20_000)).toEqual([]); expect(playZoo(last, 3, 'easy', 0, 1, 20_000)).toBeNull();
  });
  it('가시바람은 모두에게 똑같은 때에 오고 점점 잦고 세진다', () => {
    expect(gustAt(0)).toBe(GUST_MS); for (let i = 1; i < 30; i++) expect(gustAt(i + 1) - gustAt(i)).toBeLessThanOrEqual(gustAt(i) - gustAt(i - 1)); expect(gustSize(12)).toBeGreaterThan(gustSize(0));
    const run = startZoo(3, 'normal'); const e = stepZoo(run, 3, 'normal', GUST_MS); expect(e).toEqual([{ type: 'gust' }]); expect(run.q[0]).toMatchObject({ id: GUST_ID, n: gustSize(0) });
  });
  it('막히면 저절로 섞는다. 밤송이가 너무 많아 섞어도 안 되면 걷어 낸다', () => {
    const run = board(...CALM); expect(zooMoves(run.cells, 6)).toEqual([]); expect(zooMix(run, 3, 'easy')).toBe(true); expect(zooMoves(run.cells, 6).length).toBeGreaterThan(0); expect(zooRuns(run.cells, 6)).toEqual([]); expect([...run.cells].sort().join('')).toBe([...CALM.join('')].sort().join(''));
    const wall = board('ab####', '######', '######', '######', '######', '######'); expect(zooMix(wall, 3, 'easy')).toBe(true); expect(burrsIn(wall.cells)).toBe(0); expect(zooMoves(wall.cells, 6).length).toBeGreaterThan(0);
  });
  it('오래 해도 늘 할 것이 있다', () => {
    for (const lv of MINI_LEVELS) for (let s = 1; s <= 6; s++) { const run = startZoo(s, lv); const p = picker(s); const { n } = zooPlan(lv); let t = 0; for (let i = 0; i < 120 && run.out === null; i++) { catchBurrs(run, { n: p.int(0, 4), at: t, id: i }); stepZoo(run, s, lv, t); if (run.out !== null) break; const m = zooMoves(run.cells, n); expect(m.length).toBeGreaterThan(0); expect(zooRuns(run.cells, n)).toEqual([]); t = Math.max(t, run.free); playZoo(run, s, lv, ...p.of(m), t); full(run); t = run.free + 400; } }
  });
  it('밤송이 수만으로 다시 만들어도 할 것이 있고, 저장했다 읽어도 그대로다', () => {
    for (const load of [0, 5, 18, 99, undefined]) { const r = rebuildZoo(startZoo(5, 'normal'), load, 5, 'normal', 50_000); expect(burrsIn(r.cells)).toBeLessThanOrEqual(zooPlan('normal').cap); expect(zooMoves(r.cells, 7).length).toBeGreaterThan(0); expect(gustAt(r.gust)).toBeGreaterThan(50_000); }
    const run = startZoo(5, 'hard'); catchBurrs(run, { n: 2, at: 0, id: 0 }); expect(fixZoo(JSON.parse(JSON.stringify(run)))).toEqual(run); full(fixZoo({ cells: '<script>' }));
  });
});

describe('🐾 막판에도 손쓸 수 있다 (가족 피드백 2026-12-25)', () => {
  it('가시바람은 끝없이 세지지 않고, 한 번 떨어진 뒤에는 틈이 있다', () => {
    let n = 0; while (gustAt(n) < ZOO_MS) { expect(gustSize(n)).toBeLessThanOrEqual(GUST_BIG); n++; } let last = 0; for (let i = 0; i < n; i++) if (gustAt(i) > ZOO_MS - 60_000) last += gustSize(i); expect(last).toBeLessThan(70); // 처음 판은 마지막 1분에 200개가 넘었다
    const run = startZoo(3, 'normal'); for (let i = 0; i < 9; i++) catchBurrs(run, { n: 4, at: 0, id: i }); const t = zooPlan('normal').warn; expect(stepZoo(run, 3, 'normal', t)[0].type).toBe('burr'); expect(stepZoo(run, 3, 'normal', t + BURR_GAP - 1)).toEqual([]); expect(stepZoo(run, 3, 'normal', t + BURR_GAP)[0].type).toBe('burr');
  });
  it.each([['score', 'easy'], ['score', 'normal'], ['score', 'hard'], ['last', 'easy'], ['last', 'normal'], ['last', 'hard']] as const)('%s · %s: 열에 여덟이 덮인 판도 대부분 되살린다', (mode, lv) => {
    const { cap } = zooPlan(lv); let back = 0; for (let s = 0; s < 60; s++) {
      const p = picker(s + 9); const run = rebuildZoo(startZoo(s, lv, mode === 'score'), Math.round(cap * 0.8), s, lv, 70_000); let due = 70_700;
      for (let t = 70_000; t < 95_000; t += 50) { if (stepZoo(run, s, lv, t).some((e) => e.type === 'tidy' || e.type === 'out')) break; if (burrsIn(run.cells) <= cap * 0.4) { back++; break; } if (t >= due && t >= run.free) { const m = zooPick(run, lv, 'hard', p); if (m) playZoo(run, s, lv, ...m, t); due = Math.max(t, run.free) + p.int(800, 1_600); } }
    } expect(back / 60).toBeGreaterThan(lv === 'hard' ? 0.55 : 0.85);
  }, 30_000);
});

describe('🐾 점수 내기', () => {
  const S = { life: 'time' } as const;
  it('기본은 점수 내기이고 90초다. 옛 방의 모르는 값도 점수 내기로', () => { const st = start(people, 'normal', 5, {}); expect(st.s).toMatchObject({ life: 'time', hinder: 'on' }); expect(st.endAt - st.goAt).toBe(ZOO_SCORE_MS); expect(st.bt.score).toEqual({ a: 0, b: 0, c: 0 }); expect(start().bt.score).toEqual({}); });
  it('크게 · 이어서 · 연속으로 터뜨릴수록 점수가 크다', () => {
    const e = (n: number) => Array(n).fill(0); expect(stepScore({ chain: 1, eat: e(3), burrs: [] })).toBe(30); expect(stepScore({ chain: 1, eat: e(4), burrs: [] })).toBe(45); expect(stepScore({ chain: 2, eat: e(3), burrs: e(2) })).toBe(80); expect(stepScore({ chain: 9, eat: e(3), burrs: [] })).toBe(150); expect([1, 2, 7, 50].map(comboScore)).toEqual([0, 5, 30, 30]);
    const run = { ...board('aacdde', 'bdadee', ...CALM.slice(2)), sc: true }; const m = playZoo(run, 3, 'easy', 2, 8, 0)!; expect(m.gain).toBe(m.steps.reduce((s, x) => s + stepScore(x), 0)); expect(run.score).toBe(m.gain);
  });
  it('가시바람이 없고, 가득 차면 하트 대신 조금 쉬었다가 새 숲에서 이어 한다', () => {
    const calm = startZoo(3, 'normal', true); expect(stepZoo(calm, 3, 'normal', 89_000)).toEqual([]);
    const { cap } = zooPlan('easy'); const run = { ...board('#'.repeat(cap) + CALM.join('').slice(cap)), sc: true, score: 500 }; catchBurrs(run, { n: 1, at: 0, id: 0 }); expect(stepZoo(run, 3, 'easy', 9_000).map((x) => x.type)).toEqual(['burr', 'tidy']); expect(run).toMatchObject({ out: null, score: 500, hp: zooPlan('easy').hearts, free: 9_000 + SWEEP_MS }); expect(burrsIn(run.cells)).toBe(0);
  });
  it('점수가 높은 사람이 이긴다. 끝난 뒤에 닿은 마지막 점수도 받고, 점수는 줄지 않는다', () => {
    let st = start(people, 'normal', 5, S); const t0 = st.goAt; st = act(st, 'a', { type: 'send', n: 2, load: 1, score: 400 }, t0 + 9_000); st = act(st, 'a', { type: 'beat', load: 1, score: 100 }, t0 + 9_500); expect(st.bt.score.a).toBe(400); st = act(st, 'b', { type: 'beat', load: 9, score: 300 }, t0 + 10_000);
    for (const score of [NaN, undefined, -5]) expect(act(st, 'a', { type: 'beat', load: 1, score }, t0 + 11_000).bt.score.a).toBe(400); expect(act(st, 'c', { type: 'beat', load: 0, score: 1e9 }, t0 + 11_000).bt.score.c).toBeLessThan(3e5);
    expect(act(st, 'a', { type: 'out', v: 9_000 }, t0 + 12_000)).toEqual(st); expect(act(st, 'a', { type: 'hurt', v: 1 }, t0 + 12_000)).toEqual(st);
    st = wash(minigames.tick(st, { now: st.endAt, seats: people })!); expect(st.bt.step).toBe('show'); st = act(st, 'b', { type: 'send', n: 3, load: 0, score: 900 }, st.endAt + 700); st = wash(minigames.tick(st, { now: st.endAt + SCORE_LAST_MS, seats: people })!); expect(st.phase).toBe('result'); expect(st.rank).toEqual({ b: 1, a: 2, c: 3 });
  });
  it('자리를 비우면 대리가 그 점수부터 이어서 모으고, 돌아와도 점수가 남는다', () => {
    let st = start(people, 'normal', 5, S); let now = st.goAt + 8_000; st = act(st, 'b', { type: 'beat', load: 4, score: 700 }, now); const away = [seat('a'), seat('b', { awayMs: AWAY_PROXY_MS }), seat('c')]; for (let i = 0; i < 24; i++) { const r = minigames.tick(st, { now: (now += 500), seats: away }); if (r) st = wash(r); }
    const got = st.bt.score.b; expect(got).toBeGreaterThan(700); st = wash(minigames.tick(st, { now: (now += 1_000), seats: people })!); expect(st.zoos.b).toBeUndefined(); expect(st.bt.score.b).toBe(got);
  });
});

describe('🐾 심판', () => {
  it('배틀 갈래에 있고, 폰 하나 모드에는 없다. 모두 밤송이 없이 시작한다', () => { expect(KINDS).toContain('zoo'); expect(groupOf('zoo')).toBe('battle'); expect(SOLO_KINDS).not.toContain('zoo'); const st = start(); expect(st.bt.load).toEqual({ a: 0, b: 0, c: 0 }); expect(st.endAt - st.goAt).toBe(ZOO_MS); });
  it('보낸 밤송이는 살아 있는 남에게만 가고, 말이 안 되는 숫자는 안 받는다', () => {
    let st = start(); const t0 = st.goAt; const to = new Set<string>(); for (let i = 0; i < 40; i++) { st = act(st, 'a', { type: 'send', n: 2, load: 3 }, t0 + 1_000 + i * 200); to.add(boxesOf(P, st.bt.box).at(-1)!.to); } expect([...to].sort()).toEqual(['b', 'c']); expect(st.bt.load.a).toBe(3);
    st = act(st, 'a', { type: 'send', n: 999, load: 3 }, t0 + 9_000); expect(boxesOf(P, st.bt.box).at(-1)!.n).toBe(SEND_MAX); for (const load of [-1, 999, 1.5, NaN, undefined]) expect(act(st, 'a', { type: 'send', n: 3, load }, t0 + 9_100)).toEqual(st);
    st = act(st, 'b', { type: 'out', v: 9_300 }, t0 + 9_400); for (let i = 0; i < 20; i++) { st = act(st, 'a', { type: 'send', n: 1, load: 0 }, t0 + 9_500 + i); expect(boxesOf(P, st.bt.box).at(-1)!.to).toBe('c'); }
  });
  it('숲을 떠난 사람은 쉬었다가 밤송이 둘이나 응원을 골라 보낸다', () => {
    let st = start(); const t0 = st.goAt; expect(minigames.apply(st, 'a', { type: 'throw', to: 'b' }, { now: t0 + 500, seats: people })).toHaveProperty('error'); st = act(st, 'c', { type: 'out', v: 5_000 }, t0 + 5_100); st = act(st, 'c', { type: 'throw', to: 'b' }, t0 + 6_000); expect(boxesOf(P, st.bt.box).at(-1)).toMatchObject({ by: 'c', to: 'b', n: 2 });
    expect(minigames.apply(st, 'c', { type: 'throw', to: 'a' }, { now: t0 + 7_000, seats: people })).toHaveProperty('error'); st = act(st, 'c', { type: 'throw', to: 'a', help: true }, t0 + 6_000 + closedRest(st.bt, P)); expect(boxesOf(P, st.bt.box).at(-1)).toMatchObject({ to: 'a', n: -1 });
  });
  it('거의 같이 떠나면 일찍 떠난 쪽이 지고, 시간이 다 되면 하트 · 밤송이 순서로 가린다', () => {
    const S = [seat('a'), seat('b')]; let st = start(S); let t0 = st.goAt; st = act(st, 'a', { type: 'out', v: 40_000 }, t0 + 40_100, S); st = wash(minigames.tick(st, { now: t0 + 40_500, seats: S })!); st = act(st, 'b', { type: 'out', v: 39_800 }, t0 + 41_000, S); st = wash(minigames.tick(st, { now: t0 + 40_500 + DUEL_LAST_MS, seats: S })!); expect(st.rank).toEqual({ a: 1, b: 2 });
    st = start(); t0 = st.goAt; st = act(st, 'a', { type: 'hurt', v: 1 }, t0 + 9_000); st = act(st, 'b', { type: 'beat', load: 9 }, t0 + 9_000); st = act(st, 'c', { type: 'beat', load: 2 }, t0 + 9_000); st = wash(minigames.tick(st, { now: t0 + ZOO_MS, seats: people })!); st = wash(minigames.tick(st, { now: t0 + ZOO_MS + DUEL_LAST_MS, seats: people })!); expect(st.rank).toEqual({ c: 1, b: 2, a: 3 });
  });
  it('공개 화면에는 밤송이 수와 하트만 있다. NPC 도 자기 판만 본다', () => {
    const seats = [seat('a'), npc('n', 'hard')]; let st = start(seats); let now = st.goAt; for (let i = 0; i < 30; i++) { now += 500; const r = minigames.tick(st, { now, seats }); if (r) st = wash(r); } expect(st.zoos.n.pops).toBeGreaterThan(9);
    const v = minigames.publicView(st) as Record<string, unknown>; expect(v.zoos).toBeUndefined(); expect(v.npcDue).toBeUndefined(); expect(JSON.stringify(v)).not.toContain(st.zoos.n.cells); expect(st.bt.load.n).toBe(burrsIn(st.zoos.n.cells)); expect(JSON.stringify(minigames.privateView(st, 'a'))).not.toContain('cells');
    const other = wash({ ...st, bt: { ...st.bt, load: { ...st.bt.load, a: 12 }, hp: { ...st.bt.hp, a: 1 } } }); now += 1_000; expect(minigames.tick(other, { now, seats })!.zoos).toEqual(minigames.tick(st, { now, seats })!.zoos);
    // 앞으로 나올 동물을 바꿔도 고르는 것이 같다
    const run = startZoo(8, 'normal'); for (let s = 0; s < 20; s++) expect(zooPick({ ...run, used: run.used.map((x) => x + 50) }, 'normal', 'hard', picker(s))).toEqual(zooPick(run, 'normal', 'hard', picker(s)));
  });
  it('자리를 비우면 보이던 밤송이 수 그대로 대리가 하고, 돌아오면 다시 내 폰이 맡는다', () => {
    let st = start(); let now = st.goAt + 8_000; st = act(st, 'b', { type: 'beat', load: 9 }, now); const away = [seat('a'), seat('b', { awayMs: AWAY_PROXY_MS }), seat('c')]; st = wash(minigames.tick(st, { now: (now += 500), seats: away })!); expect(st.proxy.b).toBe(true); expect(burrsIn(st.zoos.b.cells)).toBe(9);
    for (let i = 0; i < 16; i++) { const r = minigames.tick(st, { now: (now += 500), seats: away }); if (r) st = wash(r); } expect(st.bt.load.b).toBeLessThan(9); expect(act(st, 'b', { type: 'out', v: 1 }, now, away)).toEqual(st); expect(act(st, 'b', { type: 'send', n: 5, load: 1 }, now, away)).toEqual(st);
    st = wash(minigames.tick(st, { now: (now += 1_000), seats: people })!); expect(st.zoos.b).toBeUndefined(); st = act(st, 'b', { type: 'beat', load: 1 }, now); expect(st.bt.load.b).toBe(1);
  });
  it('방을 나간 사람의 자리도 대리가 맡아서 판이 끝난다', () => { let st = start(); const gone = [seat('a')]; let now = st.goAt; for (; st.phase === 'go' && now < st.goAt + ZOO_MS + 9_000;) { now += 500; const r = minigames.tick(st, { now, seats: gone }); if (r) st = wash(r); } expect(st.phase).toBe('result'); expect(Object.keys(st.rank).length).toBe(3); });
});

describe('🐾 NPC 끼리', () => {
  const play = (lvs: NpcLevel[], level: MiniState['s']['level'], seed: number, o?: Partial<MiniState['s']>) => { const seats = lvs.map((n, i) => npc(`s${i}`, n)); let st = start(seats, level, seed, o); let now = st.goAt; let size = 0; for (; st.phase === 'go';) { now += 500; const r = minigames.tick(st, { now, seats }); if (r) { st = wash(r); size = Math.max(size, JSON.stringify(minigames.publicView(st)).length); } if (now > st.goAt + ZOO_MS + 9_000) throw new Error('안 끝남'); } return { st, size, sec: (now - st.goAt) / 1000, rank: seats.map((s) => st.rank[s.id]) }; };
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  it.each(MINI_LEVELS)('%s: 둘부터 여덟까지 시간 안에 끝나고, 쉬움 < 보통 < 어려움 순서로 잘한다', (level) => {
    const by: Record<string, number[]> = { easy: [], normal: [], hard: [] }; for (let s = 0; s < 20; s++) { const { rank, sec } = play(['easy', 'normal', 'hard'], level, s * 31 + 1); (['easy', 'normal', 'hard'] as const).forEach((n, i) => by[n].push(rank[i])); expect(sec).toBeGreaterThan(40); }
    expect(mean(by.easy)).toBeGreaterThan(mean(by.normal)); expect(mean(by.normal)).toBeGreaterThan(mean(by.hard)); for (const n of [2, 5, 8]) { const g = play(Array.from({ length: n }, (_, i) => (['normal', 'hard', 'easy'] as const)[i % 3]), level, n); expect(g.rank).toContain(1); expect(g.size).toBeLessThan(3_500); }
  }, 60_000);
  it.each(MINI_LEVELS)('%s 점수 내기: 아무도 안 떨어지고 제시간에 끝나고, 잘하는 순서로 점수가 높다. 방해를 꺼도 같다', (level) => {
    for (const hinder of ['on', 'off'] as const) { const by: Record<string, number[]> = { easy: [], normal: [], hard: [] }; for (let s = 0; s < 10; s++) { const g = play(['easy', 'normal', 'hard'], level, s * 31 + 1, { life: 'time', hinder }); expect(g.st.bt.out).toEqual({}); expect(g.sec).toBeLessThan((ZOO_SCORE_MS + SCORE_LAST_MS) / 1000 + 1.1); (['easy', 'normal', 'hard'] as const).forEach((n, i) => by[n].push(g.st.bt.score[`s${i}`])); }
      expect(mean(by.hard)).toBeGreaterThan(mean(by.normal)); expect(mean(by.normal)).toBeGreaterThan(mean(by.easy)); expect(mean(by.easy)).toBeGreaterThan(300); }
    expect(play(Array(8).fill('hard'), level, 3, { life: 'time' }).size).toBeLessThan(3_700);
  }, 60_000);
  it('같은 실력이면 앉은 자리는 상관없다', () => { const w = [0, 0, 0, 0]; for (let s = 0; s < 60; s++) play(['normal', 'normal', 'normal', 'normal'], 'normal', s * 17 + 3).rank.forEach((r, i) => { if (r === 1) w[i]++; }); for (const x of w) expect(x).toBeGreaterThan(5); }, 60_000);
});

// ❤️ 목숨제와 한 판 시간: 어느 게임에 되나 · 글 · 긴 판의 내용 · 언제 끝나나 · 옛 방.
import { describe, expect, it } from 'vitest';
import { LIFE_CAP_MS, LIFE_KINDS, LIFE_LOSS, PLAIN, RUN_TIMES, TIME_KINDS, clockText, fixSpan, heartsOf, manyFor, retime, spanOf, spanTag, tailOf } from '../../src/engine/mini/span';
import { KINDS, MINI_LEVELS, SOLO_KINDS, howOf, type MiniKind } from '../../src/engine/miniMath';
import { COURSE, askMs, cakesOf, clampResult, colorsOf, courseDetail, courseMs, fireworkOf, flagsOf, isCourse, lakeOf, npcCourse, oddOf, patchOf, pairsOf, quizzesOf, rhythmOf, sachunOf, slingOf, sudokuOf, type CourseKind } from '../../src/engine/miniCourse';
import { skyCourse } from '../../src/engine/mini/sky';
import { meteorCourse, startMeteor, stepMeteor } from '../../src/engine/mini/meteor';
import { GRACE_MS, INTRO_MS, minigames, type MiniAction, type MiniState } from '../../src/engine/minigames';
import { ruleRows } from '../../src/ui/lobbyRules';
import { localRuleRows } from '../../src/ui/lobbyRules';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, npcLevel?: NpcLevel, more: Partial<SeatInfo> = {}): SeatInfo => ({ id, name: id, isNpc: !!npcLevel, role: 'player', awayMs: 0, brb: false, ...(npcLevel ? { npcLevel } : {}), ...more } as unknown as SeatInfo);
const wash = (s: unknown) => minigames.normalize(JSON.parse(JSON.stringify(s))) as MiniState;
const start = (seats: SeatInfo[], pick: string, o: Partial<MiniState['s']> = { life: 'life' }, seed = 5) => wash(minigames.tick(minigames.init({ twist: 'off', pick: pick as MiniKind, rounds: 1, ...o }, { now: 0, seats }, seed), { now: INTRO_MS, seats })!);
const act = (st: MiniState, who: string, a: MiniAction, now: number, seats: SeatInfo[]) => { const r = minigames.apply(st, who, a, { now, seats }); if (isError(r)) throw new Error(r.error); return wash(r); };
const roll = (st: MiniState, seats: SeatInfo[], from: number, to: number) => { let s = st; for (let now = from; now <= to && s.phase === 'go'; now += 500) { const n = minigames.tick(s, { now, seats }); if (n) s = wash(n); } return s; };
const ALL = { life: 'life' } as const;

describe('어느 게임에 되나', () => {
  it('목숨제가 되는 게임은 모두 시간도 고를 수 있고, 하트를 잃는 까닭이 적혀 있다', () => { for (const k of LIFE_KINDS) { expect(TIME_KINDS).toContain(k); expect(LIFE_LOSS[k], k).toBeTruthy(); } expect(LIFE_KINDS).toHaveLength(13); expect(TIME_KINDS).toHaveLength(21); });
  it('안 고르면 원래대로, 안 되는 게임은 무엇을 골라도 원래대로', () => {
    for (const k of KINDS) { expect(spanOf(k, {})).toEqual(PLAIN); if (!TIME_KINDS.includes(k)) expect(spanOf(k, { life: 'life', time: 5 })).toEqual(PLAIN); }
    expect(spanOf('bricks', { time: 5 })).toEqual({ ms: 300_000, life: false }); expect(spanOf('bricks', { life: 'life' })).toEqual({ ms: LIFE_CAP_MS, life: true }); expect(spanOf('bricks', { life: 'life', time: 1 })).toEqual({ ms: 60_000, life: true }); expect(spanOf('sudoku', { life: 'life', time: 3 })).toEqual({ ms: 180_000, life: false }); expect(fixSpan(undefined)).toEqual(PLAIN);
  });
  it('스위치 둘은 그 게임이나 섞기를 골랐을 때만 보인다. 폰 하나 모드에도 있다', () => {
    const sees = (pick: string, key: string) => ruleRows('minigames', { pick }).some((r) => r.def.key === key);
    for (const k of KINDS) { expect(sees(k, 'life'), k).toBe(LIFE_KINDS.includes(k)); expect(sees(k, 'time'), k).toBe(TIME_KINDS.includes(k)); } expect(sees('series', 'life') && sees('series', 'time')).toBe(true);
    expect(localRuleRows('minigames', { pick: 'bricks' }).map((r) => r.def.key)).toEqual(expect.arrayContaining(['life', 'time']));
  });
});

describe('글', () => {
  it('하는 법에 옛 시간이 남지 않고, 목숨제에는 「점수를 뺀다」는 말이 없다', () => {
    for (const k of TIME_KINDS) for (const lv of MINI_LEVELS) for (const time of RUN_TIMES) for (const life of ['time', 'life'] as const) {
      const s = howOf(k, lv, { life, time }); const sp = spanOf(k, { life, time }); expect(s, `${k} ${s}`).not.toMatch(/undefined|\u0001| {2}/);
      if (!sp.ms && !sp.life) { expect(s).toBe(howOf(k, lv)); continue; } if (k === 'zoo' && sp.life) { expect(s).toMatch('하트'); continue; } const bare = s.replace(/마지막 1[05]초/g, '').replace(/(3초|2초|1초|반 초|[45678]초)/g, ''); if (!(k === 'zoo' && sp.life)) expect(bare, `${k} ${lv} ${life} ${time}: ${s}`).not.toMatch(sp.ms === 60_000 ? /90초|100초|80초|(?<!\d)50초/ : /60초|90초|100초|80초|50초/);
      if (sp.life && k !== 'zoo') { expect(s, s).not.toMatch(/−1/); } }
    expect(retime('60초 동안 깨요. 마지막 15초는 두 배!', { ms: 300_000, life: false })).toBe('5분 동안 깨요. 1분마다 한 번, 그리고 마지막 15초는 두 배!');
  });
  it('이름표: 기본이면 없고, 목숨제는 하트 수와 까닭, 없는 게임은 시간제라고 알린다', () => {
    for (const k of KINDS) expect(spanTag(k, 'normal', {})).toBeNull(); expect(spanTag('bricks', 'easy', ALL)).toMatchObject({ title: '목숨제 · 하트 4개' }); expect(spanTag('sudoku', 'normal', ALL)!.text).toMatch('시간제'); expect(spanTag('sudoku', 'normal', { time: 5 })).toMatchObject({ title: '이번 판은 5분' }); expect(clockText(185_000)).toBe('3:05');
  });
});

describe('긴 판의 내용', () => {
  const five = (k: MiniKind) => spanOf(k, { time: 5 }); const last = (l: { t: number }[]) => Math.max(...l.map((x) => x.t));
  it('기본 판은 글자 하나 안 바뀐다 (판을 만드는 순서가 그대로다)', () => { for (const lv of MINI_LEVELS) for (const s of [3, 44]) { for (const f of [colorsOf, oddOf, quizzesOf, cakesOf, flagsOf, sudokuOf, patchOf, pairsOf, sachunOf, slingOf, lakeOf, fireworkOf, rhythmOf] as ((s: number, lv: 'easy', sp?: typeof PLAIN) => unknown)[]) expect(f(s, lv as 'easy', PLAIN)).toEqual(f(s, lv as 'easy')); } });
  it('5분 내내 새 것이 나온다: 끝까지 차 있고, 되풀이하지 않는다', () => {
    for (const lv of MINI_LEVELS) for (const s of [3, 44, 1207]) {
      const sky = skyCourse(s, lv, five('sky')); expect(last(sky.foes)).toBeGreaterThan(285_000); expect(new Set(sky.foes.filter((f) => f.k === 'boss').map((f) => f.b)).size).toBe(3); const met = meteorCourse(s, lv, five('meteor')); expect(last(met.rocks)).toBeGreaterThan(290_000);
      const min = (l: { t: number; x: number }[], m: number) => l.filter((x) => Math.floor(x.t / 60_000) === m).map((x) => x.x).join(); for (const l of [sky.foes, met.rocks]) expect(new Set([0, 1, 2, 3, 4].map((m) => min(l, m))).size).toBe(5);
      const rh = rhythmOf(s, lv, five('rhythm')); expect(rh.ms).toBeGreaterThan(270_000); expect(rh.ms).toBeLessThanOrEqual(306_000);
      const names = slingOf(s, lv, five('sling')).map((t) => t.name); expect(names.length).toBeGreaterThan(40); expect(names.every((x, i) => x !== names[i - 1])).toBe(true);
      const sud = sudokuOf(s, lv, five('sudoku')); expect(new Set(sud.map((x) => x.given.join(''))).size).toBe(sud.length); const pt = patchOf(s, lv, five('patch')); expect(new Set(pt.map((x) => JSON.stringify(x))).size).toBe(pt.length);
      const fl = flagsOf(s, lv, five('flags')); expect(fl[fl.length - 1].to).toBeGreaterThan(280_000);
    }
  });
  it('먼저 끝낸 사람을 가리는 꼬리 숫자는 5분에도 999 를 안 넘는다', () => { for (const ms of [60_000, 90_000, 180_000, 300_000]) { expect(tailOf(0, ms)).toBeLessThanOrEqual(999); expect(tailOf(ms, ms)).toBe(0); expect(tailOf(10_000, ms)).toBeGreaterThan(tailOf(12_000, ms)); } expect(manyFor(10, 60_000, { ms: 300_000, life: false })).toBe(50); });
  it('운석: 긴 시간제에서는 하트를 다 잃어도 3초 쉬고 다시 난다. 목숨제는 거기서 끝', () => {
    const run = (sp: { ms: number; life: boolean }) => { const c = meteorCourse(9, 'hard', sp); const r = startMeteor(c); for (let t = 200; t <= sp.ms; t += 200) stepMeteor(r, c, { x: 50, y: 100 }, t); return r; }; const a = run({ ms: 180_000, life: false }); expect(a.falls).toBeGreaterThan(0); expect(a.t).toBeGreaterThan(179_000); expect(run({ ms: 180_000, life: true }).over).toBeLessThan(120_000);
  });
});

describe('목숨제: 언제 끝나나', () => {
  const P3 = [seat('a'), seat('b'), seat('c')];
  it('하트를 다 쓴 사람은 먼저 내고, 한 사람만 남으면 60초 뒤에 끝난다', () => {
    let st = start(P3, 'bricks'); const g = st.goAt; expect(st.endAt - g).toBe(LIFE_CAP_MS); expect(st.hp).toEqual({ a: 3, b: 3, c: 3 });
    st = act(st, 'a', { type: 'hurt', v: 2 }, g + 9_000, P3); st = act(st, 'a', { type: 'hurt', v: 3 }, g + 9_500, P3); expect(st.hp.a).toBe(2);
    st = act(st, 'a', { type: 'result', v: 500 }, g + 20_000, P3); expect(st).toMatchObject({ hp: { a: 0 }, lasted: { a: 20_000 } }); st = roll(st, P3, g + 20_500, g + 22_000); expect(st.endAt - g).toBe(LIFE_CAP_MS);
    st = act(st, 'b', { type: 'result', v: 700 }, g + 30_000, P3); st = roll(st, P3, g + 30_500, g + 31_000); expect(st.endAt).toBe(g + 30_500 + 60_000); expect(st.phase).toBe('go');
    st = act(st, 'c', { type: 'result', v: 600 }, g + 50_000, P3); st = roll(st, P3, g + 50_500, g + 52_000); expect(st.phase).toBe('result'); expect(st.rank).toMatchObject({ b: 1, c: 2, a: 3 });
  });
  it('사람이 모두 끝나면 NPC 를 안 기다린다. 자리를 비운 사람도 안 기다린다', () => {
    const seats = [seat('a'), seat('n', 'hard'), seat('m', 'easy')]; let st = start(seats, 'mathrace'); const g = st.goAt; st = act(st, 'a', { type: 'result', v: 3 }, g + 10_000, seats); st = roll(st, seats, g + 10_500, g + 12_000); expect(st.phase).toBe('result'); expect(Object.keys(st.rank).sort()).toEqual(['a', 'm', 'n']);
    const gone = [seat('a'), seat('b', undefined, { brb: true })]; st = start([seat('a'), seat('b')], 'stack'); st = roll(st, gone, st.goAt, st.goAt + 5_000); st = act(st, 'a', { type: 'result', v: 9 }, st.goAt + 8_000, gone); st = roll(st, gone, st.goAt + 8_500, st.goAt + 10_000); expect(st.phase).toBe('result'); expect(st.rank.a).toBe(1);
  });
  it('끊긴 폰도 시간이 다 되면 0 점으로 끝난다: 판이 안 멈춘다', () => { let st = start(P3, 'fishing', { life: 'life', time: 1 }); st = act(st, 'a', { type: 'result', v: 0 }, st.goAt + 9_000, P3); st = roll(st, P3, st.goAt + 9_500, st.goAt + 60_000 + GRACE_MS + 9_000); expect(st.phase).toBe('result'); });
  it('핀볼 · 방울: 하트가 다하면 점수는 남고 더는 안 오른다. 모두 끝나면 판이 끝난다', () => {
    for (const k of ['pinball', 'bubble']) { const seats = [seat('a'), seat('b'), seat('n', 'normal')]; let st = start(seats, k); const g = st.goAt; st = act(st, 'a', { type: 'beat', load: 0, score: 4_000 }, g + 9_000, seats); st = act(st, 'a', { type: 'hurt', v: 1 }, g + 9_100, seats); expect(st.bt.hp.a).toBe(1);
      st = act(st, 'a', { type: 'out', v: 20_000 }, g + 20_100, seats); st = act(st, 'a', { type: 'beat', load: 0, score: 9_000 }, g + 21_000, seats); expect(st.bt).toMatchObject({ out: { a: 20_000 }, score: { a: 4_000 } }); st = act(st, 'b', { type: 'beat', load: 0, score: 5_000 }, g + 24_000, seats); st = act(st, 'b', { type: 'out', v: 25_000 }, g + 25_000, seats); st = roll(st, seats, g + 25_500, g + 32_000); expect(st.phase).toBe('result'); expect(st.rank.b).toBeLessThan(st.rank.a); }
  });
  it('시간제에서는 하트를 안 센다', () => { const st = start(P3, 'bricks', {}); expect(st.hp).toEqual({}); expect(st.span).toEqual(PLAIN); expect(isError(minigames.apply(st, 'a', { type: 'hurt', v: 1 }, { now: st.goAt + 5_000, seats: P3 }))).toBe(true); });
});

describe('NPC', () => {
  it('목숨제와 긴 판에서도 정해진 안에서, 센 NPC 가 더 오래 더 많이', () => {
    for (const k of TIME_KINDS.filter(isCourse) as CourseKind[]) for (const lv of MINI_LEVELS) for (const s of LIFE_KINDS.includes(k) ? [{ time: 5 }, ALL] : [{ time: 5 }]) {
      const sp = spanOf(k, s as object); const mean = (n: NpcLevel) => { let v = 0; for (let i = 1; i <= 12; i++) { const r = npcCourse(k, n, i * 97, i * 31, lv, '', sp); expect(r.at).toBeLessThanOrEqual(courseMs(k, i * 31, lv, '', sp) + 700); expect(clampResult(k, r.v, i * 31, lv, sp.ms, '', sp)).toBe(r.v); expect(courseDetail(k, r.v, i * 31, lv, sp)).not.toMatch(/NaN|undefined/); v += COURSE[k].value ? COURSE[k].value!(r.v) : r.v; } return v; };
      expect(mean('hard'), `${k} ${lv} ${JSON.stringify(s)}`).toBeGreaterThan(mean('easy'));
    }
  });
  it('문제마다의 시간은 풀수록 짧아지지만 끝이 있다', () => { for (const k of ['mathrace', 'colors', 'oddcolor'] as const) for (const lv of MINI_LEVELS) { expect(askMs(k, lv, 0)).toBeGreaterThan(askMs(k, lv, 30)); expect(askMs(k, lv, 999)).toBeGreaterThan(1_300); } expect(MINI_LEVELS.map(heartsOf)).toEqual([4, 3, 3]); });
  it('옛 방: 동물 톡톡 「끝까지 버티기」는 목숨제로, 모르는 값은 기본으로', () => { const old = (s: object) => (wash({ ...start(P2, 'bricks', {}), s }) as MiniState).s; expect(old({ pick: 'zoo', zoo: 'last' })).toMatchObject({ life: 'life' }); expect(old({ pick: 'bricks', life: 'x', time: 77 })).toMatchObject({ life: 'time', time: 0 }); expect(SOLO_KINDS.length).toBeGreaterThan(0); });
});
const P2 = [seat('a'), seat('b')];

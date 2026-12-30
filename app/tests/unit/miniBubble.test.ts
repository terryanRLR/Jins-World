import { describe, expect, it } from 'vitest';
import { INTRO_MS, minigames, type MiniAction, type MiniState } from '../../src/engine/minigames';
import { boxesOf } from '../../src/engine/mini/battle';
import {
  AIM_MAX, BU_MS, BU_NPC_MS, BU_SCORE_MAX, BU_W, COLS, D, DIVE_MS, FULL_ROWS, JAM_LAST_MS, JAM_MS, MOUTH, RAINBOW, STONE, SUN_MS, around, at, botAim, buNpcGain, buNpcTotal, buPlan, canShoot, catchJam, cellX, cellY, cellsIn, floating, groupAt, isShort, multOf, shoot, startBubble, stepBubble, swap, trace, type BuEvent, type BuRun,
} from '../../src/engine/mini/bubble';
import { picker } from '../../src/engine/mini/pick';
import { MINI_LEVELS, SOLO_KINDS, groupOf, howOf, type MiniLevel } from '../../src/engine/miniMath';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

type Boom = Extract<BuEvent, { cells: unknown }>;
/** 로봇이 한 판 한다 */
function play(seed: number, lv: MiniLevel, slip: number, think: number, each?: (r: BuRun, list: BuEvent[]) => void, calm = false): BuRun {
  const r = startBubble(seed, lv); let z = seed * 991; const rand = () => { z = (Math.imul(z, 1103515245) + 12345) >>> 0; return (z >>> 8) / 16777216; }; let next = think;
  for (let t = 50; t <= BU_MS; t += 50) { if (t >= next && canShoot(r)) { shoot(r, lv, botAim(r, slip, rand)); next = t + think * (0.7 + rand() * 0.6); } const list = stepBubble(r, lv, t, calm); each?.(r, list); } return r;
}
/** 판을 그대로 놓는다: 줄마다 글자 하나 (. 빈칸) */
function board(rows: string[], now = 1, next = 2): BuRun { const r = startBubble(1, 'normal'); r.short = 0; r.rows = rows.map((s) => [...s].map((c) => (c === '.' ? 0 : Number(c)))); r.now = now; r.next = next; r.dropAt = 1e9; return r; }
const go = (r: BuRun, aim: number) => { expect(shoot(r, 'normal', aim)).toBe(true); return stepBubble(r, 'normal', r.t + 1_500); };
const seat = (id: string, npcLevel?: NpcLevel): SeatInfo => ({ id, name: id, isNpc: !!npcLevel, role: 'player', awayMs: 0, brb: false, ...(npcLevel ? { npcLevel } : {}) } as unknown as SeatInfo);
const wash = (s: unknown) => minigames.normalize(JSON.parse(JSON.stringify(s))) as MiniState;
const start = (seats: SeatInfo[], seed = 5, o: Partial<MiniState['s']> = {}) => wash(minigames.tick(minigames.init({ twist: 'off', pick: 'bubble', rounds: 1, ...o }, { now: 0, seats }, seed), { now: INTRO_MS, seats })!);
const act = (st: MiniState, who: string, a: MiniAction, now: number, seats: SeatInfo[]) => { const r = minigames.apply(st, who, a, { now, seats }); return isError(r) ? r.error : wash(r); };

describe('방울방울 개구리 · 판', () => {
  it('여덟 칸과 일곱 칸이 번갈아 있고, 이웃은 서로 이웃이다', () => {
    const r = startBubble(3, 'normal'); expect(r.rows).toHaveLength(buPlan('normal').rows); r.rows.forEach((row, i) => { expect(row).toHaveLength(cellsIn(r, i)); expect(row.length).toBe(isShort(r, i) ? COLS - 1 : COLS); });
    for (let a = 0; a < 5; a++) for (let b = 0; b < cellsIn(r, a); b++) { expect(cellX(r, a, b)).toBeGreaterThanOrEqual(D / 2); expect(cellX(r, a, b)).toBeLessThanOrEqual(BU_W - D / 2); for (const [u, v] of around(r, a, b)) { expect(Math.hypot(cellX(r, a, b) - cellX(r, u, v), cellY(a) - cellY(u))).toBeCloseTo(D, 1); expect(around(r, u, v)).toContainEqual([a, b]); } }
  });
  it('어느 각도로 쏘아도 빈칸에 붙고, 천장이나 다른 방울에 닿아 있다', () => {
    for (const lv of MINI_LEVELS) for (const seed of [1, 7, 30]) { const r = startBubble(seed, lv); for (let a = -AIM_MAX; a <= AIM_MAX; a += 0.03) { const f = trace(r, a); expect(at(r, f.row, f.col)).toBe(0); expect(f.col).toBeLessThan(cellsIn(r, f.row)); expect(f.row === 0 || around(r, f.row, f.col).some(([u, v]) => at(r, u, v))).toBe(true); for (const [x] of f.path) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(BU_W); } } }
  });
  it('셋이면 터지고, 매달릴 곳이 없으면 떨어진다. 둘이면 붙어 있기만 한다', () => {
    const r = board(['...11...', '...2...', '...3....']); const list = go(r, Math.atan2(-10, MOUTH[1] - 20)); expect(list.map((e) => e.type)).toContain('stick'); expect(r.combo).toBe(0);
    const q = board(['...112..', '...44..', '....5...']); q.fly = { path: [[40, 100], [25, 5]], len: 1, at: q.t, c: 1, row: 0, col: 2 }; const n = stepBubble(q, 'normal', q.t + 100); expect(n.map((e) => e.type)).toEqual(['pop', 'fall'].slice(0, floating(q).length ? 2 : 1)); expect(at(q, 0, 5)).toBe(2);
    const e = board(['...11...']); const l = go(e, 0); expect(l.some((x) => x.type === 'pop')).toBe(true); expect(l.some((x) => x.type === 'clear')).toBe(true); expect(e.rows).toHaveLength(buPlan('normal').rows); expect(e.score).toBeGreaterThan(3_000);
  });
  it('떨어지는 방울은 터진 방울보다 점수가 크고, 돌방울은 옆에서 터지면 깨진다', () => {
    const r = board(['11.22222', '449....', '.55.....', '..55...'], 1); r.rows[0] = [1, 1, 0, 2, 2, 2, 2, 2]; r.rows[1] = [4, 4, STONE, 0, 0, 0, 0]; expect(floating(r)).toHaveLength(0); expect(groupAt(r, 0, 0)).toHaveLength(2);
    r.fly = { path: [[40, 100], [25, 5]], len: 1, at: r.t, c: 1, row: 0, col: 2 }; const list = stepBubble(r, 'normal', r.t + 200); const pop = list.find((e) => e.type === 'pop') as Boom; expect(pop.cells.some((c) => c.c === STONE)).toBe(true); expect(pop.cells.filter((c) => c.c === 1)).toHaveLength(3); const fall = list.find((e) => e.type === 'fall') as Boom; expect(fall.cells.length).toBeGreaterThanOrEqual(4); expect(fall.n / fall.cells.length).toBeGreaterThan(pop.n / pop.cells.length); expect(floating(r)).toHaveLength(0);
  });
  it('무지개 방울은 가장 큰 덩어리에 붙어 터진다. 바꾸기는 둘을 맞바꾼다', () => {
    const r = board(['33344444'], RAINBOW); r.fly = { path: [[40, 100], [50, 14]], len: 1, at: r.t, c: RAINBOW, row: 1, col: 4 }; r.rows.push(Array(7).fill(0)); const list = stepBubble(r, 'normal', r.t + 100); const pop = list.find((e) => e.type === 'pop') as Boom; expect(pop.cells).toHaveLength(6);
    const q = board(['12121212'], 1, 2); expect(swap(q)).toBe(true); expect([q.now, q.next]).toEqual([2, 1]); q.next = 2; expect(swap(q)).toBe(false);
  });
  it('방울은 판에 남은 색만 나온다', () => { play(11, 'hard', 0.2, 900, (r) => { const have = new Set(r.rows.flat()); for (const c of [r.now, r.next]) if (c !== RAINBOW && !r.fly) expect(have.has(c)).toBe(true); }); });
  it('줄이 넘치면 풍덩: 아래가 씻겨 나가고 잠깐 쉬고, 점수는 그대로다', () => {
    const r = startBubble(4, 'hard', 700); const list = stepBubble(r, 'hard', 74_000); expect(list.some((e) => e.type === 'dive')).toBe(true); expect(r.dives).toBeGreaterThan(0); expect(r.rows.length).toBeLessThanOrEqual(FULL_ROWS); expect(r.score).toBe(700);
    const q = startBubble(4, 'hard'); let t = 0; while (!q.dives) { t += 100; stepBubble(q, 'hard', t); } expect(canShoot(q)).toBe(false); stepBubble(q, 'hard', t + DIVE_MS + 10); expect(canShoot(q)).toBe(true);
  });
  it('같은 씨앗에 같은 손이면 똑같고, 박자를 잘게 나눠도 같다', () => { expect(play(9, 'normal', 0.3, 1_500)).toEqual(play(9, 'normal', 0.3, 1_500)); const a = startBubble(4, 'normal'); const b = startBubble(4, 'normal'); shoot(a, 'normal', 0.4); shoot(b, 'normal', 0.4); stepBubble(a, 'normal', 60_000); for (let t = 7; t < 60_000; t += 7) stepBubble(b, 'normal', t); stepBubble(b, 'normal', 60_000); expect(b).toEqual(a); });
  it('점수는 오르기만 하고, 잘 쏠수록 높다. 쉬움이 가장 후하다', () => {
    const avg = (lv: MiniLevel, slip: number, think: number) => { let s = 0; for (let k = 1; k <= 6; k++) { let was = 0; s += play(k * 77, lv, slip, think, (r) => { expect(r.score).toBeGreaterThanOrEqual(was); was = r.score; expect(r.rows.length).toBeLessThanOrEqual(FULL_ROWS); }).score; } return s / 6; };
    const weak = avg('normal', 0.6, 2_300); const good = avg('normal', 0.15, 1_200); expect(good).toBeGreaterThan(weak * 1.5); expect(avg('easy', 0.35, 1_700)).toBeGreaterThan(avg('hard', 0.35, 1_700));
  }, 30_000);
  it('방해: 하나씩만 걸리고, 걸린 동안 1.5배, 끝나기 전에는 안 걸린다', () => {
    const r = startBubble(3, 'normal'); expect(catchJam(r, 1)).toBe(true); expect(catchJam(r, 2)).toBe(false); stepBubble(r, 'normal', 50); expect(r.jam?.k).toBe(1); expect(r.rows.flat().filter((c) => c === STONE)).toHaveLength(3); expect(multOf(r)).toBe(1.5); expect(catchJam(r, 3)).toBe(true); const n = r.rows.length; stepBubble(r, 'normal', JAM_MS + 200); expect(r.jam).toBeNull(); expect(multOf(r)).toBe(1); stepBubble(r, 'normal', JAM_MS + 5_500); expect(r.jam?.k).toBe(3); expect(r.rows.length).toBeGreaterThan(n);
    expect(catchJam(startBubble(3, 'normal', 0, BU_MS - JAM_LAST_MS + 10), 1)).toBe(false); expect(multOf(startBubble(3, 'normal', 0, BU_MS - SUN_MS + 10))).toBe(2);
  });
  it('방해를 보내는 일이 한 판에 두세 번쯤, 끄면 한 번도 없다', () => { let n = 0; let no = 0; for (let s = 1; s <= 8; s++) { play(s * 13, 'normal', 0.35, 1_700, (_r, l) => { n += l.filter((e) => e.type === 'send').length; }); play(s * 13, 'normal', 0.35, 1_700, (_r, l) => { no += l.filter((e) => e.type === 'send').length; }, true); } expect(n / 8).toBeGreaterThan(1); expect(n / 8).toBeLessThan(5); expect(no).toBe(0); }, 20_000);
});

describe('방울방울 개구리 · 겨루기', () => {
  const people = [seat('a'), seat('b'), seat('c')];
  it('배틀 갈래에 있고, 하는 법에 방해가 있고 끄면 없다', () => { expect(groupOf('bubble')).toBe('battle'); expect(SOLO_KINDS).not.toContain('bubble'); expect(howOf('bubble', 'normal')).toMatch('방해'); expect(howOf('bubble', 'normal', { hinder: 'off' })).not.toMatch('방해'); });
  it('점수는 오르기만 하고, 보낸 방해는 남에게만 간다. 끄면 안 간다', () => {
    let st = start(people); const now = st.goAt + 8_000; st = act(st, 'a', { type: 'beat', load: 0, score: 900 } as MiniAction, now, people) as MiniState; st = act(st, 'a', { type: 'beat', load: 0, score: 300 } as MiniAction, now + 10, people) as MiniState; expect(st.bt.score.a).toBe(900); st = act(st, 'a', { type: 'beat', load: 0, score: 9e9 } as MiniAction, now, people) as MiniState; expect(st.bt.score.a).toBe(BU_SCORE_MAX);
    st = act(st, 'b', { type: 'send', n: 2, load: 0, score: 500 } as MiniAction, now, people) as MiniState; const [x] = boxesOf(st.participants, st.bt.box); expect(x).toMatchObject({ by: 'b', n: 2 }); expect(x.to).not.toBe('b'); expect((act(st, 'c', { type: 'send', n: 1, load: 0, score: 0 } as MiniAction, st.goAt + BU_MS - 3_000, people) as MiniState).bt.box).toHaveLength(1);
    let off = start(people, 5, { hinder: 'off' }); off = act(off, 'b', { type: 'send', n: 2, load: 0, score: 500 } as MiniAction, off.goAt + 8_000, people) as MiniState; expect(off.bt.box).toEqual([]); expect(off.bt.score.b).toBe(500);
  });
  it('90초 뒤 순위를 매기고, 자리를 비우면 대리가 이어 한다', () => {
    let st = start(people); st = act(st, 'a', { type: 'beat', load: 0, score: 5_000 } as MiniAction, st.goAt + 20_000, people) as MiniState; const gone = people.map((x) => (x.id === 'a' ? { ...x, brb: true } : x)); let now = st.goAt + 21_000; for (; now < st.goAt + 41_000; now += 500) { const n = minigames.tick(st, { now, seats: gone }); if (n) st = wash(n); } expect(st.proxy.a).toBe(true); expect(st.bt.score.a).toBeGreaterThan(6_000);
    for (; st.phase === 'go'; now += 500) { const n = minigames.tick(st, { now, seats: people }); if (n) st = wash(n); } expect(st.phase).toBe('result'); expect(st.rank.a).toBe(1); expect(now - st.goAt).toBeGreaterThan(BU_MS);
  });
  it('NPC 는 쉬움 < 보통 < 어려움, 로봇으로 잰 사람 점수와 비슷하다', () => {
    for (const lv of MINI_LEVELS) { const avg = (n: NpcLevel) => { let s = 0; for (let k = 1; k <= 80; k++) { const p = picker(k * 17); for (let t = 2_500; t < BU_MS; t += BU_NPC_MS) s += buNpcGain(lv, n, t, 0, p); } return s / 80; }; const [e, m, h] = (['easy', 'normal', 'hard'] as const).map(avg); expect(e).toBeLessThan(m); expect(m).toBeLessThan(h); expect(Math.abs(m / buNpcTotal(lv, 'normal') - 1)).toBeLessThan(0.15); }
    const wins = { E: 0, H: 0 }; for (let s = 1; s <= 30; s++) { const seats = [seat('E', 'easy'), seat('H', 'hard')]; let st = start(seats, s * 7); for (let now = st.goAt; st.phase === 'go'; now += 500) { const n = minigames.tick(st, { now, seats }); if (n) st = wash(n); } if (st.rank.E < st.rank.H) wins.E += 1; else wins.H += 1; } expect(wins.H).toBeGreaterThan(wins.E * 2);
  });
});

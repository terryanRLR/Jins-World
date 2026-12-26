// 💐 펑펑 꽃밭의 규칙: 심기 · 퍼지기 · 이어 터지기 · 맞기 · 아이템 · 차기 · 좁아지기 · 순위 · NPC 솜씨. 폰 여러 대는 bloomNet.test.ts.
import { describe, expect, it } from 'vitest';
import { BLOOM_DEFAULTS, READY_MS, SAFE_MS, bloom, living, type BloomAction, type BloomSettings, type BloomState } from '../../src/engine/bloom';
import { packPlan, planAt, unpackPlan } from '../../src/engine/bloom/bot';
import { CELLS, JAR_ORDER, JAR_STEP, LOOT_IDS, at, hideLoot, isJar, makeField, startOf, xOf, yOf } from '../../src/engine/bloom/field';
import { cellOf, walk, type Walker } from '../../src/engine/bloom/walk';
import { CHAIN, FLAME_MS, FUSE, blank, budCell, burning, count, flow, kickBud, link, lootAt, petals, put, type Bud, type Env, type World } from '../../src/engine/bloom/world';
import { spot } from '../../src/ui/bloom/spot';
import { act, advance, startLocal } from '../../src/local/session';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const wash = (s: unknown): BloomState => bloom.normalize(JSON.parse(JSON.stringify(s))); const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const env: Env = { seats: ['a', 'b'], close: null }; const jars = (): string => [...blank()].map((_, c) => (isJar(c) ? '#' : '.')).join(''); const world = (o: Partial<World> = {}): World => ({ grid: jars(), loot: blank(), buds: [], paint: blank(), jars: 0, t: 0, ...o });
const bud = (c: number, ms: number, r = 2, by = 'a'): Bud => ({ id: `${by}_${ms}_${c}`, by, c, at: ms, r }); const run = (w: World, T: number, e = env): World => { flow(w, T, e); return w; };

describe('꽃밭', () => {
  it('출발 자리마다 꺾어 숨을 칸이 비어 있고, 장독은 홀수 칸에만 있다', () => {
    for (const n of [2, 5, 8]) for (const seed of [1, 77, 4_000]) { const g = makeField(seed, n); expect(g).toHaveLength(CELLS); for (let i = 0; i < n; i++) { const c = startOf(i); expect(g[c]).toBe('.'); const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([x, y]) => { const u = xOf(c) + x; const v = yOf(c) + y; return u >= 0 && v >= 0 && u < 11 && v < 13 && g[at(u, v)] === '.'; }); expect(near.length).toBeGreaterThanOrEqual(2); } expect([...g].every((x, c) => (x === '#') === isJar(c))).toBe(true); }
    expect(new Set([0, 1, 2, 3, 4, 5, 6, 7].map(startOf)).size).toBe(8);
  });
  it('아이템은 덤불 속에만 있고 다섯 가지가 다 나온다. 끄면 없다', () => { const g = makeField(9, 4); const l = hideLoot(9, g, true); for (let c = 0; c < CELLS; c++) if (l[c] !== '.') expect(g[c]).toBe('b'); for (const x of LOOT_IDS) expect(l).toContain(x); expect(hideLoot(9, g, false)).toBe(blank()); });
  it('꽃잎은 길이만큼 퍼지고, 장독 앞에서 막히고, 덤불 하나만 걷는다', () => {
    const w = world(); w.grid = put(put(w.grid, at(2, 0), 'b'), at(3, 0), 'b'); w.buds = [bud(at(0, 0), 0, 5)]; run(w, FUSE - 1); expect(w.buds[0].x).toBeUndefined(); run(w, FUSE); expect(w.buds[0].x).toBe(FUSE); expect(w.buds[0].arms).toBe('0.2b.5.0'); expect(w.grid[at(2, 0)]).toBe('.'); expect(w.grid[at(3, 0)]).toBe('b'); expect(petals(w.buds[0])).toHaveLength(8); expect(count(w.paint, 0)).toBe(8);
    const v = world({ buds: [bud(at(1, 0), 0, 3)] }); run(v, FUSE); expect(v.buds[0].arms).toBe('0.3.0.1');
  });
  it('이어 터지고, 막 걷힌 덤불은 꽃잎이 질 때까지 다음 꽃잎을 막는다', () => { const w = world({ buds: [bud(at(0, 0), 0), bud(at(2, 0), 900, 3, 'b')] }); w.grid = put(w.grid, at(4, 0), 'b'); run(w, FUSE + CHAIN); const [a, b] = w.buds; expect(a.x).toBe(FUSE); expect(b.x).toBe(FUSE + CHAIN); expect(burning(w, at(4, 0), FUSE + CHAIN + 10)).toBe(true); expect(burning(w, at(4, 0), FUSE + CHAIN + FLAME_MS)).toBe(false); expect(w.paint[at(2, 0)]).toBe('1'); });
  it('걷힌 덤불의 아이템은 꽃잎이 진 뒤에 보이고, 나와 있던 것은 꽃잎에 없어진다', () => { const c = at(2, 0); const w = world({ buds: [bud(0, 0)], loot: put(blank(), c, 'w') }); w.grid = put(w.grid, c, 'b'); expect(lootAt(w, c, 0)).toBe(''); run(w, FUSE); expect(lootAt(w, c, FUSE + 10)).toBe(''); expect(lootAt(w, c, FUSE + FLAME_MS)).toBe('w'); w.buds.push(bud(0, 4_000)); run(w, 4_000 + FUSE); expect(w.loot[c]).toBe('.'); });
  it('소식이 온 차례가 달라도 끝난 모습이 같다', () => {
    const list = [bud(at(0, 0), 0, 3), bud(at(3, 0), 1_000, 4, 'b'), bud(at(6, 0), 1_900, 2), bud(at(6, 2), 2_300, 3, 'b')]; const grid = makeField(3, 2).replace(/b/g, (x, i) => (yOf(i) === 0 ? '.' : x)); const one = world({ grid, buds: list.map((b) => ({ ...b })) }); run(one, 6_000);
    for (const late of [0, 1, 2, 3]) { const w = world({ grid, buds: list.filter((_, i) => i !== late).map((b) => ({ ...b })) }); run(w, list[late].at + 700); w.buds.push({ ...list[late] }); link(w); run(w, 6_000); expect(w.grid, `${late}`).toBe(one.grid); expect(w.paint).toBe(one.paint); }
  });
  it('찬 꽃망울은 막힌 데 앞까지 굴러가서 거기서 터진다', () => { const w = world({ buds: [bud(at(2, 0), 0)] }); w.grid = put(w.grid, at(7, 0), 'b'); kickBud(w, w.buds[0], 1, 99, 500); expect(budCell(w.buds[0], 500)).toBe(at(2, 0)); expect(budCell(w.buds[0], 2_000)).toBe(at(6, 0)); run(w, FUSE); expect(w.buds[0].c).toBe(at(6, 0)); expect(w.grid[at(7, 0)]).toBe('.'); });
  it('바깥부터 장독이 떨어지고 가운데 열세 칸은 남는다', () => { const w = world(); run(w, 1_000 + JAR_ORDER.length * JAR_STEP, { seats: ['a'], close: 1_000 }); expect([...w.grid].filter((x) => x === '.')).toHaveLength(13); expect(w.grid[at(4, 6)]).toBe('.'); expect(JAR_ORDER[0]).toBe(0); expect(new Set(JAR_ORDER).size).toBe(JAR_ORDER.length); });
});

describe('걷기', () => {
  const free = (c: number): 0 | 2 => (isJar(c) ? 2 : 0); const go = (p: Walker, d: (0 | 1 | 2 | 3)[], n: number, b: (c: number) => 0 | 1 | 2 = free) => { for (let i = 0; i < n; i++) walk(p, d, 0.08, b); return p; };
  it('줄이 조금 어긋나도 맞춰서 꺾고, 장독 옆에서 누르면 다음 모퉁이에서 꺾는다', () => { const p = go({ x: 2, y: 0.4, d: 2, go: true }, [1], 12); expect(p.y).toBe(0); expect(p.x).toBeGreaterThan(2.4); const q = go({ x: 2, y: 1, d: 2, go: true }, [1], 25); expect(q.y).toBe(2); expect(q.x).toBeGreaterThan(2.8); });
  it('비스듬히 밀면 막힌 쪽 대신 다른 쪽으로 간다', () => { const p = go({ x: 2, y: 1, d: 1, go: false }, [1, 0], 5); expect(p.y).toBeLessThan(0.7); });
  it('벽을 안 뚫고, 심은 칸에서는 빠져나올 수 있지만 다시 못 들어간다', () => { const block = (c: number): 0 | 1 | 2 => (c === at(2, 0) ? 1 : free(c)); const p = go({ x: 2.3, y: 0, d: 1, go: true }, [1], 20, block); expect(p.x).toBeGreaterThan(3); go(p, [3], 60, block); expect(p.x).toBe(3); const e = go({ x: 0, y: 0, d: 3, go: false }, [3], 10); expect(e.x).toBe(0); expect(e.go).toBe(false); });
});

/** 사람 둘(과 NPC)로 시작한 판. 덤불은 걷어 둔다 */
function game(o: Partial<BloomSettings> = {}, seats = [seat('a'), seat('b')]) {
  let now = 1_000; const ctx = () => ({ now, seats }); let st = wash(bloom.init(o, ctx(), 7)); now = st.goAt; st = wash(bloom.tick(st, ctx())!); expect(st.phase).toBe('play'); st.w.grid = jars(); st.w.loot = blank(); return { get st() { return st; }, set st(s: BloomState) { st = s; }, get T() { return now - st.goAt; }, seats, wait(ms: number) { for (let q = 0; q < ms; q += 500) { now += Math.min(500, ms - q); const n = bloom.tick(st, ctx()); if (n) st = wash(n); } return this; }, act(who: string, a: BloomAction) { const r = bloom.apply(st, who, a, ctx()); if (isError(r)) throw new Error(r.error); st = wash(r); return this; } };
}
describe('규칙', () => {
  it('가진 만큼만 심고, 심은 때 그대로 터지고, 같은 칸 · 장독에는 못 심는다', () => { const g = game(); g.wait(1_000); g.act('a', { type: 'bud', c: 0, ms: 900 }); expect(g.st.w.buds).toHaveLength(1); g.act('a', { type: 'bud', c: 4, ms: 950 }); g.act('b', { type: 'bud', c: 0, ms: 960 }); g.act('b', { type: 'bud', c: at(1, 1), ms: 960 }); expect(g.st.w.buds).toHaveLength(1); g.wait(3_000); expect(g.st.w.buds[0].x).toBe(900 + FUSE); g.act('a', { type: 'bud', c: 4, ms: g.T }); expect(g.st.w.buds.filter((b) => b.x === undefined)).toHaveLength(1); });
  it('맞으면 하트가 줄고 잠깐 안 맞는다. 다 잃으면 나가고, 남은 사람이 이긴다', () => {
    const g = game(); g.wait(1_000).act('a', { type: 'bud', c: 0, ms: 1_000 }).wait(3_000); const id = g.st.w.buds[0].id; g.act('b', { type: 'hit', id, ms: 3_550 }); expect(g.st.hp.b).toBe(1); expect(g.st.ko.a).toBe(1); expect(g.st.hit).toMatchObject({ by: 'a', to: 'b' }); g.act('b', { type: 'hit', id, ms: 3_600 }); expect(g.st.hp.b).toBe(1); g.wait(3_000).act('b', { type: 'hit', id: 'a_zzz', ms: 3_550 + SAFE_MS + 50 }); expect(g.st.hp.b).toBe(0); expect(g.st.out.b).toBeDefined(); expect(living(g.st)).toEqual(['a']);
    g.wait(2_000); expect(g.st.phase).toBe('result'); expect(g.st.order).toEqual(['a', 'b']); expect(g.st.got).toEqual({ a: 10, b: 8 }); expect(g.st.log.at(-1)).toMatchObject({ kind: 'blwin', seats: ['a'] }); g.wait(10_500); expect(g.st.phase).toBe('final');
  });
  it('같은 꽃에 같이 나가면 비긴다. 늦게 온 소식도 터진 때로 견준다', () => { const g = game({ hearts: 1 }); g.wait(5_000).act('a', { type: 'hit', id: 'b_1', ms: 4_900 }); g.wait(500).act('b', { type: 'hit', id: 'b_1', ms: 4_950 }).wait(2_000); expect(g.st.phase).toBe('result'); expect(g.st.place).toEqual({ a: 0, b: 0 }); expect(g.st.got).toEqual({ a: 10, b: 10 }); });
  it('밀짚모자는 한 번 막고, 아이템은 먼저 주운 사람 것이다', () => { const g = game(); g.st.w.loot = put(put(blank(), 5, 'h'), 7, 's'); g.wait(1_000).act('a', { type: 'take', c: 5, ms: 900 }).act('b', { type: 'take', c: 5, ms: 950 }); expect(g.st.gear.a.h).toBe(1); expect(g.st.gear.b.h).toBe(0); g.act('b', { type: 'take', c: 7, ms: 950 }); expect(g.st.gear.b.s).toBe(2); g.act('a', { type: 'hit', id: 'b_1', ms: 1_000 }); expect(g.st.hp.a).toBe(2); expect(g.st.gear.a.h).toBe(0); expect(g.st.hit?.hat).toBe(true); });
  it('장화가 있어야 찬다', () => { const g = game(); g.wait(1_000).act('b', { type: 'bud', c: 4, ms: 1_000 }); const id = g.st.w.buds[0].id; g.act('a', { type: 'kick', id, d: 1, n: 5, ms: 1_000 }); expect(g.st.w.buds[0].k).toBeUndefined(); g.st.gear.a.k = 1; g.act('a', { type: 'kick', id, d: 1, n: 5, ms: 1_000 }); expect(g.st.w.buds[0].k).toMatchObject({ d: 1, n: 5 }); });
  it('장독에 깔리면 하트가 남아도 나간다', () => { const g = game(); g.wait(1_000).act('a', { type: 'hit', id: 'jar', ms: 1_000 }); expect(g.st.out.a).toBe(1_000); expect(g.st.ko).toEqual({}); });
  it('사람이 다 나가면 NPC 끼리는 오래 안 끈다', () => { const g = game({}, [seat('a'), seat('n1', { isNpc: true }), seat('n2', { isNpc: true }), seat('n3', { isNpc: true })]); g.wait(1_000).act('a', { type: 'hit', id: 'jar', ms: 1_000 }).wait(7_500); expect(g.st.phase).toBe('result'); expect(g.st.place.a).toBe(3); });
  it('꽃밭 넓히기: 안 나가고 주저앉으며, 꽃이 많은 사람이 이긴다. 방해를 끄면 남의 꽃잎에는 안 맞는다', () => {
    const g = game({ mode: 'field', time: 60 }); g.wait(1_000).act('a', { type: 'bud', c: 0, ms: 1_000 }).wait(3_000).act('b', { type: 'hit', id: g.st.w.buds[0].id, ms: 3_600 }); expect(g.st.stun.b).toBeGreaterThan(3_600); expect(g.st.out).toEqual({}); g.wait(58_000); expect(g.st.phase).toBe('result'); expect(g.st.order[0]).toBe('a'); expect(count(g.st.w.paint, g.st.participants.indexOf('a'))).toBe(5);
    const h = game({ mode: 'field', hinder: 'off' }); h.wait(1_000).act('a', { type: 'bud', c: 0, ms: 1_000 }).wait(3_000); const id = h.st.w.buds[0].id; h.act('b', { type: 'hit', id, ms: 3_600 }); expect(h.st.stun).toEqual({}); h.act('a', { type: 'hit', id, ms: 3_600 }); expect(h.st.stun.a).toBeDefined();
  });
  it('덤불 속에 든 것은 공개 화면에 없고, 엉뚱한 행동은 조용히 버린다', () => { const now = 1_000; const st = wash(bloom.init({}, { now, seats: [seat('a'), seat('b')] }, 3)); const v = bloom.publicView(st) as { w: World; rng?: number }; expect(v.rng).toBeUndefined(); expect([...v.w.loot].every((x) => x === '.')).toBe(true); expect([...st.w.loot].some((x) => x !== '.')).toBe(true); const g = game(); for (const a of [{ type: 'bud', c: -1, ms: 5 }, { type: 'bud', c: 2.5, ms: 5 }, { type: 'bud', c: 3, ms: NaN }, { type: 'take', c: 999, ms: 1 }, { type: 'kick', id: 'x', d: 9, n: 1, ms: 1 }, { type: 'hit', id: 'zz_1', ms: 1 }, { type: 'at', p: 'x' }]) { g.act('a', a as BloomAction); expect(g.st.w.buds).toHaveLength(0); expect(g.st.hp.a).toBe(2); } expect(bloom.apply(g.st, 'a', { type: 'zz' } as never, { now: 0, seats: [] })).toHaveProperty('error'); });
  it('둘이 안 되면 기다리고, 세 판이면 점수를 더한다', () => { expect(wash(bloom.init({}, { now: 0, seats: [seat('a')] }, 1)).phase).toBe('wait'); const g = game({ rounds: 3, hearts: 1 }); for (let r = 1; r <= 3; r++) { expect(g.st.round).toBe(r); g.wait(1_000).act('b', { type: 'hit', id: 'a_1', ms: g.T }).wait(1_600); expect(g.st.phase).toBe('result'); g.wait(10_000); if (r < 3) g.wait(READY_MS); } expect(g.st.phase).toBe('final'); expect(g.st.points).toEqual({ a: 30, b: 24 }); });
  it('모르는 설정은 기본값으로', () => { expect(wash({ s: { mode: '?', hearts: 9, time: 1, speed: 'x', rounds: 2, items: 0, hinder: '?' } }).s).toEqual(BLOOM_DEFAULTS); });
});

describe('NPC', () => {
  const play = (lv: NpcLevel[], set: Partial<BloomSettings>, seed: number) => { const seats = lv.map((l, i) => seat(`n${i}`, { isNpc: true, npcLevel: l })); let now = 1_000; let st = wash(bloom.init(set, { now, seats }, seed)); let step = 0; while (st.phase !== 'result' && step++ < 500) { now += 500; const n = bloom.tick(st, { now, seats }); if (n) st = wash(n); } expect(st.phase).toBe('result'); return st; };
  it('길은 이웃한 칸으로만 이어지고, 벽을 안 지난다', () => { const seats = ['x', 'y', 'z'].map((x) => seat(x, { isNpc: true, npcLevel: 'hard' })); let now = 1_000; let st = wash(bloom.init({}, { now, seats }, 21)); for (let i = 0; i < 70; i++) { now += 500; const n = bloom.tick(st, { now, seats }); if (n) st = wash(n); if (st.phase !== 'play') continue; for (const x of living(st)) { const p = unpackPlan(st.bot[x]); expect(unpackPlan(packPlan(p))).toEqual(p); for (let k = 1; k < p.length; k++) { expect(Math.abs(xOf(p[k].c) - xOf(p[k - 1].c)) + Math.abs(yOf(p[k].c) - yOf(p[k - 1].c))).toBeLessThanOrEqual(1); expect(p[k].t).toBeGreaterThan(p[k - 1].t); } for (const q of p) expect(isJar(q.c)).toBe(false); expect(cellOf(planAt(p, now - st.goAt))).toBeGreaterThanOrEqual(0); } } });
  it.each(['last', 'field'] as const)('어려움 · 보통 · 쉬움 차례로 잘한다 (%s)', (mode) => { const lv: NpcLevel[] = ['hard', 'hard', 'normal', 'normal', 'easy', 'easy']; const sum: Record<string, number> = { hard: 0, normal: 0, easy: 0 }; for (let s = 1; s <= 14; s++) { const st = play(lv, { mode, ...(mode === 'field' ? { time: 60 } : {}) }, s * 77); for (const x of st.participants) sum[lv[+x[1]]] += st.got[x]; } console.info(mode, sum); expect(sum.hard).toBeGreaterThan(sum.normal); expect(sum.normal).toBeGreaterThan(sum.easy); });
  it('폰 하나로 혼자 NPC 와 끝까지 한다', () => { let s = startLocal('bloom', [{ id: 'me', name: '나', face: '🐯', bg: '', color: '', isNpc: false }, ...[1, 2].map((i) => ({ id: `n${i}`, name: `n${i}`, face: '🤖', bg: '', color: '', isNpc: true, npcLevel: 'normal' as const }))], { hearts: 1 }, 5); let done = false; for (let i = 0; i < 800 && !done; i++) { s = advance(s, 500); const st = s.full as unknown as BloomState; if (i === 20) { const r = act(s, 'me', { type: 'bud', c: startOf(st.participants.indexOf('me')), ms: s.clock - st.goAt }); if ('error' in r) throw new Error(r.error as string); s = r; } done = st.phase === 'final'; } expect(done).toBe(true); });
});

describe('화면에 놓기', () => {
  const head = { w: 245, h: 38 }; const over = (w: number, h: number) => { const p = spot(w, h, 13, 11, head); const right = p.x0 + p.s * 13; return { ...p, right, hit: right > w - head.w && p.y0 < head.h }; };
  it.each([[824, 378], [1080, 586], [647, 363], [548, 308], [912, 400], [1420, 800]])('눕힌 화면 %i × %i 에서 위쪽 단추 밑에 꽃밭이 안 깔리고 화면 안에 들어온다', (w, h) => { const p = over(w, h); expect(p.hit).toBe(false); expect(p.x0).toBeGreaterThan(100); expect(p.right).toBeLessThan(w - 100); expect(p.y0 + p.s * 11).toBeLessThanOrEqual(h); expect(p.s).toBeGreaterThan(20); });
  it('세운 화면은 단추와 상관없이 그대로', () => { expect(spot(380, 700, 11, 13, head)).toEqual(spot(380, 700, 11, 13, { w: 0, h: 0 })); });
});

// 🎈 물풍선 포격 대결: 땅 · 날아가는 길 · 맞음과 공중 충돌 · 연못 · 먹구름, 그리고 심판이 하는 일(몰래 고르기 · 한꺼번에 쏘기 · 대신 하기).
import { describe, expect, it } from 'vitest';
import { EMPTY_BATTLE, alive, battleValue, isOut, pickMs, siegeNpc, siegeOk, siegeShow, siegeStart, siegeTurn, type Battle } from '../../src/engine/mini/battle';
import {
  AIM_GRACE_MS, BAG_MAX, CLASH, COL, G, LOAD, RISE, ROCK, SIEGE_TURNS, STEP, TAIL_MS, WALK_MS, WET_MAX, aimMs, aimText, dig, flyAt, flyOf, flyText, groundAt, heightsOf, landAfter, landing, launch, makeLand, readAim, readRain, riseTurn, scars, siegeHearts, topSpeed, walkTo, wideOf, windMax,
} from '../../src/engine/mini/siege';
import { picker } from '../../src/engine/mini/pick';
import { KINDS, MINI_LEVELS, groupOf } from '../../src/engine/miniMath';
import { INTRO_MS, minigames, type MiniAction, type MiniState } from '../../src/engine/minigames';
import { AWAY_PROXY_MS, isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const P = ['a', 'b', 'c'];
const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const npc = (id: string, n: NpcLevel) => seat(id, { isNpc: true, npcLevel: n });
const people = P.map((x) => seat(x));
const wash = (s: MiniState) => minigames.normalize(JSON.parse(JSON.stringify(s)));
const start = (seats = people, level: MiniState['s']['level'] = 'normal', seed = 5) => wash(minigames.tick(minigames.init({ twist: 'off', pick: 'siege', rounds: 1, level }, { now: 0, seats }, seed), { now: INTRO_MS, seats })!);
const act = (st: MiniState, who: string, a: MiniAction, now: number, seats = people) => { const r = minigames.apply(st, who, a, { now, seats }); if (isError(r)) throw new Error(r.error); return wash(r); };
/** 평평한 땅(높이 20) 위에 세 사람. 바람 없음 */
const flat = (o: Partial<Battle> = {}): Battle => ({ ...EMPTY_BATTLE, turn: 1, wide: 120, land: 'k'.repeat(61), pond: 6, wind: 0, gift: -1, bag: { a: 'btu', b: 'btu', c: 'btu' }, on: { a: 20, b: 60, c: 100 }, hp: { a: 4, b: 4, c: 4 }, ...o });
/** x0 에서 goal 에 떨어지는 힘을 찾는다 */
const hitAt = (b: Battle, x0: number, goal: number, deg: number, toy: 'n' | 'b' | 'u' = 'n') => { const h = heightsOf(b.land); let best = 10; let off = 1e9; for (let pow = 10; pow <= 100; pow++) { const d = Math.abs(landing(b, h, launch(b.wide, h, x0, toy, deg, pow)).x - goal); if (d < off) { off = d; best = pow; } } return best; };
const up = 'n:90:10:0'; // 제자리 위로 살짝: 자기가 젖는다

describe('🎈 땅과 길', () => {
  it('언덕은 물 위에 있고, 같은 시드면 같은 땅이다', () => {
    for (let s = 0; s < 60; s++) for (const n of [2, 5, 8]) { const land = makeLand(wideOf(n), picker(s)); expect(land).toBe(makeLand(wideOf(n), picker(s))); const h = heightsOf(land); expect(h).toHaveLength(Math.round(wideOf(n) / COL) + 1); expect(Math.min(...h)).toBeGreaterThan(10); expect(Math.max(...h)).toBeLessThan(50); expect(Math.max(...h) - Math.min(...h)).toBeGreaterThan(5); }
  });
  it('판 너머까지 쏠 수 있고, 힘과 바람만큼 멀리 간다', () => {
    const b = flat(); const h = heightsOf(b.land); const far = (deg: number, pow: number, wind = 0) => landing({ ...b, wind }, h, launch(120, h, 10, 'n', deg, pow)).x;
    expect(far(45, 100)).toBeGreaterThan(120); expect(far(60, 60)).toBeGreaterThan(far(60, 40)); expect(far(60, 50, 4)).toBeGreaterThan(far(60, 50) + 5); expect(far(60, 50, -4)).toBeLessThan(far(60, 50) - 5); expect(Math.abs(far(90, 60) - 10)).toBeLessThan(0.1);
    expect(topSpeed(120) ** 2 / G).toBeGreaterThan(120);
  });
  it('둥글게 파이고, 위에 남은 흙은 내려앉고, 바위 밑으로는 안 파인다', () => {
    const h = Array(61).fill(20) as number[]; const a = dig(h, 60, 20, 9); expect(a[30]).toBe(11); expect(a[30 - 5]).toBe(20); expect(a[33]).toBeGreaterThan(a[30]); expect(dig(h, 60, 30, 9)).toEqual(h);
    const deep = dig(h, 60, 10, 4); expect(deep[30]).toBe(12); let q = h; for (let i = 0; i < 9; i++) q = dig(q, 60, groundAt(q, 60), 14); expect(Math.min(...q)).toBe(ROCK);
  });
  it('길은 글자로 적었다 읽어도 똑같은 곳을 지난다', () => {
    const b = flat({ wind: 3 }); const r = siegeShow(b, P, { a: 'n:63:71:1', b: 't:118:66:0', c: 'u:100:55:-1' }, 'normal', picker(4)); expect(r.fly.length).toBeGreaterThan(2);
    const back = JSON.parse(JSON.stringify(r.fly)) as string[]; for (const s of back) { const f = flyOf(P, s); expect(flyText(P, f)).toBe(s); expect(s).not.toMatch(/NaN|undefined/); const q = flyAt(f, 3, f.t1); expect(Number.isFinite(q.x + q.y)).toBe(true); }
    expect(siegeTurn(r, P, 'normal', picker(1)).land.length).toBe(b.land.length); expect(landAfter(P, r)).toEqual(heightsOf(siegeTurn(r, P, 'normal', picker(1)).land));
  });
});

describe('🎈 맞고 젖기', () => {
  it('바로 맞으면 하트 둘, 한 걸음 비키면 하나. 아무도 안 쏘면 그대로', () => {
    const b = flat(); const pow = hitAt(b, 20, 60, 60); const r = siegeShow(b, P, { a: `n:60:${pow}:0` }, 'normal', picker(1)); expect(r.hp).toEqual({ a: 4, b: 2, c: 4 }); expect(r.fx).toEqual({ b: -2 }); expect(r.soak).toEqual({ a: 2 }); expect(r.hits).toHaveLength(1);
    const s = siegeShow(b, P, { a: `n:60:${pow}:0`, b: `n:90:100:1` }, 'normal', picker(1)); expect(s.to.b).toBe(60 + STEP); expect(s.hits.filter((h) => h.split(':')[1] === '1' && Number(h.split(':')[0]) < 250)[0]?.endsWith(':1')).toBe(true);
    const none = siegeShow(b, P, {}, 'normal', picker(1)); expect(none.hp).toEqual(b.hp); expect(none.fly).toEqual([]); expect(none.moves).toEqual({}); expect(none.len).toBe(WALK_MS + TAIL_MS);
  });
  it('여럿에게 맞아도 한 차례에 둘까지. 자기 풍선에도 젖지만 남을 적신 것으로 안 센다', () => {
    const b = flat(); const r = siegeShow(b, P, { a: `n:60:${hitAt(b, 20, 60, 60)}:0`, c: `b:115:${hitAt(b, 100, 60, 115, 'b')}:0`, b: up }, 'normal', picker(1)); expect(b.hp.b - r.hp.b).toBe(WET_MAX); expect(r.soak.b).toBeUndefined();
    expect(siegeShow(b, P, { b: up }, 'normal', picker(1)).hp.b).toBeLessThan(4);
  });
  it('마주 날아온 풍선은 공중에서 부딪혀 터진다', () => {
    const b = flat({ on: { a: 20, b: 100, c: 60 } }); const r = siegeShow(b, P, { a: 'n:45:85:0', b: 'n:135:85:0' }, 'normal', picker(1)); const f = r.fly.map((s) => flyOf(P, s)); expect(f.map((x) => x.end)).toEqual(['x', 'x']); const [p, q] = f.map((x) => flyAt(x, 0, x.t1)); expect(Math.abs(p.x - q.x)).toBeLessThan(CLASH + 0.2); expect(p.y).toBeGreaterThan(35); expect(r.hp).toEqual(b.hp); expect(landAfter(P, r)).toEqual(heightsOf(b.land));
  });
  it('세 갈래는 꼭대기에서 셋으로, 왕풍선은 더 크게 파고, 다 쓴 풍선은 못 고른다', () => {
    const b = flat(); const t = siegeShow(b, P, { a: 't:60:70:0' }, 'normal', picker(1)); const f = t.fly.map((s) => flyOf(P, s)); expect(f.filter((x) => x.k === 's')).toHaveLength(3); expect(f[0]).toMatchObject({ k: 't', end: 's' }); expect(t.bag.a).toBe('bu'); expect(siegeOk(t, 'a', 't:60:70:0')).toMatch('다 썼어요'); expect(siegeOk(t, 'a', 'b:60:70:0')).toBeNull();
    const dug = (v: string) => { const r = siegeShow(b, P, { a: v }, 'normal', picker(1)); return heightsOf(b.land).reduce((s, x, i) => s + x - landAfter(P, r)[i], 0); }; expect(dug('b:60:55:0')).toBeGreaterThan(dug('n:60:55:0') * 1.6);
    expect(siegeShow({ ...b, bag: {} }, P, { a: 'b:60:55:0' }, 'normal', picker(1)).fly).toEqual([]); // 없는 풍선은 안 나간다
  });
  it('우산은 내려앉은 자리로 옮겨 가고, 나는 동안은 안 젖는다', () => {
    const b = flat(); const pow = hitAt(b, 20, 80, 60, 'u'); const r = siegeShow(b, P, { a: `u:60:${pow}:0` }, 'normal', picker(1)); expect(Math.abs(r.to.a - 80)).toBeLessThan(4); expect(r.hp).toEqual(b.hp); expect(siegeTurn(r, P, 'normal', picker(2)).on.a).toBe(r.to.a);
    const out = siegeShow(b, P, { a: 'u:150:100:0' }, 'normal', picker(1)); expect(out.to.a).toBe(4); // 판 밖으로 나가면 끝자리
    const safe = siegeShow(b, P, { a: 'u:88:100:0', b: `n:120:${hitAt(b, 60, 20, 120)}:0` }, 'normal', picker(1)); expect(safe.hp.a).toBe(4);
  });
  it('물에 잠기면 차례마다 하나. 연못은 정해진 차례부터 차오른다', () => {
    const b = flat({ land: `${'5'.repeat(20)}${'k'.repeat(41)}` }); const r = siegeShow(b, P, {}, 'normal', picker(1)); expect(r.hp).toEqual({ a: 3, b: 4, c: 4 }); expect(r.fx).toEqual({ a: -1 });
    for (const lv of MINI_LEVELS) { let q = flat(); for (let i = 2; i <= SIEGE_TURNS; i++) { const n = siegeTurn(q, P, lv, picker(i)); expect(n.turn).toBe(i); expect(n.pond).toBe(i >= riseTurn(lv) ? q.pond + RISE : 6); expect(Math.abs(n.wind)).toBeLessThanOrEqual(windMax(lv)); q = n; } }
  });
  it('선물: 가까이 터뜨리거나 밟으면 하나 얻는다. 가방에는 끝이 있다', () => {
    const b = flat({ gift: 40 }); const pow = hitAt(b, 20, 40, 70); let hearts = 0;
    for (let s = 0; s < 30; s++) { const r = siegeShow({ ...b, hp: { ...b.hp, a: 2 } }, P, { a: `n:70:${pow}:0` }, 'normal', picker(s)); expect(Object.keys(r.won)).toEqual(['a']); if (r.won.a === 'h') { hearts++; expect(r.hp.a).toBe(3); expect(r.fx.a).toBe(1); } else expect(r.bag.a).toBe(`btu${r.won.a}`); expect(siegeTurn(r, P, 'normal', { ...picker(1), chance: () => false }).gift).toBe(-1); }
    expect(hearts).toBeGreaterThan(5); const walk = siegeShow({ ...b, on: { ...b.on, a: 40 - STEP } }, P, { a: 'n:90:100:1' }, 'normal', picker(1)); expect(walk.won.a).toBeDefined(); expect(siegeShow({ ...b, bag: { a: 'b'.repeat(BAG_MAX) } }, P, { a: `n:70:${pow}:0` }, 'normal', picker(1)).bag.a).toHaveLength(BAG_MAX);
  });
  it('먹구름은 고른 곳에 비를 뿌리고 한 번 쉰다. 여럿이 뿌려도 한 사람에게 하나', () => {
    const Q = [...P, 'd', 'e']; const b = flat({ out: { c: 1, d: 1, e: 1 }, hp: { a: 4, b: 4, c: 0, d: 0, e: 0 } }); const r = siegeShow(b, Q, { c: 'c:20', d: 'c:20', e: 'c:21' }, 'normal', picker(1)); expect(r.hp.a).toBe(3); expect(r.hp.b).toBe(4); expect(r.tired).toEqual({ c: true, d: true, e: true }); expect(r.soak).toEqual({}); expect(siegeOk(r, 'c', 'c:50')).toMatch('쉬어요');
    const n = siegeTurn(r, Q, 'normal', picker(1)); expect(siegeOk(n, 'c', 'c:50')).toMatch('쉬어요'); const m = siegeShow(n, Q, { c: 'c:50' }, 'normal', picker(1)); expect(m.fly).toEqual([]); expect(siegeOk(m, 'c', 'c:50')).toBeNull(); expect(siegeOk(b, 'c', up)).not.toBeNull(); expect(siegeOk(b, 'a', 'c:20')).not.toBeNull();
  });
  it('이상한 값은 안 받는다', () => {
    const b = flat(); for (const v of ['', 'n', 'n:200:50:0', 'n:50:5:0', 'n:50:101:0', 'n:50:50:2', 'n:-5:50:0', 'x:50:50:0', 'constructor', 'n:50:50:0:1', 'n:5e1:50:0']) expect(siegeOk(b, 'a', v), v).not.toBeNull(); expect(readAim('u:180:100:-1')).toEqual({ toy: 'u', deg: 180, pow: 100, step: -1 }); expect(aimText(readAim('t:5:10:1')!)).toBe('t:5:10:1'); expect(readRain('c:999', 120)).toBeNull(); expect(readRain('c:120', 120)).toBe(120); expect(walkTo(120, 6, -1)).toBe(4); expect(walkTo(120, 118, 1)).toBe(116); expect(launch(120, heightsOf(b.land), 20, 'n', 90, 50).y).toBe(20 + LOAD);
  });
});

describe('🎈 심판', () => {
  it('배틀 갈래에 있고, 모두 마른 땅에서 같은 하트와 풍선으로 시작한다', () => {
    expect(KINDS).toContain('siege'); expect(groupOf('siege')).toBe('battle');
    for (const lv of MINI_LEVELS) for (let s = 0; s < 20; s++) for (const n of [2, 4, 8]) { const Q = Array.from({ length: n }, (_, i) => `p${i}`); const b = siegeStart(Q, lv, picker(s)); expect(b.turn).toBe(1); const xs = Q.map((x) => b.on[x]).sort((x, y) => x - y); for (let i = 1; i < n; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(15); for (const x of Q) { expect(groundAt(heightsOf(b.land), b.on[x])).toBeGreaterThan(b.pond); expect(b.hp[x]).toBe(siegeHearts(lv)); expect(b.bag[x]).toBe('btu'); } }
  });
  it('조준은 모두 준비할 때까지 나만 알고, 다 되면 한꺼번에 쏜다', () => {
    let st = start(); const t = st.phaseAt + 1_000; expect(st.deadline - st.phaseAt).toBe(pickMs('normal', 'siege')); expect(pickMs('normal', 'siege')).toBe(aimMs('normal') + AIM_GRACE_MS);
    st = act(st, 'a', { type: 'move', v: 'n:61:72:1' }, t); st = act(st, 'a', { type: 'move', v: 'b:63:74:-1' }, t); st = act(st, 'b', { type: 'move', v: 'n:117:71:0' }, t);
    const pub = JSON.stringify(minigames.publicView(st)); expect(pub).not.toContain('b:63'); expect(pub).not.toContain('n:117'); expect(st.bt.moves).toEqual({}); expect(st.bt.bag.a).toBe('btu'); expect(minigames.publicView(st)).toMatchObject({ voted: { a: true, b: true } }); expect(minigames.privateView(st, 'a')).toMatchObject({ vote: 'b:63:74:-1' }); expect(JSON.stringify(minigames.privateView(st, 'c'))).not.toMatch(/63|117/);
    expect(minigames.tick(st, { now: t + 400, seats: people })).toBeNull(); st = act(st, 'c', { type: 'move', v: 'n:120:60:0' }, t + 500); st = wash(minigames.tick(st, { now: t + 600, seats: people })!);
    expect(st.bt.step).toBe('show'); expect(st.bt.moves).toEqual({ a: 'b:63:74:-1', b: 'n:117:71:0', c: 'n:120:60:0' }); expect(st.votes).toEqual({}); expect(st.deadline).toBe(t + 600 + st.bt.len); expect(st.bt.len).toBeGreaterThanOrEqual(WALK_MS + TAIL_MS); expect(minigames.apply(st, 'a', { type: 'move', v: up }, { now: t + 900, seats: people })).toHaveProperty('error');
    st = wash(minigames.tick(st, { now: st.deadline, seats: people })!); expect(st.bt).toMatchObject({ turn: 2, step: 'pick', fly: [], hits: [], moves: {} }); expect(st.bt.on.a).not.toBe(start().bt.on.a);
  });
  it('늦게 온 조준은 조금 기다려 주고, 아무도 안 쏴도 연못 때문에 끝난다', () => {
    const st = start(); expect(act(st, 'a', { type: 'move', v: up }, st.phaseAt + aimMs('normal') + 900).voted.a).toBe(true); expect(minigames.apply(st, 'a', { type: 'move', v: up }, { now: st.deadline + 1, seats: people })).toHaveProperty('error');
    for (const level of MINI_LEVELS) { let q = start(people, level); let now = INTRO_MS; for (let i = 0; i < 2_000 && q.phase === 'go'; i++) { now += 500; const r = minigames.tick(q, { now, seats: people }); if (r) q = wash(r); } expect(q.phase).toBe('result'); expect(q.bt.turn).toBeLessThanOrEqual(SIEGE_TURNS); for (const x of P) expect(q.rank[x]).toBe(1 + P.filter((y) => battleValue(q.bt, y) > battleValue(q.bt, x)).length); }
  });
  it('마지막 둘이 같이 쓰러지면 하트 하나로 이어 하고, 같은 차례에 떨어지면 많이 적신 쪽이 위', () => {
    const b = flat({ hp: { a: 1, b: 1, c: 0 }, out: { c: 1 } }); const r = siegeShow(b, P, { a: up, b: up }, 'normal', picker(1)); expect(alive(r, P)).toEqual(['a', 'b']); expect(r.hp).toMatchObject({ a: 1, b: 1 });
    expect(battleValue({ ...b, out: { a: 3, b: 3 }, soak: { a: 5, b: 2 } }, 'a')).toBeGreaterThan(battleValue({ ...b, out: { a: 3, b: 3 }, soak: { a: 5, b: 2 } }, 'b')); expect(battleValue({ ...b, out: { a: 4, b: 3 }, soak: { b: 400 } }, 'a')).toBeGreaterThan(battleValue({ ...b, out: { a: 4, b: 3 }, soak: { b: 400 } }, 'b'));
  });
  it('자리를 비우거나 방을 나가도 대신 쏘고, 판이 끝난다', () => {
    for (const seats of [[seat('a'), seat('b', { awayMs: AWAY_PROXY_MS }), seat('c')], [seat('a')]]) { let st = start(); let now = INTRO_MS; for (let i = 0; i < 1_500 && st.phase === 'go'; i++) { now += 500; const r = minigames.tick(st, { now, seats }); if (r) st = wash(r); if (i === 14) { expect(st.voted.b).toBe(true); expect(st.proxy.b).toBe(true); expect(st.voted.a).toBeUndefined(); } } expect(st.phase).toBe('result'); }
  });
  it('NPC 는 보이는 것만 본다: 남이 몰래 고른 것을 바꿔도 하는 일이 같고, 늘 할 수 있는 것만 고른다', () => {
    const seats = [seat('a'), npc('n', 'hard'), npc('m', 'easy')]; const st = start(seats); const now = st.phaseAt + 6_000; const one = act(st, 'a', { type: 'move', v: 'n:60:50:1' }, st.phaseAt + 500, seats); const two = act(st, 'a', { type: 'move', v: 'u:130:90:-1' }, st.phaseAt + 500, seats);
    const A = { ...one, deadline: 1e12, voted: {} }; const B = { ...two, deadline: 1e12, voted: {} }; const pick = (s: MiniState) => { const { a: _a, ...rest } = minigames.tick({ ...s, participants: [...s.participants, 'z'] }, { now, seats: [...seats, seat('z')] })!.votes; return rest; }; expect(pick(A)).toEqual(pick(B)); expect(Object.keys(pick(A)).length).toBe(2);
    for (let s = 0; s < 60; s++) { const p = picker(s); let b = siegeStart(P, 'hard', p); for (let t = 0; t < 9 && alive(b, P).length > 1; t++) { const v: Record<string, string> = {}; P.forEach((x, i) => { v[x] = siegeNpc(b, P, x, (['easy', 'normal', 'hard'] as const)[(i + s) % 3], p); if (v[x]) expect(siegeOk(b, x, v[x]), v[x]).toBeNull(); else expect(isOut(b, x) && b.tired[x]).toBe(true); }); b = siegeTurn(siegeShow(b, P, v, 'hard', p), P, 'hard', p); } }
  });
});

describe('🎈 NPC 끼리', () => {
  const play = (lvs: NpcLevel[], level: MiniState['s']['level'], seed: number) => { const seats = lvs.map((n, i) => npc(`s${i}`, n)); let st = start(seats, level, seed); const on = { ...st.bt.on }; let now = INTRO_MS; let size = 0; let clash = 0; while (st.phase === 'go') { now += 500; const r = minigames.tick(st, { now, seats }); if (r) { st = wash(r); size = Math.max(size, JSON.stringify(minigames.publicView(st)).length); if (st.bt.step === 'show') clash += st.bt.fly.filter((f) => f.endsWith(':x')).length; } if (now > 400_000) throw new Error('안 끝남'); } return { st, size, on, clash, sec: (now - INTRO_MS) / 1000, rank: seats.map((s) => st.rank[s.id]) }; };
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  it.each(MINI_LEVELS)('%s: 둘부터 여덟까지 2분 안에 끝나고, 쉬움 < 보통 < 어려움 순서로 잘한다', (level) => {
    const by: Record<string, number[]> = { easy: [], normal: [], hard: [] }; let clash = 0;
    for (let s = 0; s < 80; s++) { const g = play(['easy', 'normal', 'hard'], level, s * 31 + 1); (['easy', 'normal', 'hard'] as const).forEach((n, i) => by[n].push(g.rank[i])); clash += g.clash; expect(g.sec).toBeLessThan(125); }
    expect(mean(by.easy)).toBeGreaterThan(mean(by.normal)); expect(mean(by.normal)).toBeGreaterThan(mean(by.hard)); expect(clash).toBeGreaterThan(20);
    for (let n = 2; n <= 8; n++) { const g = play(Array.from({ length: n }, (_, i) => (['normal', 'hard', 'easy'] as const)[i % 3]), level, n); expect(g.size).toBeLessThan(3_600); expect(g.sec).toBeGreaterThan(12); }
  }, 60_000);
  it('같은 실력이면 어디에 서든 이길 만하다 (끝자리 · 가운데)', () => { const win = [0, 0, 0, 0]; for (let s = 0; s < 160; s++) { const g = play(['normal', 'normal', 'normal', 'normal'], 'normal', s * 17 + 5); const order = Object.keys(g.on).sort((a, b) => g.on[a] - g.on[b]); order.forEach((x, i) => { if (g.st.rank[x] === 1) win[i]++; }); } for (const w of win) { expect(w).toBeGreaterThan(20); expect(w).toBeLessThan(70); } }, 60_000);
});

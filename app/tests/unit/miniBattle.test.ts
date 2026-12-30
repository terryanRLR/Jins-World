// ⚔️ 배틀 셋: 🧊 살얼음판 · ⛄ 눈싸움 · 🌠 운석 전쟁. 규칙과, 심판이 하는 일(몰래 고르기 · 펼치기 · 대신 하기).
import { describe, expect, it } from 'vitest';
import {
  AMMO_MAX, BLIZZARD, EMPTY_BATTLE, GHOST_REST_MS, WAR_MS, alive, battleValue, iceShow, iceStart, iceTurn, isOut, left, pickMs, showMs, snowNpc, snowOk, snowShow, snowStart, snowTurn, warThrow, type Battle,
} from '../../src/engine/mini/battle';
import { FIELD_W, WARN_MS, addShot, startMeteor, stepMeteor, warCourse } from '../../src/engine/mini/meteor';
import { picker } from '../../src/engine/mini/pick';
import { MINI_LEVELS, type MiniKind } from '../../src/engine/miniMath';
import { INTRO_MS, minigames, type MiniAction, type MiniState } from '../../src/engine/minigames';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const P = ['a', 'b', 'c'];
const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const people = P.map((x) => seat(x));
const wash = (s: MiniState) => minigames.normalize(JSON.parse(JSON.stringify(s)));
const start = (kind: MiniKind, seats = people, level: MiniState['s']['level'] = 'normal', seed = 5) => minigames.tick(minigames.init({ twist: 'off', pick: kind, rounds: 1, level }, { now: 0, seats }, seed), { now: INTRO_MS, seats })!;
const act = (st: MiniState, who: string, a: MiniAction, now: number, seats = people) => { const r = minigames.apply(st, who, a, { now, seats }); if (isError(r)) throw new Error(r.error); return wash(r); };

describe('🧊 살얼음판', () => {
  const base = (o: Partial<Battle> = {}): Battle => ({ ...EMPTY_BATTLE, turn: 1, w: 4, tiles: '.'.repeat(16), hp: { a: 2, b: 2, c: 2 }, on: { a: 0, b: 1, c: 2 }, ...o });
  it('둘이 같은 칸에 서면 꼭 깨지고, 둘 다 하트를 잃는다', () => {
    for (let s = 0; s < 30; s++) { const r = iceShow(base(), P, { a: '5', b: '5', c: '9' }, 'easy', picker(s)); expect(r.tiles[5]).toBe('x'); expect(r.hp).toEqual({ a: 1, b: 1, c: 2 }); expect(r.fx).toEqual({ a: -1, b: -1 }); expect(r.moves).toEqual({ a: '5', b: '5', c: '9' }); }
  });
  it('안 고르면 있던 칸에 서고, 깨진 칸은 고를 수 없다', () => {
    const r = iceShow(base({ tiles: `x${'.'.repeat(15)}` }), P, { a: '0', b: '1' }, 'easy', picker(3));
    expect(r.on.a).not.toBe(0); expect(r.on.b).toBe(1); expect(r.on.c).toBe(2);
  });
  it('물고기는 혼자 안 깨진 칸에서 먹으면 하트 하나, 깨지면 사라진다', () => {
    let got = 0; for (let s = 0; s < 60; s++) { const r = iceShow(base({ tiles: `....#${'.'.repeat(11)}`, fish: 4 }), P, { a: '4', b: '8', c: '9' }, 'easy', picker(s)); expect(r.fish).toBe(-1); if (r.tiles[4] === 'x') expect(r.hp.a).toBe(1); else { got++; expect(r.hp.a).toBe(3); expect(r.fx.a).toBe(1); } }
    expect(got).toBeGreaterThan(25); expect(got).toBeLessThan(55);
  });
  it('다 같이 떨어지면 하트 하나로 이어 하고, 혼자 남으면 끝난다. 탈락한 사람은 금을 낸다', () => {
    const tie = iceShow(base({ hp: { a: 1, b: 1, c: 0 }, out: { c: 1 } }), P, { a: '5', b: '5' }, 'easy', picker(1)); expect(alive(tie, P)).toEqual(['a', 'b']); expect(tie.hp).toMatchObject({ a: 1, b: 1 });
    const r = iceShow(base({ hp: { a: 2, b: 2, c: 0 }, out: { c: 1 } }), P, { a: '5', b: '6', c: '10' }, 'easy', picker(2)); expect(['#', 'x']).toContain(r.tiles[10]); expect(r.moves.c).toBe('10'); expect(r.on.c).toBe(2);
  });
  it('턴마다 적어도 하나는 깨지고, 멀쩡한 칸이 갑자기 다 사라지지는 않는다', () => {
    for (const lv of MINI_LEVELS) for (let s = 0; s < 20; s++) { const p = picker(s); let b = iceStart(P, lv, p); while (left(b).length > 3 && b.turn < 12) { const n = left(b).length; expect(left(b).length).toBeGreaterThan(1); const spots = p.shuffle(left(b)); b = iceShow({ ...b, hp: { a: 9, b: 9, c: 9 } }, P, { a: `${spots[0]}`, b: `${spots[1]}`, c: `${spots[2]}` }, lv, p); expect(left(b).length).toBeLessThan(n); if (left(b).length > 3) b = iceTurn(b, lv, p); } }
  });
});

describe('⛄ 눈싸움', () => {
  it('막은 사람은 안 맞고 눈뭉치가 생기고, 여럿에게 맞아도 하트는 하나', () => {
    const b = snowStart(P, 'normal'); expect(b.ammo).toEqual({ a: 1, b: 1, c: 1 });
    const r = snowShow(b, P, { a: 'hit:b', b: 'block', c: 'hit:b' }); expect(r.hp).toEqual({ a: 3, b: 3, c: 3 }); expect(r.ammo).toEqual({ a: 0, b: 2, c: 0 }); expect(r.tired).toEqual({ b: true });
    const q = snowShow(b, P, { a: 'hit:b', b: 'make', c: 'hit:b' }); expect(q.hp.b).toBe(2); expect(q.ammo.b).toBe(2); expect(q.fx).toEqual({ b: -1 });
  });
  it('이어서 두 번은 못 막고, 눈뭉치가 없으면 못 던지고, 세 개까지만 뭉친다', () => {
    const b = snowTurn(snowShow(snowStart(P, 'normal'), P, { a: 'block', b: 'hit:c' }), P);
    expect(snowOk(b, P, 'a', 'block')).toMatch('두 번'); expect(snowOk(b, P, 'b', 'hit:c')).toMatch('없어요'); expect(snowOk(b, P, 'c', 'block')).toBeNull(); expect(snowOk(b, P, 'c', 'hit:c')).not.toBeNull();
    expect(snowOk({ ...b, ammo: { ...b.ammo, a: AMMO_MAX } }, P, 'a', 'make')).not.toBeNull(); expect(snowOk(b, P, 'a', 'constructor')).not.toBeNull();
  });
  it('눈사람은 눈뭉치를 하나 녹이고, 눈보라부터는 저절로 하나씩 생긴다', () => {
    const b: Battle = { ...snowStart(P, 'normal'), out: { c: 1 }, hp: { a: 2, b: 2, c: 0 }, ammo: { a: 2, b: 1, c: 0 } };
    const r = snowShow(b, P, { a: 'make', b: 'make', c: 'melt:a' }); expect(r.ammo).toMatchObject({ a: 2, b: 2 }); expect(snowOk(b, P, 'c', 'hit:a')).not.toBeNull();
    expect(snowTurn({ ...b, turn: BLIZZARD - 1 }, P).ammo).toMatchObject({ a: 3, b: 2, c: 0 });
  });
  it('NPC 는 늘 할 수 있는 것만 고른다', () => {
    const lv: NpcLevel[] = ['easy', 'normal', 'hard'];
    for (let s = 0; s < 80; s++) { const p = picker(s); let b = snowStart(P, 'normal'); for (let t = 0; t < 14 && alive(b, P).length > 1; t++) { const v: Record<string, string> = {}; P.forEach((x, i) => { v[x] = snowNpc(b, P, x, lv[(i + s) % 3], p); expect(snowOk(b, P, x, v[x]), v[x]).toBeNull(); }); b = snowShow(b, P, v); for (const x of P) expect(b.ammo[x]).toBeGreaterThanOrEqual(0); b = snowTurn(b, P); } }
  });
});

describe('배틀 · 심판', () => {
  it('고른 것은 펼치기 전까지 나만 알고, 모두 고르면 바로 펼친다', () => {
    let st = start('snow'); const now = INTRO_MS + 1_000;
    st = act(st, 'a', { type: 'move', v: 'hit:b' }, now); st = act(st, 'a', { type: 'move', v: 'block' }, now); // 바꿀 수 있다
    expect(JSON.stringify(minigames.publicView(st))).not.toContain('block'); expect(minigames.publicView(st)).toMatchObject({ voted: { a: true } }); expect(minigames.privateView(st, 'a')).toMatchObject({ vote: 'block' }); expect(minigames.privateView(st, 'b')).toMatchObject({ vote: null });
    st = act(st, 'b', { type: 'move', v: 'hit:a' }, now); expect(minigames.tick(st, { now, seats: people })).toBeNull();
    st = act(st, 'c', { type: 'move', v: 'hit:a' }, now); st = wash(minigames.tick(st, { now: now + 100, seats: people })!);
    expect(st.bt.step).toBe('show'); expect(st.bt.moves).toEqual({ a: 'block', b: 'hit:a', c: 'hit:a' }); expect(st.votes).toEqual({}); expect(st.deadline).toBe(now + 100 + showMs('snow'));
    expect(minigames.apply(st, 'a', { type: 'move', v: 'make' }, { now: now + 200, seats: people })).toHaveProperty('error');
    st = wash(minigames.tick(st, { now: st.deadline, seats: people })!); expect(st.bt).toMatchObject({ turn: 2, step: 'pick' });
  });
  it('아무도 안 골라도 시간이 되면 펼치고, 언젠가 끝난다. 살아남은 사람이 1등', () => {
    for (const kind of ['ice', 'snow'] as const) for (const level of MINI_LEVELS) {
      let st = start(kind, people, level); expect(st.deadline - INTRO_MS).toBe(pickMs(level)); let now = INTRO_MS;
      for (let i = 0; i < 1_000 && st.phase === 'go'; i++) { now += 500; const r = minigames.tick(st, { now, seats: people }); if (r) st = wash(r); }
      expect(st.phase, kind).toBe('result'); for (const x of P) expect(st.rank[x]).toBe(1 + P.filter((y) => battleValue(st.bt, y) > battleValue(st.bt, x)).length);
    }
  });
  it('자리를 비운 사람은 대신 골라 주고 「대리」 표시', () => {
    const seats = [seat('a'), seat('b', { awayMs: 60_000 }), seat('c')]; let st = start('ice', seats); for (let now = INTRO_MS; now < INTRO_MS + 5_000; now += 500) { const r = minigames.tick(st, { now, seats }); if (r) st = wash(r); }
    expect(st.voted.b).toBe(true); expect(st.proxy.b).toBe(true); expect(st.voted.a).toBeUndefined();
  });
});

describe('🌠 운석 전쟁', () => {
  it('모두 같은 긴 코스. 날아온 운석은 나를 노리고, 비키면 피할 수 있다', () => {
    for (const lv of MINI_LEVELS) { const c = warCourse(9, lv, WAR_MS, 3); expect(warCourse(9, lv, WAR_MS, 3)).toEqual(c); expect(c.rocks.every((r, i) => i === 0 || c.rocks[i - 1].t <= r.t)).toBe(true); expect(Math.max(...c.rocks.map((r) => r.t))).toBeGreaterThan(WAR_MS - 6_000); expect(new Set(c.rocks.map((r) => r.id)).size).toBe(c.rocks.length); }
    for (const p of [1, 2] as const) {
      const play = (x: number) => { const c = { rocks: [], waves: [], ms: WAR_MS, hearts: 3 }; const run = startMeteor(c); stepMeteor(run, c, { x: 50, y: 106 }, 1_000); addShot(c, run, p, 1_000); stepMeteor(run, c, { x, y: 106 }, 9_000); return run.hits; };
      expect(play(50)).toBeGreaterThan(0); expect(play(p === 1 ? 70 : 13)).toBe(0);
    }
    const c = { rocks: [], waves: [], ms: WAR_MS, hearts: 3 } as ReturnType<typeof warCourse>; const run = startMeteor(c); addShot(c, run, 1, 0); expect(c.rocks[0].t).toBe(WARN_MS); expect(c.rocks[0].x).toBeLessThan(FIELD_W);
  });
  it('산 사람은 별로, 탈락한 사람은 골라서 던진다. 너무 자주는 못 던진다', () => {
    let st = start('war'); const t0 = st.goAt;
    st = act(st, 'a', { type: 'throw' }, t0 + 9_000); expect(st.bt.shots).toHaveLength(1); expect(st.bt.shots[0]).toMatchObject({ by: 'a', p: 2 }); expect(['b', 'c']).toContain(st.bt.shots[0].to);
    expect(minigames.apply(st, 'a', { type: 'throw' }, { now: t0 + 9_500, seats: people })).toHaveProperty('error');
    st = act(st, 'b', { type: 'hurt', v: 1 }, t0 + 10_000); expect(st.bt.hp.b).toBe(1); st = act(st, 'b', { type: 'hurt', v: 3 }, t0 + 10_100); expect(st.bt.hp.b).toBe(1); // 늘지는 않는다
    st = act(st, 'b', { type: 'out', v: 999_999 }, t0 + 12_000); expect(st.bt.out.b).toBe(12_000); expect(isOut(st.bt, 'b')).toBe(true);
    expect(minigames.apply(st, 'b', { type: 'throw', to: 'b' }, { now: t0 + 13_000, seats: people })).toHaveProperty('error');
    st = act(st, 'b', { type: 'throw', to: 'c' }, t0 + 13_000); expect(st.bt.shots[1]).toMatchObject({ by: 'b', to: 'c', p: 1 }); expect(typeof warThrow(st.bt, P, 'b', 'c', t0 + 13_000 + GHOST_REST_MS / 2, picker(1))).toBe('string');
    expect(minigames.tick(st, { now: t0 + 14_000, seats: people })).toBeNull();
    st = act(st, 'c', { type: 'out', v: 20_000 }, t0 + 20_100); st = wash(minigames.tick(st, { now: t0 + 20_500, seats: people })!); expect(st.phase).toBe('result'); expect(st.rank).toEqual({ a: 1, c: 2, b: 3 });
  });
  it('NPC 끼리도 끝나고, 숨은 시각은 공개되지 않는다', () => {
    const seats = [seat('a'), ...(['easy', 'normal', 'hard'] as NpcLevel[]).map((n) => seat(n, { isNpc: true, npcLevel: n }))]; let st = start('war', seats); expect(JSON.stringify(minigames.publicView(st))).not.toContain('npcDue');
    for (let now = INTRO_MS; st.phase === 'go' && now < INTRO_MS + WAR_MS + 9_000; now += 500) { const r = minigames.tick(st, { now, seats }); if (r) st = wash(r); }
    expect(st.phase).toBe('result'); expect(st.rank.a).toBe(1); expect(st.bt.shots.length).toBeGreaterThan(2);
  });
});

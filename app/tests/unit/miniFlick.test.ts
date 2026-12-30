// ⚫ 알까기: 알을 놓는 자리 · 부딪힘 · 떨어짐 · 판 깎기 · 훈수꾼, 그리고 심판이 하는 일(몰래 고르기 · 한꺼번에 튕기기 · 대신 하기).
import { describe, expect, it } from 'vitest';
import { EMPTY_BATTLE, alive, battleOver, battleValue, flickNpc, flickOk, flickShow, flickStart, flickTurn, isOut, pickMs, type Battle } from '../../src/engine/mini/battle';
import { CUT, FLICK_TURNS, HALF, IRON, KNOCK_R, RAD, READY_MS, REST_MS, SR, angleOf, cutTurn, flickMs, flickText, readFlick, readKnock, reachOf, rollAt, rollOf, sight, stonesFor, stonesOf, wayOf } from '../../src/engine/mini/flick';
import { AIM_GRACE_MS } from '../../src/engine/mini/siege';
import { picker } from '../../src/engine/mini/pick';
import { KINDS, MINI_LEVELS, SOLO_KINDS, groupOf } from '../../src/engine/miniMath';
import { INTRO_MS, minigames, type MiniAction, type MiniState } from '../../src/engine/minigames';
import { AWAY_PROXY_MS, isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const P = ['a', 'b', 'c'];
const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const npc = (id: string, n: NpcLevel) => seat(id, { isNpc: true, npcLevel: n });
const people = P.map((x) => seat(x));
const wash = (s: MiniState) => minigames.normalize(JSON.parse(JSON.stringify(s)));
const start = (seats = people, level: MiniState['s']['level'] = 'normal', seed = 5) => wash(minigames.tick(minigames.init({ twist: 'off', pick: 'flick', rounds: 1, level }, { now: 0, seats }, seed), { now: INTRO_MS, seats })!);
const act = (st: MiniState, who: string, a: MiniAction, now: number, seats = people) => { const r = minigames.apply(st, who, a, { now, seats }); if (isError(r)) throw new Error(r.error); return wash(r); };
/** 손으로 놓은 판: a 왼쪽 · b 오른쪽 · c 위 */
const table = (stones: string[], o: Partial<Battle> = {}): Battle => ({ ...EMPTY_BATTLE, turn: 1, rad: RAD, cut: RAD, stones, hp: Object.fromEntries(P.map((x, i) => [x, stones.filter((s) => s.startsWith(`${i}:`)).length])), ...o });
const go = (b: Battle, v: Record<string, string>, s = 1) => flickShow(b, P, v, picker(s));
const f = (n: number, a: number, pow: number, iron = false) => flickText({ n, a, pow, iron });

describe('⚫ 판과 알', () => {
  it('둘이든 여덟이든 모두 가장자리에서 똑같이 멀고, 겹친 알이 없다', () => {
    for (const lv of MINI_LEVELS) for (let n = 2; n <= 8; n++) for (let s = 0; s < 12; s++) {
      const Q = Array.from({ length: n }, (_, i) => `p${i}`); const b = flickStart(Q, lv, picker(s)); const S = stonesOf(Q, b.stones); const m = stonesFor(lv, n); expect(S).toHaveLength(n * m); expect(b.turn).toBe(1);
      const far = Q.map((x) => S.filter((q) => q.by === x).map((q) => Math.hypot(q.x, q.y)).sort((u, v) => u - v)); for (const d of far) { expect(d).toHaveLength(m); d.forEach((v, i) => expect(Math.abs(v - far[0][i])).toBeLessThan(0.05)); expect(Math.max(...d)).toBeLessThan(RAD - SR); }
      for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) expect(Math.hypot(S[i].x - S[j].x, S[i].y - S[j].y), `${lv} ${n}명`).toBeGreaterThan(SR * 2);
    }
  });
  it('반 도씩의 방향이 고르고, 힘 100이면 판을 가로지른다', () => {
    for (let a = 0; a < HALF; a += 7) { const w = wayOf(a); expect(Math.hypot(w.x, w.y)).toBeCloseTo(1, 6); expect(angleOf(w.x, w.y)).toBe(a); } expect(wayOf(180).y).toBeCloseTo(1, 6); expect(reachOf(100)).toBeGreaterThan(RAD * 2); expect(reachOf(20)).toBeLessThan(10);
  });
});

describe('⚫ 튕기고 부딪히기', () => {
  it('정면으로 맞으면 내 알은 서고 남의 알이 떨어진다. 떨어뜨린 수를 센다', () => {
    const r = go(table(['0:0:0:0', '0:1:-30:20', '1:0:30:0', '1:1:0:-30', '2:0:0:30']), { a: f(0, 0, 90) }); expect(r.hp).toEqual({ a: 2, b: 1, c: 1 }); expect(r.fx).toEqual({ b: -1 }); expect(r.soak).toEqual({ a: 1 }); expect(r.drops).toHaveLength(1); expect(r.taps.length).toBeGreaterThan(0);
    const me = stonesOf(P, r.after).find((s) => s.by === 'a' && s.n === 0)!; expect(me.x).toBeGreaterThan(15); expect(me.x).toBeLessThan(28); expect(Math.abs(me.y)).toBeLessThan(0.5); expect(flickTurn(r, 'normal').stones).toEqual(r.after);
  });
  it('너무 세면 내 알도 떨어지고, 아무도 안 튕기면 그대로다', () => {
    const b = table(['0:0:0:0', '0:1:-30:20', '1:0:0:30', '2:0:0:-30']); const r = go(b, { a: f(0, 0, 100) }); expect(r.hp.a).toBe(1); expect(r.soak).toEqual({});
    const none = go(b, {}); expect(none.after).toEqual(b.stones); expect(none.rolls).toEqual([]); expect(none.moves).toEqual({}); expect(none.len).toBe(READY_MS + REST_MS);
  });
  it('한꺼번에 튕긴다: 마주 달려온 알은 가운데서 부딪혀 되돌아간다', () => {
    const r = go(table(['0:0:-30:0', '1:0:30:0', '2:0:0:30']), { a: f(0, 0, 70), b: f(0, 360, 70) }); const S = stonesOf(P, r.after); expect(S.find((s) => s.by === 'a')!.x).toBeLessThan(-8); expect(S.find((s) => s.by === 'b')!.x).toBeGreaterThan(8); expect(r.fx).toEqual({});
  });
  it('무쇠알은 더 멀리 밀어내고, 한 번 쓰면 못 쓴다', () => {
    const b = table(['0:0:-20:0', '1:0:0:0', '2:0:0:35']); const x = (iron: boolean) => stonesOf(P, go(b, { a: f(0, 0, 42, iron) }).after).find((s) => s.by === 'b')!.x; expect(x(true)).toBeGreaterThan(x(false) * 1.25); expect(IRON).toBeGreaterThan(1);
    const r = go(b, { a: f(0, 0, 60, true) }); expect(r.iron).toEqual({ a: true }); expect(flickOk(flickTurn(r, 'normal'), P, 'a', f(0, 0, 60, true))).toMatch('한 번만'); expect(flickOk(flickTurn(r, 'normal'), P, 'a', f(0, 0, 60))).toBeNull();
  });
  it('적어 준 길을 틀면 심판이 셈한 자리에 똑같이 선다', () => {
    for (let s = 0; s < 40; s++) {
      const Q = ['a', 'b', 'c', 'd', 'e']; const p = picker(s); const b = flickStart(Q, 'normal', p); const v = Object.fromEntries(Q.map((x) => [x, flickNpc(b, Q, x, 'easy', p)])); const r = JSON.parse(JSON.stringify(flickShow(b, Q, v, p))) as Battle; const S = stonesOf(Q, r.stones); const gone = new Set(r.drops.map((d) => Number(d.split(':')[0]))); const rest: string[] = [];
      S.forEach((q, i) => { const mine = r.rolls.map(rollOf).filter((o) => o.i === i); const last = mine[mine.length - 1]; const at = last ? rollAt(last, 99_000) : q; if (!gone.has(i)) rest.push(`${Q.indexOf(q.by)}:${q.n}:${Math.round(at.x * 100) / 100}:${Math.round(at.y * 100) / 100}`);
        // 조각과 조각이 이어진다: 앞 조각의 끝이 다음 조각의 처음
        for (let k = 1; k < mine.length; k++) { const e = rollAt(mine[k - 1], mine[k].t0); expect(Math.hypot(e.x - mine[k].x, e.y - mine[k].y)).toBeLessThan(0.02); } });
      expect(rest.sort()).toEqual([...r.after].sort()); expect(JSON.stringify(r.rolls)).not.toMatch(/NaN|null|Infinity/); expect(r.rolls.length).toBeLessThan(240);
    }
  });
});

describe('⚫ 깎이는 판과 훈수꾼', () => {
  it('정해진 차례부터 깎이고, 밖에 남은 알은 떨어진다', () => {
    for (const lv of MINI_LEVELS) { let b = flickStart(P, lv, picker(3)); for (let t = 1; t <= FLICK_TURNS; t++) { expect(b.turn).toBe(t); expect(b.cut).toBe(t >= cutTurn(lv) ? b.rad - CUT : b.rad); b = flickTurn({ ...go(b, {}), hp: b.hp, out: {} }, lv); } expect(b.rad).toBeGreaterThan(SR); }
    const r = go(table(['0:0:0:0', '1:0:48:0', '1:1:0:20', '2:0:-10:-10'], { cut: 45 }), {}); expect(r.hp.b).toBe(1); expect(r.drops).toHaveLength(1); expect(r.soak).toEqual({});
  });
  it('훈수꾼이 두드리면 가까운 알이 밀려나고, 한 번 쉰다. 떨어뜨린 수에는 안 들어간다', () => {
    const b = table(['0:0:47:0', '0:1:-20:0', '1:0:0:20'], { out: { c: 1 }, hp: { a: 2, b: 1, c: 0 } }); const r = go(b, { c: 'k:40:0' }); expect(r.hp.a).toBe(1); expect(r.soak).toEqual({}); expect(r.tired).toEqual({ c: true }); expect(stonesOf(P, r.after).find((s) => s.by === 'b')).toMatchObject({ x: 0, y: 20 });
    const n = flickTurn(r, 'normal'); expect(flickOk(n, P, 'c', 'k:0:0')).toMatch('쉬어요'); expect(go(n, { c: 'k:0:18' }).rolls).toEqual([]); expect(flickOk(flickTurn(go(n, {}), 'normal'), P, 'c', 'k:0:0')).toBeNull(); expect(KNOCK_R).toBeLessThan(RAD / 2); expect(flickOk(b, P, 'c', f(0, 0, 50))).not.toBeNull(); expect(flickOk(b, P, 'a', 'k:0:0')).not.toBeNull();
  });
  it('남은 사람이 다 같이 떨어지면 알 하나씩 도로 올려서 이어 한다', () => {
    for (let s = 0; s < 20; s++) { const r = go(table(['0:0:40:0', '1:0:-40:0', '2:0:0:40']), { a: f(0, 0, 100), b: f(0, 360, 100), c: f(0, 180, 100) }, s); expect(alive(r, P)).toEqual(P); expect(r.hp).toEqual({ a: 1, b: 1, c: 1 }); const S = stonesOf(P, r.after); expect(S).toHaveLength(3); for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(Math.hypot(S[i].x - S[j].x, S[i].y - S[j].y)).toBeGreaterThan(SR * 2); }
  });
  it('이상한 값은 안 받는다', () => {
    const b = table(['0:0:0:0', '1:0:20:0', '2:0:0:20']); for (const v of ['', '0', '0:720:50:0', '0:0:5:0', '0:0:101:0', '0:0:50:2', '3:0:50:0', '0:-1:50:0', 'constructor', '0:0:5e1:0', '0:0:50:0:1']) expect(flickOk(b, P, 'a', v), v).not.toBeNull();
    expect(readFlick('0:719:100:1')).toEqual({ n: 0, a: 719, pow: 100, iron: true }); expect(readKnock('k:49:49', 50)).toBeNull(); expect(readKnock('k:-30:20', 50)).toEqual({ x: -30, y: 20 });
  });
  it('겨눈 길은 처음 닿는 알에서 멈추고, 밀려날 쪽을 알려 준다', () => {
    const S = stonesOf(P, ['0:0:0:0', '1:0:30:0', '2:0:40:1']); const v = sight(S, S[0], 0, 100, 130); expect(v.hit?.by).toBe('b'); expect(v.d).toBeCloseTo(30 - SR * 2, 3); expect(v.push!.x).toBeCloseTo(1, 3); expect(sight(S, S[0], 360, 100, 130).hit).toBeNull(); expect(sight(S, S[0], 0, 100, 10)).toMatchObject({ d: 10, hit: null });
  });
});

describe('⚫ 심판', () => {
  it('배틀 갈래에 있고, 폰 하나 모드에는 없다', () => { expect(KINDS).toContain('flick'); expect(groupOf('flick')).toBe('battle'); expect(SOLO_KINDS).not.toContain('flick'); });
  it('겨눈 것은 모두 준비할 때까지 나만 알고, 다 되면 한꺼번에 튕긴다', () => {
    let st = start(); const t = st.phaseAt + 1_000; expect(st.deadline - st.phaseAt).toBe(flickMs('normal') + AIM_GRACE_MS); expect(pickMs('normal', 'flick')).toBe(flickMs('normal') + AIM_GRACE_MS);
    st = act(st, 'a', { type: 'move', v: '0:123:77:1' }, t); st = act(st, 'a', { type: 'move', v: '1:234:66:0' }, t); st = act(st, 'b', { type: 'move', v: '2:345:55:0' }, t);
    const pub = JSON.stringify(minigames.publicView(st)); for (const s of ['234:66', '345:55', '123:77']) expect(pub).not.toContain(s); expect(st.bt.iron).toEqual({}); expect(minigames.publicView(st)).toMatchObject({ voted: { a: true, b: true } }); expect(minigames.privateView(st, 'a')).toMatchObject({ vote: '1:234:66:0' }); expect(JSON.stringify(minigames.privateView(st, 'c'))).not.toContain('234');
    expect(minigames.tick(st, { now: t + 100, seats: people })).toBeNull(); st = act(st, 'c', { type: 'move', v: '0:10:50:0' }, t); st = wash(minigames.tick(st, { now: t + 200, seats: people })!); expect(st.bt.step).toBe('show'); expect(Object.keys(st.bt.moves).sort()).toEqual(P); expect(st.deadline - st.phaseAt).toBe(st.bt.len); expect(st.votes).toEqual({});
    expect(isError(minigames.apply(st, 'a', { type: 'move', v: '0:1:50:0' }, { now: t + 300, seats: people }))).toBe(true); const n = wash(minigames.tick(st, { now: st.deadline, seats: people })!); expect(n.bt.step).toBe('pick'); expect(n.bt.turn).toBe(2); expect(n.bt.stones).toEqual(st.bt.after); expect(n.bt.after).toEqual([]);
  });
  it('시간이 다 되면 안 고른 사람은 가만히 있고, 자리를 비우면 대리가 튕긴다', () => {
    let st = start(); st = wash(minigames.tick(st, { now: st.deadline, seats: people })!); expect(st.bt.step).toBe('show'); expect(st.bt.moves).toEqual({});
    const away = [people[0], people[1], seat('c', { awayMs: AWAY_PROXY_MS + 1 })]; let q = start(); let now = q.phaseAt; for (let i = 0; i < 30 && !q.voted.c; i++) { now += 500; q = wash(minigames.tick(q, { now, seats: away }) ?? q); } expect(q.voted.c).toBe(true); expect(q.proxy.c).toBe(true);
  });
  it('NPC 는 남이 겨눈 것을 못 본다: 남의 표를 바꿔도 하는 일이 같다', () => {
    const seats = [seat('a'), npc('b', 'hard'), npc('c', 'normal')]; const run = (v: string) => { let st = start(seats, 'normal', 9); st = act(st, 'a', { type: 'move', v }, st.phaseAt + 100, seats); let now = st.phaseAt; for (let i = 0; i < 20 && st.bt.step === 'pick'; i++) { now += 500; st = wash(minigames.tick(st, { now, seats }) ?? st); } return [st.bt.moves.b, st.bt.moves.c]; };
    expect(run('0:0:100:0')).toEqual(run('1:400:20:1')); expect(run('0:0:100:0').every((v) => readFlick(v))).toBe(true);
  });
  it('NPC 가 고른 것은 늘 받을 수 있고, 어려운 NPC 가 쉬운 NPC 를 더 자주 이긴다', () => {
    let hard = 0; let easy = 0; let turns = 0; const N = 30;
    for (let s = 0; s < N; s++) {
      const Q = s % 2 ? ['e', 'h'] : ['h', 'e']; const p = picker(s * 31 + 7); let b = flickStart(Q, 'normal', p); for (;;) { const v = Object.fromEntries(Q.map((x) => [x, flickNpc(b, Q, x, x === 'h' ? 'hard' : 'easy', p)])); for (const x of Q) expect(flickOk(b, Q, x, v[x])).toBeNull(); b = flickShow(b, Q, v, p); turns++; if (battleOver('flick', b, Q)) break; b = flickTurn(b, 'normal'); }
      const [h, e] = [battleValue(b, 'h'), battleValue(b, 'e')]; if (h > e) hard++; else if (e > h) easy++;
    }
    expect(hard).toBeGreaterThan(easy * 2); expect(turns / N).toBeGreaterThan(3); expect(turns / N).toBeLessThan(FLICK_TURNS);
  });
  it('여덟이 끝까지: 늘 끝나고, 순위가 나오고, 한 번에 보내는 길이 짧다', () => {
    const seats = Array.from({ length: 8 }, (_, i) => npc(`n${i}`, (['easy', 'normal', 'hard'] as const)[i % 3])); for (const lv of MINI_LEVELS) { let st = start(seats, lv, 4); let now = st.phaseAt; while (st.phase === 'go' && now < 400_000) { now += 500; const n = minigames.tick(st, { now, seats }); if (n) { st = wash(n); expect(JSON.stringify(st.bt.rolls).length).toBeLessThan(6_000); } } expect(st.phase).toBe('result'); expect(Object.keys(st.rank)).toHaveLength(8); expect(st.participants.some((x) => !isOut(st.bt, x))).toBe(true); expect(now).toBeLessThan(200_000); }
  });
});

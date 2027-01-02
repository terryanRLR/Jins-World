// 온 가족 말판 여행: 말판 · 사건 · 도구 · 흐름 · 나갔다 오기 · 놀이를 안에서 돌리기
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { GAMES } from '../../src/engine/registry';
import { boardOf, innerOf, lateTrip, ranks, setSubs, trip, type TripState } from '../../src/engine/trip';
import { tripAwards } from '../../src/engine/trip/awards';
import { EVS, ITEMS, SKIES, TRAPS, evOf, fillText } from '../../src/engine/trip/events';
import { LANDS, LEN, MIDDLE, back, walk, type TripLen } from '../../src/engine/trip/map';
import { isError, type BaseState, type Ctx, type SeatInfo } from '../../src/engine/types';
import type { TripAction } from '../../src/engine/trip/types';
import { describe as tell } from '../../src/ui/summary';
import { snapText, wordsOf } from '../../src/ui/trip/words';
import type { View } from '../../src/ui/trip/scene';
import { RIDES, SHOWS } from '../../src/ui/trip/shows';

const G = GAMES.trip;
const seat = (id: string, npc = false, more: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: npc, role: 'player', awayMs: 0, brb: false, ...(npc ? { npcLevel: 'normal' as const } : { uid: `u-${id}` }), ...more }) as SeatInfo;
/** 심판처럼: 0.5초마다 재고, 상태는 Firebase 를 거친 것처럼 빈 것이 사라졌다가 채워진다 */
const wire = (v: unknown): unknown => { if (v === null || v === undefined) return undefined; if (Array.isArray(v)) { const l = v.map(wire); return l.length ? l.map((x) => x ?? null) : undefined; } if (typeof v === 'object') { const e = Object.entries(v as object).map(([k, x]) => [k, wire(x)] as const).filter(([, x]) => x !== undefined); return e.length ? Object.fromEntries(e) : undefined; } return v; };
class Sim {
  now = 1_000; st: TripState; n = 0; host = 'a';
  constructor(public seats: SeatInfo[], set: object = {}, seed = 7) { this.st = G.init({ ...(G.defaultSettings as object), ...set }, this.ctx(), seed) as TripState; }
  ctx(): Ctx { return { now: this.now, seats: this.seats, chips: {}, host: this.host } as Ctx; }
  step(ms = 500) { this.now += ms; const r = G.tick(this.st, this.ctx()); if (r) { this.st = r as TripState; if (++this.n % 5 === 0) this.st = G.normalize(wire(this.st)) as TripState; } return r; }
  until(f: (s: TripState) => boolean, most = 20_000, on?: () => void) { for (let i = 0; i < most; i++) { if (f(this.st)) return true; on?.(); this.step(); } return f(this.st); }
  act(s: string, a: TripAction | object) { const r = G.apply(this.st, s, a as never, this.ctx()); if (isError(r)) return r.error; this.st = r as TripState; return ''; }
}
const npcs = (n: number) => 'abcdefgh'.slice(0, n).split('').map((x) => seat(x, true));

describe('말판', () => {
  it('길이와 사람 수마다: 길이 이어지고, 모든 칸에서 도착까지 갈 수 있고, 이웃 고장이 겹치지 않는다', () => {
    for (const len of Object.keys(LEN) as TripLen[]) for (const crowd of [2, 4, 8]) for (let seed = 1; seed < 40; seed++) {
      const b = boardOf(seed, len, crowd); expect(b.lands[0]).toBe('town'); expect(b.lands[b.lands.length - 1]).toBe('goal'); expect(new Set(b.lands).size).toBe(b.lands.length); expect(b.lands).toHaveLength(LEN[len].lands + 1);
      for (const s of b.spots) { if (s.i === b.goal) { expect(s.next).toEqual([]); continue; } expect(s.next.length).toBe(s.k === 'fork' ? 2 : 1); expect(Math.min(...s.next.map((n) => b.spots[n].left))).toBeLessThan(s.left); if (s.k === 'ride') expect(b.spots[s.to!].left).toBeLessThan(s.left); expect(walk(b, s.i, 200, 1).path.at(-1) ?? s.i).toBeGreaterThan(s.i - 1); }
      for (const k of ['play', 'boom', 'gift', 'ride'] as const) expect(b.spots.some((s) => s.k === k), `${len} ${seed} ${k}`).toBe(true);
    }
  });
  it('갈림길에서 멈추고, 고르면 이어 간다. 뒤로 가면 처음에서 선다', () => {
    const b = boardOf(3, 'normal', 4); const fork = b.spots.find((s) => s.k === 'fork')!; const r = walk(b, b.spots[fork.i].prev, 4); expect(r.path.at(-1)).toBe(fork.i); expect(r.rest).toBe(3);
    const f = walk(b, fork.i, 3, 0).path; const s = walk(b, fork.i, 3, 1).path; expect(f[0]).not.toBe(s[0]); expect(back(b, 2, 9)).toEqual([1, 0]);
  });
  it('모든 고장에 아차 둘 · 간식 · 탈것 그림이 있다', () => { for (const id of ['town', ...MIDDLE, 'goal'] as const) { expect(TRAPS[id]).toHaveLength(2); expect(LANDS[id].snack.length).toBeGreaterThan(0); if (id !== 'goal') expect(RIDES[LANDS[id].ride], id).toBeTypeOf('function'); } });
});

describe('글', () => {
  it('사건마다 글이 다 있고, 그림 이름이 맞고, 받침에 맞는 조사가 붙는다', () => {
    expect(new Set(EVS.map((e) => e.id)).size).toBe(EVS.length); for (const e of EVS) { expect(e.res.length).toBeGreaterThan(0); if (e.show) expect(SHOWS[e.show], e.id).toBeTypeOf('function'); for (const t of [e.say, ...e.res]) expect(fillText(t, { me: '아빠', to: '삼촌', n: 3 })).not.toMatch(/[{}?]{2}|\{/); }
    expect(fillText('{me이} {to을} {me와} {to은}', { me: '아빠', to: '삼촌' })).toBe('아빠가 삼촌을 아빠와 삼촌은'); expect(fillText('{n이}', { n: 3 })).toBe('3이');
  });
  it('놓친 일 요약과 사진 글', () => { expect(tell({ at: 1, kind: 'tev', seats: ['a'], n: 0 }, { a: '아빠' })).toBe('🌠 아빠: 별똥별'); expect(tell({ at: 1, kind: 'tripwin', seats: ['a'], n: 40 }, { a: '아빠' })).toContain('40장'); expect(snapText('ride:sea', '아빠')).toBe('하늘 나는 고래에 탄 아빠'); expect(snapText('ev:whirl', '아빠', '엄마')).toBe('장난꾸러기 회오리, 아빠와 엄마'); });
});

describe('진짜 놀이로', () => {
  it('NPC 넷과 여덟이 끝까지 여행한다', () => { for (const [n, len, seed] of [[4, 'normal', 5], [8, 'short', 6]] as const) { const g = new Sim(npcs(n), { len }, seed); expect(g.until((s) => s.phase === 'final', 12_000), `${n}명 ${g.st.step} ${g.st.sub?.game}`).toBe(true); expect(g.st.plays.every((p) => Object.keys(p.p).length > 0)).toBe(true); expect(g.now / 60_000).toBeLessThan(45); } }, 60_000);
  it('쉬는 시간: 게임이 서고, 돌아오면 이어진다', () => { const g = new Sim([seat('a'), seat('b', true)], {}, 3); g.until((s) => s.step === 'turn' && s.turn === 'a'); expect(g.act('a', { type: 'rest', why: 'toilet' })).toBe(''); expect(g.until((s) => !!(s as unknown as { pause?: { now?: unknown } }).pause?.now, 100)).toBe(true); });
});

describe('가짜 놀이로 여행 전체', () => {
  // 놀이는 2초 만에 끝나는 가짜로 (진짜 놀이는 아래에서)
  const real: Record<string, never> = {}; const fake = (id: string) => ({ id, title: id, defaultSettings: {}, rulesVersion: 1, init: (_s: unknown, ctx: Ctx, seed: number) => ({ game: id, phase: 'play', phaseAt: ctx.now, round: 1, log: [], s: { shop: 'cook' }, participants: ctx.seats.filter((x) => x.role === 'player').map((x) => x.id), days: [], seed }), apply: (st: BaseState, s: string, a: { type: string }) => (a.type === 'hit' ? { ...st, hit: s } : { error: '?' }), tick: (st: { phaseAt: number; phase: string; participants: string[]; seed: number }, ctx: Ctx) => (ctx.now - st.phaseAt > 2_000 ? { ...st, phase: 'final', points: Object.fromEntries(st.participants.map((x, i) => [x, (st.seed * (i + 3)) % 11])) } : null), publicView: (st: object) => { const { seed: _x, ...r } = st as { seed: number }; return r; }, privateView: () => null, normalize: (st: object) => ({ participants: [], log: [], days: [], s: { shop: 'cook' }, ...st }) }) as never;
  const ids = ['dice', 'onecard', 'thief', 'sevens', 'yut', 'chosung', 'bingo', 'dots', 'kart', 'bloom', 'bunsik', 'minigames'];
  beforeAll(() => { for (const id of ids) real[id] = fake(id); setSubs(real); });

  it('길이 · 사람 수마다 끝까지 가고, 사진은 음수가 안 되고, 거의 모든 사건이 나온다', () => {
    const seen = new Set<string>(); const skies = new Set<string>();
    for (const len of Object.keys(LEN) as TripLen[]) for (const n of [2, 3, 5, 8]) for (let seed = 1; seed <= 6; seed++) {
      const g = new Sim(npcs(n), { len }, seed * 91 + n); let plays = 0; let turns = 0; let was = -1;
      const ok = g.until((s) => s.phase === 'final', 20_000, () => {
        const v = G.publicView(g.st) as View; for (const s of g.st.participants) { expect(g.st.ph[s]).toBeGreaterThanOrEqual(0); expect(boardOf(g.st.seed, len, g.st.crowd).spots[g.st.pos[s]]).toBeTruthy(); expect((g.st.bag[s] ?? []).length).toBeLessThanOrEqual(2); }
        if (g.st.step === 'card' && g.st.sc.k === 'event') seen.add(g.st.sc.id!); skies.add(g.st.sky); if (g.st.turnNo !== was) { was = g.st.turnNo; turns++; }
        for (const open of [false, true]) { const w = wordsOf(v, (x) => x.toUpperCase(), 'a', open); expect(`${w.t}${w.say ?? ''}${w.res ?? ''}`, `${g.st.step} ${g.st.sc.k} ${g.st.sc.id}`).not.toMatch(/undefined|\{|NaN/); if (!['next', 'tally', 'play', 'over', 'end', 'wait'].includes(g.st.step)) expect(w.t, `${g.st.step} ${g.st.sc.k}`).not.toBe(''); }
      });
      expect(ok, `${len} ${n}명 ${seed}`).toBe(true); plays = g.st.plays.length; expect(plays).toBeGreaterThanOrEqual(1); expect(g.st.round).toBeLessThanOrEqual(LEN[len].days); expect(turns).toBeGreaterThan(n * 2); expect(g.st.goal.length).toBe(n); expect(Object.keys(g.st.points)).toHaveLength(n); expect(tripAwards(g.st, g.st.participants)).toHaveLength(n); expect(g.st.plays.at(-1)!.x ?? 2).toBe(2);
    }
    expect(seen.size).toBeGreaterThan(EVS.length - 6); expect(skies.size).toBe(Object.keys(SKIES).length);
  });

  it('상대 방해를 끄면 남에게 해로운 사건과 도구가 안 나온다', () => { for (let seed = 1; seed <= 25; seed++) { const g = new Sim(npcs(5), { hinder: 'off' }, seed); g.until((s) => s.phase === 'final', 20_000, () => { if (g.st.sc.k === 'event') expect(evOf(g.st.sc.id)?.hinder, g.st.sc.id).toBeFalsy(); for (const b of Object.values(g.st.bag)) for (const i of b ?? []) expect(ITEMS[i].hinder).toBeFalsy(); if (g.st.step === 'move' && g.st.sc.k !== 'walk') for (const s of Object.keys(g.st.sc.mv ?? {})) { const p = g.st.sc.mv![s]; const B = boardOf(g.st.seed, g.st.s.len, g.st.crowd); if (s !== g.st.turn) { const far = (i: number) => B.spots[i].r + B.spots[i].u; expect(far(p.at(-1)!)).toBeGreaterThanOrEqual(far(p[0])); } } }); expect(g.st.phase).toBe('final'); } });

  const family = () => new Sim([seat('a'), seat('b'), seat('c', true), seat('d', true)], {}, 11);
  const ended = (g: Sim) => g.st.phase === 'final';
  const myTurn = (g: Sim, s: string) => g.until((x) => x.step === 'turn' && x.turn === s);
  it('내 차례에만 굴릴 수 있고, 안 굴리면 시간이 다 되어 대신 굴린다', () => {
    const g = family(); expect(myTurn(g, 'a')).toBe(true); expect(g.act('b', { type: 'trip', do: 'roll' })).toBe('내 차례가 아니에요'); const at = g.now; const no = g.st.turnNo; g.until((s) => s.step !== 'turn' || s.turnNo !== no); expect(g.now - at).toBeGreaterThan(17_000); expect(g.st.sc.k).toBe('roll');
    expect(myTurn(g, 'b')).toBe(true); expect(g.act('b', { type: 'trip', do: 'roll' })).toBe(''); expect(['roll', 'fair']).toContain(g.st.sc.k); expect(g.act('b', { type: 'trip', do: 'roll' })).toBe('내 차례가 아니에요');
  });
  it('응원권: 굴린 사람이 받은 만큼 (다섯 장까지) 나도 받고 권이 준다', () => {
    for (let seed = 1; seed < 9; seed++) { const g = new Sim([seat('a'), seat('b'), seat('c', true)], {}, seed); myTurn(g, 'a'); expect(g.act('b', { type: 'trip', do: 'cheer' })).toBe(''); expect(g.act('b', { type: 'trip', do: 'cheer' })).not.toBe(''); expect(g.act('a', { type: 'trip', do: 'cheer' })).not.toBe(''); expect(g.st.tk.b).toBe(2); g.act('a', { type: 'trip', do: 'roll' }); const no = g.st.turnNo; let paid = -1; g.until((s) => s.turnNo !== no || (s.step === 'card' && s.sc.k === 'cheer')); if (g.st.sc.k === 'cheer') paid = g.st.sc.n ?? 0; expect(paid).toBeGreaterThanOrEqual(0); expect(paid).toBeLessThanOrEqual(5); if (paid) expect(g.st.sc.d!.b).toBe(paid); }
  });
  it('도구: 콕 주사위는 고른 수만큼, 날개 신발은 셋 더, 쌍둥이는 둘, 자리 바꾸기는 우산이 막는다', () => {
    const g = family(); myTurn(g, 'a'); g.st.sky = 'sun'; g.st.bag.a = ['pick', 'wing']; expect(g.act('a', { type: 'trip', do: 'roll', i: 'pick', n: 4 })).toBe(''); expect(g.st.sc.dice).toEqual([4]); expect(g.st.bag.a).toEqual(['wing']);
    myTurn(g, 'a'); g.st.sky = 'sun'; g.st.pos.a = 1; g.st.bag.a = ['wing']; g.act('a', { type: 'trip', do: 'roll', i: 'wing' }); expect(g.st.sc.plus).toBe(3);
    const h = family(); myTurn(h, 'a'); h.st.sky = 'sun'; h.st.pos = { a: 1, b: 6, c: 3, d: 3 }; h.st.bag = { a: ['swap', 'twin'], b: ['umb'], c: [], d: [] }; h.act('a', { type: 'trip', do: 'roll', i: 'swap', who: 'b' }); expect(h.st.sc.k).toBe('umb'); expect(h.st.pos).toMatchObject({ a: 1, b: 6 }); expect(h.st.bag.b).toEqual([]); h.until((s) => s.step === 'turn'); expect(h.st.turn).toBe('a'); h.act('a', { type: 'trip', do: 'roll', i: 'twin' }); expect(h.st.sc.dice).toHaveLength(2);
    const k = family(); myTurn(k, 'a'); k.st.sky = 'sun'; k.st.pos = { a: 1, b: 6, c: 3, d: 3 }; k.st.bag = { a: ['swap'], b: [], c: [], d: [] }; k.act('a', { type: 'trip', do: 'roll', i: 'swap', who: 'b' }); expect(k.st.sc.k).toBe('swap'); expect(k.st.pos).toMatchObject({ a: 6, b: 1 });
  });
  it('없는 도구나 없는 사람을 적어 보내도 그냥 굴린다', () => { const g = family(); myTurn(g, 'a'); g.st.bag.a = ['hand']; expect(g.act('a', { type: 'trip', do: 'roll', i: 'lens' })).toBe(''); const h = family(); myTurn(h, 'a'); h.st.bag.a = ['hand']; h.act('a', { type: 'trip', do: 'roll', i: 'hand', who: 'zz' }); expect(h.st.bag.a).toContain('hand'); });
  it('놀이 소개: 모두 준비하면 얼른 시작하고, 방장만 건너뛴다', () => {
    const g = family(); g.until((s) => s.step === 'next'); expect(g.act('b', { type: 'trip', do: 'skip' })).toContain('방장'); const on = g.st.g!.duo.length ? g.st.g!.duo : ['a', 'b']; for (const s of ['a', 'b']) if (on.includes(s)) g.act(s, { type: 'trip', do: 'ok' }); else g.act(s, { type: 'trip', do: 'bet', v: on[0] }); const at = g.now; g.until((s) => s.step === 'play'); expect(g.now - at).toBeLessThan(3_000);
    const s0 = g.st.plays.length; expect(g.act('a', { type: 'trip', do: 'skip' })).toBe(''); expect(g.st.sub).toBeNull(); expect(g.st.step).not.toBe('play'); expect(g.st.plays.length).toBe(s0);
  });
  it('놀이 중에는 그 놀이의 행동이 안으로 들어가고, 꺼낸 화면이 그 게임이 된다', () => {
    const g = family(); g.until((s) => s.step === 'play' && !s.g?.duo.length); expect(g.act('a', { type: 'hit' })).toBe(''); expect((g.st.sub as unknown as { hit: string }).hit).toBe('a'); expect(g.act('zz', { type: 'hit' })).not.toBe('');
    const v = G.publicView(g.st) as Record<string, unknown>; expect(JSON.stringify(v)).not.toContain('"seed":' + (g.st.sub as unknown as { seed: number }).seed); for (const k of ['rng', 'q', 'uid', 'gone']) expect(v[k]).toBeUndefined(); const inner = innerOf(G.normalize(v), null, 'a', 5)!; expect(inner.game).toBe(g.st.sub!.game); expect(inner.session).toBe(5000 + g.st.subNo); g.until((s) => s.step === 'tally'); expect(innerOf(g.st, null, 'a', 5)).toBeNull();
  });
  it('나갔다 다른 자리로 돌아와도 사진과 자리를 찾고, 처음 온 사람은 꼴찌 옆에서 떠난다', () => {
    const g = family(); g.until((s) => s.round >= 3); const was = { pos: g.st.pos.b, ph: g.st.ph.b }; const r = g.st.round; g.until((s) => s.round > r && s.step === 'day', 20_000, () => { was.pos = g.st.pos.b; was.ph = g.st.ph.b; }); g.seats = g.seats.filter((x) => x.id !== 'b'); let last = { pos: 0, ph: 0 }; g.until((s) => !s.participants.includes('b'), 20_000, () => { last = { pos: g.st.pos.b, ph: g.st.ph.b }; }); if (ended(g)) return; expect(g.st.gone.b).toMatchObject(last);
    g.seats = [...g.seats, seat('z', false, { uid: 'u-b' }), seat('n')]; g.until((s) => s.participants.includes('z') || s.phase === 'final'); if (ended(g)) return; expect(g.st.participants).toContain('n'); expect(g.st.gone.b).toBeUndefined(); expect(g.st.ph.z).toBeGreaterThanOrEqual(last.ph);
  });
  it('떠난 뒤에 온 사람만 저절로 앉는다', () => { const st = { phase: 'play', step: 'turn', phaseAt: 100 } as const; const P = { a: { role: 'player', joinedAt: 1 }, b: { role: 'spectator', joinedAt: 50 }, c: { role: 'spectator', joinedAt: 200 } }; expect(lateTrip(st, P)).toEqual(['c']); expect(lateTrip(st, P, true)).toEqual([]); expect(lateTrip({ ...st, step: 'play' }, P)).toEqual([]); });
  it('자리를 비운 사람의 차례는 얼른 대신 굴린다 · 모두 나가도 안 터진다', () => { const g = family(); g.until((s) => s.step === 'day'); g.seats = g.seats.map((x) => (x.id === 'a' ? { ...x, awayMs: 120_000, brb: true } : x)); myTurn(g, 'a'); const at = g.now; const no = g.st.turnNo; g.until((s) => s.step !== 'turn' || s.turnNo !== no); expect(g.now - at).toBeLessThan(4_500); g.seats = []; expect(g.until((s) => s.phase === 'final', 3_000)).toBe(true); });
  it('방장의 「여기까지」: 바로 사진첩', () => { const g = family(); g.until((s) => s.round === 2); expect(g.act('b', { type: 'trip', do: 'finish' })).not.toBe(''); expect(g.act('a', { type: 'trip', do: 'finish' })).toBe(''); expect(g.st.phase as string).toBe('final'); expect(G.tick(g.st, g.ctx())).toBeNull(); });
  it('한 사람이면 기다리고, 둘이 되면 떠난다', () => { const g = new Sim([seat('a')]); g.step(); expect(g.st.phase).toBe('wait'); g.seats = [seat('a'), seat('b', true)]; g.step(); expect(g.st.step).toBe('hello'); g.act('a', { type: 'trip', do: 'ok' }); g.step(); expect(g.st.step).toBe('day'); });
  it('같은 씨앗이면 똑같이 흘러간다', () => { const run = () => { const g = new Sim(npcs(4), {}, 99); g.until((s) => s.phase === 'final'); return g.st.ph; }; expect(run()).toEqual(run()); });
  it('등수: 같으면 나란히', () => expect(ranks({ a: 3, b: 5, c: 3 }, ['a', 'b', 'c']).map((x) => x.place)).toEqual([1, 2, 2]));
});

// 화면 뿌리에 붙는 이름은 `tr-${단계}` 다. 안쪽 것이 단계와 같은 이름을 쓰면 그 모양이 화면 전체에 먹는다 (날짜 글의 tr-day 때문에 날이 바뀔 때 지도가 사라졌다)
it('화면 안쪽의 이름이 단계 이름과 겹치지 않는다', () => {
  const src = readFileSync(new URL('../../src/ui/TripGame.tsx', import.meta.url), 'utf8'); const css = readFileSync(new URL('../../src/ui/trip/trip.css', import.meta.url), 'utf8');
  for (const step of ['hello', 'day', 'turn', 'ask', 'move', 'card', 'next', 'play', 'over', 'tally', 'last', 'wait']) { expect(src, step).not.toMatch(new RegExp(`class=["{\`]+[^"\`]*\\btr-${step}\\b`)); if (!['next', 'tally', 'wait'].includes(step)) expect(css, step).not.toMatch(new RegExp(`\\.tr-${step}\\b`)); }
});

void trip;

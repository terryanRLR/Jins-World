import { describe, expect, it } from 'vitest';
import {
  type Fest, type FestCtx, type FestLen, type FestLog, type FestMove, DEFAULT_OPTS, EVENTS, LENS, NEXT_MS, TALLY_MS, actFest, awardsOf, board, counted, eventNo, eventOf, festSettings, newFest, normalizeFest, planFest, planSec, scoreEvent, tickFest, totalOf,
} from '../../src/engine/fest';
import { BIG, BIG_OUT, MINI_OUT, fits, winText } from '../../src/engine/fest/events';
import { GAMES } from '../../src/engine/registry';
import { KINDS } from '../../src/engine/miniMath';
import { gameEntries } from '../../src/ui/catalog';
import type { BaseState, SeatInfo } from '../../src/engine/types';

type P = FestCtx['players'];
const person = (id: string, more: Partial<P[string]> = {}): P => ({ [id]: { name: `이름${id}`, uid: `u-${id}`, role: 'player', joinedAt: 1, avatar: { face: '🐻' }, ...more } });
const robot = (id: string): P => person(id, { isNpc: true, uid: 'npc' });
const seatsOf = (p: P, away: string[] = []): SeatInfo[] => Object.entries(p).map(([id, x]) => ({ id, isNpc: !!x.isNpc, role: x.role as 'player', awayMs: away.includes(id) ? 60_000 : 0, brb: false, ...(x.isNpc ? { npcLevel: 'normal' as const } : {}) }));
/** Firebase 를 다녀온 것처럼 빈 칸을 지운다 */
const wire = (f: Fest): Fest => { const drop = (v: unknown): unknown => (v && typeof v === 'object' ? (() => { const e = Object.entries(v).map(([k, x]) => [k, drop(x)] as const).filter(([, x]) => x !== undefined && x !== null); return e.length ? (Array.isArray(v) ? e.map((x) => x[1]) : Object.fromEntries(e)) : undefined; })() : v); return normalizeFest(drop(JSON.parse(JSON.stringify(f))))!; };

/** 심판 흉내: 게임은 진짜 규칙으로 돌린다 */
class Sim {
  f: Fest; now = 1_000_000; full: BaseState | null = null; session = 0; room = 1; seen: number[] = []; away: string[] = []; opened: string[] = []; seed = 1;
  constructor(public p: P, len: FestLen, opts = DEFAULT_OPTS) { this.f = newFest(len, opts, 'onecard', this.now); }
  ctx(): FestCtx { return { now: this.now, seats: seatsOf(this.p, this.away), players: this.p, full: this.full, session: this.session, room: this.room, seen: this.seen, seed: (this.seed += 7919) }; }
  take(m: FestMove | null) { if (!m) return; this.f = wire(m.f); for (const s of m.sit ?? []) this.p = { ...this.p, [s]: { ...this.p[s], role: 'player' } }; if (m.used) this.seen.push(...m.used); if (m.open) { this.room = m.open.session; this.opened.push(this.f.plan[this.f.i]); } if (m.close) this.room = m.close; }
  tick(ms = 500) {
    this.now += ms; const m = tickFest(this.f, this.ctx()); if (m) return this.take(m); if (this.f.step !== 'play') return;
    const g = GAMES[eventOf(this.f.plan[this.f.i])!.game]; const c = { now: this.now, seats: this.ctx().seats, chips: {}, seen: {} };
    if (this.session !== this.room) { this.session = this.room; this.full = g.normalize(JSON.parse(JSON.stringify(g.init({ ...(g.defaultSettings as object), ...festSettings(this.f, {}, c.seats, this.seed) }, c, this.seed)))); return; }
    const n = g.tick(this.full!, c); if (n) this.full = g.normalize(JSON.parse(JSON.stringify(n)));
  }
  act(seat: string, a: Parameters<typeof actFest>[2], host = false) { this.take(actFest(this.f, seat, a, host, this.ctx())); }
  until(ok: () => boolean, max = 60 * 60_000) { const t = this.now; while (!ok() && this.now - t < max) this.tick(); expect(ok(), `${this.f.step} ${this.f.plan[this.f.i]}`).toBe(true); }
  /** 게임을 안 하고 끝난 것으로 친다 */
  final(points: Record<string, number>) { this.session = this.room; this.full = { game: 'kart', phase: 'final', points, participants: Object.keys(points), log: [], s: {} } as unknown as BaseState; }
}
const family = { ...person('a'), ...person('b'), ...person('c'), ...robot('n') };

describe('🏅 운동회의 종목', () => {
  it('모든 큰 게임은 종목이거나, 안 넣은 까닭이 적혀 있다 (새 게임을 만들면 여기서 걸린다)', () => {
    for (const id of Object.keys(GAMES)) expect(EVENTS.some((e) => e.game === id && id !== 'minigames') !== (id in BIG_OUT), `${id}: engine/fest/events.ts 의 BIG 이나 BIG_OUT 에 한 줄`).toBe(true);
    for (const k of KINDS) expect(EVENTS.some((e) => e.k === `minigames:${k}`)).toBe(!(k in MINI_OUT));
  });
  it('이름과 그림과 설명을 게임 고르기 목록에서 찾는다. 열쇠가 겹치지 않는다', () => {
    const keys = gameEntries({ trial: true }); expect(new Set(EVENTS.map((e) => e.k)).size).toBe(EVENTS.length); expect(new Set(EVENTS.map((e) => eventNo(e.k))).size).toBe(EVENTS.length);
    for (const e of EVENTS) { const x = keys.find((y) => y.key === e.k); expect(x?.about?.play, e.k).toBeTruthy(); expect(x?.game).toBe(e.game); }
  });
  it('소개 글에는 못 고르는 시간과 목숨제 이야기가 없다', () => { for (const e of EVENTS) { const a = gameEntries().find((x) => x.key === e.k)!.about!; expect(winText(e.k, a.win)).not.toMatch(/고를 수 있어요|목숨제로도/); } });
  it('바꾸는 스위치는 모두 그 게임에 있는 스위치와 값이다', () => {
    for (const e of BIG) for (const n of [2, 3, 5, 8]) for (const i of [0, 3]) for (const [k, v] of Object.entries(e.set?.({ n, humans: n, one: (l) => l[Math.min(i, l.length - 1)] }) ?? {})) {
      const defs = (GAMES[e.game].settingsSchema ?? []).filter((d) => d.key === k); expect(defs.length, `${e.k}.${k}`).toBeGreaterThan(0); expect(defs.some((d) => d.options.some((o) => o.value === v)), `${e.k}.${k}=${v}`).toBe(true);
    }
  });
});

describe('종목마다 정말 짧게 끝나나 (NPC 끼리 진짜 규칙으로)', () => {
  // 사람만 하는 것은 가만히 있는 사람으로: 제한시간대로만 흘러도 끝나는지
  const run = (k: string, n: number) => {
    const e = eventOf(k)!; const g = GAMES[e.game]; const ids = [...'abcdefgh'].slice(0, n); const p = Object.assign({}, ...ids.map((x) => (e.humans ? person(x) : robot(x)))) as P; const seats = seatsOf(p); let now = 1_000; const c = () => ({ now, seats, chips: {}, seen: {} });
    let st = g.init({ ...(g.defaultSettings as object), ...festSettings({ ...newFest('long', DEFAULT_OPTS, '', 1), plan: [k] }, {}, seats, 5) }, c(), 77) as BaseState & { phase?: string }; while (st.phase !== 'final' && now < 900_000) { now += 500; const x = g.tick(st, c()); if (x) st = g.normalize(JSON.parse(JSON.stringify(x))); }
    return { sec: now / 1000, l: st.phase === 'final' ? scoreEvent(k, st, ids, false) : null };
  };
  it('거대 대장 토벌: 켜야 나오고, 길게에서만, 4분 안에 끝나 모두 점수를 받는다', () => {
    const e = eventOf('raid')!; expect(e.d3).toBe(true); expect(fits(e, { n: 4, humans: 4, len: 'long', opts: DEFAULT_OPTS })).toBe(false); const on = { ...DEFAULT_OPTS, d3: true }; expect(fits(e, { n: 4, humans: 4, len: 'long', opts: on })).toBe(true); expect(fits(e, { n: 4, humans: 4, len: 'short', opts: on })).toBe(false);
    for (const n of [2, 8]) { const r = run('raid', n); expect(r.l).toBeTruthy(); expect(r.sec, `${n}명`).toBeLessThan(e.sec * 1.9 + 40); expect(Object.keys(r.l!.p)).toHaveLength(n); }
  });
  it.each(EVENTS.filter((e) => !e.d3).map((e) => [e.k]))('%s', (k) => {
    const e = eventOf(k)!; for (const n of [Math.max(2, e.min ?? 2, e.humans ?? 0), e.max ?? 8]) { const r = run(k, n); expect(r.l, `${n}명 ${r.sec}초`).toBeTruthy(); expect(r.sec, `${n}명`).toBeLessThan(e.sec * 1.9 + 40); expect(Object.keys(r.l!.p).length, `${n}명 점수 ${JSON.stringify(r.l)}`).toBe(n); }
  }, 60_000);
});

describe('순서 짜기', () => {
  const lens = Object.keys(LENS) as FestLen[];
  it('몇 명이 모여도 길이만큼 나오고, 겹치지 않고, 할 수 있는 것만, 말한 시간과 비슷하다', () => {
    for (const len of lens) for (const [n, humans] of [[2, 2], [4, 1], [3, 3], [5, 4], [8, 8], [2, 1]]) for (let s = 1; s <= 40; s++) {
      const plan = planFest({ len, opts: DEFAULT_OPTS }, { n, humans }, [], s * 7919); expect(plan.length).toBe(LENS[len].slots.length); expect(new Set(plan).size).toBe(plan.length);
      for (const k of plan) expect(fits(eventOf(k)!, { n, humans, len, opts: DEFAULT_OPTS }), k).toBe(true);
      const last = eventOf(plan[plan.length - 1])!; expect(['coop', 'talk']).not.toContain(last.group); expect(last.fin).toBe(true); expect(plan.some((k) => eventOf(k)!.d3)).toBe(false);
      const min = planSec(plan) / 60; expect(min, `${len} ${n}명 ${plan}`).toBeGreaterThan(LENS[len].min * 0.7); expect(min).toBeLessThan(LENS[len].min * 1.3);
    }
  });
  it('요즘 나온 종목은 쉰다: 세 번 이어 해도 짧게는 하나도 안 겹친다', () => {
    let twice = 0; for (let s = 1; s <= 30; s++) { const seen: number[] = []; const all: string[] = []; for (let r = 0; r < 3; r++) { const plan = planFest({ len: 'short', opts: DEFAULT_OPTS }, { n: 4, humans: 4 }, seen, s * 31 + r); all.push(...plan); seen.push(...plan.map(eventNo)); } twice += all.length - new Set(all).size; } expect(twice).toBe(0);
  });
  it('뺀 종목은 안 나오고, 3D 는 켜야 나온다', () => {
    const off = EVENTS.filter((e) => e.group === 'arcade').map((e) => e.k); let d3 = false;
    for (let s = 1; s <= 60; s++) { const plan = planFest({ len: 'long', opts: { hinder: 'on', d3: true, off } }, { n: 4, humans: 4 }, [], s); expect(plan.length).toBe(15); expect(plan.some((k) => off.includes(k))).toBe(false); d3 ||= plan.some((k) => eventOf(k)!.d3); } expect(d3).toBe(true);
  });
  it('시간이 드는 것(카드 · 이야기 · 협동)이 나란히 오는 일이 드물다', () => {
    let bad = 0; const slow = ['table', 'talk', 'coop']; for (let s = 1; s <= 100; s++) { const g = planFest({ len: 'normal', opts: DEFAULT_OPTS }, { n: 4, humans: 4 }, [], s * 97).map((k) => eventOf(k)!.group); bad += g.filter((x, i) => i && slow.includes(x) && slow.includes(g[i - 1])).length; } expect(bad).toBe(0);
  });
});

describe('점수', () => {
  const st = (points: Record<string, number>, more: object = {}) => ({ game: 'kart', phase: 'final', points, participants: Object.keys(points), log: [], s: {}, ...more }) as unknown as BaseState;
  it('1등 5 · 2등 3 · 3등 2 · 나머지 1, 비기면 같은 점수, 마지막은 두 배', () => {
    expect(scoreEvent('kart', st({ a: 9, b: 7, c: 5, d: 1, e: 0 }), ['a', 'b', 'c', 'd', 'e'], false).p).toEqual({ a: 5, b: 3, c: 2, d: 1, e: 1 });
    expect(scoreEvent('kart', st({ a: 9, b: 9, c: 5 }), ['a', 'b', 'c'], false)).toMatchObject({ p: { a: 5, b: 5, c: 2 }, r: { a: 1, b: 1, c: 3 } });
    expect(scoreEvent('kart', st({ a: 9, b: 7 }), ['a', 'b'], true)).toMatchObject({ p: { a: 10, b: 6 }, x: 2 }); expect(scoreEvent('kart', st({ a: 3, b: 3 }), ['a', 'b'], false).p).toEqual({ a: 3, b: 3 });
  });
  it('NPC 를 빼고 세면 NPC 가 이겨도 사람 가운데 1등이 5점', () => expect(scoreEvent('kart', st({ n: 99, a: 9, b: 7 }), ['a', 'b'], false).p).toEqual({ a: 5, b: 3 }));
  it('편을 나눈 종목은 이긴 편 4 · 진 편 2', () => { expect(scoreEvent('kart', st({ a: 5, b: 5, c: 0, d: 0 }, { s: { mode: 'team' } }), ['a', 'b', 'c', 'd'], false).p).toEqual({ a: 4, b: 4, c: 2, d: 2 }); });
  it('다 같이 하는 종목은 모두 1점 + 별', () => {
    const days = [{ k: 'alley', seed: 1, money: 1, stars: 2, served: 0, lost: 0, best: 0 }]; const l = scoreEvent('bunsik', { game: 'bunsik', phase: 'final', s: { shop: 'alley' }, days, did: { a: [], b: [], n: [] }, log: [] } as unknown as BaseState, ['a', 'b'], false);
    expect(l).toMatchObject({ p: { a: 3, b: 3 }, star: 2 }); expect(l.r).toBeUndefined();
  });
  it('못 한 종목은 1점 (늦게 온 사람도 0점이 아니다), 건너뛴 종목은 아무도 안 받는다', () => {
    const log: FestLog[] = [{ k: 'kart', p: { a: 5, b: 3 }, r: { a: 1, b: 2 } }, { k: 'dots', p: {}, skip: true }, { k: 'bloom', p: { a: 1, b: 5, c: 3 }, r: {} }]; expect(['a', 'b', 'c'].map((s) => totalOf(log, s))).toEqual([6, 8, 4]);
  });
});

describe('처음부터 시상식까지', () => {
  it('아무도 안 눌러도 진짜 게임들이 이어지고 시상식까지 간다', () => {
    for (const [seed, len] of [[3, 'short'], [11, 'normal']] as const) {
      const g = new Sim({ ...robot('a'), ...robot('b'), ...robot('c'), ...robot('d') }, len); g.seed = seed; g.until(() => g.f.step === 'end'); expect(g.f.log.length).toBe(LENS[len].slots.length); expect(g.f.log.filter((l) => l.skip)).toEqual([]);
      const rows = board(g.f); expect(rows.length).toBe(4); expect(rows[0].total).toBeGreaterThan(0); expect(g.f.log.at(-1)!.x).toBe(2); expect(g.full && g.session).not.toBe(g.room); const min = (g.now - 1_000_000) / 60_000; expect(min).toBeLessThan(LENS[len].min * 1.3);
      const t = g.now; for (let i = 0; i < 20; i++) g.tick(); expect(g.f.step).toBe('end'); expect(g.now).toBeGreaterThan(t); // 시상식은 누를 때까지
    }
  }, 60_000);
  it('사람이 다 준비하면 안 기다린다. 자리 비운 사람과 NPC 는 안 센다', () => {
    const g = new Sim(family, 'short'); g.tick(); expect(g.f).toMatchObject({ step: 'next', i: 0, npc: false }); g.away = ['c']; g.act('a', 'ok'); g.tick(); expect(g.f.until - g.now).toBeGreaterThan(20_000); g.act('b', 'ok'); g.until(() => g.f.step === 'play', 3_000); expect(g.opened.length).toBe(1);
  });
  it('방장은 바로 시작 · 바꾸기 · 멈추기, 다른 사람은 못 한다', () => {
    const g = new Sim(family, 'short'); g.tick(); const k = g.f.plan[0]; g.act('b', 'swap'); g.act('b', 'go'); expect(g.f.plan[0]).toBe(k); expect(g.f.step).toBe('next');
    g.act('a', 'swap', true); expect(g.f.plan[0]).not.toBe(k); expect(eventOf(g.f.plan[0])!.group).toBe(eventOf(k)!.group); expect(new Set(g.f.plan).size).toBe(6);
    g.act('a', 'hold', true); for (let i = 0; i < 200; i++) g.tick(); expect(g.f.step).toBe('next'); g.act('a', 'hold', true); expect(g.f.until).toBeGreaterThan(g.now); g.act('a', 'go', true); expect(g.f.step).toBe('play');
  });
  it('반이 넘게 싫다고 하면 다른 종목으로 바뀐다', () => {
    const g = new Sim(family, 'short'); g.tick(); const k = g.f.plan[0]; g.act('a', 'no'); expect(g.f.plan[0]).toBe(k); expect(g.f.no).toEqual({ a: true }); g.act('a', 'no'); expect(g.f.no).toEqual({}); g.act('a', 'no'); g.act('b', 'no'); expect(g.f.plan[0]).not.toBe(k); expect(g.f.no).toEqual({});
  });
  it('하던 종목을 건너뛰면 점수 없이 다음으로, 마지막이면 시상식', () => {
    const g = new Sim(family, 'short'); g.tick(); g.act('a', 'go', true); g.tick(); g.act('a', 'skip', true); expect(g.f).toMatchObject({ step: 'next', i: 1 }); expect(g.f.log).toEqual([{ k: g.opened[0], p: {}, skip: true }]);
    for (let i = 1; i < 6; i++) { g.act('a', 'go', true); g.act('a', 'skip', true); } expect(g.f.step).toBe('end'); expect(board(g.f).every((r) => r.total === 0)).toBe(true);
  });
  it('늦게 온 사람은 저절로 다음 종목부터 앉고, 못 한 종목은 1점씩. 승인하는 방이면 안 앉힌다', () => {
    const g = new Sim(family, 'short'); g.tick(); g.act('a', 'go', true); g.final({ a: 3, b: 2, c: 1 }); g.p = { ...g.p, ...person('d', { role: 'spectator', joinedAt: g.now }) }; g.tick(); expect(g.f.step).toBe('over'); expect(g.p.d.role).toBe('spectator');
    g.until(() => g.f.step === 'tally', 20_000); g.tick(); expect(g.p.d.role).toBe('player'); g.tick(); expect(counted(g.f).sort()).toEqual(['a', 'b', 'c', 'd']); expect(board(g.f).find((r) => r.seat === 'd')!.total).toBe(1);
    const h = new Sim({ ...family, ...person('d', { role: 'spectator', joinedAt: 2_000_000 }) }, 'short'); const c = h.ctx(); expect(tickFest(h.f, { ...c, approval: true })!.sit).toBeUndefined();
    const w = new Sim({ ...family, ...person('d', { role: 'spectator' }) }, 'short'); w.tick(); w.tick(); expect(w.p.d.role).toBe('spectator'); // 처음부터 구경하던 사람은 그대로
  });
  it('나갔다가 새 자리로 돌아와도 점수가 이어진다. 나간 사람은 이름이 남는다', () => {
    const g = new Sim(family, 'short'); g.tick(); g.act('a', 'go', true); g.final({ a: 1, b: 9, c: 2 }); g.until(() => g.f.step === 'tally', 20_000); const { b: _, ...rest } = g.p; g.p = rest; g.tick(); expect(g.f.who.b.n).toBe('이름b');
    g.p = { ...g.p, ...person('b2', { uid: 'u-b', role: 'spectator', joinedAt: g.now }) }; g.tick(); g.tick(); expect(g.f.who.b).toBeUndefined(); expect(board(g.f).find((r) => r.seat === 'b2')).toMatchObject({ total: 5, place: 1, firsts: 1 });
  });
  it('사람이 모자라 게임이 안 열리면 건너뛰고, 둘이 될 때까지 다음 소개에서 기다린다', () => {
    const g = new Sim({ ...person('a'), ...person('b') }, 'short'); g.tick(); g.act('a', 'go', true); g.p = person('a'); g.session = g.room; g.full = { game: 'dots', phase: 'wait', phaseAt: g.now, log: [] } as unknown as BaseState; const at = g.now; while (g.f.step === 'play' && g.now - at < 60_000) { g.now += 500; g.take(tickFest(g.f, g.ctx())); }
    expect(g.f.step).toBe('next'); for (let i = 0; i < 300; i++) g.tick(); expect(g.f.step).toBe('next'); g.p = { ...g.p, ...person('b') }; g.until(() => g.f.step === 'play', 5_000);
  });
  it('그사이 사람이 줄어서 못 하게 된 종목은 소개하기 전에 바꾼다', () => {
    const g = new Sim(family, 'long'); g.tick(); const big = EVENTS.find((e) => (e.min ?? 2) >= 3 && e.group === 'battle')!; g.f = { ...g.f, plan: g.f.plan.map((k, i) => (i === 1 ? big.k : k === big.k ? 'kart' : k)) }; g.act('a', 'go', true); g.final({ a: 1, b: 2 }); g.p = { ...person('a'), ...person('b') }; g.until(() => g.f.step === 'next' && g.f.i === 1, 60_000); expect(g.f.plan[1]).not.toBe(big.k); expect(fits(eventOf(g.f.plan[1])!, { n: 2, humans: 2, len: 'long', opts: DEFAULT_OPTS })).toBe(true);
  });
  it('혼자면 NPC 와 겨루고, 둘부터는 NPC 를 등수에서 뺀다', () => {
    const one = new Sim({ ...person('a'), ...robot('n'), ...robot('m') }, 'short'); one.tick(); expect(one.f.npc).toBe(true); expect(counted(one.f).length).toBe(3); const left = new Sim({ ...family, ...robot('n'), ...robot('m') }, 'short'); left.away = Object.keys(family).slice(1); left.tick(); expect(left.f.npc).toBe(true); const g = new Sim(family, 'short'); g.tick(); expect(counted(g.f)).toEqual(['a', 'b', 'c']);
  });
  it('방에 저장한 난이도와 돌발 규칙은 따르고, 방해는 운동회에서 고른 대로', () => {
    const f = { ...newFest('short', { ...DEFAULT_OPTS, hinder: 'off' }, 'dice', 1), plan: ['minigames:golf', 'yut'] }; const seats = seatsOf(family);
    expect(festSettings(f, { level: 'easy', rounds: 7, pick: 'zoo', twist: 'off' }, seats, 1)).toEqual({ level: 'easy', twist: 'off', pick: 'golf', rounds: 1, hinder: 'off' }); expect(festSettings({ ...f, i: 1 }, { pieces: 4 }, seats, 1)).toMatchObject({ pieces: 2, mode: 'team', hinder: 'off' });
  });
  it('방에서 목숨제나 5분을 골라 두었어도 종목은 재어 둔 길이로 한다. 조종실은 모인 곳과 빠르기만 따른다', () => {
    const f = { ...newFest('long', DEFAULT_OPTS, 'minigames', 1), plan: ['minigames:bricks', 'cockpit'] }; const seats = seatsOf(family);
    const s = festSettings(f, { level: 'hard', life: 'life', time: 5, rounds: 7, pick: 'series' }, seats, 1); expect(s).toEqual({ level: 'hard', pick: 'bricks', rounds: 1, hinder: 'on' });
    const g = GAMES.minigames; const st = g.init({ ...(g.defaultSettings as object), ...s }, { now: 0, seats }, 3) as unknown as { s: { life: string; time: number } }; expect([st.s.life, st.s.time]).toEqual(['time', 0]);
    expect(festSettings({ ...f, i: 1 }, { pace: 'easy', where: 'far', time: 110 }, seats, 1)).toMatchObject({ pace: 'easy', where: 'far', time: 60 });
  });
  it('시간: 점수판과 소개는 정해 둔 만큼만 머문다', () => { const g = new Sim(family, 'short'); g.tick(); g.act('a', 'go', true); g.final({ a: 1, b: 2, c: 3 }); g.until(() => g.f.step === 'tally', 10_000); const t = g.now; g.until(() => g.f.step === 'play', 60_000); expect(g.now - t).toBeLessThanOrEqual(TALLY_MS + NEXT_MS + 1_000); });
});

describe('시상식', () => {
  it('모두에게 상 하나씩, 되도록 서로 다른 상', () => {
    const who = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((s) => [s, { n: s, u: s, f: '🐻' }]));
    const log: FestLog[] = [['minigames:reaction', 'abcde'], ['minigames:golf', 'abcde'], ['onecard', 'bacde'], ['minigames:sudoku', 'cbade'], ['kart', 'adbce']].map(([k, o]) => ({ k, p: Object.fromEntries([...o].map((s, i) => [s, [5, 3, 2, 1, 1][i]])), r: Object.fromEntries([...o].map((s, i) => [s, i + 1])) }));
    const l = awardsOf({ npc: false, who, log }, Object.keys(who)); expect(l.map((x) => x.seat).sort()).toEqual(['a', 'b', 'c', 'd', 'e']); expect(new Set(l.map((x) => x.title)).size).toBe(5); expect(l[0]).toMatchObject({ seat: 'a', title: '다관왕' });
  });
  it('빈 운동회 · 혼자 한 운동회에서도 안 터진다', () => { expect(awardsOf({ npc: false, who: {}, log: [] }, [])).toEqual([]); expect(awardsOf({ npc: true, who: { a: { n: 'a', u: 'a', f: 'x' } }, log: [{ k: 'kart', p: { a: 5 }, r: { a: 1 } }] }, ['a']).length).toBe(1); expect(normalizeFest(null)).toBeNull(); expect(normalizeFest({ id: 3 })).toMatchObject({ plan: [], log: [], step: 'open' }); });
});

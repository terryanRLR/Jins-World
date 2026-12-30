// 🔔 열 만들기 종: 늦은 폰도 공정한가 · 판정 · 벌점 · 멈췄다 이어지기 · 숨은 카드
import { describe, expect, it } from 'vitest';
import { INTRO_MS, minigames, type MiniAction, type MiniState } from '../../src/engine/minigames';
import {
  AHEAD_MS, BELL_MS, EMPTY_BELL, EMPTY_BELLX, HOLD_MS, LATE_MAX_MS, POINT, REST_CARDS, TEN, addRing, fairTime, flipText, judge, nextCard, picOf, pilesOf, readFlip, resume, seenAt, sums, tenOf, topsAt, type Bell, type BellX,
} from '../../src/engine/mini/bell';
import { picker } from '../../src/engine/mini/pick';
import { KINDS, MINI_LEVELS, groupOf } from '../../src/engine/miniMath';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const person = (id: string, more: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...more });
const npc = (id: string, npcLevel: NpcLevel = 'normal'): SeatInfo => ({ id, isNpc: true, role: 'player', awayMs: 0, brb: false, npcLevel });
const wash = (s: unknown): MiniState => minigames.normalize(JSON.parse(JSON.stringify(s)));

class Game {
  now = 0; st: MiniState;
  constructor(public seats: SeatInfo[], level: MiniState['s']['level'] = 'normal', seed = 5) { this.st = wash(minigames.init({ twist: 'off', pick: 'bell', rounds: 1, level } as never, { now: 0, seats }, seed)); while (this.st.phase !== 'go') this.tick(); }
  tick(ms = 500) { this.now += ms; const n = minigames.tick(this.st, { now: this.now, seats: this.seats }); if (n) this.st = wash(n); }
  act(seat: string, a: MiniAction, at = this.now) { const r = minigames.apply(this.st, seat, a.type === 'ring' ? { ...a, at } : a, { now: this.now, seats: this.seats }); if (isError(r)) throw new Error(r.error); this.st = wash(r); }
  get t() { return this.now - this.st.goAt; }
  /** 화면에 열이 보일 때까지 (그 카드 번호와 열이 된 때) */
  untilTen(): { n: number; at: number } { for (let i = 0; i < 400; i++) { this.tick(100); if (this.st.phase !== 'go') break; const n = seenAt(this.st.bell, this.t); if (this.st.bell.step === 'flip' && n && tenOf(sums(topsAt(this.st.bell, this.t)))) return { n, at: this.st.bellX.ten[n] }; } throw new Error('열이 안 나왔다'); }
  untilNot(): number { for (let i = 0; i < 400; i++) { this.tick(100); const n = seenAt(this.st.bell, this.t); if (this.st.bell.step === 'flip' && n && !tenOf(sums(topsAt(this.st.bell, this.t)))) return n; } throw new Error('못 찾음'); }
}
const two = () => [person('A'), person('B')];

describe('열 만들기 종: 카드', () => {
  it('배틀 갈래에 있고, NPC 와 둘이서도 할 수 있다', () => { expect(KINDS).toContain('bell'); expect(groupOf('bell')).toBe('battle'); });
  it('카드 글자를 읽고 쓴다', () => { const f = { n: 12, k: 3, pic: 'a2c3', at: 4567 }; expect(readFlip(flipText(f))).toEqual(f); expect(picOf('a2c3')).toEqual([['a', 2], ['c', 3]]); });
  it('열이 자주 나오되 연달아 쏟아지지는 않고, 한 장에 여섯 개를 안 넘는다', () => {
    for (const lv of MINI_LEVELS) {
      let tens = 0; let n = 0;
      for (let seed = 1; seed <= 20; seed++) { const p = picker(seed); let b: Bell = { ...EMPTY_BELL, piles: pilesOf(lv) }; let quiet = 0; for (let i = 1; i <= 40; i++) { const c = nextCard(b, quiet, lv, p); expect(picOf(c.pic).reduce((s, x) => s + x[1], 0)).toBeLessThanOrEqual(6); expect(c.k).toBeLessThan(b.piles); b = { ...b, n: i, list: [...b.list.filter((s) => readFlip(s).k !== c.k), flipText({ n: i, ...c, at: i })] }; const ten = !!tenOf(sums(topsAt(b, i))); quiet = ten ? 0 : quiet + 1; n++; if (ten) tens++; } }
      expect(tens / n).toBeGreaterThan(0.1); expect(tens / n).toBeLessThan(0.45);
    }
  });
  it('카드는 뒤집히기 0.8초 전에는 모든 폰에 가 있고, 그보다 많이 앞서 가지는 않는다', () => {
    const g = new Game([person('A'), npc('N')]); const first = new Map<number, number>();
    for (let i = 0; i < 160 && g.st.phase === 'go'; i++) { for (const f of g.st.bell.list.map(readFlip)) if (!first.has(f.n)) { first.set(f.n, g.t); expect(f.at - g.t).toBeGreaterThanOrEqual(800); expect(f.at - g.t).toBeLessThanOrEqual(AHEAD_MS); } g.tick(); }
    expect(first.size).toBeGreaterThan(20);
  });
});

describe('열 만들기 종: 누가 먼저였나', () => {
  const ring = (g: Game, seat: string, n: number, t: number, arrive: number) => { while (g.t < arrive) g.tick(Math.min(100, arrive - g.t)); g.act(seat, { type: 'ring', n, t }); };
  it('늦게 닿은 종이 더 빨랐으면 그 사람이 이긴다 (인터넷이 0.9초 느린 폰)', () => {
    const g = new Game(two()); const { n, at } = g.untilTen();
    ring(g, 'A', n, at + 700, at + 760); expect(g.st.bell.step).toBe('hold'); expect(g.st.bell.score).toEqual({ A: 0, B: 0 });
    ring(g, 'B', n, at + 650, at + 1_550); expect(g.st.bell.step).toBe('show');
    expect(g.st.bell.last).toMatchObject({ ok: true, win: ['B'], second: ['A'], wrong: [], ms: { A: 700, B: 650 } }); expect(g.st.bell.score).toEqual({ A: POINT.second, B: POINT.win });
  });
  it('닿은 순서를 바꿔도 판정이 같다', () => {
    const play = (order: [string, number, number][]) => { const g = new Game([...two(), person('C')]); const { n, at } = g.untilTen(); for (const [x, t, lag] of order.map(([x, t, l]) => [x, at + t, at + t + l] as [string, number, number]).sort((p, q) => p[2] - q[2])) ring(g, x, n, t, lag); return g.st.bell.last; };
    const a = play([['A', 600, 20], ['B', 640, 20], ['C', 900, 20]]); const b = play([['A', 600, 900], ['B', 640, 700], ['C', 900, 20]]); expect(b).toMatchObject({ win: a!.win, second: a!.second, ms: a!.ms }); expect(a!.win).toEqual(['A']);
  });
  it('안 친 폰이 모두 대답하면 바로 판정하고, 대답이 없으면 2.5초만 기다린다', () => {
    const g = new Game(two()); const { n, at } = g.untilTen(); ring(g, 'A', n, at + 500, at + 520); expect(g.st.bell.step).toBe('hold'); g.act('B', { type: 'seen', h: g.st.bell.holds }); expect(g.st.bell.step).toBe('show'); expect(g.st.bell.last?.win).toEqual(['A']);
    const h = new Game(two(), 'normal', 9); const u = h.untilTen(); ring(h, 'A', u.n, u.at + 500, u.at + 520); const t0 = h.t; while (h.st.bell.step === 'hold') h.tick(100); expect(h.t - t0).toBeLessThanOrEqual(HOLD_MS + 100); expect(h.t - t0).toBeGreaterThanOrEqual(HOLD_MS - 100);
  });
  it('지난 종에 대한 늦은 대답은 이번 종의 대답으로 안 친다', () => {
    const g = new Game(two()); const { n, at } = g.untilTen(); ring(g, 'A', n, at + 500, at + 520); g.act('B', { type: 'seen', h: g.st.bell.holds - 1 }); expect(g.st.bell.step).toBe('hold');
  });
  it('자리 비운 사람과 나간 사람은 안 기다린다', () => {
    const g = new Game([...two(), person('C', { awayMs: 60_000 })]); g.st.participants; const { n, at } = g.untilTen(); g.seats = g.seats.filter((x) => x.id !== 'B'); ring(g, 'A', n, at + 400, at + 420); expect(g.st.bell.step).toBe('show');
  });
  it('폰이 거짓으로 빠른 시각을 보내도 지난 시간보다 많이 앞설 수 없다', () => {
    expect(fairTime(1_000, 9_000)).toBe(9_000 - HOLD_MS - LATE_MAX_MS); expect(fairTime(99_000, 9_000)).toBe(9_300); expect(fairTime(8_800, 9_000)).toBe(8_800);
  });
  it('판정이 끝난 뒤에 닿은 종은 조용히 넘긴다 (벌점도 점수도 없다)', () => {
    const g = new Game(two()); const { n, at } = g.untilTen(); ring(g, 'A', n, at + 400, at + 420); g.act('B', { type: 'seen', h: g.st.bell.holds }); const was = g.st.bell; g.act('B', { type: 'ring', n, t: at + 300 }); expect(g.st.bell).toEqual(was);
    while (g.st.bell.step !== 'flip') g.tick(100); g.act('B', { type: 'ring', n, t: at + 300 }); expect(g.st.bell.step).toBe('flip'); expect(g.st.bell.score.B).toBe(0);
  });
});

describe('열 만들기 종: 틀렸을 때', () => {
  it('−1 점(0 아래로는 안 간다)이고 카드 세 장 동안 못 친다. 판은 멈춘 곳부터 이어진다', () => {
    const g = new Game(two()); g.st = { ...g.st, bell: { ...g.st.bell, score: { A: 2, B: 0 } } }; const n = g.untilNot(); const before = topsAt(g.st.bell, g.t).map((f) => f?.n ?? 0);
    g.act('A', { type: 'ring', n, t: g.t }); g.act('B', { type: 'seen', h: g.st.bell.holds }); expect(g.st.bell.last).toMatchObject({ ok: false, wrong: ['A'], win: [] }); expect(g.st.bell.score).toEqual({ A: 1, B: 0 }); expect(g.st.bell.rest.A).toBe(n + 1 + REST_CARDS);
    // 멈춘 동안은 새 카드가 안 뒤집힌다
    expect(topsAt(g.st.bell, g.t + 5_000).map((f) => f?.n ?? 0)).toEqual(before); while (g.st.bell.step !== 'flip') { g.tick(100); }
    expect(topsAt(g.st.bell, g.t).map((f) => f?.n ?? 0)).toEqual(before); const m = seenAt(g.st.bell, g.t); g.act('A', { type: 'ring', n: m, t: g.t }); expect(g.st.bell.step).toBe('flip');
    while (seenAt(g.st.bell, g.t) < n + 1 + REST_CARDS) g.tick(100); g.act('A', { type: 'ring', n: seenAt(g.st.bell, g.t), t: g.t }); expect(g.st.bell.step).toBe('hold');
  });
  const base = (): { b: Bell; x: BellX } => ({ b: { ...EMPTY_BELL, piles: 2, n: 5, list: ['3:0:a5:3000', '4:1:a4:4000', '5:1:a5:6000'] }, x: { ...EMPTY_BELLX, ten: { 3: -1, 4: -1, 5: 6_000 }, nextAt: 8_000 } });
  it('맞게 친 사람보다 늦게 틀린 사람은 없던 일, 먼저 틀린 사람은 벌점', () => {
    const { b, x } = base(); const put = (list: [string, number, number][]) => { let r = { bell: b, x }; for (const [seat, n, t] of list) r = addRing(r.bell, r.x, { seat, n, t }, 6_900) ?? r; return judge(r.bell, r.x).bell; };
    const early = put([['A', 5, 6_400], ['B', 4, 5_900]]); expect(early.last).toMatchObject({ ok: true, win: ['A'], wrong: ['B'], ms: { A: 400, B: 1_900 } }); expect(early.last!.fruit).toBe('a');
    const lateOne = put([['A', 5, 6_400], ['B', 4, 6_500]]); expect(lateOne.last).toMatchObject({ win: ['A'], wrong: [] }); expect(lateOne.rest).toEqual({});
  });
  it('열을 보고 치려는데 막 카드가 바뀌었으면 0.3초까지는 맞은 것으로 봐준다', () => {
    const { b, x } = base(); const c = { ...b, n: 6, list: [...b.list, '6:0:b1:8000'] }; const y = { ...x, ten: { ...x.ten, 6: -1 } }; const ring = (t: number) => { const r = addRing(c, y, { seat: 'A', n: 6, t }, t + 50)!; return judge(r.bell, r.x).bell.last!; };
    expect(ring(8_200)).toMatchObject({ ok: true, win: ['A'], ms: { A: 2_200 } }); expect(ring(8_400)).toMatchObject({ ok: false, wrong: ['A'] });
  });
  it('같은 때에 친 둘은 같이 1등', () => { const { b, x } = base(); let r = { bell: b, x }; for (const seat of ['A', 'B']) r = addRing(r.bell, r.x, { seat, n: 5, t: 6_400 }, 6_900)!; const j = judge(r.bell, r.x).bell; expect(j.last!.win).toEqual(['A', 'B']); expect(j.score).toEqual({ A: 3, B: 3 }); expect(j.bells).toBe(1); });
  it('틀린 종 뒤에는 멈춘 만큼 뒤 카드가 밀리고, 맞은 종 뒤에는 판이 비워진다', () => {
    const { b, x } = base(); const r = addRing({ ...b, list: [...b.list.slice(0, 2), '5:1:a5:7500'] }, { ...x, ten: { 3: -1, 4: -1, 5: 7_500 }, nextAt: 9_500 }, { seat: 'A', n: 4, t: 6_500 }, 6_600)!; const j = judge(r.bell, r.x); expect(j.bell.last!.ok).toBe(false); const c = resume(j.bell, j.x, 9_000);
    expect(readFlip(c.bell.list[2]).at).toBe(10_200); expect(c.x.nextAt).toBe(12_200); expect(c.x.ten[5]).toBe(10_200); expect(readFlip(c.bell.list[1]).at).toBe(4_000);
    const r2 = addRing(b, x, { seat: 'A', n: 5, t: 6_500 }, 6_600)!; const j2 = judge(r2.bell, r2.x); const c2 = resume(j2.bell, j2.x, 9_000); expect(c2.bell.list).toEqual([]); expect(c2.x.base).toBe(6); expect(c2.bell).toMatchObject({ step: 'flip', stop: 0, rang: {}, last: null });
  });
});

describe('열 만들기 종: 끝까지', () => {
  it('NPC 끼리 해도 끝나고, 서툰 NPC 보다 잘하는 NPC 가 많이 딴다', () => {
    const sum: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    for (let seed = 1; seed <= 12; seed++) for (const lv of MINI_LEVELS) { const g = new Game([npc('easy', 'easy'), npc('normal'), npc('hard', 'hard')], lv, seed * 31); while (g.st.phase === 'go' && g.now < 200_000) g.tick(); expect(g.st.phase).toBe('result'); expect(g.t).toBeLessThan(BELL_MS + 7_000); for (const k of Object.keys(sum)) sum[k] += g.st.bell.score[k]; }
    expect(sum.easy).toBeLessThan(sum.normal); expect(sum.normal).toBeLessThan(sum.hard); expect(sum.normal).toBeGreaterThan(20);
  });
  it('심판 폰이 8초 멈췄다 와도 카드가 한꺼번에 쏟아지지 않는다', () => {
    const g = new Game([person('A'), npc('N', 'easy')]); for (let i = 0; i < 20; i++) g.tick(); while (g.st.bell.step !== 'flip') g.tick(); const n = g.st.bell.n; g.tick(8_000); g.tick(); expect(g.st.bell.n - n).toBeLessThanOrEqual(2); for (const f of g.st.bell.list.map(readFlip).filter((f) => f.n > n)) expect(f.at).toBeGreaterThan(g.t - 600);
  });
  it('공개 화면에는 다음 카드 · 누가 몇 초에 쳤는지 · NPC 가 칠 때가 없다', () => {
    const g = new Game([...two(), npc('N', 'hard')]); const { n, at } = g.untilTen(); while (g.t < at + 300) g.tick(50); if (g.st.bell.step === 'flip') g.act('A', { type: 'ring', n, t: at + 250 }); const v = JSON.stringify(minigames.publicView(g.st)); expect(v).not.toMatch(/bellX|nextAt|rings|plan|quiet/); expect(minigames.privateView(g.st, 'B')).not.toHaveProperty('bellX');
  });
  it('열은 딱 열 개', () => { expect(TEN).toBe(10); expect(tenOf({ a: 9, b: 11, c: 0, d: 0 })).toBe(''); expect(tenOf({ a: 9, b: 10, c: 0, d: 0 })).toBe('b'); });
  it('처음 울린 종과 판정은 바로, 그 사이의 대답은 모아서 쓴다', () => {
    const g = new Game([...two(), person('C')]); const { n, at } = g.untilTen(); while (g.t < at + 300) g.tick(50);
    const lazy = (seat: string, a: MiniAction) => { const was = g.st; g.act(seat, a); return minigames.lazy!(a, was, g.st); }; const seen: MiniAction = { type: 'seen', h: g.st.bell.holds + 1 };
    expect(lazy('A', { type: 'ring', n, t: at + 250 })).toBe(false); expect(lazy('B', seen)).toBe(true); expect(lazy('C', seen)).toBe(false); expect(g.st.bell.step).toBe('show');
  });
  it('소개 뒤에 시작한다', () => { const g = new Game(two()); expect(g.now).toBeGreaterThanOrEqual(INTRO_MS); });
});

// 빙고: 줄 세기 · 판 꾸미기 · 부르기 · 함께 이기기 · 배틀칩 · 숨은 정보 · NPC 자동 대전
import { describe, expect, it } from 'vitest';
import { DECKS, doneLines, isNear, labelOf, linesOf, npcPick } from '../../src/engine/bingoMath';
import { BINGO_DEFAULTS, CALL_MS, RESULT_MS, SET_MS, bingo, goalOf, type BingoAction, type BingoSettings, type BingoState } from '../../src/engine/bingo';
import { act, advance, pendingHumans, startLocal, viewOf, type LocalSeat, type LocalSession } from '../../src/local/session';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

type Any = Record<string, any>;
const human = (id: string, more: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...more });
const npc = (id: string, npcLevel: NpcLevel = 'normal'): SeatInfo => ({ id, isNpc: true, role: 'player', awayMs: 0, brb: false, npcLevel });
class Table {
  now = 1_000_000; st: BingoState;
  constructor(public seats: SeatInfo[], s: Partial<BingoSettings> = {}, seed = 5, public chips: Any = {}) { this.st = bingo.normalize(bingo.init({ ...BINGO_DEFAULTS, ...s }, this.ctx(), seed)); }
  ctx() { return { now: this.now, seats: this.seats, chips: this.chips }; }
  wash(x: BingoState) { this.st = bingo.normalize(JSON.parse(JSON.stringify(x))); }
  run(ms: number, step = 500) { for (let t = 0; t < ms; t += step) { this.now += step; const n = bingo.tick(this.st, this.ctx()); if (n) this.wash(n); } return this; }
  act(seat: string, a: BingoAction): string | null { const r = bingo.apply(this.st, seat, a, this.ctx()); if (isError(r)) return r.error; this.wash(r); return null; }
  go() { for (const x of this.st.participants) this.act(x, { type: 'ready' }); expect(this.st.phase).toBe('play'); return this; }
  left() { return this.st.items.filter((v) => !this.st.called.includes(v)); }
}
const three = () => [human('A'), human('B'), human('C')];
const N9 = [1, 2, 3, 4, 5, 6, 7, 8, 9];

describe('빙고의 셈', () => {
  it('줄: 가로 · 세로 · 대각선', () => { expect(linesOf(5, true)).toHaveLength(12); expect(linesOf(3, false)).toHaveLength(6); expect(linesOf(3, true)).toContainEqual([2, 4, 6]); expect(linesOf(3, true)).toContainEqual([0, 4, 8]); });
  it('다 부른 줄만 세고, 한 칸이 두 줄을 함께 만들 수 있다', () => {
    expect(doneLines(N9, [1, 2, 3], 3, true)).toEqual([[0, 1, 2]]); expect(doneLines(N9, [1, 5, 9], 3, false)).toEqual([]); expect(doneLines(N9, [1, 5, 9], 3, true)).toHaveLength(1);
    expect(isNear(N9, [1, 2], 3, true, 1)).toBe(true); expect(isNear(N9, [1, 2], 3, true, 2)).toBe(false); expect(isNear(N9, [2, 3, 4, 7], 3, true, 2)).toBe(true); expect(isNear(N9, [1, 2, 3], 3, true, 1)).toBe(false);
  });
  it('낱말 판: 가장 큰 판을 채우고, 겹치는 것이 없고, 좁은 칸에 들어가는 길이', () => {
    for (const d of Object.values(DECKS)) { expect(d.length).toBeGreaterThanOrEqual(25); expect(new Set(d.map((x) => x[0])).size).toBe(d.length); expect(new Set(d.map((x) => x[1])).size).toBe(d.length); for (const [, t] of d) expect(t.length).toBeLessThanOrEqual(4); }
    expect(labelOf('num', 17)).toEqual({ emoji: '', text: '17' }); expect(labelOf('animal', 0).text).toBe('강아지');
  });
  it('어려운 NPC 는 끝낼 수 있으면 끝낸다', () => { for (let r = 1; r < 40; r++) expect(npcPick(N9, [1, 2, 5], 3, false, 1, 'hard', r).item).toSatisfy((v: number) => [3, 8].includes(v)); });
});

describe('판 꾸미기', () => {
  it('모두 같은 것을 저마다 다른 자리에 받는다', () => { const t = new Table(three()); expect(t.st.phase).toBe('set'); for (const x of 'ABC') expect([...t.st.boards[x]].sort((a, b) => a - b)).toEqual(t.st.items); expect(t.st.boards.A).not.toEqual(t.st.boards.B); });
  it('자리만 바꿀 수 있다. 다른 숫자를 넣거나 빼면 안 받는다', () => {
    const t = new Table(three(), { size: 3 }); const b = [...t.st.boards.A]; [b[0], b[5]] = [b[5], b[0]]; expect(t.act('A', { type: 'arrange', board: b })).toBeNull(); expect(t.st.boards.A).toEqual(b);
    expect(t.act('A', { type: 'arrange', board: [1, 1, 2, 3, 4, 5, 6, 7, 8] })).toMatch(/다시/); expect(t.act('A', { type: 'ready', board: b.slice(1) })).toMatch(/다시/); expect(t.act('A', { type: 'ready', board: 'x' as never })).toMatch(/다시/);
    expect(t.act('A', { type: 'ready' })).toBeNull(); t.act('A', { type: 'arrange', board: N9 }); expect(t.st.boards.A).toEqual(b); // 다 꾸민 뒤에는 못 바꾼다
  });
  it('모두 준비하면 바로, 아니면 시간이 다 되면 꾸민 데까지로 시작한다. 자리 비운 사람은 안 기다린다', () => {
    const t = new Table(three()); t.act('A', { type: 'ready' }); t.act('B', { type: 'ready' }); expect(t.st.phase).toBe('set'); t.act('C', { type: 'ready' }); expect(t.st.phase).toBe('play');
    const u = new Table(three()); const b = [...u.st.boards.A].reverse(); u.act('A', { type: 'arrange', board: b }); u.run(SET_MS - 500); expect(u.st.phase).toBe('set'); u.run(500); expect(u.st.phase).toBe('play'); expect(u.st.boards.A).toEqual(b);
    const w = new Table([human('A'), human('B', { awayMs: 20_000 }), npc('N')]); w.run(3_000); expect(w.st.phase).toBe('set'); w.act('A', { type: 'ready' }); w.run(500); expect(w.st.phase).toBe('play');
  });
});

describe('부르기', () => {
  it('내 차례에만, 안 부른 것만. 부르면 모두의 판에서 지워지고 다음 사람 차례', () => {
    const t = new Table(three()).go(); const me = t.st.turn; const no = t.st.participants.find((x) => x !== me)!; const v = t.left()[0];
    expect(t.act(no, { type: 'call', item: v })).toMatch(/차례/); expect(t.act(me, { type: 'call', item: 99 })).toMatch(/없는/); expect(t.act(me, { type: 'call', item: v })).toBeNull(); expect(t.st.called).toEqual([v]); expect(t.st.last).toMatchObject({ seat: me, item: v });
    const next = t.st.turn; expect(next).toBe(t.st.participants[(t.st.participants.indexOf(me) + 1) % 3]); expect(t.act(next, { type: 'call', item: v })).toMatch(/벌써/);
  });
  it('시간이 다 되면 대신 부르고, 자리를 비우면 대리 표시', () => {
    const t = new Table(three()).go(); t.run(20_000 + 600); expect(t.st.called).toHaveLength(1); expect(t.st.proxy).toEqual({}); const x = t.st.turn; t.seats = t.seats.map((s) => (s.id === x ? { ...s, awayMs: 15_000 } : s)); t.run(CALL_MS + 2_000); expect(t.st.called.length).toBeGreaterThan(1); expect(t.st.proxy[x]).toBe(true);
  });
  it('같은 순간에 줄을 채운 사람은 함께 이기고 판돈을 나눈다. 모자라면 가족 대출', () => {
    const t = new Table([...three(), human('D')], { size: 3, lines: 1, stake: 50 }, 5, { D: { n: 20, debt: 0 } }).go(); const b = { A: N9, B: [3, 2, 1, 4, 5, 6, 7, 8, 9], C: [1, 4, 5, 6, 7, 2, 8, 3, 9], D: [1, 4, 5, 6, 7, 2, 8, 3, 9] }; t.wash({ ...t.st, boards: b });
    for (const v of [1, 2]) t.act(t.st.turn, { type: 'call', item: v }); expect(t.st.near).toEqual({ A: true, B: true }); t.act(t.st.turn, { type: 'call', item: 3 });
    expect(t.st.phase).toBe('result'); expect(t.st.winners).toEqual(['A', 'B']); expect(t.st.payout).toEqual({ A: 50, B: 50, C: -50, D: -50 }); expect(t.st.bank.D).toEqual({ n: 470, debt: 500 }); expect(t.st.shown).toEqual(b);
    t.run(RESULT_MS); expect(t.st.phase).toBe('final');
  });
  it('작은 판에 많은 줄을 골라도 끝난다', () => {
    expect(goalOf({ size: 3, lines: 5, diag: 'off' })).toBe(5); for (const size of [3, 4, 5] as const) for (const lines of [1, 2, 3, 5] as const) for (const diag of ['on', 'off'] as const) for (const deck of ['num', 'food'] as const) { const t = new Table([npc('a'), npc('b'), npc('c')], { size, lines, diag, deck }, 3); t.run(120_000); expect(t.st.phase).toBe('final'); expect(t.st.called.length).toBeLessThanOrEqual(size * size); }
  });
});

describe('숨은 정보와 폰 하나 모드', () => {
  it('끝날 때까지 남의 판이 안 보인다: 판을 바꿔도 공개 화면이 같다 (줄 수가 같으면)', () => {
    const t = new Table([human('A'), human('B'), npc('N')]); for (let i = 0; i < 300 && t.st.phase !== 'result'; i++) {
      const pub = bingo.publicView(t.st) as Any; expect(pub.boards).toBeUndefined(); expect(pub.rng).toBeUndefined(); expect(pub.npcAt).toBeUndefined(); expect(pub.shown).toEqual({}); expect(bingo.privateView(t.st, 'A')).toEqual({ round: 1, board: t.st.boards.A });
      const other = { ...t.st, boards: { ...t.st.boards, B: [...t.st.boards.B].reverse() } }; expect(bingo.publicView(other)).toEqual(pub); expect(bingo.privateView(other, 'A')).toEqual(bingo.privateView(t.st, 'A'));
      if (t.st.phase === 'set') { t.act('A', { type: 'ready' }); t.act('B', { type: 'ready' }); } else if (t.st.turn !== 'N') t.act(t.st.turn, { type: 'call', item: t.left()[0] }); t.run(500);
    }
    expect(t.st.phase).toBe('result'); expect(bingo.privateView(t.st, 'nobody')).toBeNull();
  });
  it('폰 하나: 한 명씩 꾸미고 한 명씩 부른다. 부른 것을 볼 틈을 준 다음 폰을 넘긴다', () => {
    const p = (id: string): LocalSeat => ({ id, name: id, face: '🐻', bg: '', color: '', isNpc: false }); const f = (s: LocalSession) => s.full as unknown as BingoState; const ok = (r: LocalSession | { error: string }) => { if ('error' in r) throw new Error(r.error); return r; };
    let s = startLocal('bingo', [p('L0'), p('L1')], { size: 3, lines: 1 }, 4); expect(pendingHumans(s)).toEqual(['L0', 'L1']); expect(viewOf(s, '').priv).toBeNull(); s = ok(act(s, 'L0', { type: 'ready' })); expect(pendingHumans(s)).toEqual(['L1']); s = ok(act(s, 'L1', { type: 'ready' }));
    expect(pendingHumans(s)).toEqual([]); while (!pendingHumans(s).length) s = advance(s, 250); s = ok(act(s, f(s).turn, { type: 'call', item: f(s).items[0] })); expect(pendingHumans(s)).toEqual([]); const c = s.clock; while (!pendingHumans(s).length) s = advance(s, 250); expect(s.clock - c).toBeGreaterThanOrEqual(CALL_MS);
  });
});

describe('NPC 자동 대전', () => {
  it('난이도 순서대로 많이 이긴다. 5분 안에 끝난다', () => {
    const lv: NpcLevel[] = ['easy', 'normal', 'hard']; const win = { easy: 0, normal: 0, hard: 0 }; let long = 0; let calls = 0; const G = 600;
    for (let g = 0; g < G; g++) {
      const seats = lv.map((_, i) => npc(`n${i}`, lv[(i + g) % 3])); const t = new Table(seats, {}, g * 13 + 1); const t0 = t.now; while (t.st.phase !== 'result') t.run(500); long = Math.max(long, t.now - t0); calls += t.st.called.length;
      for (const x of seats) if (t.st.winners.includes(x.id)) win[x.npcLevel!]++;
    }
    console.log('빙고 NPC', win, '평균 부른 수', calls / G, '가장 긴 판', long);
    expect(win.easy).toBeLessThan(win.normal); expect(win.normal).toBeLessThan(win.hard); expect(long).toBeLessThan(300_000);
  });
});

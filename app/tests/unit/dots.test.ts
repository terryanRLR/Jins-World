// 땅따먹기: 선과 칸의 셈 · 긋기 · 땅 갖기 · 별 땅 · 배틀칩 · NPC 자동 대전
import { describe, expect, it } from 'vitest';
import { boxesAt, closedBy, degree, giveaway, lineAt, lineCount, npcLine, sidesOf } from '../../src/engine/dotsMath';
import { DOTS_DEFAULTS, RESULT_MS, dots, starCount, type DotsSettings, type DotsState } from '../../src/engine/dots';
import { act, advance, pendingHumans, startLocal, type LocalSeat } from '../../src/local/session';
import { landColors } from '../../src/ui/landColors';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

type Any = Record<string, any>;
const human = (id: string, more: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...more });
const npc = (id: string, npcLevel: NpcLevel = 'normal'): SeatInfo => ({ id, isNpc: true, role: 'player', awayMs: 0, brb: false, npcLevel });
class Table {
  now = 1_000_000; st: DotsState;
  constructor(public seats: SeatInfo[], s: Partial<DotsSettings> = {}, seed = 5, public chips: Any = {}) { this.st = dots.normalize(dots.init({ ...DOTS_DEFAULTS, ...s }, this.ctx(), seed)); }
  ctx() { return { now: this.now, seats: this.seats, chips: this.chips }; }
  wash(x: DotsState) { this.st = dots.normalize(JSON.parse(JSON.stringify(x))); return this; }
  run(ms: number, step = 500) { for (let t = 0; t < ms; t += step) { this.now += step; const n = dots.tick(this.st, this.ctx()); if (n) this.wash(n); } return this; }
  act(seat: string, e: number): string | null { const r = dots.apply(this.st, seat, { type: 'line', e }, this.ctx()); if (isError(r)) return r.error; this.wash(r); return null; }
  go(e: number) { return this.act(this.st.turn, e); }
}
const three = () => [human('A'), human('B'), human('C')]; const next = (t: Table, x: string) => t.st.participants[(t.st.participants.indexOf(x) + 1) % t.st.participants.length];
const one = () => 1;

describe('선과 칸', () => {
  it('선마다 닿은 칸이 한둘이고, 칸마다 선이 넷. 서로 맞는다', () => {
    for (const n of [4, 5, 6]) { expect(lineCount(n)).toBe(2 * n * (n + 1)); for (let b = 0; b < n * n; b++) { const s = sidesOf(n, b); expect(new Set(s).size).toBe(4); for (const e of s) expect(boxesAt(n, e)).toContain(b); } for (let e = 0; e < lineCount(n); e++) { const b = boxesAt(n, e); expect(b.length === 1 || b.length === 2).toBe(true); for (const x of b) expect(sidesOf(n, x)).toContain(e); } }
    expect(lineAt(4, 0)).toEqual({ across: true, r: 0, c: 0 }); expect(lineAt(4, 20)).toEqual({ across: false, r: 0, c: 0 });
  });
  it('마지막 선이 칸을 닫고, 가운데 선은 두 칸을 한꺼번에 닫는다', () => {
    const [, , , right] = sidesOf(4, 0); const all = [...new Set([...sidesOf(4, 0), ...sidesOf(4, 1)])].filter((e) => e !== right); expect(closedBy(4, new Set(all), right).sort()).toEqual([0, 1]); expect(closedBy(4, new Set(), right)).toEqual([]); expect(degree(4, new Set(all), 0)).toBe(3);
  });
  it('내주는 땅: 이어서 먹을 수 있는 만큼 센다', () => { const walls = new Set([0, 1, 2, 3, 4, 5, 6, 7]); const [, , left] = sidesOf(4, 0); expect(giveaway(4, walls, left, one)).toBe(4); expect(giveaway(4, new Set(), left, one)).toBe(0); });
  it('어려운 NPC: 먹을 것은 먹고, 셋째 선은 되도록 안 긋고, 내줘야 하면 적은 쪽을', () => {
    const s = sidesOf(5, 12); for (let r = 1; r < 30; r++) { expect(npcLine(5, s.slice(0, 3), [], 4, 'hard', r).e).toBe(s[3]); const e = npcLine(5, s.slice(0, 2), [], 4, 'hard', r).e; expect(s.slice(2)).not.toContain(e); }
  });
});

describe('긋기', () => {
  it('내 차례에만, 안 그은 선만. 땅을 못 닫으면 다음 사람', () => {
    const t = new Table(three()); const x = t.st.turn; expect(t.act(next(t, x), 0)).toMatch(/차례/); expect(t.go(999)).toMatch(/없는/); expect(t.go(-1)).toMatch(/없는/); expect(t.go(0.5)).toMatch(/없는/); expect(t.go(0)).toBeNull(); expect(t.st.turn).toBe(next(t, x)); expect(t.go(0)).toMatch(/벌써/); expect(t.st.last).toMatchObject({ seat: x, e: 0, boxes: [] });
  });
  it('땅을 닫으면 내 땅이 되고 한 번 더. 별 땅은 2점', () => {
    const t = new Table(three(), { star: 'on' }); expect(t.st.stars).toHaveLength(starCount(5)); const b = t.st.stars[0]; const s = sidesOf(5, b); for (const e of s.slice(0, 3)) t.go(e); const x = t.st.turn; const got = closedBy(5, new Set(t.st.lines), s[3]); expect(t.go(s[3])).toBeNull(); expect(t.st.turn).toBe(x); expect(t.st.land[b]).toBe(t.st.participants.indexOf(x)); expect(t.st.score[x]).toBe(got.reduce((n, k) => n + (t.st.stars.includes(k) ? 2 : 1), 0));
  });
  it('시간이 다 되면 대신 긋고, 자리를 비우면 대리 표시', () => { const t = new Table(three()); t.run(20_000 + 600); expect(t.st.lines).toHaveLength(1); expect(t.st.proxy).toEqual({}); const x = t.st.turn; t.seats = t.seats.map((s) => (s.id === x ? { ...s, awayMs: 15_000 } : s)); t.run(3_000); expect(t.st.proxy[x]).toBe(true); });
  it('다 차면 땅이 많은 사람이 판돈을 갖고, 똑같으면 나눈다', () => {
    const t = new Table(three(), { size: 4 }); const n = lineCount(4); const land = Array(16).fill(0).map((_, i) => (i === 15 ? -1 : i % 2)); const last = sidesOf(4, 15)[3]; t.wash({ ...t.st, lines: Array.from({ length: n }, (_, i) => i).filter((e) => e !== last), by: Array(n - 1).fill(0), land, score: { A: 8, B: 7, C: 0 }, turn: 'B' }); t.act('B', last);
    expect(t.st.phase).toBe('result'); expect(t.st.score).toEqual({ A: 8, B: 8, C: 0 }); expect(t.st.winners).toEqual(['A', 'B']); expect(t.st.payout).toEqual({ A: 25, B: 25, C: -50 }); t.run(RESULT_MS); expect(t.st.phase).toBe('final');
  });
  it('사람마다 땅 색이 다르다 (같은 색을 골랐어도)', () => { const p = Object.fromEntries('ABCDEFGH'.split('').map((x) => [x, { color: '#ff6b6b' }])) as Any; const c = landColors('ABCDEFGH'.split(''), p); expect(new Set(c).size).toBe(8); expect(landColors(['A', 'B'], { A: { color: '#123456' }, B: { color: '#abcdef' } } as Any)).toEqual(['#123456', '#abcdef']); });
  it('폰 하나: 선이 그어지는 그림이 끝난 다음에 다음 사람을 기다린다', () => {
    const p = (id: string): LocalSeat => ({ id, name: id, face: '🐻', bg: '', color: '', isNpc: false }); let s = startLocal('dots', [p('L0'), p('L1')], { size: 4 }, 4); let n = 0;
    for (let i = 0; i < 3000 && (s.full as Any).phase !== 'final'; i++) { const w = pendingHumans(s); if (!w.length) { s = advance(s, 250); continue; } expect(w).toHaveLength(1); const st = s.full as unknown as DotsState; const e = Array.from({ length: lineCount(4) }, (_, k) => k).find((k) => !st.lines.includes(k))!; const r = act(s, w[0], { type: 'line', e }); if ('error' in r) throw new Error(r.error); s = r; n++; if ((s.full as Any).phase === 'play') expect(pendingHumans(s)).toEqual([]); }
    expect(n).toBe(lineCount(4)); expect((s.full as Any).phase).toBe('final');
  });
});

describe('NPC 자동 대전', () => {
  it('난이도 순서대로 많이 이긴다. 땅은 모두 주인이 있고, 5분 안에 끝난다', () => {
    const lv: NpcLevel[] = ['easy', 'normal', 'hard']; const mix = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]; const win = { easy: 0, normal: 0, hard: 0 }; let long = 0;
    for (let g = 0; g < 360; g++) { const seats = [0, 1, 2].map((i) => npc(`n${i}`, lv[mix[g % 6][i]])); const t = new Table(seats, { star: g % 2 ? 'on' : 'off' }, g * 13 + 1); const t0 = t.now; while (t.st.phase !== 'result') t.run(500); long = Math.max(long, t.now - t0); expect(t.st.land.every((x) => x >= 0)).toBe(true); for (const x of seats) if (t.st.winners.includes(x.id)) win[x.npcLevel!]++; }
    expect(win.easy).toBeLessThan(win.normal); expect(win.normal).toBeLessThan(win.hard); expect(long).toBeLessThan(300_000);
  });
});

// 이어 그리기: 책 넘기기 · 그림 거르기 · 통했나 · 펼쳐 보기 · 👏 · 숨은 정보 · 폰 하나 모드 · NPC 끼리
import { describe, expect, it } from 'vitest';
import {
  BONUS, CHEER_MS, GRACE_MS, RELAY_DEFAULTS, RELAY_INK, TEXT_MAX, bookOf, cleanText, kindAt, npcDraw, npcGuess, okInk, relay, stepsFor, taskOf, wordsFor, type RelayAction, type RelaySettings, type RelayState,
} from '../../src/engine/relay';
import { DOODLE_NAMES, doodleLines } from '../../src/engine/mini/doodles';
import { lineText } from '../../src/engine/mini/ink';
import { picker } from '../../src/engine/mini/pick';
import { act, advance, pendingHumans, startLocal, viewOf, type LocalSeat } from '../../src/local/session';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

type Any = Record<string, any>;
const human = (id: string, more: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...more });
const npc = (id: string, npcLevel: NpcLevel = 'normal'): SeatInfo => ({ id, isNpc: true, role: 'player', awayMs: 0, brb: false, npcLevel });
const INK = ['00' + '5050' + '9090', '31' + '1010' + '2020' + '3030'];
class Table {
  now = 1_000_000; st: RelayState;
  constructor(public seats: SeatInfo[], s: Partial<RelaySettings> = {}, seed = 5) { this.st = relay.normalize(relay.init({ ...RELAY_DEFAULTS, ...s }, this.ctx(), seed)); }
  ctx() { return { now: this.now, seats: this.seats, chips: {} }; }
  wash(x: RelayState) { this.st = relay.normalize(JSON.parse(JSON.stringify(x))); return this; }
  tick(ms = 500) { this.now += ms; const n = relay.tick(this.st, this.ctx()); if (n) this.wash(n); return this; }
  run(ms: number) { for (let t = 0; t < ms; t += 500) this.tick(); return this; }
  until(ph: string) { for (let i = 0; i < 4000 && this.st.phase !== ph; i++) this.tick(); expect(this.st.phase).toBe(ph); return this; }
  act(seat: string, a: Any): string | null { const r = relay.apply(this.st, seat, a as RelayAction, this.ctx()); if (isError(r)) return r.error; this.wash(r); return null; }
  /** 모두 한 장씩. 글은 text(사람, 책) 로 */
  all(text: (seat: string, book: number) => string = (x) => `글${x}${this.st.step}`) { const step = this.st.step; for (const x of this.st.order) { const b = bookOf(this.st.order, x, step); expect(this.act(x, kindAt(step) === 'draw' ? { type: 'draw', step, ink: INK } : { type: 'guess', step, text: text(x, b) })).toBeNull(); } return this; }
}
const people = (n: number) => 'ABCDEFGH'.slice(0, n).split('').map((x) => human(x));

describe('책 넘기기', () => {
  it('장 수: 짝수로, 사람 수에 맞춰. 셋이면 넷', () => { expect([3, 4, 5, 6, 7, 8].map((n) => stepsFor(8, n))).toEqual([4, 4, 4, 6, 6, 8]); expect(stepsFor(6, 8)).toBe(6); expect(stepsFor(4, 8)).toBe(4); });
  it('장마다 모두 다른 책을 들고, 한 사람이 같은 책을 두 번 안 만난다 (셋일 때 마지막 장만 책 주인)', () => {
    for (let n = 3; n <= 8; n++) { const order = 'ABCDEFGH'.slice(0, n).split(''); const total = stepsFor(8, n); for (let k = 0; k < total; k++) expect(new Set(order.map((x) => bookOf(order, x, k))).size).toBe(n); for (const x of order) { expect(bookOf(order, x, 0)).toBe(order.indexOf(x)); const b = Array.from({ length: total }, (_, k) => bookOf(order, x, k)); for (let k = 1; k < total; k++) expect(b[k]).not.toBe(b[k - 1]); if (n > 3) expect(new Set(b).size).toBe(total); } }
  });
  it('첫 장은 제 낱말을 그리고, 다음 사람은 그 그림만, 그다음 사람은 쓴 낱말만 본다', () => {
    const t = new Table(people(4)); const [a, b, c] = t.st.order; expect(t.st.total).toBe(4); const mine = taskOf(t.st, a)!; expect(mine).toMatchObject({ step: 0, kind: 'draw' }); expect(t.st.words[0]).toContain(mine.word!); t.all(); expect(t.st.step).toBe(1);
    expect(taskOf(t.st, b)).toEqual({ step: 1, kind: 'guess', ink: INK, from: a }); t.all((x) => `글${x}`); expect(taskOf(t.st, c)).toEqual({ step: 2, kind: 'draw', word: `글${b}`, from: b });
  });
  it('두 명이면 기다리고 셋이면 시작한다', () => { const t = new Table(people(2)); expect(t.st.phase).toBe('wait'); t.seats = people(3); t.tick(); expect(t.st.phase).toBe('work'); expect(t.st.total).toBe(4); });
});

describe('내기', () => {
  it('그림: 이상하거나 비었거나 너무 길면 안 받는다', () => {
    expect(okInk(INK)).toBe(true); for (const bad of [[], 'x', ['00'], ['80' + '5050'], ['00' + '505'], ['00' + '50<0'], [null], Array(200).fill('005050'), [('00' + '5050'.repeat(2000))], Array(100).fill('00' + '5050'.repeat(20))]) expect(okInk(bad), JSON.stringify(bad).slice(0, 40)).toBe(false);
    const t = new Table(people(3)); expect(t.act(t.st.order[0], { type: 'draw', step: 0, ink: [] })).toMatch(/그려/); expect(t.act(t.st.order[0], { type: 'guess', step: 0, text: '사과' })).toMatch(/지금은/);
  });
  it('글: 다듬어서 받고, 빈 글은 안 받는다', () => { expect(cleanText('  빨간\n 사과|배 ')).toBe('빨간 사과 배'); expect(cleanText('가'.repeat(50))).toHaveLength(TEXT_MAX); expect(cleanText(undefined)).toBe(''); const t = new Table(people(3)).all(); expect(t.act(t.st.order[0], { type: 'guess', step: 1, text: ' ! ' })).toMatch(/써 주세요/); });
  it('한 번만 낸다. 지난 장에 엇갈려 온 것은 조용히 버린다', () => { const t = new Table(people(3)); const x = t.st.order[0]; t.act(x, { type: 'draw', step: 0, ink: INK }); t.act(x, { type: 'draw', step: 0, ink: [INK[0]] }); expect(t.st.books[0][0].ink).toEqual(INK); t.act(t.st.order[1], { type: 'draw', step: 0, ink: INK }); t.act(t.st.order[2], { type: 'draw', step: 0, ink: INK }); expect(t.act(x, { type: 'draw', step: 0, ink: INK })).toBeNull(); expect(t.st.books.map((b) => b.length)).toEqual([1, 1, 1]); });
  it('시간이 다 되면 조금 더 기다렸다가 안 낸 사람 것을 대신 채운다. 자리를 비운 사람은 일찍', () => {
    const t = new Table(people(3), { time: 60 }); t.act('A', { type: 'draw', step: 0, ink: INK }); t.run(60_000 + GRACE_MS - 500); expect(t.st.step).toBe(0); t.tick(); expect(t.st.step).toBe(1); const autos = t.st.books.flat().filter((p) => p.auto).map((p) => p.seat).sort(); expect(autos).toEqual(['B', 'C']);
    const u = new Table(people(3), { time: 60 }); u.act('A', { type: 'draw', step: 0, ink: INK }); u.act('B', { type: 'draw', step: 0, ink: INK }); u.seats = u.seats.map((s) => (s.id === 'C' ? { ...s, awayMs: 20_000 } : s)); u.run(37_000); expect(u.st.step).toBe(1);
  });
  it('사람이 다 하면 NPC 도 서두른다', () => { const t = new Table([human('A'), human('B'), npc('N'), npc('M')]); for (const x of ['A', 'B']) t.act(x, { type: 'draw', step: 0, ink: INK }); t.run(2_500); expect(t.st.step).toBe(1); });
});

describe('통했나와 펼쳐 보기', () => {
  it('앞 낱말과 통하면 그린 사람과 쓴 사람이 1점씩. 펼칠 때 준다', () => {
    const t = new Table(people(4), { cheer: 'off' }); t.all(); const word = t.st.words[0].split('|').at(-1)!; t.all((_, b) => (b === 0 ? ` ${word}! ` : '엉뚱')); t.all(); t.all((_, b) => (b === 1 ? '엉뚱' : '다름')); expect(t.st.phase).toBe('show'); expect(t.st.points).toEqual({ A: 0, B: 0, C: 0, D: 0 });
    expect((relay.publicView(t.st) as Any).seen).toMatchObject({ owner: t.st.order[0], pages: [] }); const [a, b] = t.st.order; expect(t.act(b, { type: 'next', book: 0, open: 0 })).toMatch(/주인/); expect(t.act(a, { type: 'next', book: 0, open: 0 })).toBeNull(); expect(t.act(a, { type: 'next', book: 0, open: 0 })).toBeNull(); expect(t.st.open).toBe(1); // 두 번 눌러도 한 장
    t.act(a, { type: 'next', book: 0, open: 1 }); expect(t.st.points[a]).toBe(1); expect(t.st.points[b]).toBe(1); expect((relay.publicView(t.st) as Any).seen.pages.map((p: Any) => p.ok)).toEqual([undefined, true]);
    t.until('final'); const pts = t.st.points; expect(Object.values(pts).reduce((s, n) => s + n, 0)).toBe(4); expect(t.st.log.at(-1)).toMatchObject({ kind: 'rlwin' }); const best = Math.max(...Object.values(pts)); for (const x of Object.keys(pts)) if (pts[x] === best) expect(t.st.bonus[x]).toBe(BONUS[0]); else if (!pts[x]) expect(t.st.bonus[x]).toBeUndefined();
  });
  it('👏: 책마다 하나, 내 것에는 못 하고, 모두 고를 때까지 누가 골랐는지만 보인다', () => {
    const t = new Table(people(4)); for (let k = 0; k < 4; k++) t.all(); t.until('cheer'); const pages = t.st.books[0]; const own = (x: string) => pages.findIndex((p) => p.seat === x); expect(t.act('A', { type: 'clap', book: 0, page: own('A') })).toMatch(/다른 사람/); expect(t.act('A', { type: 'clap', book: 0, page: 99 })).toMatch(/없는/);
    t.act('A', { type: 'clap', book: 0, page: own('B') }); const pub = relay.publicView(t.st) as Any; expect(pub.voted).toEqual({ A: true }); expect(pub.claps).toBeUndefined(); expect(pub.seen.claps).toBeUndefined(); t.act('A', { type: 'clap', book: 0, page: own('C') }); for (const x of ['B', 'D']) t.act(x, { type: 'clap', book: 0, page: own('C') }); expect(t.st.phase).toBe('cheer'); t.act('C', { type: 'clap', book: 0, page: own('B') });
    expect(t.st.phase).toBe('clap'); expect(t.st.points).toEqual({ A: 0, B: 1, C: 3, D: 0 }); expect(Object.keys((relay.publicView(t.st) as Any).seen.claps)).toHaveLength(4); t.run(3_500); expect(t.st).toMatchObject({ phase: 'show', book: 1 }); t.until('cheer').run(CHEER_MS + 1_500); expect(t.st.book).toBe(2);
  });
});

describe('숨은 정보', () => {
  it('하는 동안 공개 화면에 낱말도 그림도 없고, 각자는 제 앞 장만 받는다. 펼친 데까지만 보인다', () => {
    const t = new Table([human('A'), human('B'), npc('N'), npc('M')], {}, 3);
    for (let i = 0; i < 3000 && t.st.phase !== 'final'; i++) {
      const pub = relay.publicView(t.st) as Any; for (const k of ['words', 'books', 'claps', 'npcDue', 'rng']) expect(pub[k]).toBeUndefined();
      if (t.st.phase === 'work') {
        expect(pub.seen).toBeUndefined(); const twist = { ...t.st, words: t.st.words.map(() => '바꿈'), books: t.st.books.map((b) => b.map((p) => ({ ...p, ink: ['005050'], text: '바꿈', ok: true }))) }; expect(relay.publicView(twist)).toEqual(pub);
        for (const x of ['A', 'B']) { const v = relay.privateView(t.st, x) as Any; if (t.st.done[x]) { expect(v).toBeNull(); continue; } expect(Object.keys(v).sort()).toEqual(v.kind === 'draw' ? (t.st.step ? ['from', 'kind', 'step', 'word'] : ['kind', 'step', 'word']) : ['from', 'ink', 'kind', 'step']); if (i % 9 === 0) t.act(x, v.kind === 'draw' ? { type: 'draw', step: v.step, ink: INK } : { type: 'guess', step: v.step, text: '모름' }); }
      } else if (t.st.phase === 'show') expect(pub.seen.pages).toHaveLength(t.st.open);
      t.tick();
    }
    expect(t.st.phase).toBe('final'); expect(relay.privateView(t.st, '손님')).toBeNull();
  });
  it('그림이 커도 심판이 쓰는 것과 폰이 받는 것이 넘치지 않는다 (여덟이 꽉 채워 그려도)', () => {
    const line = '00' + '5050'.repeat(900); const big = [line, '00' + '5050'.repeat(500)]; expect(okInk(big)).toBe(true); expect(big.join('').length).toBeLessThanOrEqual(RELAY_INK); const t = new Table(people(8), { steps: 8 });
    for (let k = 0; k < 8; k++) for (const x of t.st.order) t.act(x, kindAt(k) === 'draw' ? { type: 'draw', step: k, ink: big } : { type: 'guess', step: k, text: '가나다' }); expect(JSON.stringify(t.st).length).toBeLessThan(220_000); t.until('cheer'); expect(JSON.stringify(relay.publicView(t.st)).length).toBeLessThan(30_000);
  });
});

describe('폰 하나 모드', () => {
  it('한 명씩 하고, 펼쳐 볼 때는 시계가 흐른다. 👏 는 없다. 누구나 다음 장으로 넘긴다', () => {
    const p = (id: string, isNpc = false): LocalSeat => ({ id, name: id, face: '🐻', bg: '', color: '', isNpc }); let s = startLocal('relay', [p('L0'), p('L1'), p('L2', true)], { cheer: 'on' }, 4); const st = () => s.full as unknown as RelayState; expect(st().s).toMatchObject({ one: 'on', cheer: 'off' }); let n = 0; const seen = new Set<string>();
    for (let i = 0; i < 9000 && st().phase !== 'final'; i++) {
      seen.add(st().phase); const w = pendingHumans(s); if (!w.length) { if (st().phase === 'show' && i % 3 === 0) { const r = act(s, 'L1', { type: 'next', book: st().book, open: st().open }); if (!('error' in r)) s = r; } s = advance(s, 250); continue; }
      const v = viewOf(s, w[0]).priv as Any; expect(v.step).toBe(st().step); const c = s.clock; for (let k = 0; k < 400; k++) s = advance(s, 250); expect(s.clock).toBe(c); const r = act(s, w[0], v.kind === 'draw' ? { type: 'draw', step: v.step, ink: INK } : { type: 'guess', step: v.step, text: '음' }); if ('error' in r) throw new Error(r.error); s = r; n++;
    }
    expect(n).toBe(8); expect([...seen].sort()).toEqual(['show', 'work']); expect(st().phase).toBe('final');
  });
});

describe('NPC', () => {
  it('아는 낱말은 그 그림을, 속에 든 말이라도, 모르면 아무 그림이라도 그린다. 늘 받을 수 있는 그림', () => {
    for (const w of [...DOODLE_NAMES, '빨간 사과', '태양', '듣도보도못한말', '']) for (const lv of ['easy', 'normal', 'hard'] as const) expect(okInk(npcDraw(w, lv, picker(7))), w).toBe(true);
    const look = (w: string) => npcDraw(w, 'hard', picker(3)).length; expect(look('빨간 사과')).toBe(look('사과'));
  });
  it('서투를수록 엉뚱하게 알아본다', () => {
    const rate = (lv: NpcLevel) => { let ok = 0; let n = 0; for (let k = 0; k < 6; k++) for (const w of DOODLE_NAMES) { const p = picker(k * 100 + n); n++; if (npcGuess(doodleLines(w, p).map(lineText), lv, p) === w) ok++; } return ok / n; }; const [e, m, h] = [rate('easy'), rate('normal'), rate('hard')]; expect(e).toBeLessThan(m); expect(m).toBeLessThan(h); expect(e).toBeGreaterThan(0.25); expect(h).toBeLessThan(0.97);
  });
  it('NPC 가 끼면 NPC 가 아는 낱말만, 책마다 다른 낱말', () => { for (const lv of ['easy', 'normal', 'hard'] as const) { const a = wordsFor(lv, 8, true, picker(3)); expect(new Set(a).size).toBe(8); for (const w of a) expect(DOODLE_NAMES).toContain(w.split('|')[0]); expect(new Set(wordsFor(lv, 8, false, picker(3))).size).toBe(8); } });
  it('셋부터 여덟까지 끝까지 간다. 여덟이 해도 8분 안', () => { for (let n = 3; n <= 8; n++) { const t = new Table(Array.from({ length: n }, (_, i) => npc(`N${i}`, (['easy', 'normal', 'hard'] as const)[i % 3])), { steps: 8 }, n); const t0 = t.now; t.until('final'); expect(t.now - t0).toBeLessThan(480_000); expect(t.st.books.every((b) => b.length === t.st.total)).toBe(true); } });
});

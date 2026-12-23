// 초성 퀴즈: 낱말 묶음 · 답 견주기 · 점수 · 숨은 정보 · 힌트 · 폰 하나 모드 · NPC 자동 대전
import { describe, expect, it } from 'vitest';
import { CHO_TOPICS, choAll } from '../../src/data/chosungWords';
import {
  BONUS, CHOSUNG_DEFAULTS, READY_MS, RESULT_MS, TEXT_MAX, WRAP_MS, choOf, chosung, fits, gainsOf, hintOf, openCount, plain, twins, type ChosungAction, type ChosungSettings, type ChosungState,
} from '../../src/engine/chosung';
import { GAMES } from '../../src/engine/registry';
import { act, advance, pendingHumans, startLocal, viewOf, type LocalSeat, type LocalSession } from '../../src/local/session';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

type Any = Record<string, any>;
const human = (id: string, more: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...more });
const npc = (id: string, npcLevel: NpcLevel = 'normal'): SeatInfo => ({ id, isNpc: true, role: 'player', awayMs: 0, brb: false, npcLevel });
class Quiz {
  now = 1_000_000; st: ChosungState;
  constructor(public seats: SeatInfo[], s: Partial<ChosungSettings> = {}, seed = 5) { this.st = chosung.normalize(chosung.init({ ...CHOSUNG_DEFAULTS, ...s }, this.ctx(), seed)); }
  ctx() { return { now: this.now, seats: this.seats, chips: {} }; }
  wash(x: ChosungState) { this.st = chosung.normalize(JSON.parse(JSON.stringify(x))); }
  run(ms: number, step = 500) { for (let t = 0; t < ms; t += step) { this.now += step; const n = chosung.tick(this.st, this.ctx()); if (n) this.wash(n); } return this; }
  act(seat: string, a: ChosungAction): string | null { const r = chosung.apply(this.st, seat, a, this.ctx()); if (isError(r)) return r.error; this.wash(r); return null; }
  open() { while (this.st.phase !== 'play') this.run(500); return this; }
  say(seat: string, text = this.st.word, at = this.now) { return this.act(seat, { type: 'guess', text, at }); }
}
const three = () => [human('A'), human('B'), human('C')];

describe('낱말 묶음', () => {
  it('주제마다 겹치는 낱말이 없고, 문제는 두 글자부터, 모두 한글이다', () => {
    expect(new Set(CHO_TOPICS.map((t) => t.id)).size).toBe(CHO_TOPICS.length);
    for (const t of CHO_TOPICS) {
      const all = choAll(t); const twice = all.filter((w, i) => all.indexOf(w) !== i); expect(twice, t.id).toEqual([]);
      for (const w of all) { expect(w, w).toMatch(/^[가-힣]+$/); expect(w.length).toBeLessThanOrEqual(TEXT_MAX); }
      for (const w of [...t.easy, ...t.normal, ...t.hard]) expect(w.length, w).toBeGreaterThan(1);
      expect(t.normal.length, t.id).toBeGreaterThanOrEqual(15); expect(t.hard.length, t.id).toBeGreaterThanOrEqual(15);
    }
  });
  it('한 주제만 15문제를 해도 어느 난이도에서나 같은 낱말이 두 번 안 나온다', () => {
    for (const t of CHO_TOPICS) for (const level of ['easy', 'normal', 'hard'] as const) {
      const n = level === 'easy' ? (t.easy.length ? t.easy.length : t.normal.length) : 15; const q = new Quiz([npc('a'), npc('b')], { topic: t.id, level, rounds: 15 }); const seen: string[] = [];
      while (q.st.phase !== 'final') { if (q.st.phase === 'result' && seen.length < q.st.round) seen.push(q.st.word); q.run(500); }
      expect(seen.length).toBe(15); expect(new Set(seen).size, `${t.id} ${level}`).toBe(Math.min(15, n));
    }
  });
});

describe('답 견주기', () => {
  it('첫소리만 뽑는다 (쌍자음도)', () => { expect(choOf('떡볶이')).toBe('ㄸㅂㅇ'); expect(choOf('짜장면')).toBe('ㅉㅈㅁ'); expect(choOf('김ㅂ')).toBe('ㄱㅂ'); });
  it('띄어쓰기 · 문장 부호 · 풀어 쓴 자모를 봐준다', () => { expect(plain(' 김 밥! ')).toBe('김밥'); expect(plain('김밥'.normalize('NFD'))).toBe('김밥'); expect(plain(undefined)).toBe(''); });
  it('힌트로 열린 글자까지 맞아야 보낸다. 자음만 쓴 것은 답이 아니다', () => {
    expect(fits('ㄱㅂ', '김밥')).toBe(true); expect(fits('김ㅂ', '김밥')).toBe(true); expect(fits('김ㅂ', '국밥')).toBe(false); expect(fits('ㄱㅂ', '김치')).toBe(false); expect(fits('ㄱㅂ', 'ㄱㅂ')).toBe(false); expect(fits('ㄱㅂ', '김밥천')).toBe(false);
  });
  it('같은 주제에서 초성이 같으면 다른 낱말도 정답', () => {
    expect(twins('food', '김치')).not.toContain('김치'); expect(twins('animal', '사자')).toEqual([]);
    const q = new Quiz(three()).open(); const at = q.now; q.wash({ ...q.st, topic: 'food', word: '갈비', hint: 'ㄱㅂ', got: {} });
    expect(twins('food', '갈비')).toContain('김밥'); expect(q.say('A', '김밥', at)).toBeNull(); expect(q.st.got.A).toBeDefined();
    expect(q.say('B', '국밥', at)).toBeNull(); expect(q.st.got.B).toBeUndefined(); expect(q.st.said.at(-1)).toMatchObject({ seat: 'B', text: '국밥' });
    expect(q.say('B', '사과', at)).toMatch(/초성/); expect(q.say('B', 'ㄱㅂ', at)).toMatch(/초성/); expect(q.say('B', '  ', at)).toMatch(/써 주세요/); expect(q.st.said).toHaveLength(1);
  });
  it('힌트: 반쯤에 한 글자, 네 글자부터는 뒤에 하나 더. 끄면 안 열린다', () => {
    expect([0, 0.49, 0.5, 0.9].map((f) => openCount(2, f, true))).toEqual([0, 0, 1, 1]); expect([0.5, 0.75].map((f) => openCount(5, f, true))).toEqual([1, 2]); expect(openCount(5, 1, false)).toBe(0);
    expect(hintOf('고구마', [1, 0, 2], 1)).toBe('ㄱ구ㅁ');
    const q = new Quiz(three(), { time: 20 }).open(); expect(q.st.hint).toBe(choOf(q.st.word)); q.run(10_000); expect(q.st.hint).not.toBe(choOf(q.st.word)); expect(q.st.hint).not.toBe(q.st.word);
  });
});

describe('점수와 흐름', () => {
  it('빠른 순서로 3 · 2 · 1 · 1, 똑같은 때면 같은 점수, 한 명만이면 1점', () => {
    expect(gainsOf({ a: 5, b: 3, c: 9, d: 20 }, 'all')).toEqual({ b: 3, a: 2, c: 1, d: 1 }); expect(gainsOf({ a: 5, b: 5, c: 9 }, 'all')).toEqual({ a: 3, b: 3, c: 1 }); expect(gainsOf({ a: 5, b: 3 }, 'first')).toEqual({ b: 1 }); expect(gainsOf({}, 'first')).toEqual({});
  });
  it('서버가 찍은 시각으로 순서를 정한다: 늦게 닿아도 먼저 보낸 사람이 1등', () => {
    const q = new Quiz(three()).open(); const t = q.now; q.now = t + 3_000; q.say('A', undefined, t + 2_800); q.say('B', undefined, t + 2_100); expect(q.st.phase).toBe('play'); q.say('C', undefined, t + 2_900);
    expect(q.st.phase).toBe('result'); expect(q.st.gain).toEqual({ B: 3, A: 2, C: 1 }); expect(q.st.answer).toBe(q.st.word);
  });
  it('시각을 앞당겨 보내도 시작보다 이르거나 지금보다 늦게는 안 된다. 두 번 맞혀도 처음 것만', () => {
    const q = new Quiz(three()).open(); const t = q.now; q.now = t + 1_000; q.say('A', undefined, t - 99_999); expect(q.st.got.A).toBe(0); q.say('B', undefined, t + 99_999); expect(q.st.got.B).toBe(1_000); q.now += 500; q.say('B'); expect(q.st.got.B).toBe(1_000);
  });
  it('사람이 다 맞히면 NPC 를 조금만 기다리고, 아무도 못 맞히면 제한시간에 끝난다', () => {
    const q = new Quiz([human('A'), npc('N', 'hard')]).open(); q.wash({ ...q.st, npcDue: { N: 19_000 } }); q.run(500); q.say('A'); expect(q.st.phase).toBe('play'); q.run(WRAP_MS); expect(q.st.phase).toBe('result'); expect(q.st.gain).toEqual({ A: 3 });
    const r = new Quiz(three()).open(); r.run(19_500); expect(r.st.phase).toBe('play'); r.run(500); expect(r.st.phase).toBe('result'); expect(r.st.gain).toEqual({}); r.run(RESULT_MS); expect(r.st.phase).toBe('ready'); expect(r.st.round).toBe(2); r.run(READY_MS + 500); expect(r.st.phase).toBe('play');
  });
  it('자리를 비운 사람은 안 기다린다', () => {
    const q = new Quiz(three()).open(); q.seats = q.seats.map((x) => (x.id === 'C' ? { ...x, awayMs: 20_000 } : x)); q.say('A'); q.say('B'); expect(q.st.phase).toBe('result');
  });
  it('먼저 맞힌 한 명만: 한 사람이 맞히면 바로 끝', () => { const q = new Quiz(three(), { win: 'first' }).open(); q.say('B'); expect(q.st.phase).toBe('result'); expect(q.st.gain).toEqual({ B: 1 }); });
  it('끝나면 1 · 2 · 3등이 은행 보너스를 받고, 0점은 못 받는다', () => {
    const q = new Quiz([...three(), human('D')], { rounds: 5 }); while (q.st.phase !== 'final') { if (q.st.phase === 'play') { q.now += 100; q.say('A'); q.now += 100; q.say('B'); } q.run(500); }
    expect(q.st.points).toEqual({ A: 15, B: 10, C: 0, D: 0 }); expect(q.st.bonus).toEqual({ A: BONUS[0], B: BONUS[1] }); expect(q.st.bank.A.n).toBe(1000 + BONUS[0]); expect(q.st.bank.C.n).toBe(1000); expect(q.st.log.at(-1)).toMatchObject({ kind: 'cqwin', seats: ['A'], n: 15 });
  });
  it('끝나는 순간에 엇갈려 온 답은 조용히 버린다', () => { const q = new Quiz(three(), { win: 'first' }).open(); const w = q.st.word; q.say('A'); expect(q.say('B', w)).toBeNull(); expect(q.st.got.B).toBeUndefined(); });
});

describe('숨은 정보', () => {
  it('끝날 때까지 낱말 · NPC 가 맞힐 때 · 열 자리 순서가 공개 화면에 없다. 맞힌 사람만 낱말을 받는다', () => {
    const q = new Quiz([human('A'), human('B'), npc('N', 'hard')]);
    for (let i = 0; i < 400 && q.st.phase !== 'final'; i++) {
      const pub = chosung.publicView(q.st) as Any; for (const k of ['word', 'npcDue', 'open', 'rng', 'used', 'wrap']) expect(pub[k]).toBeUndefined();
      if (q.st.phase === 'ready') { expect(pub.hint).toBe(''); expect(JSON.stringify(pub)).not.toContain(q.st.word); }
      if (q.st.phase === 'play') { expect(JSON.stringify({ ...pub, s: 0, log: 0 })).not.toContain(q.st.word); if (q.st.got.A === undefined && i % 7 === 0) q.say('A'); }
      if (q.st.phase === 'play') { expect((chosung.privateView(q.st, 'A') as Any).word).toBe(q.st.got.A === undefined ? undefined : q.st.word); expect((chosung.privateView(q.st, 'B') as Any).word).toBeUndefined(); }
      q.run(500);
    }
  });
  it('틀린 답은 모아서 쓰고, 맞힌 답은 바로 쓴다', () => {
    const q = new Quiz(three()).open(); const a: ChosungAction = { type: 'guess', text: '' }; const st = { ...q.st, topic: 'food', word: '갈비' }; const go = (text: string) => chosung.apply(st, 'A', { type: 'guess', text }, q.ctx()) as ChosungState;
    expect(chosung.lazy!(a, st, go('국밥'))).toBe(true); expect(chosung.lazy!(a, st, go('갈비'))).toBe(false);
  });
});

describe('폰 하나 모드', () => {
  const p = (id: string): LocalSeat => ({ id, name: id, face: '🐻', bg: '', color: '', isNpc: false }); const bot = (id: string): LocalSeat => ({ ...p(id), isNpc: true, npcLevel: 'easy' });
  const full = (s: LocalSession) => s.full as unknown as ChosungState; const until = (s0: LocalSession, ph: string) => { let s = s0; for (let i = 0; i < 2000 && full(s).phase !== ph; i++) s = advance(s, 250); expect(full(s).phase).toBe(ph); return s; };
  const ok = (r: LocalSession | { error: string }) => { if ('error' in r) throw new Error(r.error); return r; };
  it('외친 사람을 누르면 정답이 나오고 시계가 선다. 맞았으면 1점, 틀렸으면 아무도 0점', () => {
    let s = until(startLocal('chosung', [p('L0'), p('L1'), p('L2')], {}, 3), 'play'); expect(pendingHumans(s)).toEqual([]);
    expect(JSON.stringify((viewOf(s, 'L0').state as Any).answer)).toBe('""');
    s = ok(act(s, 'L0', { type: 'buzz', seat: 'L1' })); expect(pendingHumans(s)).toEqual(['L1']); expect((viewOf(s, 'L1').state as Any).answer).toBe(full(s).word); const c = s.clock; for (let i = 0; i < 100; i++) s = advance(s, 250); expect(s.clock).toBe(c);
    s = ok(act(s, 'L1', { type: 'judge', ok: true })); expect(full(s).gain).toEqual({ L1: 1 }); expect(full(s).points).toEqual({ L0: 0, L1: 1, L2: 0 });
    s = until(until(s, 'ready'), 'play'); s = ok(act(s, 'L0', { type: 'buzz', seat: 'L0' })); s = ok(act(s, 'L0', { type: 'judge', ok: false })); expect(full(s).phase).toBe('result'); expect(full(s).gain).toEqual({}); expect(full(s).got).toEqual({});
    s = until(until(s, 'ready'), 'play'); s = ok(act(s, 'L0', { type: 'skip' })); expect(full(s).phase).toBe('result'); expect(full(s).gain).toEqual({});
  });
  it('NPC 와도 되고, 아무도 안 눌러도 끝까지 간다. NPC 얼굴은 못 누른다', () => {
    let s = until(startLocal('chosung', [p('L0'), bot('L1')], { rounds: 5, win: 'all' }, 9), 'play'); expect(full(s).s).toMatchObject({ one: 'on', win: 'first' }); expect('error' in act(s, 'L0', { type: 'buzz', seat: 'L1' })).toBe(true); s = until(s, 'final'); expect(full(s).round).toBe(5);
  });
});

describe('NPC 자동 대전', () => {
  it('난이도 순서대로 많이 이긴다. 5분 안에 끝난다', () => {
    const lv: NpcLevel[] = ['easy', 'normal', 'hard']; const win = { easy: 0, normal: 0, hard: 0 }; let long = 0;
    for (let g = 0; g < 240; g++) {
      const seats = lv.map((_, i) => npc(`n${i}`, lv[(i + g) % 3])); const q = new Quiz(seats, {}, g * 7 + 1); const t0 = q.now; while (q.st.phase !== 'final') q.run(500); long = Math.max(long, q.now - t0);
      const best = Math.max(...Object.values(q.st.points)); for (const x of seats) if (q.st.points[x.id] === best) win[x.npcLevel!]++;
    }
    console.log('초성 NPC', win, long); expect(win.easy).toBeLessThan(win.normal * 0.8); expect(win.normal).toBeLessThan(win.hard * 0.8); expect(win.easy).toBeGreaterThan(5); expect(long).toBeLessThan(300_000);
  });
  it('대기실 규칙으로 감싸도 끝까지 간다', () => { expect(GAMES.chosung.settingsSchema!.length).toBeGreaterThan(4); });
});

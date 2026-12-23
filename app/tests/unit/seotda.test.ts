// 섯다: 족보 · 특수패 승부 · 걸기 · 다시 하기 · 배틀칩 · 숨은 정보 · 폰 하나 모드 · NPC 자동 대전
import { describe, expect, it } from 'vitest';
import { DECK, R, RANK_TABLE, SPECIAL_TABLE, duelOdds, handOf, hwatuLabel, judge, kindOf, monthOf, oddsOf } from '../../src/engine/seotdaMath';
import { AGAIN_MAX, AGAIN_MS, RESULT_MS, SEOTDA_DEFAULTS, alive, raiseTo, seotda, type SeotdaAction, type SeotdaSettings, type SeotdaState } from '../../src/engine/seotda';
import { act, advance, pendingHumans, startLocal, viewOf, type LocalSeat, type LocalSession } from '../../src/local/session';
import { hwatuFace } from '../../src/ui/hwatuArt';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

type Any = Record<string, any>;
const human = (id: string, more: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...more });
const npc = (id: string, npcLevel: NpcLevel = 'normal'): SeatInfo => ({ id, isNpc: true, role: 'player', awayMs: 0, brb: false, npcLevel });
class Table {
  now = 1_000_000; st: SeotdaState;
  constructor(public seats: SeatInfo[], s: Partial<SeotdaSettings> = {}, seed = 5, public chips: Any = {}) { this.st = seotda.normalize(seotda.init({ ...SEOTDA_DEFAULTS, ...s }, this.ctx(), seed)); }
  ctx() { return { now: this.now, seats: this.seats, chips: this.chips }; }
  wash(x: SeotdaState) { this.st = seotda.normalize(JSON.parse(JSON.stringify(x))); return this; }
  run(ms: number, step = 500) { for (let t = 0; t < ms; t += step) { this.now += step; const n = seotda.tick(this.st, this.ctx()); if (n) this.wash(n); } return this; }
  act(seat: string, kind: string): string | null { const r = seotda.apply(this.st, seat, { type: 'bet', kind } as SeotdaAction, this.ctx()); if (isError(r)) return r.error; this.wash(r); return null; }
  go(kind: string) { return this.act(this.st.turn, kind); }
  hands(h: Record<string, number[]>) { return this.wash({ ...this.st, hands: { ...this.st.hands, ...h } }); }
}
/** 달로 카드 고르기. 뒤에 + 를 붙이면 앞장 (광 · 열끗) */
const c = (t: string) => t.split(' ').map((x) => (parseInt(x, 10) - 1) * 2 + (x.endsWith('+') ? 0 : 1));
const name = (t: string, special = true) => handOf(c(t), special).name;
const three = () => [human('A'), human('B'), human('C')];
const sum = (st: SeotdaState) => Object.values(st.bank).reduce((s, b) => s + b.n - b.debt, 0);

describe('화투와 족보', () => {
  it('스무 장: 달마다 둘, 광 셋, 열끗 여덟, 띠 아홉. 이름과 그림이 모두 다르다', () => {
    expect(DECK.map(monthOf).filter((m) => m === 7)).toHaveLength(2); const k = DECK.map(kindOf); expect([k.filter((x) => x === 'gwang').length, k.filter((x) => x === 'yeol').length, k.filter((x) => x === 'tti').length]).toEqual([3, 8, 9]);
    expect(new Set(DECK.map(hwatuLabel)).size).toBe(20); expect(new Set(DECK.map((x) => hwatuFace(x))).size).toBe(20); for (const x of DECK) for (const small of [true, false]) { const s = hwatuFace(x, small); expect(s).not.toMatch(/NaN|undefined/); expect((s.match(/<svg/g) ?? []).length).toBe(1); }
  });
  it('이름', () => {
    expect(['3+ 8+', '1+ 3+', '1+ 8+', '10 10+', '9 9+', '1 1+', '1 2', '4 1', '9 1+', '1 10', '10+ 4', '6 4'].map((x) => name(x))).toEqual(['삼팔광땡', '일삼광땡', '일팔광땡', '장땡', '9땡', '삥땡', '알리', '독사', '구삥', '장삥', '장사', '세륙']);
    expect(['5 4', '2 8', '3 8+', '6 7', '10 9'].map((x) => name(x))).toEqual(['갑오', '망통', '1끗', '3끗', '갑오']);
    expect(['3 7', '4+ 7+', '4 7+', '4 9', '4+ 9+', '4+ 9'].map((x) => name(x))).toEqual(['땡잡이', '암행어사', '1끗', '구사', '멍텅구리 구사', '구사']); expect(['3 7', '4+ 7+', '4+ 9+'].map((x) => name(x, false))).toEqual(['망통', '1끗', '3끗']);
  });
  it('높은 순서대로 (족보 표도 같은 순서)', () => {
    const order = ['3+ 8+', '1+ 8+', '10 10+', '9 9+', '1 1+', '1 2', '1 4', '1 9', '1 10', '4 10', '4 6', '4 5', '3 5', '2 8'].map((x) => handOf(c(x)).rank); expect([...order].sort((a, b) => b - a)).toEqual(order); expect(new Set(order).size).toBe(order.length);
    const table = RANK_TABLE.map((r) => handOf(r.cards).rank); expect([...table].sort((a, b) => b - a)).toEqual(table); for (const r of RANK_TABLE) expect(r.name).toContain(handOf(r.cards).name.replace('삥땡', '1땡').replace(/^일삼광땡$/, '일삼광땡')); for (const r of SPECIAL_TABLE) expect(handOf(r.cards).name).toBe(r.name);
  });
});

describe('승부', () => {
  const win = (h: Record<string, string>, special = true) => judge(Object.fromEntries(Object.entries(h).map(([k, v]) => [k, c(v)])), special);
  it('높은 족보가 이기고, 같으면 비긴 사람끼리 다시', () => { expect(win({ a: '1 2', b: '9 9+' })).toMatchObject({ winners: ['b'], again: '' }); expect(win({ a: '1 2', b: '1+ 2+', d: '5 6' })).toEqual({ winners: ['a', 'b'], again: 'tie', who: ['a', 'b'] }); });
  it('땡잡이는 1땡부터 9땡만 잡고, 잡을 땡이 없으면 망통', () => {
    expect(win({ a: '3 7', b: '9 9+' })).toMatchObject({ winners: ['a'], by: 'catch' }); expect(win({ a: '3 7', b: '10 10+' })).toMatchObject({ winners: ['b'] }); expect(win({ a: '3 7', b: '5 6' }).winners).toEqual(['b']); expect(win({ a: '3+ 7', b: '1+ 8+' }).winners).toEqual(['b']);
    expect(win({ a: '3 7', b: '9 9+' }, false).winners).toEqual(['b']); expect(win({ a: '3 7', b: '3+ 7+', d: '5 5+' })).toMatchObject({ winners: ['a', 'b'], again: 'tie' });
  });
  it('암행어사는 일삼 · 일팔광땡만 잡는다', () => { expect(win({ a: '4+ 7+', b: '1+ 8+' })).toMatchObject({ winners: ['a'], by: 'spy' }); expect(win({ a: '4+ 7+', b: '3+ 8+' }).winners).toEqual(['b']); expect(win({ a: '4+ 7+', b: '2 2+' }).winners).toEqual(['b']); });
  it('구사는 알리까지, 멍텅구리 구사는 9땡까지 모두 다시', () => {
    expect(win({ a: '4 9', b: '1 2' })).toMatchObject({ again: 'gusa', who: ['a', 'b'] }); expect(win({ a: '4 9', b: '1 1+' })).toMatchObject({ again: '', winners: ['b'] }); expect(win({ a: '4+ 9+', b: '5 5+' }).again).toBe('mgusa'); expect(win({ a: '4+ 9+', b: '10 10+' })).toMatchObject({ again: '', winners: ['b'] });
    expect(win({ a: '4 9' })).toMatchObject({ again: '', winners: ['a'] });
  });
  it('이길 확률: 좋은 패일수록 높고, 사람이 많을수록 낮다', () => {
    expect(duelOdds(c('3+ 8+'))).toBe(1); expect(duelOdds(c('10 10+'))).toBeGreaterThan(duelOdds(c('5 5+'))); expect(duelOdds(c('5 5+'))).toBeGreaterThan(duelOdds(c('1 2'))); expect(duelOdds(c('1 2'))).toBeGreaterThan(duelOdds(c('5 6')));
    expect(oddsOf(c('1 2'), 5)).toBeLessThan(oddsOf(c('1 2'), 1)); expect(oddsOf(c('1+'), 1)).toBeGreaterThan(oddsOf(c('6'), 1));
  });
});

describe('걸기', () => {
  it('차례대로, 모두 맞추면 펼친다. 배틀칩은 늘거나 줄지 않는다', () => {
    const t = new Table(three()); expect(t.st.pot).toBe(30); const first = t.st.turn; expect(t.act(t.st.participants.find((x) => x !== first)!, 'check')).toMatch(/차례/); t.hands({ A: c('1 2'), B: c('5 6'), C: c('2+ 6+') });
    expect(t.go('call')).toMatch(/맞출 돈/); expect(t.go('bbing')).toBeNull(); expect(t.go('check')).toMatch(/체크/); expect(t.go('bbing')).toMatch(/처음/); expect(t.go('ddadang')).toBeNull(); expect(t.st.curBet).toBe(20); expect(t.go('call')).toBeNull(); expect(t.go('call')).toBeNull();
    expect(t.st.phase).toBe('result'); expect(t.st.pot).toBe(90); expect(t.st.winners).toEqual(['A']); expect(t.st.payout).toEqual({ A: 60, B: -30, C: -30 }); expect(sum(t.st)).toBe(3000); t.run(RESULT_MS); expect(t.st.round).toBe(2); expect(t.st.turn).toBe('A'); // 이긴 사람부터
  });
  it('모두 체크하면 그대로 펼치고, 모두 다이하면 남은 한 사람이 가져간다 (패는 안 보인다)', () => {
    const t = new Table(three()); for (let i = 0; i < 3; i++) t.go('check'); expect(t.st.phase).not.toBe('bet');
    const u = new Table(three()); u.go('bbing'); u.go('die'); u.go('die'); expect(u.st.phase).toBe('result'); expect(u.st.winners).toHaveLength(1); expect(u.st.shown).toEqual({}); expect((seotda.publicView(u.st) as Any).hands).toBeUndefined();
  });
  it('따당은 두 배, 하프는 판돈의 반, 상한과 횟수를 지킨다', () => {
    const t = new Table(three(), { cap: 10, raises: 1 }); const x = t.st.turn; expect(raiseTo(t.st, x, 'ddadang')).toBe(20); expect(raiseTo(t.st, x, 'half')).toBe(15); t.go('half'); expect(t.st.curBet).toBe(15); t.go('half'); expect(t.st.curBet).toBe(15 + 30); t.go('half'); expect(t.st.curBet).toBe(100); expect(t.st.turn).toBe(x); expect(t.go('ddadang')).toMatch(/못 올려/); expect(t.go('call')).toBeNull();
  });
  it('시간이 다 되면 체크 아니면 다이, 자리를 비우면 대리', () => {
    const t = new Table(three()); t.run(20_000 + 1_000); expect(t.st.last?.kind).toBe('check'); t.go('bbing'); const late = t.st.turn; t.run(20_000); expect(t.st.folded[late]).toBe(true);
    const u = new Table([human('A', { awayMs: 20_000 }), human('B', { awayMs: 20_000 })]); u.run(5_000); expect(Object.keys(u.st.proxy).length).toBeGreaterThan(0);
  });
  it('모자라면 가족 대출', () => { const t = new Table(three(), { ante: 50 }, 5, { B: { n: 20, debt: 0 } }); expect(t.st.bank.B).toEqual({ n: 470, debt: 500 }); });
  it('한 장씩: 첫 장에 걸고, 둘째 장을 받고 또 건다', () => {
    const t = new Table(three(), { deal: 'one' }); expect(Object.values(t.st.hands).map((h) => h.length)).toEqual([1, 1, 1]); const before = t.st.hands.A[0]; t.go('die'); t.go('check'); t.go('check'); expect(t.st.phase).toBe('bet'); expect(t.st.street).toBe(2); expect(alive(t.st)).toHaveLength(2);
    for (const x of alive(t.st)) expect(t.st.hands[x]).toHaveLength(2); if (alive(t.st).includes('A')) expect(t.st.hands.A[0]).toBe(before); expect(new Set(Object.values(t.st.hands).flat()).size).toBe(5);
  });
});

describe('다시 하기', () => {
  const tie = { A: c('1 2'), B: c('1+ 2+'), C: c('5 6') };
  it('비긴 사람끼리만, 판돈을 둔 채로 새 패를 받는다', () => {
    const t = new Table(three()).hands(tie); for (let i = 0; i < 3; i++) t.go('check'); expect(t.st).toMatchObject({ phase: 'again', again: 'tie', who: ['A', 'B'], pot: 30 }); expect(Object.keys((seotda.publicView(t.st) as Any).hands)).toHaveLength(3);
    t.run(AGAIN_MS); expect(t.st).toMatchObject({ phase: 'bet', redo: 1, pot: 30, round: 1 }); expect(alive(t.st)).toEqual(['A', 'B']); expect(Object.keys(t.st.hands).sort()).toEqual(['A', 'B']); expect(t.act('C', 'check')).toMatch(/차례/); expect((seotda.publicView(t.st) as Any).hands).toBeUndefined();
  });
  it('구사면 남은 사람 모두, 다이한 사람은 못 돌아온다', () => {
    const t = new Table(three()); const out = t.st.turn; t.go('die'); const [x, y] = alive(t.st); t.hands({ [x]: c('4 9'), [y]: c('1 2') }); t.go('check'); t.go('check'); expect(t.st.again).toBe('gusa'); t.run(AGAIN_MS); expect(alive(t.st).sort()).toEqual([x, y].sort()); expect(t.st.folded[out]).toBe(true);
  });
  it('세 번까지만 다시 하고 나눠 갖는다. 나눠 갖기로 하면 바로', () => {
    const t = new Table(three()); for (let k = 0; k <= AGAIN_MAX; k++) { const [x, y] = alive(t.st); t.hands({ C: c('5 6'), [x]: c('1 2'), [y]: c('1+ 2+') }); while (t.st.phase === 'bet') t.go('check'); if (k < AGAIN_MAX) { expect(t.st.phase).toBe('again'); t.run(AGAIN_MS); } } expect(t.st.phase).toBe('result'); expect(t.st.winners).toEqual(['A', 'B']); expect(t.st.payout).toEqual({ A: 5, B: 5, C: -10 });
    const u = new Table(three(), { tie: 'split' }).hands(tie); for (let i = 0; i < 3; i++) u.go('check'); expect(u.st.phase).toBe('result'); expect(u.st.winners).toEqual(['A', 'B']);
  });
});

describe('숨은 정보와 폰 하나 모드', () => {
  it('걸고 있는 동안에는 남의 패가 어디에도 없다: 패와 덱을 바꿔도 공개 화면이 같다', () => {
    const t = new Table([human('A'), npc('N1'), npc('N2')], { deal: 'one' }, 9); let looked = 0;
    for (let i = 0; i < 600 && t.st.phase !== 'final'; i++) {
      if (t.st.phase === 'bet') { const pub = seotda.publicView(t.st) as Any; for (const k of ['hands', 'deck', 'rng', 'npcAt']) expect(pub[k]).toBeUndefined(); expect(pub.shown).toEqual({}); const other = { ...t.st, hands: Object.fromEntries(Object.entries(t.st.hands).map(([k, h]) => [k, h.map((x) => 19 - x)])), deck: [] }; expect(seotda.publicView(other)).toEqual(pub); expect(seotda.privateView(t.st, 'A')).toEqual({ round: t.st.round, redo: t.st.redo, hand: t.st.hands.A }); looked++; }
      if (t.st.phase === 'bet' && t.st.turn === 'A') t.go(t.st.curBet > (t.st.bets.A ?? 0) ? 'call' : 'check'); t.run(500);
    }
    expect(looked).toBeGreaterThan(20);
  });
  it('폰 하나: 차례인 사람만 기다리고 그 사람 패만 보인다', () => {
    const p = (id: string): LocalSeat => ({ id, name: id, face: '🐻', bg: '', color: '', isNpc: false }); let s: LocalSession = startLocal('seotda', [p('L0'), p('L1')], { rounds: 5 }, 4); let turns = 0;
    for (let i = 0; i < 4000 && (s.full as Any).phase !== 'final'; i++) { const w = pendingHumans(s); if (!w.length) { s = advance(s, 250); continue; } expect((viewOf(s, w[0]).priv as Any).hand).toEqual((s.full as Any).hands[w[0]]); expect(viewOf(s, '').priv).toBeNull(); const st = s.full as unknown as SeotdaState; const r = act(s, w[0], { type: 'bet', kind: st.curBet > (st.bets[w[0]] ?? 0) ? 'call' : 'check' }); if ('error' in r) throw new Error(r.error); s = r; turns++; }
    expect((s.full as Any).phase).toBe('final'); expect(turns).toBeGreaterThanOrEqual(10);
  });
});

describe('NPC 자동 대전', () => {
  it('난이도 순서대로 번다. 배틀칩 합은 그대로, 열 판이 8분 안에 끝난다', () => {
    const lv: NpcLevel[] = ['easy', 'normal', 'hard']; const mix = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]; const got = { easy: 0, normal: 0, hard: 0 }; let long = 0; let again = 0;
    for (let g = 0; g < 900; g++) {
      const seats = [0, 1, 2].map((i) => npc(`n${i}`, lv[mix[g % 6][i]])); const t = new Table(seats, g % 2 ? {} : { deal: 'one' }, g * 13 + 1); const t0 = t.now; while (t.st.phase !== 'final') { const was = t.st.phase; t.run(500); if (t.st.phase === 'again' && was !== 'again') again++; } long = Math.max(long, t.now - t0); expect(sum(t.st)).toBe(3000);
      for (const x of seats) got[x.npcLevel!] += t.st.bank[x.id].n - t.st.bank[x.id].debt - 1000;
    }
    expect(got.easy).toBeLessThan(got.normal); expect(got.easy).toBeLessThan(0); expect(got.hard).toBeGreaterThan(got.normal); expect(long).toBeLessThan(480_000); expect(again).toBeGreaterThan(300); expect(R.top).toBeGreaterThan(R.gwang);
  });
});

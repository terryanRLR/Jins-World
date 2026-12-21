import { describe, expect, it } from 'vitest';
import { sevens, SEVENS_DEFAULTS, RESULT_MS, FIRST_CARD, active, passLeft, type SevensSettings, type SevensState } from '../../src/engine/sevens';
import { canPlay, npcPlay, playInfo, rowEnds } from '../../src/engine/sevensMath';
import { cardOf, type Card } from '../../src/engine/cards';
import { GAMES, catOf } from '../../src/engine/registry';
import { cardsFor } from '../../src/engine/ruleCards';
import { describe as say } from '../../src/ui/summary';
import { roundWinners } from '../../src/engine/streak';
import { LOCAL_GAMES, pendingSeats, startLocal, act, type LocalSeat } from '../../src/local/session';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[], chips?: Ctx['chips']): Ctx => ({ now, seats, chips });
const three = [seat('a'), seat('b'), seat('c')];
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const c = (name: string): Card => cardOf(SUITS.indexOf(name[0]), RANKS.indexOf(name.slice(1)));
const cs = (...names: string[]) => names.map(c);
const SEVENS = cs('♠7', '♥7', '♦7', '♣7');

function ok(r: ReturnType<typeof sevens.apply>): SevensState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
const start = (s: Partial<SevensSettings> = {}, seats = three, seed = 7, chips?: Ctx['chips']) => sevens.init(s, ctx(0, seats, chips), seed);
function setup(st: SevensState, hands: Record<string, string[]>, board: string[] = [], turn = 'a'): SevensState {
  const h: Record<string, Card[]> = {};
  for (const x of st.participants) h[x] = cs(...(hands[x] ?? []));
  return { ...st, hands: h, board: [...SEVENS, ...cs(...board)], turn, passes: {}, done: [], out: [], last: null, phase: 'play', deadline: 1000 + st.s.time * 1000 };
}
const play = (st: SevensState, who: string, name: string, now = 1000) => ok(sevens.apply(st, who, { type: 'play', card: c(name) }, ctx(now, three)));
const pass = (st: SevensState, who: string, now = 1000) => ok(sevens.apply(st, who, { type: 'pass' }, ctx(now, three)));
const chipSum = (st: SevensState) => Object.values(st.bank).reduce((x, b) => x + b.n - b.debt, 0);

describe('세븐 · 셈', () => {
  it('7부터 바로 이어지는 카드만 낼 수 있다', () => {
    expect(canPlay(c('♠8'), SEVENS)).toBe(true);
    expect(canPlay(c('♠6'), SEVENS)).toBe(true);
    expect(canPlay(c('♠9'), SEVENS)).toBe(false);
    expect(canPlay(c('♠9'), [...SEVENS, c('♠8')])).toBe(true);
    expect(canPlay(c('♠5'), [...SEVENS, c('♠8')])).toBe(false);
    expect(canPlay(c('♠7'), SEVENS)).toBe(false); // 이미 판에
    expect(rowEnds(0, [...SEVENS, ...cs('♠8', '♠6', '♠5')])).toEqual({ lo: 4, hi: 7 });
  });
  it('빠진 사람 카드가 판에 미리 있으면 줄이 닿을 때 이어진다', () => {
    const board = [...SEVENS, ...cs('♥10', '♥J')]; // ♥8 ♥9 없이 놓임
    expect(canPlay(c('♥8'), board)).toBe(true);
    expect(canPlay(c('♥Q'), board)).toBe(false);
    expect(canPlay(c('♥Q'), [...board, ...cs('♥8', '♥9')])).toBe(true);
  });
  it('NPC: 쉬움 아무거나, 보통 · 어려움 내 길을 여는 카드부터, 어려움은 남만 좋은 카드뿐이면 패스로 막는다', () => {
    const hand = cs('♠8', '♠10', '♥6');
    expect(playInfo(c('♠8'), hand, SEVENS)).toEqual({ mine: 1, opens: 1 }); // 내 ♠10 쪽으로, 남의 ♠9 를 연다
    expect(npcPlay(hand, SEVENS, 3, 'normal', 1).card).toBe(c('♠8'));
    expect(npcPlay(hand, SEVENS, 3, 'hard', 1).card).toBe(c('♠8'));
    const blocker = cs('♥6', '♣2', '♣K');
    expect(npcPlay(blocker, SEVENS, 3, 'hard', 1).card).toBeNull(); // ♥6 은 남에게 ♥5 ~ A 를 열어 줄 뿐
    expect(npcPlay(blocker, SEVENS, 1, 'hard', 1).card).toBe(c('♥6')); // 패스가 모자라면 낸다
    expect(npcPlay(blocker, SEVENS, 3, 'normal', 1).card).toBe(c('♥6'));
    expect(npcPlay(cs('♣2'), SEVENS, 3, 'easy', 1).card).toBeNull();
  });
});

describe('세븐 · 판', () => {
  it('카드를 다 나누고 7 넷을 판에, ◆7 을 가졌던 사람부터', () => {
    const st = start();
    expect(st.board.sort((x, y) => x - y)).toEqual([...SEVENS].sort((x, y) => x - y));
    const total = Object.values(st.hands).reduce((a, h) => a + h.length, 0);
    expect(total).toBe(48);
    for (const h of Object.values(st.hands)) expect(h.some((x) => SEVENS.includes(x))).toBe(false);
    // ◆7 을 가졌던 사람이 첫 차례
    const raw = sevens.init({}, ctx(0, three), 7);
    expect(raw.participants).toContain(raw.turn);
    expect(FIRST_CARD).toBe(c('♦7'));
    const pub = sevens.publicView(st) as Record<string, unknown>;
    expect(pub.hands).toBeUndefined();
    expect(pub.counts).toEqual(Object.fromEntries(st.participants.map((x) => [x, st.hands[x].length])));
  });
  it('이어지는 카드만 내고, 차례가 넘어간다', () => {
    let st = setup(start(), { a: ['♠8', '♠10', '♥2'], b: ['♠9', '♦K'], c: ['♣6', '♣5'] });
    expect(sevens.apply(st, 'a', { type: 'play', card: c('♠10') }, ctx(1000, three))).toEqual({ error: '아직 이어지지 않는 카드예요' });
    expect(sevens.apply(st, 'b', { type: 'play', card: c('♠9') }, ctx(1000, three))).toEqual({ error: '내 차례가 아니에요' });
    st = play(st, 'a', '♠8');
    expect(st.turn).toBe('b');
    st = play(st, 'b', '♠9');
    expect(st.board).toContain(c('♠9'));
    expect(st.turn).toBe('c');
  });
  it('일부러 패스할 수 있고, 패스를 다 쓰면 낼 수 있는 카드는 내야 한다. 못 내면 빠지고 손패를 판에', () => {
    let st = setup(start({ passes: 1 }), { a: ['♠8', '♥2'], b: ['♦K', '♦Q'], c: ['♣6', '♣5'] });
    st = pass(st, 'a'); // 낼 수 있어도 일부러 패스
    expect(st.passes.a).toBe(1);
    st = pass(st, 'b');
    st = play(st, 'c', '♣6');
    expect(sevens.apply(st, 'a', { type: 'pass' }, ctx(1000, three))).toEqual({ error: '패스를 다 썼어요. 낼 수 있는 카드를 내요' });
    st = play(st, 'a', '♠8');
    // b 는 패스를 다 썼고 낼 카드도 없다 → 패스하면 빠진다
    st = pass(st, 'b');
    expect(st.out).toEqual(['b']);
    expect(st.board).toEqual(expect.arrayContaining(cs('♦K', '♦Q')));
    expect(st.hands.b).toEqual([]);
    expect(active(st)).toEqual(['a', 'c']);
    expect(st.log.some((e) => e.kind === 'sbust')).toBe(true);
  });
  it('손패를 다 낸 순서대로 순위, 나보다 위인 사람마다 10씩. 한 사람만 남으면 끝', () => {
    const chips = { a: { n: 1000, debt: 0 }, b: { n: 1000, debt: 0 }, c: { n: 1000, debt: 0 } };
    let st = setup(start({}, three, 7, chips), { a: ['♠8'], b: ['♠9', '♦K'], c: ['♣6', '♣5', '♣4'] });
    const sum = chipSum(st);
    st = play(st, 'a', '♠8');
    expect(st.done).toEqual(['a']);
    st = play(st, 'b', '♠9');
    st = play(st, 'c', '♣6');
    expect(st.turn).toBe('b'); // a 는 다 내서 건너뛴다
    st = pass(st, 'b');
    st = play(st, 'c', '♣5');
    st = pass(st, 'b');
    st = play(st, 'c', '♣4');
    expect(st.phase).toBe('result');
    expect(st.ranking).toEqual(['a', 'c', 'b']);
    expect(st.payout).toEqual({ a: 20, c: 0, b: -20 });
    expect(chipSum(st)).toBe(sum);
  });
  it('빠진 사람은 꼴찌, 늦게 빠진 사람이 위', () => {
    let st = setup(start({ passes: 1 }, [seat('a'), seat('b'), seat('c'), seat('d')]), { a: ['♠8', '♠9'], b: ['♦K'], c: ['♣K'], d: ['♥K'] });
    const four = [seat('a'), seat('b'), seat('c'), seat('d')];
    const go = (s: SevensState, w: string, a: Parameters<typeof sevens.apply>[2]) => ok(sevens.apply(s, w, a, ctx(1000, four)));
    st = go(st, 'a', { type: 'play', card: c('♠8') });
    st = go(st, 'b', { type: 'pass' });
    st = go(st, 'c', { type: 'pass' });
    st = go(st, 'd', { type: 'pass' });
    st = go(st, 'a', { type: 'play', card: c('♠9') }); // a 다 냄
    st = go(st, 'b', { type: 'pass' }); // b 빠짐
    st = go(st, 'c', { type: 'pass' }); // c 빠짐 → d 혼자 남아 끝
    expect(st.phase).toBe('result');
    expect(st.ranking).toEqual(['a', 'd', 'c', 'b']);
  });
  it('시간이 다 되면 낼 수 있는 카드를 대신 내고, 없으면 패스', () => {
    let st = setup(start(), { a: ['♠8', '♥2'], b: ['♦2'], c: ['♣2'] });
    st = sevens.tick(st, ctx(st.deadline + 1, three))!;
    expect(st.last).toEqual({ seat: 'a', card: c('♠8'), at: st.last!.at });
    st = sevens.tick(st, ctx(st.deadline + 1, three))!;
    expect(st.last?.card).toBeNull();
  });
  it('NPC 는 정해 둔 때에 내고, 자리 비운 사람은 대리', () => {
    const seats = [seat('a', { isNpc: true, npcLevel: 'hard' }), seat('b', { awayMs: 20_000 }), seat('c')];
    let st = setup(start({}, seats), { a: ['♠8', '♠9'], b: ['♦8'], c: ['♣2'] });
    expect(sevens.tick(st, ctx(st.npcAt - 1, seats))).toBeNull();
    st = sevens.tick(st, ctx(st.npcAt, seats))!;
    expect(st.last?.card).toBe(c('♠8'));
    st = sevens.tick(st, ctx(st.npcAt, seats))!;
    expect(st.proxy.b).toBe(true);
  });
  it('2~8명 NPC 판이 끝나고 카드가 사라지지 않는다 · 배틀칩 합은 그대로', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    for (let k = 0; k < 12; k++) {
      const n = 2 + (k % 7);
      const seats = Array.from({ length: n }, (_, i) => seat(`p${i}`, { isNpc: true, npcLevel: levels[(i + k) % 3] }));
      let st = sevens.init({ passes: ([1, 3, 5, 0] as const)[k % 4], rounds: 3 }, ctx(0, seats), 300 + k);
      const sum = chipSum(st);
      let now = 0;
      for (let i = 0; i < 50_000 && st.phase !== 'final'; i++) {
        now += 500;
        st = sevens.normalize(JSON.parse(JSON.stringify(sevens.tick(st, ctx(now, seats)) ?? st)));
        if (st.phase === 'play') expect(Object.values(st.hands).reduce((a, h) => a + h.length, 0) + st.board.length).toBe(52);
      }
      expect(st.phase).toBe('final');
      expect(chipSum(st)).toBe(sum);
    }
  });
});

describe('세븐 · NPC 끼리', () => {
  it('넷이서 600판 번 배틀칩: 쉬움 < 보통 < 어려움', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    const gain: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    for (let g = 0; g < 600; g++) {
      const seats = Array.from({ length: 4 }, (_, i) => levels[(i + g) % 3]).map((lv, i) => seat(`${lv}${i}`, { isNpc: true, npcLevel: lv }));
      let st = sevens.init({}, ctx(0, seats), 500 + g);
      let now = 0;
      for (let i = 0; i < 50_000 && st.phase !== 'result'; i++) { now += 500; st = sevens.tick(st, ctx(now, seats)) ?? st; }
      for (const x of st.participants) gain[x.replace(/\d/g, '')] += st.payout[x];
    }
    expect(gain.easy).toBeLessThan(gain.normal);
    expect(gain.normal).toBeLessThan(gain.hard);
  });
});

describe('세븐 · 붙는 곳', () => {
  it('등록 · 카드 탭 · 룰 카드 · 요약 · 연승', () => {
    expect(GAMES.sevens).toBeDefined();
    expect(catOf('sevens')).toBe('card');
    const ids = cardsFor('sevens', SEVENS_DEFAULTS as unknown as Record<string, unknown>).map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['sv-pass1', 'halftime']));
    expect(say({ at: 0, kind: 'sbust', seats: ['a'] }, { a: '아빠' })).toBe('🚧 아빠 패스를 다 써서 빠짐');
    expect(roundWinners({ at: 0, kind: 'swin', seats: ['a'] })).toEqual(['a']);
    expect(passLeft({ s: { ...SEVENS_DEFAULTS, passes: 0 }, passes: { a: 9 } }, 'a')).toBeGreaterThan(0);
  });
  it('폰 하나 모드: 차례인 사람에게 폰이 간다', () => {
    expect(LOCAL_GAMES).toContain('sevens');
    const seats: LocalSeat[] = [
      { id: 'L0', name: '아빠', face: '🐻', bg: '#fff', color: '#000', isNpc: false },
      { id: 'L1', name: '엄마', face: '🐰', bg: '#fff', color: '#000', isNpc: false },
    ];
    const s = startLocal('sevens', seats, {}, 5);
    const st = s.full as unknown as SevensState;
    expect(pendingSeats(s.full)).toEqual([st.turn]);
    const r = act(s, st.turn, { type: 'pass' });
    if ('error' in r) throw new Error(r.error);
    expect(pendingSeats(r.full)).toEqual([st.participants.find((x) => x !== st.turn)]);
  });
  it('Firebase 가 빈칸을 지워도 채운다', () => {
    const st = start();
    expect(sevens.normalize(JSON.parse(JSON.stringify(st)))).toEqual(st);
    const raw = JSON.parse(JSON.stringify({ ...st, done: undefined, out: undefined, passes: undefined, hands: { a: st.hands.a }, s: { ...st.s, passes: '0', time: '30' } }));
    const back = sevens.normalize(raw);
    expect(back.done).toEqual([]);
    expect(back.passes).toEqual({});
    expect(back.hands.b).toEqual([]);
    expect(back.s.passes).toBe(0);
    expect(back.s.time).toBe(30);
    expect(RESULT_MS).toBeGreaterThan(3000);
  });
});

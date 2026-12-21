// 텍사스 홀덤 (오빠 요청 2026-12-21)
import { describe, expect, it } from 'vitest';
import {
  holdem, HOLDEM_DEFAULTS, RESULT_MS, alive, blindsOf, raiseTo, smallBlind,
  type HoldemBet, type HoldemSettings, type HoldemState,
} from '../../src/engine/holdem';
import { boardEquity, evalHand, POKER_OPTS } from '../../src/engine/pokerMath';
import { cardOf, type Card } from '../../src/engine/cards';
import { GAMES, catOf } from '../../src/engine/registry';
import { cardsFor } from '../../src/engine/ruleCards';
import { LOCAL_GAMES, act, pendingSeats, startLocal, type LocalSeat } from '../../src/local/session';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[], chips?: Ctx['chips']): Ctx => ({ now, seats, chips });
const two = [seat('a'), seat('b')];
const three = [seat('a'), seat('b'), seat('c')];

const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const c = (name: string): Card => cardOf(SUITS.indexOf(name[0]), RANKS.indexOf(name.slice(1)));
const cs = (...names: string[]) => names.map(c);

function ok(r: ReturnType<typeof holdem.apply>): HoldemState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
const start = (s: Partial<HoldemSettings> = {}, seats = three, seed = 7) => holdem.init(s, ctx(0, seats), seed);
const bet = (st: HoldemState, kind: HoldemBet, seats = three, now = 1000) => ok(holdem.apply(st, st.turn, { type: 'bet', kind }, ctx(now, seats)));
/** 맞출 돈이 있으면 콜, 없으면 체크 */
const pass = (st: HoldemState, seats = three) => bet(st, st.curBet - (st.bets[st.turn] ?? 0) > 0 ? 'call' : 'check', seats);
const net = (st: HoldemState) => Object.values(st.bank).reduce((x, b) => x + b.n - b.debt, 0) + (st.phase === 'bet' ? st.pot : 0);

describe('텍사스 홀덤 · 블라인드 · 차례', () => {
  it('셋 이상: 버튼 다음 스몰, 그다음 빅. 둘이면 버튼이 스몰', () => {
    expect(blindsOf(['a', 'b', 'c'], 'a')).toEqual({ sb: 'b', bb: 'c' });
    expect(blindsOf(['a', 'b', 'c'], 'c')).toEqual({ sb: 'a', bb: 'b' });
    expect(blindsOf(['a', 'b'], 'a')).toEqual({ sb: 'a', bb: 'b' });
  });
  it('2장씩 받고 블라인드를 내고, 빅 블라인드 다음 사람부터 말한다', () => {
    const st = start();
    expect(st.phase).toBe('bet');
    expect(st.button).toBe('a');
    for (const x of st.participants) expect(st.hands[x]).toHaveLength(2);
    expect(st.board).toEqual([]);
    expect(st.bets).toEqual({ b: smallBlind(st.s), c: st.s.blind });
    expect(st.pot).toBe(30);
    expect(st.curBet).toBe(20);
    expect(st.turn).toBe('a');
    const all = [...Object.values(st.hands).flat(), ...st.deck];
    expect(new Set(all).size).toBe(52);
  });
  it('둘이면 카드 전에는 버튼(스몰)이 먼저, 플랍부터는 빅 블라인드가 먼저', () => {
    let st = start({}, two);
    expect(st.sb).toBe('a');
    expect(st.turn).toBe('a');
    st = bet(st, 'call', two);
    expect(st.turn).toBe('b'); // 빅 블라인드 차례 (옵션)
    st = bet(st, 'check', two);
    expect(st.board).toHaveLength(3);
    expect(st.turn).toBe('b');
  });
  it('모두 콜해도 빅 블라인드는 한 번 더 말한다 (체크 또는 레이즈)', () => {
    let st = start();
    st = bet(st, 'call'); // a
    st = bet(st, 'call'); // b (스몰)
    expect(st.board).toHaveLength(0);
    expect(st.turn).toBe('c');
    st = bet(st, 'raise');
    expect(st.curBet).toBe(40);
    expect(st.turn).toBe('a');
  });
  it('판마다 버튼이 한 자리씩 돈다', () => {
    let st = start();
    st = bet(st, 'fold');
    st = bet(st, 'fold');
    expect(st.phase).toBe('result');
    expect(st.winners).toEqual(['c']);
    st = holdem.tick(st, ctx(1000 + RESULT_MS + 1, three))!;
    expect(st.round).toBe(2);
    expect(st.button).toBe('b');
    expect(st.sb).toBe('c');
    expect(st.bb).toBe('a');
  });
});

describe('텍사스 홀덤 · 바퀴', () => {
  it('플랍 3장 → 턴 1장 → 리버 1장, 바퀴마다 버튼 다음 사람부터. 끝나면 족보 비교', () => {
    let st = start();
    const sum = net(st);
    while (st.phase === 'bet' && st.board.length === 0) st = pass(st);
    expect(st.board).toHaveLength(3);
    expect(st.turn).toBe('b');
    expect(st.curBet).toBe(0);
    while (st.phase === 'bet' && st.board.length === 3) st = pass(st);
    expect(st.board).toHaveLength(4);
    while (st.phase === 'bet' && st.board.length === 4) st = pass(st);
    expect(st.board).toHaveLength(5);
    while (st.phase === 'bet') st = pass(st);
    expect(st.phase).toBe('result');
    expect(Object.keys(st.shown).sort()).toEqual(['a', 'b', 'c']);
    expect(net(st)).toBe(sum);
    // 가운데 카드 · 손패 · 버린 카드가 겹치지 않는다
    expect(new Set([...st.board, ...Object.values(st.hands).flat(), ...st.deck]).size).toBe(5 + 6 + st.deck.length);
  });
  it('가운데 카드를 같이 쓴다: 가장 좋은 5장, 같으면 나눔', () => {
    let st = start({}, two);
    st = { ...st, hands: { a: cs('♠A', '♥A'), b: cs('♠K', '♥K') }, board: cs('♦A', '♣K', '♠2', '♥7', '♦9'), deck: [] };
    st = { ...st, bets: {}, curBet: 0, acted: [], raised: {}, turn: 'b' };
    st = bet(st, 'check', two);
    st = bet(st, 'check', two);
    expect(st.phase).toBe('result');
    expect(st.winners).toEqual(['a']);
    expect(st.shown.a.name).toBe('A 트리플');
    // 가운데가 가장 좋으면 나눈다
    let s2 = start({}, two);
    s2 = { ...s2, hands: { a: cs('♠2', '♥3'), b: cs('♠4', '♥5') }, board: cs('♦10', '♦J', '♦Q', '♦K', '♦A'), deck: [], bets: {}, curBet: 0, acted: [], raised: {}, turn: 'b' };
    s2 = bet(s2, 'check', two);
    s2 = bet(s2, 'check', two);
    expect(s2.winners.sort()).toEqual(['a', 'b']);
    expect(s2.payout.a + s2.inPot.a).toBe(s2.payout.b + s2.inPot.b); // 판돈을 똑같이 나눔
  });
  it('레이즈 · 하프 · 팟 금액과 한 바퀴 상한, 한 사람 올리기 횟수', () => {
    const st = start();
    // 빅 블라인드 20, 판돈 30, a 는 아직 0
    expect(raiseTo(st, 'a', 'raise')).toBe(40);
    expect(raiseTo(st, 'a', 'half')).toBe(20 + Math.ceil((30 + 20) / 2));
    expect(raiseTo(st, 'a', 'pot')).toBe(20 + 50);
    expect(raiseTo({ ...st, s: { ...st.s, cap: 10 }, curBet: 180, pot: 900 }, 'a', 'pot')).toBe(200);
    let s = bet(st, 'pot'); // a 70
    expect(s.curBet).toBe(70);
    s = bet(s, 'raise'); // b 140
    s = bet(s, 'raise'); // c 200 (상한)
    expect(s.curBet).toBe(200);
    expect(isError(holdem.apply(s, 'a', { type: 'bet', kind: 'raise' }, ctx(1000, three)))).toBe(true); // 상한
    let one = start({ raises: 1 });
    one = bet(one, 'raise');
    one = bet(one, 'call');
    one = bet(one, 'raise');
    expect(isError(holdem.apply(one, 'a', { type: 'bet', kind: 'raise' }, ctx(1000, three)))).toBe(true);
  });
  it('체크는 맞출 돈이 없을 때만, 차례가 아니면 못 한다', () => {
    const st = start();
    expect(isError(holdem.apply(st, 'a', { type: 'bet', kind: 'check' }, ctx(1000, three)))).toBe(true);
    expect(isError(holdem.apply(st, 'b', { type: 'bet', kind: 'call' }, ctx(1000, three)))).toBe(true);
  });
  it('시간이 다 되면 맞출 돈이 있으면 폴드, 없으면 체크', () => {
    let st = start();
    st = holdem.tick(st, ctx(st.deadline + 1, three))!;
    expect(st.folded.a).toBe(true);
    st = bet(st, 'call');
    const t = st.deadline + 1;
    st = holdem.tick(st, ctx(t, three))!;
    expect(st.folded.c).toBeFalsy();
    expect(st.board).toHaveLength(3);
  });
  it('배틀칩이 모자라면 가족 대출 (올인 없음)', () => {
    const st = holdem.init({}, ctx(0, three, { a: { n: 5, debt: 0 }, b: { n: 5, debt: 0 }, c: { n: 5, debt: 0 } }), 3);
    expect(st.bank.c.debt).toBe(500);
    expect(st.log.some((e) => e.kind === 'loan')).toBe(true);
  });
});

describe('텍사스 홀덤 · 숨은 정보', () => {
  it('공개 상태에는 손패 · 덱이 없고, 끝나면 끝까지 남은 사람 카드만 보인다', () => {
    const st = start();
    const pub = holdem.publicView(st) as Record<string, unknown>;
    expect(pub.hands).toBeUndefined();
    expect(pub.deck).toBeUndefined();
    expect(pub.rng).toBeUndefined();
    expect(holdem.privateView(st, 'a')).toEqual({ round: 1, hand: st.hands.a });
    let s = bet(st, 'fold');
    while (s.phase === 'bet') s = pass(s);
    const end = holdem.publicView(s) as { hands?: Record<string, Card[]> };
    expect(Object.keys(end.hands ?? {}).sort()).toEqual(['b', 'c']);
  });
});

describe('텍사스 홀덤 · NPC', () => {
  it('이길 확률 어림: 좋은 패가 높고, 같은 시드면 같다', () => {
    const aa = boardEquity({ hole: cs('♠A', '♥A'), board: [], opps: 1 }, 300, 1);
    const low = boardEquity({ hole: cs('♠2', '♥7'), board: [], opps: 1 }, 300, 1);
    expect(aa).toBeGreaterThan(0.75);
    expect(low).toBeLessThan(0.45);
    expect(boardEquity({ hole: cs('♠A', '♥A'), board: [], opps: 1 }, 300, 1)).toBe(aa);
    const nuts = boardEquity({ hole: cs('♠A', '♠K'), board: cs('♠Q', '♠J', '♠10'), opps: 3 }, 200, 2);
    expect(nuts).toBe(1);
    expect(evalHand([...cs('♠A', '♠K'), ...cs('♠Q', '♠J', '♠10')], POKER_OPTS).name).toBe('로열 스트레이트 플러시');
  });
  it('NPC 넷 300판 번 배틀칩: 쉬움 < 보통 < 어려움', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    const gain: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    for (let g = 0; g < 300; g++) {
      const seats = Array.from({ length: 4 }, (_, i) => levels[(i + g) % 3]).map((lv, i) => seat(`${lv}${i}`, { isNpc: true, npcLevel: lv }));
      let st = holdem.init({ rounds: 3 }, ctx(0, seats), 900 + g);
      let now = 0;
      for (let i = 0; i < 20_000 && st.phase !== 'result'; i++) { now += 500; st = holdem.tick(st, ctx(now, seats)) ?? st; }
      expect(st.phase).toBe('result');
      for (const x of st.participants) gain[x.replace(/\d/g, '')] += st.payout[x];
    }
    expect(gain.easy).toBeLessThan(gain.normal);
    expect(gain.normal).toBeLessThan(gain.hard);
  }, 120_000);
  it('자리 비운 사람은 보통 NPC 가 대신 둔다', () => {
    const seats = [seat('a', { awayMs: 60_000 }), seat('b'), seat('c')];
    let st = holdem.init({}, ctx(0, seats), 3);
    st = holdem.tick(st, ctx(st.npcAt + 1, seats))!;
    expect(st.proxy.a).toBe(true);
    expect(st.turn).not.toBe('a');
  });
});

describe('텍사스 홀덤 · 붙는 곳', () => {
  it('등록 · 카드 탭 · 룰 카드 · 폰 하나 모드', () => {
    expect(GAMES.holdem).toBeDefined();
    expect(catOf('holdem')).toBe('card');
    const ids = cardsFor('holdem', HOLDEM_DEFAULTS as unknown as Record<string, unknown>).map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['hd-double', 'hd-onepot', 'halftime']));
    expect(LOCAL_GAMES).toContain('holdem');
    const seats: LocalSeat[] = [
      { id: 'L0', name: '아빠', face: '🐻', bg: '#fff', color: '#000', isNpc: false },
      { id: 'L1', name: '엄마', face: '🐰', bg: '#fff', color: '#000', isNpc: false },
    ];
    let s = startLocal('holdem', seats, {}, 5);
    const st = () => s.full as unknown as HoldemState;
    expect(pendingSeats(s.full)).toEqual([st().turn]);
    const r = act(s, st().turn, { type: 'bet', kind: 'call' });
    if ('error' in r) throw new Error(r.error);
    s = r;
    expect(pendingSeats(s.full)).toEqual([st().turn]);
  });
  it('Firebase 가 빈칸을 지워도 채운다', () => {
    const st = start();
    expect(holdem.normalize(JSON.parse(JSON.stringify(st)))).toEqual(st);
    const raw = JSON.parse(JSON.stringify({ ...st, board: undefined, folded: undefined, acted: undefined, hands: { a: st.hands.a }, s: { ...st.s, blind: '50', raises: '1', cap: '0' } }));
    const back = holdem.normalize(raw);
    expect(back.board).toEqual([]);
    expect(back.folded).toEqual({});
    expect(back.hands.b).toEqual([]);
    expect(back.s.blind).toBe(50);
    expect(back.s.raises).toBe(1);
    expect(back.s.cap).toBe(0);
    expect(alive(back)).toEqual(['a', 'b', 'c']);
  });
});

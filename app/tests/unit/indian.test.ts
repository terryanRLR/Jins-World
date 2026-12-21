// 인디언 포커 (오빠 요청 2026-12-21)
import { describe, expect, it } from 'vitest';
import {
  indian, INDIAN_DEFAULTS, PENALTY_X, RESULT_MS, cardValue, deckOf, raiseTo, seenEquity,
  type IndianBet, type IndianSettings, type IndianState,
} from '../../src/engine/indian';
import { cardOf, type Card } from '../../src/engine/cards';
import { GAMES, GAME_LIST, catOf } from '../../src/engine/registry';
import { cardsFor } from '../../src/engine/ruleCards';
import { describe as say } from '../../src/ui/summary';
import { roundWinners } from '../../src/engine/streak';
import { LOCAL_GAMES } from '../../src/local/session';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[], chips?: Ctx['chips']): Ctx => ({ now, seats, chips });
const three = [seat('a'), seat('b'), seat('c')];
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const c = (name: string): Card => cardOf(SUITS.indexOf(name[0]), RANKS.indexOf(name.slice(1)));

function ok(r: ReturnType<typeof indian.apply>): IndianState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
const start = (s: Partial<IndianSettings> = {}, seats = three, seed = 7) => indian.init(s, ctx(0, seats), seed);
const bet = (st: IndianState, kind: IndianBet) => ok(indian.apply(st, st.turn, { type: 'bet', kind }, ctx(1000, three)));
const withCards = (st: IndianState, cards: Record<string, string>): IndianState => ({ ...st, cards: Object.fromEntries(Object.entries(cards).map(([k, v]) => [k, c(v)])) });
const net = (st: IndianState) => Object.values(st.bank).reduce((x, b) => x + b.n - b.debt, 0) + (st.phase === 'bet' ? st.pot : 0);

describe('인디언 포커 · 판', () => {
  it('모두 기본 판돈을 내고 한 장씩. 먼저 말하는 사람은 판마다 돈다', () => {
    let st = start();
    expect(st.phase).toBe('bet');
    expect(st.pot).toBe(30);
    expect(Object.keys(st.cards).sort()).toEqual(['a', 'b', 'c']);
    expect(new Set(Object.values(st.cards)).size).toBe(3);
    expect(st.turn).toBe('a');
    st = bet(st, 'check'); st = bet(st, 'check'); st = bet(st, 'check');
    expect(st.phase).toBe('result');
    st = indian.tick(st, ctx(1000 + RESULT_MS + 1, three))!;
    expect(st.round).toBe(2);
    expect(st.starter).toBe('b');
    expect(st.turn).toBe('b');
  });
  it('끝까지 남은 사람 중 숫자가 가장 높은 사람이 판돈. 52장은 A 가 가장 높고, A~10 은 A 가 1', () => {
    let st = withCards(start(), { a: '♠A', b: '♥K', c: '♦2' });
    const sum = net(st);
    st = bet(st, 'raise'); // a 10
    st = bet(st, 'call');
    st = bet(st, 'fold');
    expect(st.phase).toBe('result');
    expect(st.winners).toEqual(['a']);
    expect(st.payout).toEqual({ a: 30, b: -20, c: -10 }); // 판돈 50 = 기본 30 + a 10 + b 10
    expect(net(st)).toBe(sum);
    expect(cardValue(c('♠A'), 'full')).toBe(14);
    expect(cardValue(c('♠A'), 'ten')).toBe(1);
    expect(deckOf('ten')).toHaveLength(40);
  });
  it('같은 숫자면 나눈다', () => {
    let st = withCards(start(), { a: '♠9', b: '♥9', c: '♦2' });
    st = bet(st, 'check'); st = bet(st, 'check'); st = bet(st, 'check');
    expect(st.winners.sort()).toEqual(['a', 'b']);
    expect(st.payout.a + st.payout.b + st.payout.c).toBe(0);
  });
  it('다 폴드하면 남은 한 사람이 가져가고, 벌금 스위치면 가장 높은 카드 폴드에 벌금', () => {
    let st = withCards(start({ penalty: 'on' }), { a: '♠A', b: '♥3', c: '♦2' });
    const sum = net(st);
    st = bet(st, 'fold'); // a 가 A 를 들고 폴드
    st = bet(st, 'raise');
    st = bet(st, 'fold');
    expect(st.winners).toEqual(['b']);
    expect(st.fined).toEqual(['a']);
    expect(st.payout.a).toBe(-10 - st.s.ante * PENALTY_X);
    expect(net(st)).toBe(sum);
    expect(say(st.log.find((e) => e.kind === 'ifine')!, { a: '아빠' })).toContain('벌금');
  });
  it('레이즈 · 하프 · 상한 · 한 사람 올리기 횟수', () => {
    const st = start();
    expect(raiseTo(st, 'a', 'raise')).toBe(10);
    expect(raiseTo(st, 'a', 'half')).toBe(15); // 판돈 30 의 반
    let s = bet(st, 'half'); // a 15
    s = bet(s, 'raise'); // b 30
    s = bet(s, 'half'); // c 30 + (판돈 75 + 콜 30)/2 = 83
    expect(s.curBet).toBe(83);
    s = bet(s, 'raise'); // a 166 → 상한 100
    expect(s.curBet).toBe(100);
    expect(isError(indian.apply(s, 'b', { type: 'bet', kind: 'raise' }, ctx(1000, three)))).toBe(true); // 상한
    let one = start({ raises: 1 });
    one = bet(one, 'raise');
    one = bet(one, 'raise');
    one = bet(one, 'call');
    expect(isError(indian.apply(one, 'a', { type: 'bet', kind: 'raise' }, ctx(1000, three)))).toBe(true);
  });
  it('시간이 다 되면 맞출 돈이 있으면 폴드, 없으면 체크', () => {
    let st = start();
    st = indian.tick(st, ctx(st.deadline + 1, three))!;
    expect(st.folded.a).toBeFalsy();
    st = bet(st, 'raise');
    st = indian.tick(st, ctx(st.deadline + 1, three))!;
    expect(st.folded.c).toBe(true);
  });
});

describe('인디언 포커 · 숨은 정보', () => {
  it('걸 때는 공개 상태에 카드가 없고, 나는 남의 카드만 받는다', () => {
    const st = start();
    const pub = indian.publicView(st) as Record<string, unknown>;
    expect(pub.cards).toBeUndefined();
    expect(pub.rng).toBeUndefined();
    const mine = indian.privateView(st, 'a') as { others: Record<string, Card> };
    expect(Object.keys(mine.others).sort()).toEqual(['b', 'c']);
    expect(mine.others.b).toBe(st.cards.b);
    let s = bet(st, 'check'); s = bet(s, 'check'); s = bet(s, 'check');
    expect((indian.publicView(s) as { cards: Record<string, Card> }).cards).toEqual(st.cards);
    expect(indian.privateView(s, 'a')).toBeNull();
  });
  it('폰 하나 모드에는 없다 (남의 카드만 보여야 해서)', () => {
    expect(LOCAL_GAMES).not.toContain('indian');
  });
});

describe('인디언 포커 · NPC', () => {
  it('보이는 카드로 이길 확률을 정확히 센다', () => {
    const st = withCards(start(), { a: '♠2', b: '♥K', c: '♦A' });
    // a 입장: 보이는 가장 높은 카드가 A → 이길 수 없고, 남은 A 3장이면 나눔
    expect(seenEquity(st, 'a')).toBeCloseTo((3 / 50) / 2, 5); // 안 보인 50장 중 남은 A 3장이면 나눔
    const lo = withCards(start(), { a: '♠K', b: '♥2', c: '♦3' });
    expect(seenEquity(lo, 'a')).toBeGreaterThan(0.85);
  });
  it('NPC 셋 3,000판 번 배틀칩: 쉬움 < 보통 < 어려움', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    const gain: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    for (let g = 0; g < 3000; g++) {
      const seats = Array.from({ length: 3 }, (_, i) => levels[(i + g) % 3]).map((lv, i) => seat(`${lv}${i}`, { isNpc: true, npcLevel: lv }));
      let st = indian.init({ rounds: 5 }, ctx(0, seats), 900 + g);
      let now = 0;
      for (let i = 0; i < 2000 && st.phase !== 'result'; i++) { now += 500; st = indian.tick(st, ctx(now, seats)) ?? st; }
      expect(st.phase).toBe('result');
      for (const x of st.participants) gain[x.replace(/\d/g, '')] += st.payout[x];
    }
    expect(gain.easy).toBeLessThan(gain.normal);
    expect(gain.normal).toBeLessThan(gain.hard);
  }, 60_000);
});

describe('인디언 포커 · 붙는 곳', () => {
  it('등록 · 카드 탭 · 룰 카드 · 요약 · 연승', () => {
    expect(GAMES.indian).toBeDefined();
    expect(catOf('indian')).toBe('card');
    expect(GAME_LIST.find((g) => g.id === 'indian')?.ready).toBe(true);
    const ids = cardsFor('indian', INDIAN_DEFAULTS as unknown as Record<string, unknown>).map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['in-fine', 'in-ten', 'halftime']));
    expect(say({ at: 0, kind: 'iwin', seats: ['a'], n: 60 }, { a: '아빠' })).toBe('🙈 아빠 인디언 포커 판돈 60 🪙');
    expect(roundWinners({ at: 0, kind: 'iwin', seats: ['a'] })).toEqual(['a']);
  });
  it('Firebase 가 빈칸을 지워도 채운다', () => {
    const st = start();
    expect(indian.normalize(JSON.parse(JSON.stringify(st)))).toEqual(st);
    const back = indian.normalize(JSON.parse(JSON.stringify({ ...st, folded: undefined, acted: undefined, fined: undefined, s: { ...st.s, ante: '20', deck: 'x' } })));
    expect(back.folded).toEqual({});
    expect(back.acted).toEqual([]);
    expect(back.fined).toEqual([]);
    expect(back.s.ante).toBe(20);
    expect(back.s.deck).toBe('full');
  });
});

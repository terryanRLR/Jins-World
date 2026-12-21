import { describe, expect, it } from 'vitest';
import {
  liar, LIAR_DEFAULTS, RESULT_MS, REVEAL_MS, MAX_PLAYS, callersOf, nextOf, npcView,
  type LiarSettings, type LiarState,
} from '../../src/engine/liar';
import { MAX_PLAY, allTrue, impossible, isTrue, npcCall, npcPlay, spareCards, turnsUntil } from '../../src/engine/liarMath';
import { BW_JOKER, cardOf, type Card } from '../../src/engine/cards';
import { GAMES } from '../../src/engine/registry';
import { cardsFor } from '../../src/engine/ruleCards';
import { describe as say } from '../../src/ui/summary';
import { roundWinners } from '../../src/engine/streak';
import { LOCAL_GAMES, localSettings, pendingSeats, startLocal, act, advance, type LocalSeat } from '../../src/local/session';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[], chips?: Ctx['chips']): Ctx => ({ now, seats, chips });
const three = [seat('a'), seat('b'), seat('c')];

const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
function c(name: string): Card {
  if (name === 'BW') return BW_JOKER;
  return cardOf(SUITS.indexOf(name[0]), RANKS.indexOf(name.slice(1)));
}
const cs = (...names: string[]) => names.map(c);

function ok(r: ReturnType<typeof liar.apply>): LiarState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
const start = (s: Partial<LiarSettings> = {}, seats = three, seed = 7, chips?: Ctx['chips']) => liar.init(s, ctx(0, seats, chips), seed);
/** 시험용: 손패 · 차례 · 숫자를 정해 둔다 */
function setup(st: LiarState, hands: Record<string, string[]>, turn = 'b', rank = 0): LiarState {
  const h: Record<string, Card[]> = {};
  for (const x of st.participants) h[x] = cs(...(hands[x] ?? []));
  return { ...st, hands: h, pile: [], pileBy: [], pileClaims: [], said: {}, turn, rank, claim: null, reveal: null, phase: 'play', deadline: 1000 + st.s.time * 1000 };
}
const playC = (st: LiarState, who: string, names: string[], now = 1000, seats = three) => ok(liar.apply(st, who, { type: 'play', cards: cs(...names) }, ctx(now, seats)));
const call = (st: LiarState, who: string, now = 1500, seats = three) => ok(liar.apply(st, who, { type: 'call' }, ctx(now, seats)));
const pass = (st: LiarState, who: string, now = 1500, seats = three) => ok(liar.apply(st, who, { type: 'pass' }, ctx(now, seats)));
const total = (st: LiarState) => Object.values(st.hands).reduce((a, h) => a + h.length, 0) + st.pile.length;
const chipSum = (st: LiarState) => Object.values(st.bank).reduce((x, b) => x + b.n - b.debt, 0);

describe('거짓말 카드 · 셈', () => {
  it('진짜: 말한 숫자이거나 (만능) 조커', () => {
    expect(isTrue(c('♠7'), 6)).toBe(true);
    expect(isTrue(c('♠8'), 6)).toBe(false);
    expect(isTrue(BW_JOKER, 6)).toBe(true);
    expect(allTrue(cs('♠7', '♥7'), 6)).toBe(true);
    expect(allTrue(cs('♠7', '♥8'), 6)).toBe(false);
  });
  it('내가 그 숫자를 말할 차례까지: 셋이면 세 칸씩', () => {
    expect(turnsUntil(3, 3, 3)).toBe(1);
    expect(turnsUntil(6, 3, 3)).toBe(2);
    expect(turnsUntil(2, 3, 3)).toBe(5); // 4 → 7 → 10 → K → 3 (0부터 세면 3 6 9 12 2)
    // 거짓으로 낼 카드는 내가 말할 차례가 가장 먼 것부터, 조커는 끝까지
    // 다음에 4(3)를 말하니 ♠4 는 바로 쓰고, ♠3(2)은 다섯 번째에 쓴다
    expect(spareCards(cs('♠4', 'BW', '♠3'), 3, 3)).toEqual(cs('♠3', '♠4', 'BW'));
  });
  it('말이 안 되는 장수: 내 손 · 내가 넣은 것 · 남이 먼저 넣은 말로 그 숫자가 모자라면', () => {
    const base = { n: 2, before: 10, last: false, ofRank: 4, mine: 2, minePile: 0, pileOthers: 0, again: false };
    expect(impossible(base)).toBe(false);
    expect(impossible({ ...base, mine: 3 })).toBe(true);
    expect(impossible({ ...base, minePile: 1, mine: 2 })).toBe(true);
    expect(impossible({ ...base, pileOthers: 2, mine: 1 })).toBe(true);
    expect(impossible({ ...base, n: 3, before: 2, mine: 0 })).toBe(true);
  });
  it('NPC 내기: 진짜가 있으면 다 내고, 없으면 거짓말 한 장 (쉬움 · 보통)', () => {
    const v = { hand: cs('♠7', '♥7', '♣2', '♦K'), rank: 6, myNext: 9, players: 3 };
    expect(npcPlay(v, 'normal', 1).cards).toEqual(cs('♠7', '♥7'));
    expect(npcPlay(v, 'easy', 1).cards).toEqual(cs('♠7', '♥7'));
    const lie = npcPlay({ ...v, rank: 4 }, 'normal', 1).cards;
    expect(lie).toHaveLength(1);
    expect(npcPlay({ ...v, hand: cs('♠7', '♥7', '♦7', '♣7', '♠2') }, 'normal', 1).cards).toHaveLength(MAX_PLAY);
  });
  it('NPC 외치기: 말이 안 되면 보통 · 어려움은 꼭, 어려움은 「또 말했다」를 잡는다', () => {
    const base = { n: 1, before: 10, last: false, ofRank: 4, mine: 4, minePile: 0, pileOthers: 0, again: false };
    for (let k = 0; k < 20; k++) {
      expect(npcCall(base, 'normal', k).ms).toBeGreaterThan(0);
      expect(npcCall(base, 'hard', k).ms).toBeGreaterThan(0);
    }
    const again = { ...base, mine: 0, again: true };
    const hard = Array.from({ length: 100 }, (_, k) => npcCall(again, 'hard', k * 7919).ms > 0).filter(Boolean).length;
    const normal = Array.from({ length: 100 }, (_, k) => npcCall(again, 'normal', k * 7919).ms > 0).filter(Boolean).length;
    expect(hard).toBeGreaterThan(70);
    expect(normal).toBeLessThan(20);
  });
});

describe('거짓말 카드 · 시작과 숨은 정보', () => {
  it('52장을 다 나누고, 방장 다음 사람이 A 부터', () => {
    const st = start();
    expect(st.phase).toBe('play');
    expect(total(st)).toBe(52);
    expect(st.turn).toBe('b');
    expect(st.rank).toBe(0);
    expect(st.hands.b.length).toBe(18); // 먼저 내는 사람이 한 장 더
    expect(start({ jokers: 'on' }).participants.reduce((a, x) => a + start({ jokers: 'on' }).hands[x].length, 0)).toBe(54);
  });
  it('공개 화면에는 손패 · 더미 카드가 없다', () => {
    let st = setup(start(), { a: ['♠2'], b: ['♠A', '♥3'], c: ['♣5'] });
    st = playC(st, 'b', ['♥3']);
    const pv = JSON.parse(JSON.stringify(liar.publicView(st)));
    expect(pv.hands).toBeUndefined();
    expect(pv.pile).toBeUndefined();
    expect(pv.pileBy).toBeUndefined();
    expect(pv.callNpc).toBeUndefined();
    expect(pv.pileCount).toBe(1);
    expect(pv.counts).toEqual({ a: 1, b: 1, c: 1 });
    expect(pv.claim).toMatchObject({ seat: 'b', rank: 0, n: 1 });
    expect(liar.privateView(st, 'b')).toEqual({ round: 1, hand: cs('♠A') });
  });
});

describe('거짓말 카드 · 내기와 거짓말!', () => {
  it('아무도 안 외치면 다음 사람 차례, 숫자는 하나 올라간다', () => {
    let st = setup(start(), { a: ['♠2', '♠3'], b: ['♠A', '♥3'], c: ['♣5', '♣6'] });
    st = playC(st, 'b', ['♠A']);
    expect(st.phase).toBe('call');
    expect(callersOf(st)).toEqual(['a', 'c']);
    st = liar.tick(st, ctx(st.callEnd + 1, three))!;
    expect(st.phase).toBe('play');
    expect(st.turn).toBe('c');
    expect(st.rank).toBe(1);
  });
  it('모두 넘어가기를 누르면 바로 다음으로', () => {
    let st = setup(start(), { a: ['♠2', '♠3'], b: ['♠A', '♥3'], c: ['♣5', '♣6'] });
    st = playC(st, 'b', ['♠A']);
    st = pass(st, 'a');
    expect(st.phase).toBe('call');
    st = pass(st, 'c');
    expect(st.phase).toBe('play');
    expect(st.turn).toBe('c');
  });
  it('거짓말이면 낸 사람이 더미를 다 가져간다', () => {
    let st = setup(start(), { a: ['♠2', '♠3'], b: ['♠A', '♥3'], c: ['♣5', '♣6', '♣7'] });
    st = playC(st, 'b', ['♠A']); // 진짜 A
    st = liar.tick(st, ctx(st.callEnd + 1, three))!;
    st = playC(st, 'c', ['♣5'], 10_000); // 2 라고 말했지만 5
    st = call(st, 'a', 10_500);
    expect(st.reveal).toMatchObject({ caller: 'a', seat: 'c', lie: true, taker: 'c', n: 2 });
    expect(st.hands.c).toEqual(expect.arrayContaining(cs('♠A', '♣5')));
    expect(st.pile).toEqual([]);
    expect(st.turn).toBe('a'); // 다음 사람
    expect(st.rank).toBe(2);
    expect(st.deadline).toBe(10_500 + REVEAL_MS + st.s.time * 1000);
    expect(st.log.some((e) => e.kind === 'lcall' && e.n === 1)).toBe(true);
  });
  it('진짜면 외친 사람이 가져간다', () => {
    let st = setup(start(), { a: ['♠2', '♠3'], b: ['♠A', '♥A', '♥3'], c: ['♣5'] });
    st = playC(st, 'b', ['♠A', '♥A']);
    st = call(st, 'c');
    expect(st.reveal).toMatchObject({ lie: false, taker: 'c', n: 2 });
    expect(st.hands.c).toHaveLength(3);
  });
  it('내 카드에는 못 외치고, 다음 사람만 스위치면 다음 사람만', () => {
    let st = setup(start({ callers: 'next' }), { a: ['♠2'], b: ['♠A', '♥3'], c: ['♣5'] });
    st = playC(st, 'b', ['♠A']);
    expect(liar.apply(st, 'b', { type: 'call' }, ctx(1500, three))).toEqual({ error: '내가 낸 카드예요' });
    expect(liar.apply(st, 'a', { type: 'call' }, ctx(1500, three))).toEqual({ error: '다음 사람만 외칠 수 있어요' });
    expect(callersOf(st)).toEqual(['c']);
    expect(liar.apply(st, 'c', { type: 'call' }, ctx(st.callEnd + 1, three))).toEqual({ error: '지금은 외칠 때가 아니에요' });
  });
  it('잘못된 내기는 안 된다', () => {
    const st = setup(start(), { a: ['♠2'], b: ['♠A', '♥3', '♥4', '♥5', '♥6'], c: ['♣5'] });
    expect(liar.apply(st, 'a', { type: 'play', cards: cs('♠2') }, ctx(1000, three))).toEqual({ error: '내 차례가 아니에요' });
    expect(liar.apply(st, 'b', { type: 'play', cards: [] }, ctx(1000, three))).toEqual({ error: '1~4장을 내요' });
    expect(liar.apply(st, 'b', { type: 'play', cards: cs('♠A', '♥3', '♥4', '♥5', '♥6') }, ctx(1000, three))).toEqual({ error: '1~4장을 내요' });
    expect(liar.apply(st, 'b', { type: 'play', cards: cs('♣5') }, ctx(1000, three))).toEqual({ error: '내 손에 없는 카드예요' });
    expect(liar.apply(st, 'b', { type: 'play', cards: cs('♠A', '♠A') }, ctx(1000, three))).toEqual({ error: '내 손에 없는 카드예요' });
  });
});

describe('거짓말 카드 · 판 끝 · 배틀칩', () => {
  it('마지막 카드를 내고 아무도 안 외치면 1등. 남은 카드 1장당 10', () => {
    let st = setup(start({ rounds: 3 }), { a: ['♠2', '♠3'], b: ['♠A'], c: ['♣5', '♣6', '♣7'] });
    const before = chipSum(st);
    st = playC(st, 'b', ['♠A']);
    st = liar.tick(st, ctx(st.callEnd + 1, three))!;
    expect(st.phase).toBe('result');
    expect(st.winners).toEqual(['b']);
    expect(st.payout).toEqual({ a: -20, b: 50, c: -30 });
    expect(st.ranking).toEqual(['b', 'a', 'c']);
    expect(chipSum(st)).toBe(before);
    st = liar.tick(st, ctx(st.phaseAt + RESULT_MS, three))!;
    expect(st.round).toBe(2);
    expect(st.turn).toBe('c'); // 지난 판 꼴찌부터
  });
  it('마지막 카드가 거짓말로 들키면 더미를 가져가고 계속', () => {
    let st = setup(start(), { a: ['♠2', '♠3'], b: ['♠5'], c: ['♣5'] });
    st = playC(st, 'b', ['♠5']);
    expect(st.phase).toBe('call');
    st = call(st, 'a');
    expect(st.phase).toBe('play');
    expect(st.hands.b).toEqual(cs('♠5'));
  });
  it('마지막 카드가 진짜인데 외치면 그래도 1등', () => {
    let st = setup(start(), { a: ['♠2', '♠3'], b: ['♠A'], c: ['♣5'] });
    st = playC(st, 'b', ['♠A']);
    st = call(st, 'c');
    expect(st.phase).toBe('result');
    expect(st.winners).toEqual(['b']);
    expect(st.hands.c).toHaveLength(2);
  });
});

describe('거짓말 카드 · 시간 · NPC · 대리', () => {
  it('시간이 다 되면 진짜 카드가 있으면 그것을 대신 낸다', () => {
    let st = setup(start(), { a: ['♠2'], b: ['♠A', '♥A', '♥3'], c: ['♣5'] });
    st = liar.tick(st, ctx(st.deadline, three))!;
    expect(st.phase).toBe('call');
    expect(st.claim?.n).toBe(2);
    expect(st.hands.b).toEqual(cs('♥3'));
  });
  it('NPC 는 정해 둔 때에 내고, 말이 안 되는 장수면 외친다', () => {
    const seats = [seat('a', { isNpc: true, npcLevel: 'normal' }), seat('b'), seat('c')];
    let st = setup(start({}, seats), { a: ['♠A', '♥A', '♦A', '♠2'], b: ['♣A', '♥3'], c: ['♣5'] });
    // b 가 A 두 장이라고 우긴다: a 손에 A 세 장 → 말이 안 된다
    st = ok(liar.apply(st, 'b', { type: 'play', cards: cs('♣A', '♥3') }, ctx(1000, seats)));
    expect(st.callNpc.a).toBeGreaterThan(1000);
    st = liar.tick(st, ctx(st.callNpc.a, seats))!;
    expect(st.reveal).toMatchObject({ caller: 'a', lie: true, taker: 'b' });
  });
  it('NPC 는 남의 손패를 보지 않는다 (판단에 쓰는 것은 내 손 · 내가 넣은 카드 · 공개된 말뿐)', () => {
    const st0 = setup(start(), { a: ['♠2'], b: ['♠A', '♥3'], c: ['♣5', '♣A', '♦A', '♥A'] });
    const st = playC(st0, 'b', ['♠A']);
    const v1 = npcView(st, 'a');
    const v2 = npcView({ ...st, hands: { ...st.hands, c: cs('♣5') } }, 'a');
    expect(v1).toEqual(v2);
  });
  it('자리 비운 사람은 대리 NPC 가 낸다', () => {
    const seats = [seat('a'), seat('b', { awayMs: 20_000 }), seat('c')];
    let st = setup(start({}, seats), { a: ['♠2'], b: ['♠A', '♥3'], c: ['♣5'] });
    st = liar.tick({ ...st, npcAt: 0 }, ctx(1000, seats))!;
    expect(st.phase).toBe('call');
    expect(st.proxy.b).toBe(true);
  });
});

describe('거짓말 카드 · 스위치 조합 자동 시험', () => {
  it('조합마다 2~8명 NPC 판이 끝나고 카드가 사라지지 않는다', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    let k = 0;
    for (const callers of ['all', 'next'] as const) for (const jokers of ['off', 'on'] as const) for (const callTime of [3, 8] as const) {
      const n = 2 + (k % 7);
      const seats = Array.from({ length: n }, (_, i) => seat(`p${i}`, { isNpc: true, npcLevel: levels[(i + k) % 3] }));
      let st = liar.init({ callers, jokers, callTime, rounds: 3 }, ctx(0, seats), 300 + k);
      const deck = jokers === 'on' ? 54 : 52;
      let now = 0;
      for (let i = 0; i < 200_000 && st.phase !== 'final'; i++) {
        now += 500;
        st = liar.normalize(JSON.parse(JSON.stringify(liar.tick(st, ctx(now, seats)) ?? st)));
        if (st.phase === 'play' || st.phase === 'call') expect(total(st)).toBe(deck);
      }
      expect(st.phase).toBe('final');
      expect(st.round).toBe(3);
      k++;
    }
    expect(MAX_PLAYS).toBeGreaterThan(100);
  });
});

describe('거짓말 카드 · NPC 끼리 1,000판', () => {
  it('1등 횟수: 쉬움 < 보통 < 어려움 (넷이서)', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    const wins: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    for (let g = 0; g < 1000; g++) {
      const seats = Array.from({ length: 4 }, (_, i) => levels[(i + g) % 3]).map((lv, i) => seat(`${lv}${i}`, { isNpc: true, npcLevel: lv }));
      let st = liar.init({}, ctx(0, seats), 9000 + g);
      let now = 0;
      for (let i = 0; i < 200_000 && st.phase !== 'final'; i++) { now += 500; st = liar.tick(st, ctx(now, seats)) ?? st; }
      expect(st.phase).toBe('final');
      wins[st.winners[0].replace(/\d/g, '')]++;
    }
    expect(wins.easy).toBeLessThan(wins.normal);
    expect(wins.normal).toBeLessThan(wins.hard);
  });
});

describe('거짓말 카드 · 붙는 곳', () => {
  it('등록 · 룰 카드 · 요약 · 연승', () => {
    expect(GAMES.liar).toBeDefined();
    const ids = cardsFor('liar', LIAR_DEFAULTS as unknown as Record<string, unknown>).map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['lc-next', 'lc-joker', 'halftime']));
    expect(say({ at: 0, kind: 'lcall', seats: ['a', 'b'], n: 1 }, { a: '아빠', b: '엄마' })).toBe('🤥 아빠 → 엄마 거짓말! 들켰다!');
    expect(roundWinners({ at: 0, kind: 'lwin', seats: ['a'] })).toEqual(['a']);
    expect(nextOf({ participants: ['a', 'b', 'c'] }, 'c')).toBe('a');
  });
  it('폰 하나 모드: 다음 사람만 외치고, 그 사람에게 폰이 간다', () => {
    expect(LOCAL_GAMES).toContain('liar');
    expect(localSettings('liar', {}).callers).toBe('next');
    const seats: LocalSeat[] = [
      { id: 'L0', name: '아빠', face: '🐻', bg: '#fff', color: '#000', isNpc: false },
      { id: 'L1', name: '엄마', face: '🐰', bg: '#fff', color: '#000', isNpc: false },
    ];
    let s = startLocal('liar', seats, {}, 5);
    expect(pendingSeats(s.full)).toEqual(['L1']);
    const st = s.full as unknown as LiarState;
    const r = act(s, 'L1', { type: 'play', cards: [st.hands.L1[0]] });
    if ('error' in r) throw new Error(r.error);
    s = advance(r, 250);
    expect(pendingSeats(s.full)).toEqual(['L0']); // 외칠지 넘길지
    const r2 = act(s, 'L0', { type: 'pass' });
    if ('error' in r2) throw new Error(r2.error);
    expect(pendingSeats(r2.full)).toEqual(['L0']); // 이제 아빠 차례
    expect((r2.full as unknown as LiarState).phase).toBe('play');
  });
});

describe('거짓말 카드 · normalize', () => {
  it('Firebase 가 빈칸을 지워도 채운다', () => {
    const st = start();
    const raw = JSON.parse(JSON.stringify({ ...st, pile: undefined, passed: undefined, said: undefined, hands: { a: st.hands.a }, claim: { seat: 'b' }, s: { ...st.s, callTime: '8', rounds: '3' } }));
    const back = liar.normalize(raw);
    expect(back.pile).toEqual([]);
    expect(back.passed).toEqual([]);
    expect(back.hands.b).toEqual([]);
    expect(back.said.c).toEqual([]);
    expect(back.claim).toEqual({ seat: 'b', rank: 0, n: 0, at: 0 });
    expect(back.s.callTime).toBe(8);
    expect(back.s.rounds).toBe(3);
  });
});

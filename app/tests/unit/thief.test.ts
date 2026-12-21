import { describe, expect, it } from 'vitest';
import {
  thief, THIEF_DEFAULTS, RESULT_MS, SHUFFLE_GAP_MS, nearAlive, tagIndex,
  type ThiefSettings, type ThiefState,
} from '../../src/engine/thief';
import {
  anyPair, discardPairs, isPair, npcPick, npcShuffle, thiefDeck, REMOVED_Q, TAG_RISK,
} from '../../src/engine/thiefMath';
import { BW_JOKER, COLOR_JOKER, cardOf, dealAll, type Card } from '../../src/engine/cards';
import { GAMES } from '../../src/engine/registry';
import { cardsFor, RULE_CARDS } from '../../src/engine/ruleCards';
import { describe as say } from '../../src/ui/summary';
import { roundWinners } from '../../src/engine/streak';
import { LOCAL_GAMES, act, advance, localSettings, pendingSeats, startLocal, viewOf, type LocalSeat } from '../../src/local/session';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[], chips?: Ctx['chips']): Ctx => ({ now, seats, chips });
const three = [seat('a'), seat('b'), seat('c')];

const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
/** 카드 이름으로: '♠A' '♥7' 'BW' */
function c(name: string): Card {
  if (name === 'BW') return BW_JOKER;
  if (name === 'CJ') return COLOR_JOKER;
  return cardOf(SUITS.indexOf(name[0]), RANKS.indexOf(name.slice(1)));
}
const cs = (...names: string[]) => names.map(c);

function ok(r: ReturnType<typeof thief.apply>): ThiefState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
const start = (s: Partial<ThiefSettings> = {}, seats = three, seed = 7, chips?: Ctx['chips']) => thief.init(s, ctx(0, seats, chips), seed);
/** 시험용: 손패와 차례를 정해 둔다 */
function setup(st: ThiefState, hands: Record<string, string[]>, turn = 'b', from = 'a'): ThiefState {
  const h: Record<string, Card[]> = {};
  const tag: Record<string, Card> = {};
  for (const x of st.participants) { h[x] = cs(...(hands[x] ?? [])); tag[x] = -1; }
  return { ...st, hands: h, tag, out: [], turn, from, aim: -1, discards: [], deadline: 1000 + st.s.time * 1000 };
}
const draw = (st: ThiefState, who: string, i: number, now = 1000, seats = three) => ok(thief.apply(st, who, { type: 'draw', i }, ctx(now, seats)));
const total = (st: ThiefState) => Object.values(st.hands).reduce((a, h) => a + h.length, 0) + st.discards.length;
const chipSum = (st: ThiefState) => Object.values(st.bank).reduce((x, b) => x + b.n - b.debt, 0);

describe('도둑잡기 · 짝과 덱', () => {
  it('같은 숫자면 짝, 같은 색 스위치면 색도 같아야, 조커는 짝이 없다', () => {
    expect(isPair(c('♠7'), c('♥7'), 'rank')).toBe(true);
    expect(isPair(c('♠7'), c('♥8'), 'rank')).toBe(false);
    expect(isPair(c('♠7'), c('♥7'), 'color')).toBe(false);
    expect(isPair(c('♠7'), c('♣7'), 'color')).toBe(true);
    expect(isPair(c('♥7'), c('♦7'), 'color')).toBe(true);
    expect(isPair(BW_JOKER, COLOR_JOKER, 'rank')).toBe(false);
  });
  it('덱: 조커 53장 · 서양식 51장 · 도둑 둘 54장 / 50장', () => {
    expect(thiefDeck('joker', 1)).toHaveLength(53);
    expect(thiefDeck('joker', 2)).toHaveLength(54);
    expect(thiefDeck('queen', 1)).toHaveLength(51);
    expect(thiefDeck('queen', 1)).not.toContain(REMOVED_Q);
    expect(thiefDeck('queen', 2)).toHaveLength(50);
  });
  it('짝 버리기: 순서를 지키고, 세 장이면 한 장 남는다', () => {
    const d = discardPairs(cs('♠7', '♥2', '♦7', '♣7', '♠K', '♥K'), 'rank');
    expect(d.hand).toEqual(cs('♥2', '♣7'));
    expect(d.pairs).toEqual([cs('♠7', '♦7'), cs('♠K', '♥K')]);
    expect(discardPairs(cs('♠7', '♥7', '♣7'), 'color').hand).toEqual(cs('♥7'));
    expect(anyPair(cs('♠7', 'BW', '♥2'), 'rank')).toBe(false);
    expect(anyPair(cs('♠7', 'BW', '♥7'), 'rank')).toBe(true);
  });
  it('돌려 나누기: 남는 장수는 앞사람부터', () => {
    const h = dealAll([1, 2, 3, 4, 5], ['x', 'y']);
    expect(h).toEqual({ x: [1, 3, 5], y: [2, 4] });
  });
});

describe('도둑잡기 · 시작과 숨은 정보', () => {
  it('모든 카드를 나누고 짝은 바로 버린다. 먼저 뽑는 사람이 한 장 더', () => {
    const st = start();
    expect(st.phase).toBe('play');
    expect(total(st)).toBe(53);
    for (const x of st.participants) expect(anyPair(st.hands[x], 'rank')).toBe(false);
    expect(st.turn).toBe('b'); // 방 만든 사람 다음
    expect(st.from).toBe('a'); // 바로 앞사람에게서 뽑는다
    expect(st.discards.length % 2).toBe(0);
  });
  it('공개 화면에는 손패 장수와 표시 자리만, 내 손패는 나에게만', () => {
    let st = setup(start(), { a: ['♠7', '♥2'], b: ['♦9', 'BW'], c: ['♣2', '♥9'] });
    st = draw(st, 'b', 0); // ♠7 은 b 에게 짝이 없다 → 표시
    const pv = JSON.parse(JSON.stringify(thief.publicView(st)));
    expect(pv.hands).toBeUndefined();
    expect(pv.tag).toBeUndefined();
    expect(pv.counts).toEqual({ a: 1, b: 3, c: 2 });
    expect(pv.tags).toEqual({ a: -1, b: 2, c: -1 });
    expect(JSON.stringify(pv)).not.toContain('"rng"');
    expect(thief.privateView(st, 'b')).toEqual({ round: 1, hand: cs('♦9', 'BW', '♠7') });
    expect(thief.privateView(st, 'zz')).toBeNull();
  });
});

describe('도둑잡기 · 뽑기', () => {
  it('짝이 맞으면 둘 다 버리고, 다음 사람이 방금 뽑은 사람에게서 뽑는다', () => {
    let st = setup(start(), { a: ['♠7', '♥2'], b: ['♦7', 'BW'], c: ['♣2', '♥9'] });
    st = draw(st, 'b', 0);
    expect(st.hands.b).toEqual(cs('BW'));
    expect(st.hands.a).toEqual(cs('♥2'));
    expect(st.lastPair).toEqual(cs('♦7', '♠7'));
    expect(st.discards).toEqual(cs('♦7', '♠7'));
    expect(st.turn).toBe('c');
    expect(st.from).toBe('b');
    expect(tagIndex(st, 'b')).toBe(-1);
  });
  it('짝이 없으면 손 오른쪽 끝에 들어가 표시된다. 섞으면 표시가 없어진다', () => {
    let st = setup(start(), { a: ['♠7', '♥2'], b: ['♦9', 'BW'], c: ['♣2', '♥9'] });
    st = draw(st, 'b', 0);
    expect(st.hands.b[2]).toBe(c('♠7'));
    expect(tagIndex(st, 'b')).toBe(2);
    st = ok(thief.apply(st, 'b', { type: 'shuffle' }, ctx(1100, three)));
    expect(tagIndex(st, 'b')).toBe(-1);
    expect([...st.hands.b].sort()).toEqual(cs('♦9', 'BW', '♠7').sort());
    expect(thief.apply(st, 'b', { type: 'shuffle' }, ctx(1100 + SHUFFLE_GAP_MS - 1, three))).toEqual({ error: '조금 있다가 다시 섞어요' });
  });
  it('표시된 카드가 뽑혀 나가거나 짝이 되면 표시가 없어진다', () => {
    let st = setup(start(), { a: ['♠7', '♥2'], b: ['♦9', 'BW'], c: ['♣2', '♥9', '♣7'] });
    st = draw(st, 'b', 0); // b: ♦9 BW ♠7(표시)
    st = draw(st, 'c', 2, 1100); // c 가 ♠7 을 뽑음 → ♣7 과 짝
    expect(tagIndex(st, 'b')).toBe(-1);
    expect(st.lastPair).toEqual(cs('♣7', '♠7'));
  });
  it('내 차례가 아니거나 없는 자리면 안 된다', () => {
    const st = setup(start(), { a: ['♠7', '♥2'], b: ['♦9', 'BW'], c: ['♣2', '♥9'] });
    expect(thief.apply(st, 'c', { type: 'draw', i: 0 }, ctx(1000, three))).toEqual({ error: '내 차례가 아니에요' });
    expect(thief.apply(st, 'b', { type: 'draw', i: 2 }, ctx(1000, three))).toEqual({ error: '없는 카드예요' });
    expect(thief.apply(st, 'b', { type: 'draw', i: 0.5 }, ctx(1000, three))).toEqual({ error: '없는 카드예요' });
    expect(thief.apply(st, 'zz', { type: 'draw', i: 0 }, ctx(1000, three))).toEqual({ error: '이번 판은 다음부터 참가해요' });
  });
  it('손가락 올리기: 노린 자리가 공개되고, 들고 있는 사람이 섞으면 풀린다. 끄면 못 올린다', () => {
    let st = setup(start(), { a: ['♠7', '♥2'], b: ['♦9', 'BW'], c: ['♣2', '♥9'] });
    st = ok(thief.apply(st, 'b', { type: 'aim', i: 1 }, ctx(1000, three)));
    expect(st.aim).toBe(1);
    expect((thief.publicView(st) as { aim: number }).aim).toBe(1);
    st = ok(thief.apply(st, 'a', { type: 'shuffle' }, ctx(1100, three)));
    expect(st.aim).toBe(-1);
    const off = setup(start({ peek: 'off' }), { a: ['♠7', '♥2'], b: ['♦9', 'BW'], c: ['♣2', '♥9'] });
    expect(thief.apply(off, 'b', { type: 'aim', i: 0 }, ctx(1000, three))).toEqual({ error: '손가락 올리기가 꺼져 있어요' });
  });
  it('다 턴 사람은 빠지고 차례를 건너뛴다', () => {
    let st = setup(start(), { a: ['♠7'], b: ['♦7', 'BW', '♥3'], c: ['♣2', '♥9', '♣3'] });
    st = draw(st, 'b', 0); // a 비어서 1등, b: BW
    expect(st.out).toEqual(['a']);
    expect(st.turn).toBe('c');
    expect(st.from).toBe('b');
    expect(nearAlive(st, 'c', 1)).toBe('b'); // a 는 건너뛴다
  });
});

describe('도둑잡기 · 판 끝 · 배틀칩', () => {
  it('짝이 더 없으면 끝: 도둑이 남은 사람마다 20을 내고, 다음 판은 도둑부터', () => {
    let st = setup(start({ rounds: 3 }), { a: ['♠7'], b: ['♦7', 'BW'], c: [] }, 'b', 'a');
    st = { ...st, out: ['c'] };
    const before = chipSum(st);
    st = draw(st, 'b', 0);
    expect(st.phase).toBe('result');
    expect(st.thieves).toEqual(['b']);
    expect(st.ranking).toEqual(['c', 'a', 'b']);
    expect(st.payout).toEqual({ a: 20, b: -40, c: 20 });
    expect(chipSum(st)).toBe(before);
    expect(st.log.some((e) => e.kind === 'tthief' && e.seats?.[0] === 'b')).toBe(true);
    expect(st.log.some((e) => e.kind === 'twin' && e.seats?.[0] === 'c')).toBe(true);
    const pv = thief.publicView(st) as { hands?: Record<string, Card[]> };
    expect(pv.hands?.b).toEqual([BW_JOKER]);
    st = thief.tick(st, ctx(1000 + RESULT_MS, three))!;
    expect(st.round).toBe(2);
    expect(st.turn).toBe('b');
  });
  it('도둑 둘이면 도둑 카드 한 장마다 낸다', () => {
    let st = setup(start({ thieves: 2 }), { a: ['♠7'], b: ['♦7', 'BW', 'CJ'], c: [] }, 'b', 'a');
    st = { ...st, out: ['c'] };
    st = draw(st, 'b', 0);
    expect(st.payout.b).toBe(-80);
  });
  it('모자라면 가족 대출', () => {
    let st = setup(start({}, three, 7, { b: { n: 10, debt: 0 } }), { a: ['♠7'], b: ['♦7', 'BW'], c: [] }, 'b', 'a');
    st = { ...st, out: ['c'] };
    st = draw(st, 'b', 0);
    expect(st.bank.b.debt).toBe(500);
    expect(st.log.some((e) => e.kind === 'loan')).toBe(true);
  });
  it('판 수를 다 하면 끝', () => {
    let st = setup(start(), { a: ['♠7'], b: ['♦7', 'BW'], c: [] }, 'b', 'a');
    st = draw({ ...st, out: ['c'] }, 'b', 0);
    st = thief.tick(st, ctx(1000 + RESULT_MS, three))!;
    expect(st.phase).toBe('final');
  });
});

describe('도둑잡기 · 시간 · NPC · 대리', () => {
  it('시간이 다 되면 손가락 올린 카드, 없으면 아무거나 뽑는다', () => {
    let st = setup(start(), { a: ['♠7', '♥2', '♣5'], b: ['♦9', 'BW'], c: ['♣2', '♥9'] });
    st = ok(thief.apply(st, 'b', { type: 'aim', i: 2 }, ctx(1000, three)));
    st = thief.tick(st, ctx(st.deadline, three))!;
    expect(st.lastIdx).toBe(2);
    expect(st.hands.b).toContain(c('♣5'));
    let st2 = setup(start(), { a: ['♠7', '♥2', '♣5'], b: ['♦9', 'BW'], c: ['♣2', '♥9'] });
    st2 = thief.tick(st2, ctx(st2.deadline, three))!;
    expect(st2.draws).toBe(1);
    expect(st2.turn).toBe('c');
  });
  it('NPC 는 먼저 손가락을 올리고 조금 뒤에 뽑는다', () => {
    const seats = [seat('a'), seat('b', { isNpc: true, npcLevel: 'normal' }), seat('c')];
    let st = setup(start({}, seats), { a: ['♠7', '♥2'], b: ['♦9', 'BW'], c: ['♣2', '♥9'] });
    st = { ...st, npcAt: 0 };
    st = thief.tick(st, ctx(1000, seats))!;
    expect(st.aim).toBeGreaterThanOrEqual(0);
    expect(st.draws).toBe(0);
    const aimed = st.aim;
    st = thief.tick(st, ctx(st.npcAt, seats))!;
    expect(st.draws).toBe(1);
    expect(st.lastIdx).toBe(aimed);
  });
  it('자리 비운 사람은 대리 NPC 가 뽑는다', () => {
    const seats = [seat('a'), seat('b', { awayMs: 20_000 }), seat('c')];
    let st = setup(start({ peek: 'off' }, seats), { a: ['♠7', '♥2'], b: ['♦9', 'BW'], c: ['♣2', '♥9'] });
    st = thief.tick({ ...st, npcAt: 0 }, ctx(1000, seats))!;
    expect(st.draws).toBe(1);
    expect(st.proxy.b).toBe(true);
  });
  it('어려움 NPC: 도둑 카드가 다 내 손이거나 드물면 표시된 카드를 뽑는다', () => {
    expect(npcPick({ count: 5, tag: 3, allMine: true, risk: 0 }, 'hard', 1).i).toBe(3);
    expect(npcPick({ count: 5, tag: 3, allMine: false, risk: TAG_RISK / 2 }, 'hard', 1).i).toBe(3);
    // 위험하면 아무거나 (표시만 보고 고르지 않는다)
    const picks = new Set(Array.from({ length: 50 }, (_, k) => npcPick({ count: 5, tag: 3, allMine: false, risk: 0.5 }, 'hard', k).i));
    expect(picks.size).toBeGreaterThan(1);
    // 쉬움 · 보통은 표시를 안 본다
    const easy = new Set(Array.from({ length: 50 }, (_, k) => npcPick({ count: 5, tag: 3, allMine: true, risk: 0 }, 'easy', k).i));
    expect(easy.size).toBeGreaterThan(1);
  });
  it('섞기: 어려움은 늘, 보통은 도둑일 수 있는 카드일 때 반쯤, 쉬움은 안 섞는다', () => {
    expect(npcShuffle(5, 'hard', false, 1).yes).toBe(true);
    expect(npcShuffle(-1, 'hard', true, 1).yes).toBe(false);
    expect(npcShuffle(BW_JOKER, 'easy', true, 1).yes).toBe(false);
    expect(npcShuffle(5, 'normal', false, 1).yes).toBe(false);
    const yes = Array.from({ length: 100 }, (_, k) => npcShuffle(BW_JOKER, 'normal', true, k * 7919).yes).filter(Boolean).length;
    expect(yes).toBeGreaterThan(20);
    expect(yes).toBeLessThan(80);
  });
});

describe('도둑잡기 · 스위치 조합 자동 시험', () => {
  it('조합마다 2~8명 NPC 판이 끝나고, 카드가 사라지지 않고, 도둑은 짝 없는 카드만 든다', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    let k = 0;
    for (const variant of ['joker', 'queen'] as const) for (const pair of ['rank', 'color'] as const)
      for (const thieves of [1, 2] as const) for (const peek of ['on', 'off'] as const) {
        const n = 2 + (k % 7);
        const seats = Array.from({ length: n }, (_, i) => seat(`p${i}`, { isNpc: true, npcLevel: levels[(i + k) % 3] }));
        const s = { variant, pair, thieves, peek, rounds: 3 as const };
        let st = thief.init(s, ctx(0, seats), 100 + k);
        const deck = thiefDeck(variant, thieves).length;
        let now = 0;
        for (let i = 0; i < 50_000 && st.phase !== 'final'; i++) {
          now += 500;
          st = thief.normalize(JSON.parse(JSON.stringify(thief.tick(st, ctx(now, seats)) ?? st)));
          if (st.phase === 'play') expect(total(st)).toBe(deck);
          if (st.phase === 'result' && st.phaseAt === now) {
            expect(anyPair(st.thieves.flatMap((x) => st.hands[x]), pair)).toBe(false);
            expect(st.thieves.length).toBeGreaterThan(0);
            expect(st.thieves.length).toBeLessThanOrEqual(thieves);
          }
        }
        expect(st.phase).toBe('final');
        expect(st.round).toBe(3);
        k++;
      }
  });
});

describe('도둑잡기 · NPC 끼리 1,000판', () => {
  it('도둑이 되는 횟수: 쉬움 > 보통 > 어려움', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    const caught: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    for (let g = 0; g < 1000; g++) {
      const seats = levels.map((_, i) => levels[(i + g) % 3]).map((lv) => seat(lv, { isNpc: true, npcLevel: lv }));
      let st = thief.init({}, ctx(0, seats), 9000 + g);
      let now = 0;
      for (let i = 0; i < 20_000 && st.phase !== 'final'; i++) { now += 1000; st = thief.tick(st, ctx(now, seats)) ?? st; }
      expect(st.phase).toBe('final');
      for (const t of st.thieves) caught[t]++;
    }
    expect(caught.easy).toBeGreaterThan(caught.normal);
    expect(caught.normal).toBeGreaterThan(caught.hard);
  });
});

describe('도둑잡기 · 붙는 곳', () => {
  it('등록 · 룰 카드 · 요약 · 연승', () => {
    expect(GAMES.thief).toBeDefined();
    const ids = cardsFor('thief', THIEF_DEFAULTS as unknown as Record<string, unknown>).map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['th-two', 'th-color', 'halftime', 'emoji']));
    expect(RULE_CARDS.find((x) => x.id === 'halftime')!.apply({ time: 15 }, 'thief')).toEqual({ time: 8 });
    expect(say({ at: 0, kind: 'tthief', seats: ['a'] }, { a: '아빠' })).toBe('🦹 아빠 도둑!');
    expect(say({ at: 0, kind: 'tout', seats: ['a'], n: 1 }, { a: '아빠' })).toContain('1등');
    expect(roundWinners({ at: 0, kind: 'twin', seats: ['a'] })).toEqual(['a']);
  });
  it('폰 하나 모드: 손가락 올리기는 끄고, 차례인 사람을 기다린다', () => {
    expect(LOCAL_GAMES).toContain('thief');
    expect(localSettings('thief', { peek: 'on' }).peek).toBe('off');
    const seats: LocalSeat[] = [
      { id: 'L0', name: '나', face: '🐻', bg: '#fff', color: '#000', isNpc: false },
      { id: 'L1', name: '거북', face: '🐢', bg: '#fff', color: '#000', isNpc: true, npcLevel: 'easy' },
    ];
    let s = startLocal('thief', seats, {}, 3);
    let guard = 0;
    while ((s.full as unknown as ThiefState).phase !== 'final' && guard++ < 5000) {
      const want = pendingSeats(s.full);
      if (want.includes('L0')) {
        const st = s.full as unknown as ThiefState;
        expect(st.turn).toBe('L0');
        const r = act(s, 'L0', { type: 'draw', i: 0 });
        if ('error' in r) throw new Error(r.error);
        s = r;
      } else s = advance(s, 500);
    }
    expect((s.full as unknown as ThiefState).phase).toBe('final');
    const v = viewOf(s, 'L0').state as { counts?: Record<string, number> };
    expect(v.counts).toBeDefined(); // 공개 화면의 장수가 normalize 뒤에도 남는다
  });
});

describe('도둑잡기 · normalize', () => {
  it('Firebase 가 빈칸을 지워도 채운다', () => {
    const st = start();
    const raw = JSON.parse(JSON.stringify({ ...st, out: undefined, discards: undefined, hands: { a: st.hands.a }, tag: undefined, s: { ...st.s, time: '20', thieves: '2', rounds: '3' } }));
    const back = thief.normalize(raw);
    expect(back.out).toEqual([]);
    expect(back.discards).toEqual([]);
    expect(back.hands.b).toEqual([]);
    expect(back.tag.c).toBe(-1);
    expect(back.s.time).toBe(20);
    expect(back.s.thieves).toBe(2);
    expect(back.s.rounds).toBe(3);
    expect(THIEF_DEFAULTS.peek).toBe('on');
  });
});

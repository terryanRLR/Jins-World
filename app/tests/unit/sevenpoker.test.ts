import { describe, expect, it } from 'vitest';
import {
  sevenpoker, SEVEN_DEFAULTS, RESULT_MS, TOTAL, alive, bossOf, maxPlayers,
  type SevenSettings, type SevenState,
} from '../../src/engine/sevenpoker';
import { compareHands, equity, evalHand, npcBet, npcPick, POKER_OPTS } from '../../src/engine/pokerMath';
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
const ev = (...names: string[]) => evalHand(cs(...names));

function ok(r: ReturnType<typeof sevenpoker.apply>): SevenState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
const start = (s: Partial<SevenSettings> = {}, seats = three, seed = 7, chips?: Ctx['chips']) => sevenpoker.init(s, ctx(0, seats, chips), seed);
const bet = (st: SevenState, who: string, kind: Parameters<typeof sevenpoker.apply>[2] extends infer A ? A extends { type: 'bet'; kind: infer K } ? K : never : never, now = 1000) =>
  ok(sevenpoker.apply(st, who, { type: 'bet', kind }, ctx(now, three)));
const chipSum = (st: SevenState) => Object.values(st.bank).reduce((x, b) => x + b.n - b.debt, 0) + (st.phase === 'result' || st.phase === 'final' ? 0 : st.pot);
/** 모두 고르기: 첫 카드 버리고 둘째 카드 보이기 */
function pickAll(st0: SevenState, seats = three): SevenState {
  let st = st0;
  for (const x of st.participants) {
    const h = st.hands[x];
    st = ok(sevenpoker.apply(st, x, { type: 'pick', discard: h[0], open: h[1] }, ctx(500, seats)));
  }
  return st;
}
/** 시험용: 카드를 정해 둔 채 베팅 바퀴로 */
function setup(st: SevenState, hands: Record<string, string[]>, open: Record<string, string[]>, deck: string[] = [], street = 4): SevenState {
  const h: Record<string, Card[]> = {};
  const o: Record<string, Card[]> = {};
  for (const x of st.participants) { h[x] = cs(...(hands[x] ?? [])); o[x] = cs(...(open[x] ?? [])); }
  const s0: SevenState = { ...st, hands: h, open: o, deck: cs(...deck), street, phase: 'bet', bets: {}, curBet: 0, raised: {}, acted: [], folded: {}, last: null, deadline: 1000 + st.s.time * 1000 };
  return { ...s0, turn: bossOf(s0) };
}

describe('세븐 포커 · 족보', () => {
  it('족보 순서', () => {
    const order = [
      ev('♠2', '♥5', '♦9', '♣J', '♠K', '♥3', '♦7'),
      ev('♠2', '♥2', '♦9', '♣J', '♠K', '♥3', '♦7'),
      ev('♠2', '♥2', '♦9', '♣9', '♠K', '♥3', '♦7'),
      ev('♠2', '♥2', '♦2', '♣9', '♠K', '♥3', '♦7'),
      ev('♠5', '♥6', '♦7', '♣8', '♠9', '♥K', '♦2'),
      ev('♠2', '♠5', '♠9', '♠J', '♠K', '♥3', '♦7'),
      ev('♠2', '♥2', '♦2', '♣9', '♠9', '♥3', '♦7'),
      ev('♠2', '♥2', '♦2', '♣2', '♠9', '♥3', '♦7'),
      ev('♠5', '♠6', '♠7', '♠8', '♠9', '♥K', '♦2'),
    ];
    expect(order.map((h) => h.cat)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    for (let i = 1; i < order.length; i++) expect(compareHands(order[i], order[i - 1])).toBeGreaterThan(0);
    expect(ev('♠10', '♠J', '♠Q', '♠K', '♠A').name).toBe('로열 스트레이트 플러시');
  });
  it('7장 중 가장 좋은 5장, 같은 족보는 숫자 · 키커로', () => {
    expect(ev('♠A', '♥A', '♦K', '♣K', '♠Q', '♥Q', '♦2').name).toBe('A · K 투 페어');
    expect(compareHands(ev('♠9', '♥9', '♦A', '♣4', '♠3'), ev('♠9', '♦9', '♣K', '♥4', '♠3'))).toBeGreaterThan(0);
    expect(compareHands(ev('♠9', '♥9', '♦A'), ev('♣9', '♦9', '♥A'))).toBe(0);
    expect(ev('♠3', '♥3', '♦3', '♣Q', '♠Q', '♥Q', '♦2').name).toBe('Q 풀하우스'); // 트리플 둘이면 높은 쪽이 셋
  });
  it('마운틴 > 백스트레이트 > 나머지 (스위치로 백스트레이트가 가장 낮게)', () => {
    const mountain = ev('♠10', '♥J', '♦Q', '♣K', '♠A');
    const back = ev('♠A', '♥2', '♦3', '♣4', '♠5');
    const kHigh = ev('♠9', '♥10', '♦J', '♣Q', '♠K');
    expect(mountain.name).toBe('마운틴');
    expect(back.name).toBe('백스트레이트');
    expect(compareHands(mountain, back)).toBeGreaterThan(0);
    expect(compareHands(back, kHigh)).toBeGreaterThan(0);
    const low = { ...POKER_OPTS, backHigh: false };
    expect(compareHands(evalHand(cs('♠A', '♥2', '♦3', '♣4', '♠5'), low), evalHand(cs('♠2', '♥3', '♦4', '♣5', '♠6'), low))).toBeLessThan(0);
  });
  it('같으면 무늬로 가리기 스위치: ♠ > ◆ > ♥ > ♣', () => {
    const t = { ...POKER_OPTS, suitTie: true };
    expect(compareHands(evalHand(cs('♠9', '♥9', '♦A'), t), evalHand(cs('♣9', '♦9', '♥A'), t))).toBeGreaterThan(0);
  });
  it('이길 확률 어림: 좋은 패가 높고, 같은 시드면 같다', () => {
    const strong = equity({ mine: cs('♠A', '♥A', '♦A', '♣K'), opens: [cs('♠2', '♥7')], dead: [], total: 7 }, 200, 1);
    const weak = equity({ mine: cs('♠2', '♥7', '♦9', '♣4'), opens: [cs('♠A', '♥A')], dead: [], total: 7 }, 200, 1);
    expect(strong).toBeGreaterThan(0.8);
    expect(weak).toBeLessThan(0.3);
    expect(equity({ mine: cs('♠A', '♥A'), opens: [cs('♠2')], dead: [], total: 7 }, 50, 9)).toBe(equity({ mine: cs('♠A', '♥A'), opens: [cs('♠2')], dead: [], total: 7 }, 50, 9));
  });
  it('NPC 베팅 · 고르기', () => {
    const base = { toCall: 20, pot: 40, canRaise: true, open: false, cat: 1, last: false };
    expect(npcBet({ ...base, equity: 0.9 }, 'hard', 1).kind).toBe('half');
    expect(npcBet({ ...base, equity: 0.05 }, 'normal', 1).kind).toBe('die');
    expect(npcBet({ ...base, equity: 0.05, toCall: 0, open: true }, 'normal', 1).kind).toBe('check');
    const p = npcPick(cs('♠9', '♥9', '♦2', '♣K'), 'hard', 1);
    expect(p.discard).toBe(c('♦2'));
    expect([c('♣K')]).toContain(p.open); // 페어는 숨기고 남은 카드를 보인다
  });
});

describe('세븐 포커 · 판', () => {
  it('4장씩 받고 모두 기본 판돈을 낸다. 고르는 동안 보일 카드는 안 보인다', () => {
    const st = start();
    expect(st.phase).toBe('pick');
    for (const x of st.participants) expect(st.hands[x]).toHaveLength(4);
    expect(st.pot).toBe(30);
    const one = ok(sevenpoker.apply(st, 'a', { type: 'pick', discard: st.hands.a[0], open: st.hands.a[1] }, ctx(500, three)));
    expect((sevenpoker.publicView(one) as { open: Record<string, Card[]> }).open.a).toEqual([]);
    expect(sevenpoker.apply(one, 'a', { type: 'pick', discard: one.hands.a[0], open: one.hands.a[1] }, ctx(500, three))).toEqual({ error: '이미 골랐어요' });
    expect(sevenpoker.apply(st, 'b', { type: 'pick', discard: st.hands.b[0], open: st.hands.b[0] }, ctx(500, three))).toEqual({ error: '버릴 카드와 보일 카드는 달라야 해요' });
    expect(maxPlayers(SEVEN_DEFAULTS)).toBe(6);
    expect(start({}, ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((x) => seat(x))).participants).toHaveLength(6);
    expect(start({ four: 'off' }, ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((x) => seat(x))).participants).toHaveLength(7);
  });
  it('모두 고르면 4번째 카드를 보이게 받고 베팅. 보인 카드가 가장 좋은 사람부터', () => {
    const st = pickAll(start());
    expect(st.phase).toBe('bet');
    expect(st.street).toBe(4);
    for (const x of st.participants) {
      expect(st.hands[x]).toHaveLength(4);
      expect(st.open[x]).toHaveLength(2);
    }
    expect(st.turn).toBe(bossOf(st));
    const pub = sevenpoker.publicView(st) as Record<string, unknown>;
    expect(pub.hands).toBeUndefined();
    expect(pub.dropped).toBeUndefined();
    expect(pub.deck).toBeUndefined();
    expect(pub.counts).toEqual({ a: 4, b: 4, c: 4 });
  });
  it('체크 · 삥 · 콜 · 따당 · 하프 · 다이, 모두 맞추면 다음 카드', () => {
    let st = setup(start(), { a: ['♠2', '♥3', '♦K', '♣K'], b: ['♠4', '♥5', '♦9', '♣2'], c: ['♠7', '♥8', '♦3', '♣4'] },
      { a: ['♦K', '♣K'], b: ['♦9', '♣2'], c: ['♦3', '♣4'] }, ['♠9', '♥9', '♦8', '♣8', '♥A', '♦A', '♣A', '♠K', '♥K', '♦Q', '♣Q', '♠J']);
    expect(st.turn).toBe('a'); // K 페어가 보스
    expect(sevenpoker.apply(st, 'b', { type: 'bet', kind: 'check' }, ctx(1000, three))).toEqual({ error: '내 차례가 아니에요' });
    expect(sevenpoker.apply(st, 'a', { type: 'bet', kind: 'call' }, ctx(1000, three))).toEqual({ error: '맞출 돈이 없어요. 체크해요' });
    st = bet(st, 'a', 'bbing');
    expect(st.curBet).toBe(10);
    expect(sevenpoker.apply(st, 'b', { type: 'bet', kind: 'check' }, ctx(1000, three))).toEqual({ error: '체크는 아무도 안 걸었을 때만 해요' });
    st = bet(st, 'b', 'ddadang');
    expect(st.curBet).toBe(20);
    expect(sevenpoker.apply(st, 'b', { type: 'bet', kind: 'call' }, ctx(1000, three))).toEqual({ error: '내 차례가 아니에요' });
    st = bet(st, 'c', 'die');
    expect(st.folded.c).toBe(true);
    st = bet(st, 'a', 'call');
    // a 콜로 모두 맞춤 → 5번째 카드
    expect(st.street).toBe(5);
    expect(st.pot).toBe(30 + 20 + 20);
    expect(st.open.a).toHaveLength(3);
    expect(st.hands.c).toHaveLength(4); // 다이한 사람은 더 안 받는다
    expect(alive(st)).toEqual(['a', 'b']);
  });
  it('한 바퀴에 한 번만 올린다 · 하프는 판돈의 반 · 상한', () => {
    let st = setup(start(), { a: ['♠2', '♥3', '♦K', '♣K'], b: ['♠4', '♥5', '♦9', '♣2'], c: ['♠7', '♥8', '♦3', '♣4'] },
      { a: ['♦K', '♣K'], b: ['♦9', '♣2'], c: ['♦3', '♣4'] }, ['♠9', '♥9', '♦8']);
    st = bet(st, 'a', 'half'); // 판돈 30 → 10 이상, 반 15
    expect(st.curBet).toBe(15);
    st = bet(st, 'b', 'half'); // 콜 15 + (판돈 45 + 15)/2 = 30 → 45
    expect(st.curBet).toBe(45);
    st = bet(st, 'c', 'call');
    expect(sevenpoker.apply(st, 'a', { type: 'bet', kind: 'ddadang' }, ctx(1000, three))).toEqual({ error: '이번 바퀴에는 더 못 올려요' });
    let capped = setup(start({ cap: 8 }), { a: ['♦K', '♣K'], b: ['♦9', '♣2'], c: ['♦3', '♣4'] }, { a: ['♦K', '♣K'], b: ['♦9', '♣2'], c: ['♦3', '♣4'] }, ['♠9', '♥9', '♦8']);
    capped = { ...capped, pot: 1000 };
    capped = bet(capped, 'a', 'half');
    expect(capped.curBet).toBe(80); // 기본 판돈 10 × 8
    expect(sevenpoker.apply(capped, 'b', { type: 'bet', kind: 'half' }, ctx(1000, three))).toEqual({ error: '이번 바퀴 상한이라 더 못 올려요' });
  });
  it('다 다이하고 한 사람만 남으면 판돈을 가져간다 (카드는 안 보인다)', () => {
    const chips = { a: { n: 1000, debt: 0 }, b: { n: 1000, debt: 0 }, c: { n: 1000, debt: 0 } };
    let st = setup(start({}, three, 7, chips), { a: ['♦K', '♣K'], b: ['♦9', '♣2'], c: ['♦3', '♣4'] }, { a: ['♦K', '♣K'], b: ['♦9', '♣2'], c: ['♦3', '♣4'] });
    const sum = chipSum(st);
    st = bet(st, 'a', 'bbing');
    st = bet(st, 'b', 'die');
    st = bet(st, 'c', 'die');
    expect(st.phase).toBe('result');
    expect(st.winners).toEqual(['a']);
    expect(st.payout).toEqual({ a: 20, b: -10, c: -10 }); // 판돈 40 에서 내가 낸 20 을 빼면 +20
    expect(chipSum(st)).toBe(sum);
    expect((sevenpoker.publicView(st) as Record<string, unknown>).hands).toBeUndefined();
  });
  it('7번째 카드는 숨겨서 받고, 끝나면 족보로 이긴 사람이 판돈을. 같으면 나눈다', () => {
    let st = setup(start(), {
      a: ['♠A', '♥A', '♦K', '♣K', '♠Q', '♥2'], b: ['♠3', '♥4', '♦9', '♣2', '♠8', '♥J'], c: ['♠7', '♥8', '♦3', '♣4', '♥5', '♦J'],
    }, { a: ['♦K', '♣K', '♠Q', '♥2'], b: ['♦9', '♣2', '♠8', '♥J'], c: ['♦3', '♣4', '♥5', '♦J'] }, ['♦A', '♣9', '♣6'], 6);
    for (const x of ['a', 'b', 'c']) st = bet(st, st.turn, 'check');
    expect(st.street).toBe(TOTAL);
    expect(st.open.a).toHaveLength(4);
    expect(st.hands.a).toHaveLength(7);
    for (const x of ['a', 'b', 'c']) st = bet(st, st.turn, 'check');
    expect(st.phase).toBe('result');
    expect(st.winners).toEqual(['a']); // A 풀하우스
    expect(st.shown.a.name).toBe('A 풀하우스');
    expect(st.shown.c.name).toBe('8 스트레이트'); // 7번째로 ♣6 을 받아 3~8
    expect(st.payout.a).toBe(20);
    expect(st.log.some((e) => e.kind === 'pbig')).toBe(true);
    // 같으면 나눈다
    let tie = setup(start(), { a: ['♠9', '♥9', '♦2', '♣4', '♠6', '♥K', '♦Q'], b: ['♣9', '♦9', '♥2', '♠4', '♣6', '♦K', '♣Q'], c: ['♠2', '♥3', '♦5', '♣7', '♠10', '♥J', '♣8'] },
      { a: ['♦2', '♣4', '♠6', '♥K'], b: ['♥2', '♠4', '♣6', '♦K'], c: ['♦5', '♣7', '♠10', '♥J'] }, [], TOTAL);
    tie = { ...tie, pot: 31 };
    for (const x of ['a', 'b', 'c']) tie = bet(tie, tie.turn, 'check');
    expect(tie.winners.sort()).toEqual(['a', 'b']);
    expect(tie.payout.a + tie.payout.b).toBe(31 - 20); // 판돈 31 을 나누고, 각자 낸 기본 판돈 10 씩을 뺀다
    expect(tie.payout.a - tie.payout.b).toBe(1); // 남는 1 은 자리 순서로 앞사람
  });
  it('시간이 다 되면 맞출 돈이 없으면 체크, 있으면 다이. 고르기는 대신 골라 준다', () => {
    let st = setup(start(), { a: ['♦K', '♣K'], b: ['♦9', '♣2'], c: ['♦3', '♣4'] }, { a: ['♦K', '♣K'], b: ['♦9', '♣2'], c: ['♦3', '♣4'] }, ['♠9', '♥9', '♦8']);
    st = sevenpoker.tick(st, ctx(st.deadline + 1, three))!;
    expect(st.last?.kind).toBe('check');
    st = bet(st, st.turn, 'bbing', st.deadline - 100);
    st = sevenpoker.tick(st, ctx(st.deadline + 1, three))!;
    expect(st.last?.kind).toBe('die');
    let p = start();
    p = sevenpoker.tick(p, ctx(p.deadline + 1, three))!;
    expect(p.phase).toBe('bet');
  });
  it('NPC 는 정해 둔 때에 고르고 건다. 자리 비운 사람은 대리', () => {
    const seats = [seat('a'), seat('b', { isNpc: true, npcLevel: 'hard' }), seat('c', { awayMs: 20_000 })];
    let st = start({}, seats);
    st = sevenpoker.tick(st, ctx(100, seats))!;
    expect(st.picked.b).toBe(true);
    expect(st.picked.c).toBe(true);
    expect(st.proxy.c).toBe(true);
    st = ok(sevenpoker.apply(st, 'a', { type: 'pick', discard: st.hands.a[0], open: st.hands.a[1] }, ctx(200, seats)));
    expect(st.phase).toBe('bet');
    for (let i = 0; i < 30 && st.turn !== 'a' && st.phase === 'bet'; i++) st = sevenpoker.tick(st, ctx(st.npcAt, seats)) ?? st;
    expect(st.last === null || st.last.seat !== 'a').toBe(true);
  });
  it('스위치 조합마다 2~7명 NPC 판이 끝나고 배틀칩 합이 그대로', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    let k = 0;
    for (const four of ['on', 'off'] as const) for (const half of ['on', 'off'] as const) for (const raises of [1, 2] as const) for (const cap of [8, 0] as const) {
      const n = 2 + (k % (four === 'on' ? 5 : 6));
      const seats = Array.from({ length: n }, (_, i) => seat(`p${i}`, { isNpc: true, npcLevel: levels[(i + k) % 3] }));
      let st = sevenpoker.init({ four, half, raises, cap, suitTie: k % 2 ? 'on' : 'off', backHigh: k % 3 ? 'on' : 'off', rounds: 3 }, ctx(0, seats), 300 + k);
      const sum = chipSum(st);
      let now = 0;
      for (let i = 0; i < 20_000 && st.phase !== 'final'; i++) {
        now += 500;
        st = sevenpoker.normalize(JSON.parse(JSON.stringify(sevenpoker.tick(st, ctx(now, seats)) ?? st)));
        if (st.phase === 'bet') {
          const cards = Object.values(st.hands).reduce((a, h) => a + h.length, 0) + Object.values(st.dropped).reduce((a, h) => a + h.length, 0) + st.deck.length;
          expect(cards).toBe(52);
        }
      }
      expect(st.phase).toBe('final');
      expect(chipSum(st)).toBe(sum);
      k++;
    }
  }, 60_000);
});

describe('세븐 포커 · NPC 끼리', () => {
  it('넷이서 200판 번 배틀칩: 쉬움 < 보통 < 어려움', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    const gain: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    for (let g = 0; g < 200; g++) {
      const seats = Array.from({ length: 4 }, (_, i) => levels[(i + g) % 3]).map((lv, i) => seat(`${lv}${i}`, { isNpc: true, npcLevel: lv }));
      let st = sevenpoker.init({ rounds: 1 }, ctx(0, seats), 500 + g);
      let now = 0;
      for (let i = 0; i < 20_000 && st.phase !== 'result'; i++) { now += 500; st = sevenpoker.tick(st, ctx(now, seats)) ?? st; }
      for (const x of st.participants) gain[x.replace(/\d/g, '')] += st.payout[x];
    }
    expect(gain.easy).toBeLessThan(gain.normal);
    expect(gain.normal).toBeLessThan(gain.hard);
  }, 60_000);
});

describe('세븐 포커 · 붙는 곳', () => {
  it('등록 · 카드 탭 · 룰 카드 · 요약 · 연승', () => {
    expect(GAMES.sevenpoker).toBeDefined();
    expect(catOf('sevenpoker')).toBe('card');
    const ids = cardsFor('sevenpoker', SEVEN_DEFAULTS as unknown as Record<string, unknown>).map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['sp-nohalf', 'sp-double', 'halftime']));
    expect(say({ at: 0, kind: 'pwin', seats: ['a', 'b'], n: 60 }, { a: '아빠', b: '엄마' })).toBe('🏆 아빠 · 엄마 판돈 60 🪙');
    expect(say({ at: 0, kind: 'pbig', seats: ['a'], n: 7 }, { a: '아빠' })).toBe('♠️ 아빠 포카드!');
    expect(roundWinners({ at: 0, kind: 'pwin', seats: ['a'] })).toEqual(['a']);
  });
  it('폰 하나 모드: 고르기는 아직 안 고른 사람마다, 베팅은 차례인 사람에게', () => {
    expect(LOCAL_GAMES).toContain('sevenpoker');
    const seats: LocalSeat[] = [
      { id: 'L0', name: '아빠', face: '🐻', bg: '#fff', color: '#000', isNpc: false },
      { id: 'L1', name: '엄마', face: '🐰', bg: '#fff', color: '#000', isNpc: false },
    ];
    let s = startLocal('sevenpoker', seats, {}, 5);
    expect(pendingSeats(s.full).sort()).toEqual(['L0', 'L1']);
    for (const x of ['L0', 'L1']) {
      const h = (s.full as unknown as SevenState).hands[x];
      const r = act(s, x, { type: 'pick', discard: h[0], open: h[1] });
      if ('error' in r) throw new Error(r.error);
      s = r;
    }
    const st = s.full as unknown as SevenState;
    expect(st.phase).toBe('bet');
    expect(pendingSeats(s.full)).toEqual([st.turn]);
  });
  it('Firebase 가 빈칸을 지워도 채운다', () => {
    const st = pickAll(start());
    expect(sevenpoker.normalize(JSON.parse(JSON.stringify(st)))).toEqual(st);
    const raw = JSON.parse(JSON.stringify({ ...st, folded: undefined, bets: undefined, acted: undefined, open: { a: st.open.a }, s: { ...st.s, ante: '20', raises: '2', cap: '0' } }));
    const back = sevenpoker.normalize(raw);
    expect(back.folded).toEqual({});
    expect(back.acted).toEqual([]);
    expect(back.open.b).toEqual([]);
    expect(back.s.ante).toBe(20);
    expect(back.s.raises).toBe(2);
    expect(back.s.cap).toBe(0);
    expect(RESULT_MS).toBeGreaterThan(3000);
  });
});

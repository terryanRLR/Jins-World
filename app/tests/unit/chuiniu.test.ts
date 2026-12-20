import { describe, expect, it } from 'vitest';
import {
  chuiniu, CHUINIU_DEFAULTS, PI_MS, RESULT_MS, revealMs, npcInput,
  type ChuiniuSettings, type ChuiniuState,
} from '../../src/engine/chuiniu';
import {
  atLeast, canBid, countIn, minCount, npcDecide, type BidRules,
} from '../../src/engine/chuiniuMath';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[], chips?: Ctx['chips']): Ctx => ({ now, seats, chips });
const three = [seat('a'), seat('b'), seat('c')];
const vanilla: BidRules = { zhai: false, fly: false, shunzi: false, baozi: false };

function ok(r: ReturnType<typeof chuiniu.apply>): ChuiniuState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
function start(s: Partial<ChuiniuSettings> = {}, seats = three, seed = 7, chips?: Ctx['chips']) {
  return chuiniu.init(s, ctx(0, seats, chips), seed);
}
/** 시험용: 주사위를 정해 둔다 */
function withDice(st: ChuiniuState, dice: Record<string, number[]>): ChuiniuState {
  const players = { ...st.players };
  for (const [k, d] of Object.entries(dice)) players[k] = { ...players[k], dice: d, n: d.length };
  return { ...st, players };
}
const chipSum = (st: ChuiniuState) => Object.values(st.bank).reduce((x, c) => x + c.n - c.debt, 0);

describe('추이니우 · 세기와 부르기', () => {
  it('1은 만능, 1을 부르면 1만 센다', () => {
    expect(countIn([1, 5, 5, 2, 3], 5, false, vanilla)).toBe(3);
    expect(countIn([1, 5, 5, 2, 3], 1, false, vanilla)).toBe(1);
  });
  it('짜이면 1이 만능이 아니다', () => {
    expect(countIn([1, 5, 5, 2, 3], 5, true, vanilla)).toBe(2);
  });
  it('순쯔 · 바오쯔', () => {
    const r = { ...vanilla, shunzi: true, baozi: true };
    expect(countIn([3, 1, 5, 2, 4], 3, false, r)).toBe(0);
    expect(countIn([4, 4, 4, 4, 4], 4, false, r)).toBe(6);
    expect(countIn([1, 1, 1, 1, 1], 4, false, r)).toBe(6);
    expect(countIn([1, 1, 1, 1, 1], 4, true, r)).toBe(0);
    expect(countIn([3, 1, 5, 2, 4], 3, false, vanilla)).toBe(2); // 끄면 보통대로
  });
  it('개수나 눈 중 하나 이상을 올린다. 같은 개수에서는 1이 가장 높다', () => {
    const prev = { seat: 'a', count: 4, face: 5, zhai: false };
    expect(canBid(prev, { count: 4, face: 6, zhai: false }, vanilla, 3, 15)).toBe(true);
    expect(canBid(prev, { count: 4, face: 1, zhai: false }, vanilla, 3, 15)).toBe(true);
    expect(canBid(prev, { count: 4, face: 3, zhai: false }, vanilla, 3, 15)).toBe(false);
    expect(canBid(prev, { count: 5, face: 2, zhai: false }, vanilla, 3, 15)).toBe(true);
    expect(canBid(prev, { count: 3, face: 6, zhai: false }, vanilla, 3, 15)).toBe(false);
    expect(canBid(prev, { count: 16, face: 6, zhai: false }, vanilla, 3, 15)).toBe(false); // 주사위보다 많이는 못 부름
  });
  it('첫 부르기는 최소 개수 이상, 짜이는 스위치를 켜야', () => {
    expect(canBid(null, { count: 4, face: 2, zhai: false }, vanilla, 5, 15)).toBe(false);
    expect(minCount(null, 2, false, vanilla, 5, 15)).toBe(5);
    expect(canBid(null, { count: 5, face: 2, zhai: true }, vanilla, 5, 15)).toBe(false);
  });
  it('짜이 다음은 짜이만, 페이를 켜면 2배로 풀 수 있다', () => {
    const z = { ...vanilla, zhai: true };
    const prev = { seat: 'a', count: 4, face: 5, zhai: true };
    expect(canBid(prev, { count: 9, face: 5, zhai: false }, z, 3, 15)).toBe(false);
    expect(canBid(prev, { count: 5, face: 5, zhai: true }, z, 3, 15)).toBe(true);
    const f = { ...z, fly: true };
    expect(canBid(prev, { count: 7, face: 3, zhai: false }, f, 3, 15)).toBe(false);
    expect(canBid(prev, { count: 8, face: 3, zhai: false }, f, 3, 15)).toBe(true);
  });
  it('확률 계산', () => {
    expect(atLeast(10, 1 / 3, 0)).toBe(1);
    expect(atLeast(3, 0.5, 3)).toBeCloseTo(0.125);
    expect(atLeast(3, 0.5, 2)).toBeCloseTo(0.5);
  });
});

describe('추이니우 · 한 판', () => {
  it('시작하면 모두 주사위 5개, 첫 판은 첫 자리 다음 사람부터', () => {
    const st = start();
    expect(st.phase).toBe('play');
    expect(st.participants).toEqual(['a', 'b', 'c']);
    expect(st.turn).toBe('b');
    expect(st.firstMin).toBe(5); // 3명 × 1.5 올림
    for (const x of st.participants) expect(st.players[x].dice).toHaveLength(5);
  });
  it('남의 주사위는 publicView 에 없다. 내 것은 privateView 로만', () => {
    const st = start();
    const pub = chuiniu.publicView(st) as ChuiniuState;
    for (const x of st.participants) {
      expect(pub.players[x].dice).toEqual([]);
      expect(pub.players[x].n).toBe(5);
    }
    expect(JSON.stringify(pub)).not.toContain('"rng"');
    expect(chuiniu.privateView(st, 'a')).toEqual({ round: 1, dice: st.players.a.dice });
  });
  it('차례가 아니면 못 부르고, 못 올리는 부르기는 막는다', () => {
    let st = start();
    expect(chuiniu.apply(st, 'a', { type: 'bid', count: 5, face: 3 }, ctx(1, three))).toEqual({ error: '내 차례가 아니에요' });
    expect(chuiniu.apply(st, 'b', { type: 'kai' }, ctx(1, three))).toEqual({ error: '아직 아무도 안 불렀어요' });
    expect(chuiniu.apply(st, 'b', { type: 'bid', count: 4, face: 3 }, ctx(1, three))).toEqual({ error: '처음에는 5개 이상 불러야 해요' });
    st = ok(chuiniu.apply(st, 'b', { type: 'bid', count: 5, face: 3 }, ctx(1, three)));
    expect(st.turn).toBe('c');
    expect(chuiniu.apply(st, 'c', { type: 'bid', count: 5, face: 2 }, ctx(2, three))).toEqual({ error: '개수나 눈을 더 올려야 해요' });
    expect(chuiniu.apply(st, 'c', { type: 'bid', count: 5, face: 3, zhai: true }, ctx(2, three))).toEqual({ error: '개수나 눈을 더 올려야 해요' });
  });
  it('카이: 부른 만큼 있으면 지목한 사람이 지고 이긴 사람에게 50', () => {
    let st = withDice(start(), { a: [5, 5, 1, 2, 3], b: [5, 4, 4, 2, 2], c: [6, 6, 6, 2, 3] });
    st = ok(chuiniu.apply(st, 'b', { type: 'bid', count: 5, face: 3 }, ctx(1, three)));
    st = ok(chuiniu.apply(st, 'c', { type: 'bid', count: 5, face: 4 }, ctx(2, three)));
    st = ok(chuiniu.apply(st, 'a', { type: 'bid', count: 5, face: 5 }, ctx(3, three)));
    // 5: a 2개 + 1 하나 = 3, b 1개 → 4개뿐 (5개 아님)
    st = ok(chuiniu.apply(st, 'b', { type: 'kai' }, ctx(4, three)));
    expect(st.phase).toBe('reveal');
    expect(st.total).toBe(4);
    expect(st.counts).toEqual({ a: 3, b: 1, c: 0 });
    expect(st.winners).toEqual(['b']);
    expect(st.losers).toEqual(['a']);
    expect(st.bank.a.n).toBe(950);
    expect(st.bank.b.n).toBe(1050);
    expect(chipSum(st)).toBe(3000);
    // 열면 모두 보인다
    expect((chuiniu.publicView(st) as ChuiniuState).players.c.dice).toEqual([6, 6, 6, 2, 3]);
  });
  it('열기 → 결과 → 다음 판은 진 사람부터', () => {
    let st = withDice(start(), { a: [2, 2, 2, 2, 2], b: [3, 3, 3, 3, 3], c: [4, 4, 4, 4, 4] });
    st = ok(chuiniu.apply(st, 'b', { type: 'bid', count: 5, face: 2 }, ctx(1, three)));
    st = ok(chuiniu.apply(st, 'c', { type: 'kai' }, ctx(2, three))); // 2가 5개 있다 → c 짐
    expect(st.losers).toEqual(['c']);
    const t1 = 2 + revealMs(3);
    st = chuiniu.tick(st, ctx(t1, three))!;
    expect(st.phase).toBe('result');
    st = chuiniu.tick(st, ctx(t1 + RESULT_MS, three))!;
    expect(st.phase).toBe('play');
    expect(st.round).toBe(2);
    expect(st.turn).toBe('c');
    expect(st.bids).toEqual([]);
  });
  it('피 · 판피: 벌칙 2배, 받아치면 4배', () => {
    let st = withDice(start({ pi: 'on' }), { a: [2, 2, 2, 2, 2], b: [3, 3, 3, 3, 3], c: [4, 4, 4, 4, 4] });
    st = ok(chuiniu.apply(st, 'b', { type: 'bid', count: 5, face: 2 }, ctx(1, three)));
    st = ok(chuiniu.apply(st, 'c', { type: 'kai', pi: true }, ctx(2, three)));
    expect(st.phase).toBe('pi');
    expect(chuiniu.apply(st, 'a', { type: 'fanpi', yes: true }, ctx(3, three))).toEqual({ error: '피를 받은 사람만 고를 수 있어요' });
    const fan = ok(chuiniu.apply(st, 'b', { type: 'fanpi', yes: true }, ctx(3, three)));
    expect(fan.payout).toEqual({ b: 200, c: -200 });
    // 아무것도 안 고르면 그냥 열기 (2배)
    const open = chuiniu.tick(st, ctx(2 + PI_MS, three))!;
    expect(open.payout).toEqual({ b: 100, c: -100 });
  });
  it('피가 꺼져 있으면 못 쓴다', () => {
    let st = start();
    st = ok(chuiniu.apply(st, 'b', { type: 'bid', count: 5, face: 2 }, ctx(1, three)));
    expect(chuiniu.apply(st, 'c', { type: 'kai', pi: true }, ctx(2, three))).toEqual({ error: '피는 꺼져 있어요' });
  });
  it('배틀칩이 모자라면 가족 대출', () => {
    let st = withDice(start({}, three, 7, { a: { n: 1000, debt: 0 }, b: { n: 1000, debt: 0 }, c: { n: 20, debt: 0 } }),
      { a: [2, 2, 2, 2, 2], b: [3, 3, 3, 3, 3], c: [4, 4, 4, 4, 4] });
    st = ok(chuiniu.apply(st, 'b', { type: 'bid', count: 5, face: 2 }, ctx(1, three)));
    st = ok(chuiniu.apply(st, 'c', { type: 'kai' }, ctx(2, three)));
    expect(st.bank.c).toEqual({ n: 470, debt: 500 });
    expect(st.log.some((l) => l.kind === 'loan')).toBe(true);
  });
  it('주사위 빼기: 지면 1개씩 빠지고, 한 명 남으면 끝', () => {
    const two = [seat('a'), seat('b')];
    let st = start({ lose: 'dice' }, two);
    expect(chuiniu.chips!(st)).toBeNull();
    let now = 0;
    for (let i = 0; i < 400 && st.phase !== 'final'; i++) {
      now += 30_000;
      st = chuiniu.tick(st, ctx(now, two)) ?? st;
    }
    expect(st.phase).toBe('final');
    const left = Object.values(st.alive).filter((n) => n > 0);
    expect(left).toHaveLength(1);
    expect(st.out).toHaveLength(1);
  });
  it('정한 판 수가 끝나면 final, 배틀칩은 새로 생기지도 없어지지도 않는다', () => {
    let st = start({ rounds: 3 });
    let now = 0;
    for (let i = 0; i < 200 && st.phase !== 'final'; i++) {
      now += 30_000;
      st = chuiniu.tick(st, ctx(now, three)) ?? st;
      expect(chipSum(st)).toBe(3000);
    }
    expect(st.phase).toBe('final');
    expect(st.round).toBe(3);
  });
  it('두 명이 안 되면 기다린다', () => {
    const st = start({}, [seat('a')]);
    expect(st.phase).toBe('wait');
    expect(chuiniu.tick(st, ctx(1000, [seat('a')]))).toBeNull();
    const go = chuiniu.tick(st, ctx(2000, [seat('a'), seat('b')]))!;
    expect(go.phase).toBe('play');
  });
});

describe('추이니우 · NPC · 대리', () => {
  it('NPC 와 자리 비운 사람은 스스로 하고, 한 판이 끝난다', () => {
    const seats = [seat('a', { awayMs: 20_000 }), seat('n', { isNpc: true, npcLevel: 'hard' }), seat('m', { isNpc: true, npcLevel: 'easy' })];
    let st = chuiniu.init({}, ctx(0, seats), 3);
    let now = 0;
    for (let i = 0; i < 200 && st.phase === 'play'; i++) { now += 500; st = chuiniu.tick(st, ctx(now, seats)) ?? st; }
    expect(['reveal', 'pi']).toContain(st.phase);
    expect(st.bids.length).toBeGreaterThan(0);
    if (st.bids.some((b) => b.seat === 'a')) expect(st.players.a.proxy).toBe(true);
  });
  it('시간이 다 되면 무난한 부르기를 대신 낸다', () => {
    let st = start();
    st = chuiniu.tick(st, ctx(CHUINIU_DEFAULTS.time * 1000, three))!;
    expect(st.bids).toHaveLength(1);
    expect(st.bids[0].seat).toBe('b');
    expect(st.bids[0].count).toBe(5);
    expect(st.players.b.proxy).toBe(true);
  });
  it('NPC 는 남의 컵을 보지 않는다: 남의 주사위가 달라도 같은 선택', () => {
    const st = start();
    const a = npcInput(st, 'b');
    const other = withDice(st, { a: [6, 6, 6, 6, 6], c: [1, 1, 1, 1, 1] });
    const b = npcInput(other, 'b');
    expect(npcDecide(a, 'hard', 99)).toEqual(npcDecide(b, 'hard', 99));
  });
  it('말도 안 되는 부르기에는 카이', () => {
    const st = start();
    const input = { ...npcInput(st, 'b'), myDice: [2, 3, 4, 2, 3], bids: [{ seat: 'a', count: 12, face: 6, zhai: false }] };
    for (const lv of ['normal', 'hard'] as NpcLevel[]) expect(npcDecide(input, lv, 5).choice.type).toBe('kai');
  });
  it('NPC 끼리 1,000판: 쉬움 < 보통 < 어려움', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    const lost: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    const games = 1000;
    for (let g = 0; g < games; g++) {
      // 앉는 순서를 돌려가며 공평하게
      const order = levels.map((_, i) => levels[(i + g) % 3]);
      const seats = order.map((lv) => seat(lv, { isNpc: true, npcLevel: lv }));
      let st = chuiniu.init({ rounds: 3 }, ctx(0, seats), 1000 + g);
      st = { ...st, s: { ...st.s, rounds: 1 as 3 } }; // 시험용: 한 판만
      let now = 0;
      for (let i = 0; i < 400 && st.phase === 'play'; i++) { now += 2500; st = chuiniu.tick(st, ctx(now, seats)) ?? st; }
      expect(st.phase).toBe('reveal');
      lost[st.losers[0]]++;
    }
    const win = (lv: string) => 1 - lost[lv] / games;
    // 진 사람 비율: 쉬움이 가장 많이 진다
    expect(win('easy')).toBeLessThan(win('normal'));
    expect(win('normal')).toBeLessThan(win('hard'));
  });
});

describe('추이니우 · normalize', () => {
  it('Firebase 가 빈칸을 지워도 채운다', () => {
    const st = start();
    const raw = JSON.parse(JSON.stringify({ ...st, bids: undefined, counts: undefined, players: { a: { n: 5 } } }));
    const back = chuiniu.normalize(raw);
    expect(back.bids).toEqual([]);
    expect(back.counts).toEqual({});
    expect(back.players.a.dice).toEqual([]);
  });
});

// 고스톱: 화투 마흔여덟 장 · 점수 · 한 차례에 일어나는 일(쪽 · 뻑 · 따닥 · 싹쓸이 · 폭탄 · 흔들기) · 고와 박 · 나가리 · 돌아가며 쉬기 · 숨은 정보 · 폰 하나 모드 · NPC 자동 대전
import { describe, expect, it } from 'vitest';
import { GODORI, GO_DECK, GUKJIN, alike, givePi, hwaLabel, kindOf, monthOf, piCount, piOf, scoreOf, type Hwa } from '../../src/engine/gostopMath';
import { GOSTOP_DEFAULTS, RESULT_MS, gostop, needOf, type GostopAction, type GostopSettings, type GostopState } from '../../src/engine/gostop';
import { act, advance, pendingHumans, startLocal, viewOf, type LocalSeat } from '../../src/local/session';
import { goFace } from '../../src/ui/hwatuArt';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

type Any = Record<string, any>;
const human = (id: string, more: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...more });
const npc = (id: string, npcLevel: NpcLevel = 'normal'): SeatInfo => ({ id, isNpc: true, role: 'player', awayMs: 0, brb: false, npcLevel });
class Table {
  now = 1_000_000; st: GostopState;
  constructor(public seats: SeatInfo[], s: Partial<GostopSettings> = {}, seed = 5, public chips: Any = {}) { this.st = gostop.normalize(gostop.init({ ...GOSTOP_DEFAULTS, ...s }, this.ctx(), seed)); }
  ctx() { return { now: this.now, seats: this.seats, chips: this.chips }; }
  wash(x: GostopState) { this.st = gostop.normalize(JSON.parse(JSON.stringify(x))); return this; }
  run(ms: number, step = 500) { for (let t = 0; t < ms; t += step) { this.now += step; const n = gostop.tick(this.st, this.ctx()); if (n) this.wash(n); } return this; }
  act(seat: string, a: GostopAction): string | null { const r = gostop.apply(this.st, seat, a, this.ctx()); if (isError(r)) return r.error; this.wash(r); return null; }
  /** 원하는 장면을 차린다. 안 적은 카드는 아무도 안 가진 것으로 둔다 */
  set(p: Partial<GostopState>) { return this.wash({ ...this.st, phase: 'play', ...p }); }
}
/** 「8광 8새 8-3」처럼: 달과 자리 */
const c = (t: string): Hwa[] => t.split(' ').filter(Boolean).map((x) => { const [m, k] = x.split('-').map(Number); return (m - 1) * 4 + (k - 1); });
const duo = () => [human('A'), human('B')]; const three = () => [human('A'), human('B'), human('C')];
/** 둘이 치는 빈 판: A 차례 */
const scene = (hand: string, floor: string, deck: string, more: Partial<GostopState> = {}, seats = duo(), s: Partial<GostopSettings> = {}) => {
  const t = new Table(seats, s, 3); const P = t.st.participants; const rest = Object.fromEntries(P.map((x) => [x, c('5-3 6-3 7-3 8-3')]));
  return t.set({ turn: 'A', hands: { ...rest, A: c(hand) }, floor: c(floor), deck: c(deck), got: Object.fromEntries(P.map((x) => [x, []])), ppuk: {}, ...more });
};
const play = (t: Table, card: string, more: Any = {}) => t.act('A', { type: 'play', card: c(card)[0], ...more } as GostopAction);

describe('화투와 점수', () => {
  it('마흔여덟 장: 광 다섯 · 열끗 아홉 · 띠 열 · 피 스물넷. 이름과 그림', () => {
    const n = (k: string) => GO_DECK.filter((x) => kindOf(x) === k).length; expect([n('gwang'), n('yeol'), n('tti'), n('pi')]).toEqual([5, 9, 10, 24]); expect(GO_DECK.reduce((s, x) => s + piOf(x), 0)).toBe(26);
    for (let m = 1; m <= 12; m++) expect(GO_DECK.filter((x) => monthOf(x) === m)).toHaveLength(4);
    expect(new Set(GO_DECK.map((x) => goFace(x))).size).toBeGreaterThanOrEqual(47); expect(GODORI.map(hwaLabel)).toEqual(['2월 열끗 고도리', '4월 열끗 고도리', '8월 열끗 고도리']); expect(hwaLabel(44)).toBe('12월 비광'); expect(hwaLabel(47)).toBe('12월 쌍피');
  });
  it.each([
    ['1-1 3-1 8-1', 3], ['1-1 3-1 12-1', 2], ['1-1 3-1 8-1 12-1', 4], ['1-1 3-1 8-1 11-1 12-1', 15], ['1-1 3-1', 0],
    ['2-1 4-1 8-2', 5], ['1-2 2-2 3-2', 3], ['6-2 9-2 10-2', 3], ['4-2 5-2 7-2', 3], ['4-2 5-2 12-3', 0],
    ['2-1 5-1 6-1 7-1 10-1', 1], ['1-2 4-2 6-2 7-2 12-3', 1], ['1-2 2-2 3-2 4-2 12-3', 4],
  ])('%s → %i점', (cards, n) => { expect(scoreOf(c(cards)).sum).toBe(n); });
  it('피는 열 장부터, 쌍피는 두 장', () => { const nine = c('1-3 1-4 2-3 2-4 3-3 3-4 4-3 4-4 5-3'); expect(scoreOf(nine).sum).toBe(0); expect(scoreOf([...nine, ...c('5-4')]).sum).toBe(1); expect(scoreOf([...nine, ...c('11-2')]).sum).toBe(2); });
  it('국진은 점수가 높은 쪽으로', () => {
    const pi = c('1-3 1-4 2-3 2-4 3-3 3-4 4-3 4-4 5-3 5-4'); expect(scoreOf([...pi, GUKJIN])).toMatchObject({ sum: 3, pi: 12, yeol: 0 }); expect(scoreOf([...c('2-1 5-1 6-1 7-1 10-1'), GUKJIN])).toMatchObject({ sum: 2, yeol: 6, pi: 0 }); expect(piCount([GUKJIN])).toBe(2);
  });
  it('피 내주기: 보통 피부터, 피가 없으면 못 준다. 국진은 안 뺏긴다', () => { expect(givePi(c('11-2 1-3 1-1'), 1)).toEqual({ left: c('11-2 1-1'), gave: c('1-3') }); expect(givePi(c('11-2 1-1'), 2)).toEqual({ left: c('1-1'), gave: c('11-2') }); expect(givePi([GUKJIN, 0], 1).gave).toEqual([]); });
  it('둘 다 보통 피면 고를 것이 없다', () => { expect(alike(...(c('1-3 1-4') as [number, number]))).toBe(true); expect(alike(...(c('11-2 11-3') as [number, number]))).toBe(false); });
});

describe('패 돌리기', () => {
  it('셋이면 일곱 장 · 바닥 여섯, 둘이면 열 장 · 바닥 여덟. 마흔여덟 장이 그대로', () => {
    for (let seed = 1; seed < 60; seed++) for (const n of [2, 3]) {
      const st = new Table(n === 2 ? duo() : three(), {}, seed).st; if (st.phase !== 'play') continue; expect(st.floor).toHaveLength(n === 2 ? 8 : 6); expect(st.deck).toHaveLength(n === 2 ? 20 : 21); for (const x of st.participants) expect(st.hands[x]).toHaveLength(n === 2 ? 10 : 7);
      expect(new Set([...st.deck, ...st.floor, ...Object.values(st.hands).flat()]).size).toBe(48); for (let m = 1; m <= 12; m++) expect(st.floor.filter((x) => monthOf(x) === m).length).toBeLessThan(4);
    }
  });
  it('총통: 같은 달 넉 장을 받으면 바로 이긴다', () => {
    let seen = 0; for (let seed = 1; seed < 900 && seen < 2; seed++) { const st = new Table(duo(), {}, seed).st; if (st.phase !== 'result') continue; seen++; expect(st.why).toBe('chong'); expect(st.win!.points).toBe(7); expect(st.payout[st.winners[0]]).toBe(70); expect(st.hands[st.winners[0]].filter((x) => monthOf(x) === st.win!.month)).toHaveLength(4); } expect(seen).toBe(2);
  });
  it('넷 이상이면 셋씩 돌아가며 친다. 모두 비슷하게 쉰다', () => {
    for (const n of [4, 5, 8]) { const t = new Table(Array.from({ length: n }, (_, i) => npc(`S${i}`)), { rounds: 10 }, n); let g = 0; while (t.st.phase !== 'final' && g++ < 4000) { t.run(1_000); expect(t.st.participants).toHaveLength(3); if ((t.st.phase as string) !== 'final') expect(t.st.rest).toHaveLength(n - 3); } expect(t.st.phase).toBe('final'); const p = Object.values(t.st.plays); expect(p.reduce((a, b) => a + b, 0)).toBe(30); expect(Math.max(...p) - Math.min(...p)).toBeLessThanOrEqual(2); }
    const t = new Table([...three(), human('D')], { seats: 2 }); expect(t.st.participants).toHaveLength(2); expect(t.act(t.st.rest[0], { type: 'play', card: 0 })).toBe('이번 판은 쉬는 차례예요');
  });
});

describe('한 차례', () => {
  it('짝이 있으면 둘 다 가져오고, 뒤집은 것은 바닥에', () => { const t = scene('1-1 5-1', '1-3 2-3', '9-3 10-3'); expect(play(t, '1-1')).toBeNull(); expect(t.st.got.A).toEqual(c('1-1 1-3')); expect(t.st.floor).toEqual(c('2-3 9-3')); expect(t.st.last).toMatchObject({ played: c('1-1'), flip: c('9-3')[0], took: c('1-1 1-3'), words: [] }); expect(t.st.turn).toBe('B'); });
  it('짝이 둘이면 골라야 한다. 똑같은 피면 안 골라도 된다', () => {
    const t = scene('1-3 5-1', '1-1 1-2 2-3', '9-3 10-3'); expect(play(t, '1-3')).toBe('바닥에서 가져올 것을 골라요'); expect(play(t, '1-3', { pick: c('2-3')[0] })).toBe('바닥에서 가져올 것을 골라요'); expect(play(t, '1-3', { pick: c('1-1')[0] })).toBeNull(); expect(t.st.got.A).toEqual(c('1-3 1-1')); expect(t.st.floor).toContain(c('1-2')[0]);
    const u = scene('1-1 5-1', '1-3 1-4 2-3', '9-3 10-3'); expect(play(u, '1-1')).toBeNull(); expect(u.st.got.A).toHaveLength(2);
  });
  it('쪽: 놓은 것을 뒤집은 장으로 먹고 피를 한 장씩 받는다', () => { const t = scene('1-1 5-1', '2-3 3-3', '1-3 10-3', { got: { A: [], B: c('6-4'), C: c('7-4 8-4') } }, three()); play(t, '1-1'); expect(t.st.last!.words).toEqual(['쪽']); expect(t.st.last!.stole).toEqual(c('6-4 7-4')); expect(t.st.got.A).toEqual(c('1-1 1-3 6-4 7-4')); expect(t.st.got.B).toEqual([]); expect(t.st.got.C).toEqual(c('8-4')); });
  it('뻑: 석 장이 남고, 남이 먹으면 피 한 장, 제가 먹으면 두 장', () => {
    const t = scene('1-1 5-1', '1-3 2-3', '1-4 10-3 10-4 4-3', { hands: { A: c('1-1 5-1'), B: c('1-2 7-3') }, got: { A: c('6-3 6-4'), B: [] } }); play(t, '1-1'); expect(t.st.last!.words).toEqual(['뻑']); expect(t.st.got.A).toHaveLength(2); expect(t.st.floor.filter((x) => monthOf(x) === 1)).toHaveLength(3); expect(t.st.ppuk).toEqual({ 1: 'A' });
    expect(t.act('B', { type: 'play', card: c('1-2')[0] })).toBeNull(); expect(t.st.last!.words).toEqual(['뻑 먹기']); expect(t.st.got.B).toHaveLength(5); expect(t.st.ppuk).toEqual({});
    const u = scene('1-2 5-1', '1-1 1-3 1-4 2-3', '9-3 10-3', { ppuk: { 1: 'A' }, got: { A: [], B: c('6-3 6-4 7-4') } }); play(u, '1-2'); expect(u.st.last!.words).toEqual(['자뻑']); expect(u.st.last!.stole).toHaveLength(2);
    const v = scene('9-1 5-1', '1-1 1-3 1-4 2-3', '1-2 10-3', { ppuk: { 1: 'B' }, got: { A: [], B: c('6-3 6-4') } }); play(v, '9-1'); expect(v.st.last!.words).toEqual(['뻑 먹기']); expect(v.st.got.A).toHaveLength(5);
  });
  it('세 번 싸면 바로 이긴다', () => { const t = scene('1-1 5-1', '1-3 2-3', '1-4 10-3', { ppukN: { A: 2 } }); play(t, '1-1'); expect(t.st.phase).toBe('result'); expect(t.st.why).toBe('ppuk3'); expect(t.st.payout).toEqual({ A: 70, B: -70 }); });
  it('따닥: 넉 장을 모두. 싹쓸이는 바닥이 비면', () => {
    const t = scene('1-1 5-1', '1-2 1-3 2-3', '1-4 10-3', { got: { A: [], B: c('6-3 6-4') } }); expect(play(t, '1-1', { pick: c('1-2')[0] })).toBeNull(); expect(t.st.last!.words).toEqual(['따닥']); expect(t.st.got.A).toHaveLength(5);
    const u = scene('1-1 5-1', '1-3 9-4', '9-3 10-3', { got: { A: [], B: c('6-3 6-4') } }); play(u, '1-1'); expect(u.st.last!.words).toEqual(['싹쓸이']); expect(u.st.floor).toEqual([]); expect(u.st.got.A).toHaveLength(5);
    const w = scene('1-1', '1-3 9-4', '9-3 10-3', { got: { A: [], B: c('6-3 6-4') } }); play(w, '1-1'); expect(w.st.last!.words).toEqual([]); expect(w.st.got.B).toHaveLength(2); // 마지막 장은 안 준다
  });
  it('뒤집은 장의 짝이 둘이면 고른다. 뺏을 피는 고른 다음에', () => {
    const t = scene('1-2 5-1', '1-1 1-3 1-4 9-1 9-2', '9-3 10-3', { ppuk: { 1: 'B' }, got: { A: [], B: c('6-3 6-4') } }); play(t, '1-2'); expect(t.st.phase).toBe('pick'); expect(t.st.choice).toEqual(c('9-1 9-2')); expect(t.st.got.B).toHaveLength(2); expect(t.act('A', { type: 'stop' })).toBe('둘 가운데 하나를 골라요'); expect(t.act('A', { type: 'take', card: c('1-1')[0] })).toBe('둘 가운데 하나를 골라요');
    expect(t.act('A', { type: 'take', card: c('9-1')[0] })).toBeNull(); expect(t.st.got.A).toHaveLength(7); expect(t.st.got.B).toHaveLength(1); expect(t.st.floor).toEqual(c('9-2')); expect(t.st.last!.took).toHaveLength(6);
  });
  it('폭탄: 석 장을 던져 넉 장을 먹고, 두 번은 뒤집기만', () => {
    const t = scene('1-1 1-2 1-3 5-1', '1-4 2-3', '9-3 10-3 4-3 3-3', { hands: { A: c('1-1 1-2 1-3 5-1'), B: c('12-1 12-2 12-3') }, got: { A: [], B: c('6-3 6-4') } }); expect(play(t, '5-1', { bomb: true })).toMatch('폭탄은'); expect(play(t, '1-1', { bomb: true })).toBeNull();
    expect(t.st.hands.A).toEqual(c('5-1')); expect(t.st.got.A).toHaveLength(5); expect(t.st.free.A).toBe(2); expect(t.st.shakes.A).toBe(1); t.act('B', { type: 'play', card: c('12-1')[0] }); expect(t.act('A', { type: 'flip' })).toBeNull(); expect(t.st.last!.played).toEqual([]); expect(t.st.free.A).toBe(1); expect(t.st.hands.A).toEqual(c('5-1'));
    expect(scene('1-1', '2-3', '9-3').act('A', { type: 'flip' })).toBe('손패를 먼저 내요');
  });
  it('흔들기: 석 장을 보이고 두 배', () => { const t = scene('1-1 1-2 1-3 5-1', '2-3', '9-3 10-3'); expect(play(t, '5-1', { shake: true })).toMatch('흔들기는'); expect(play(t, '1-3', { shake: true })).toBeNull(); expect(t.st.shook).toEqual({ A: [1] }); expect(t.st.shakes.A).toBe(1); });
  it('남의 차례 · 없는 카드는 안 된다', () => { const t = scene('1-1 5-1', '2-3', '9-3 10-3'); expect(t.act('B', { type: 'play', card: 0 })).toBe('내 차례가 아니에요'); expect(play(t, '11-1')).toBe('손에 없는 화투예요'); });
});

const SEVEN = '1-1 3-1 8-1 2-1 4-1'; // 삼광 3 + 곧 8-2 로 고도리 5
describe('고 · 스톱 · 박', () => {
  const ready = (more: Partial<GostopState> = {}, seats = duo(), s: Partial<GostopSettings> = {}) => scene('8-3 5-1 6-1', '8-2 7-4', '9-3 10-3 11-3', { got: { ...Object.fromEntries(seats.map((x) => [x.id, c('1-3 2-3 3-3 1-2 2-2 11-1')])), A: c(SEVEN) }, ...more }, seats, s);
  it('맞고는 7점부터 묻고, 스톱하면 이긴다', () => { const t = ready(); play(t, '8-3'); expect(t.st.phase).toBe('go'); expect(play(t, '5-1')).toBe('고나 스톱을 골라요'); expect(t.act('A', { type: 'stop' })).toBeNull(); expect(t.st.win).toMatchObject({ points: 8, go: 0, parts: [{ name: '삼광', n: 3 }, { name: '고도리', n: 5 }] }); expect(t.st.payout).toEqual({ A: 80, B: -80 }); expect(t.st.bank.A.n).toBe(1080); });
  it('셋이면 3점부터', () => { expect([needOf(2), needOf(3)]).toEqual([7, 3]); const t = scene('8-1 5-1', '8-3 7-4', '9-3 10-3', { got: { A: c('1-1 3-1'), B: c('11-1'), C: c('12-1') } }, three()); play(t, '8-1'); expect(t.st.phase).toBe('go'); });
  it('고를 하면 점수가 더 나야 다시 묻는다. 고마다 1점, 3고부터 두 배', () => {
    const t = ready(); play(t, '8-3'); t.act('A', { type: 'go' }); expect(t.st.go.A).toBe(1); expect(t.st.turn).toBe('B'); expect(t.st.base.A).toBe(8); t.set({ turn: 'A', floor: c('7-4 5-4'), deck: c('12-3 12-4') }); play(t, '5-1'); expect(t.st.phase).toBe('play');
    for (const [go, points] of [[1, 9], [2, 10], [3, 22], [4, 48]]) { const u = ready({ go: { A: go } }); play(u, '8-3'); u.act('A', { type: 'stop' }); expect(u.st.win!.points).toBe(points); }
  });
  it('흔들기 · 나가리는 두 배씩 곱한다', () => { const t = ready({ shakes: { A: 1 }, carried: 1 }, duo(), { cap: 0 }); play(t, '8-3'); t.act('A', { type: 'stop' }); expect(t.st.win!.points).toBe(32); expect(t.st.payout.A).toBe(320); expect(t.st.carried).toBe(0); });
  it('광박 · 피박 · 멍따', () => {
    const t = ready({ got: { A: c(SEVEN), B: c('1-3') } }); play(t, '8-3'); t.act('A', { type: 'stop' }); expect(t.st.win!.tags.B).toEqual(['광박']); expect(t.st.payout.A).toBe(160);
    const pi = '1-3 1-4 2-3 2-4 3-3 3-4 4-3 4-4 5-3 5-4 6-3 6-4 7-3 10-4 11-2'; const u = scene('9-4 5-1', '9-3 7-4', '12-3 10-3', { got: { A: c(pi), B: c('11-3 11-4') } }); play(u, '9-4'); u.act('A', { type: 'stop' }); expect(u.st.win!.tags.B).toEqual(['피박']);
    const none = scene('9-4 5-1', '9-3 7-4', '12-3 10-3', { got: { A: c(pi), B: c('1-1') } }); play(none, '9-4'); none.act('A', { type: 'stop' }); expect(none.st.win!.tags.B).toEqual([]); // 피가 한 장도 없으면 봐준다
    const off = ready({ got: { A: c(SEVEN), B: c('1-3') } }, duo(), { bak: 'off' }); play(off, '8-3'); off.act('A', { type: 'stop' }); expect(off.st.payout.A).toBe(80);
    const m = scene('9-1 5-1', '9-3 7-4', '12-3 10-3', { got: { A: c('2-1 4-1 5-1 6-1 7-1 10-1'), B: c('1-1'), C: c('3-1') } }, three()); play(m, '9-1'); m.act('A', { type: 'stop' }); expect(m.st.win!.mults).toEqual([{ name: '멍따', x: 2 }]);
  });
  it('고박: 둘이면 두 배, 셋이면 남의 몫까지', () => {
    const t = ready({ go: { B: 1 }, lastGo: 'B' }); play(t, '8-3'); t.act('A', { type: 'stop' }); expect(t.st.win!.tags.B).toEqual(['고박']); expect(t.st.payout.A).toBe(160);
    const u = ready({ go: { C: 1 }, lastGo: 'C' }, three()); play(u, '8-3'); u.act('A', { type: 'stop' }); expect(u.st.win!.tags.C).toEqual(['고박']); expect(u.st.payout).toEqual({ A: 160, B: 0, C: -160 });
  });
  it('상한과 가족 대출', () => { const t = ready({ go: { A: 5 }, bank: { A: { n: 1000, debt: 0 }, B: { n: 100, debt: 0 } } }, duo(), { cap: 300 }); play(t, '8-3'); t.act('A', { type: 'stop' }); expect(t.st.payout).toEqual({ A: 300, B: -300 }); expect(t.st.bank.B).toEqual({ n: 300, debt: 500 }); });
  it('마지막 장에서 나면 묻지 않고 이긴다. 아무도 못 내면 나가리이고 같은 사람끼리 두 배', () => {
    const t = ready(); t.set({ hands: { A: c('8-3'), B: [] } }); play(t, '8-3'); expect(t.st.phase).toBe('result'); expect(t.st.winners).toEqual(['A']);
    const n = scene('5-1', '2-3', '9-3', { hands: { A: c('5-1'), B: [], C: [] } }, [...three(), human('D')]); const P = n.st.participants; n.set({ turn: P[0], hands: { [P[0]]: c('5-1') } }); n.act(P[0], { type: 'play', card: c('5-1')[0] }); expect(n.st.why).toBe('none'); expect(n.st.carried).toBe(1); n.run(RESULT_MS + 500); expect(n.st.round).toBe(2); expect(n.st.participants).toEqual(P);
    const o = scene('5-1', '2-3', '9-3', { hands: { A: c('5-1'), B: [] } }, duo(), { carry: 'off' }); play(o, '5-1'); expect(o.st.carried).toBe(0);
  });
  it('시간이 넘으면 대신 내고, 고 · 스톱은 스톱', () => { const t = ready(); t.run(23_000); expect(t.st.last).not.toBeNull(); const u = ready(); play(u, '8-3'); u.run(25_000); expect(u.st.phase).toBe('result'); expect(u.st.winners).toEqual(['A']); });
});

describe('숨은 정보 · 폰 하나 · NPC', () => {
  it('공개 화면에는 손패와 더미가 없다. 결과에서만 손패를 펼친다', () => {
    const t = new Table(three(), {}, 8); const v = gostop.publicView(t.st) as Any; expect(v.hands).toBeUndefined(); expect(v.deck).toBeUndefined(); expect(v.rng).toBeUndefined(); expect(v.deckLeft).toBe(21); expect(v.counts).toEqual({ A: 7, B: 7, C: 7 }); expect((gostop.privateView(t.st, 'B') as Any).hand).toEqual(t.st.hands.B);
    const swap = { ...t.st, hands: { ...t.st.hands, B: t.st.hands.C, C: t.st.hands.B }, deck: [...t.st.deck].reverse() }; expect(gostop.publicView(swap)).toEqual(gostop.publicView(t.st));
    const r = scene('8-3 5-1', '8-2 7-4', '9-3 10-3', { got: { A: c(SEVEN), B: [] } }); play(r, '8-3'); r.act('A', { type: 'stop' }); expect((gostop.publicView(r.st) as Any).hands.B).toHaveLength(4);
  });
  it('폰 하나: 차례마다 그 사람을 기다리고 끝까지 간다', () => {
    const p = (id: string, isNpc = false): LocalSeat => ({ id, name: id, face: '🐻', bg: '', color: '', isNpc }); let s = startLocal('gostop', [p('L0'), p('L1'), p('L2', true)], { rounds: 3 }, 4); let waits = 0;
    for (let i = 0; i < 6000 && (s.full as Any).phase !== 'final'; i++) {
      const [x] = pendingHumans(s); if (!x) { s = advance(s, 500); continue; } waits++; const st = s.full as unknown as GostopState; const v = viewOf(s, x); expect((v.priv as Any).hand).toEqual(st.hands[x].length ? st.hands[x] : undefined); expect((v.state as Any).deck).toEqual([]); expect((v.state as Any).hands).toEqual({});
      const h = st.hands[x]; const m = h.length ? st.floor.filter((f) => monthOf(f) === monthOf(h[0])) : []; const a = st.phase === 'go' ? { type: 'stop' } : st.phase === 'pick' ? { type: 'take', card: st.choice[0] } : h.length ? { type: 'play', card: h[0], ...(m.length === 2 ? { pick: m[0] } : {}) } : { type: 'flip' }; const r = act(s, x, a); if ('error' in r) throw new Error(r.error); s = r;
    }
    expect((s.full as Any).phase).toBe('final'); expect(waits).toBeGreaterThan(10);
  });
  it('NPC 자동 대전: 카드가 안 새고 배틀칩 합이 그대로, 쉬움 < 보통 < 어려움', () => {
    const duel = (a: NpcLevel, b: NpcLevel, G: number) => { let net = 0; for (let g = 0; g < G; g++) { const seats = g % 2 ? [npc('a', a), npc('b', b)] : [npc('b', b), npc('a', a)]; const t = new Table(seats, {}, g * 7 + 3); while (t.st.phase !== 'final') { t.now += 3_000; const n = gostop.tick(t.st, t.ctx()); if (n) t.st = n; const x = t.st; if (g < 6 && x.phase !== 'wait') { const all = [...x.deck, ...x.floor, ...Object.values(x.hands).flat(), ...Object.values(x.got).flat(), ...(x.phase === 'pick' ? [x.last!.flip] : [])]; expect(all).toHaveLength(48); expect(new Set(all).size).toBe(48); } } const v = (id: string) => t.st.bank[id].n - t.st.bank[id].debt - 1000; expect(v('a') + v('b')).toBe(0); net += v('b'); } return net; };
    expect(duel('easy', 'normal', 60)).toBeGreaterThan(3_000); expect(duel('normal', 'hard', 240)).toBeGreaterThan(3_000);
  }, 20_000);
  it('방장이 바꾼 값과 Firebase 가 돌려준 모양을 바로잡는다', () => { const n = gostop.normalize({ s: { rounds: 99, seats: '2', per: '20', cap: 0 }, ppuk: [null, 'A', null, 'B'], participants: ['A'] }); expect(n.s).toMatchObject({ rounds: 5, seats: 2, per: 20, cap: 0 }); expect(n.ppuk).toEqual({ 1: 'A', 3: 'B' }); expect(n.got).toEqual({ A: [] }); });
});

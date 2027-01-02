import { describe, expect, it } from 'vitest';
import {
  RULE_CARDS, NPC_PICK_MS, applyCard, cardFits, cardsFor, emojiOnly, pickLast, pickedCard, standings, withRuleCards,
} from '../../src/engine/ruleCards';
import { GAMES, GAME_LIST } from '../../src/engine/registry';
import { onecard } from '../../src/engine/onecard';
import { blackjack } from '../../src/engine/blackjack';
import { chuiniu } from '../../src/engine/chuiniu';
import { dice } from '../../src/engine/dice';
import { minigames } from '../../src/engine/minigames';
import { isError, type BaseState, type Ctx, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[]): Ctx => ({ now, seats });
const humans = [seat('a'), seat('b'), seat('c')];

/** NPC 끼리 끝까지 돌린다 */
function playOut<S extends BaseState>(rules: { tick: (s: S, c: Ctx) => S | null }, st0: S, seats: SeatInfo[], step = 1000): { st: S; now: number } {
  let st = st0;
  let now = 0;
  for (let i = 0; i < 20_000 && (st as unknown as { phase: string }).phase !== 'final'; i++) {
    now += step;
    st = rules.tick(st, ctx(now, seats)) ?? st;
  }
  return { st, now };
}

describe('룰 카드 · 카드 목록', () => {
  it('게임마다 3장 이상 나올 수 있고, 스위치는 실제 있는 스위치만 바꾼다', () => {
    const all = { dice, chuiniu, blackjack, onecard, minigames };
    for (const [game, rules] of Object.entries(all)) {
      const defaults = rules.defaultSettings as Record<string, unknown>;
      const pool = cardsFor(game, defaults);
      expect(pool.length).toBeGreaterThanOrEqual(3);
      for (const c of pool) {
        const s = applyCard(c.id, game, defaults);
        for (const k of Object.keys(s)) expect(Object.keys(defaults)).toContain(k);
      }
    }
    expect(new Set(RULE_CARDS.map((c) => c.id)).size).toBe(RULE_CARDS.length);
  });
  it('제한시간 절반은 제한시간이 있는 게임에만, 게임을 바꾸면 공통 카드만 이어진다', () => {
    expect(applyCard('halftime', 'onecard', { time: 20 })).toEqual({ time: 10 });
    expect(applyCard('halftime', 'chuiniu', { time: 25 })).toEqual({ time: 13 });
    expect(cardsFor('blackjack', blackjack.defaultSettings as Record<string, unknown>).map((c) => c.id)).not.toContain('halftime');
    expect(cardFits('emoji', 'dice')).toBe(true);
    expect(cardFits('oc-double', 'dice')).toBe(false);
    expect(applyCard('oc-double', 'dice', { ops: 'all' })).toEqual({ ops: 'all' });
  });
  it('이모지로만 말하기: 글자 · 숫자가 섞이면 안 된다', () => {
    expect(emojiOnly('😂👏')).toBe(true);
    expect(emojiOnly('🍅 🍅')).toBe(true);
    expect(emojiOnly('ㅋㅋ')).toBe(false);
    expect(emojiOnly('잘했어 👍')).toBe(false);
    expect(emojiOnly('ok')).toBe(false);
    expect(emojiOnly('')).toBe(false);
  });
});

describe('룰 카드 · 꼴찌 찾기', () => {
  it('배틀칩 게임은 이번에 잃은 만큼, 미니게임은 총점, 같으면 룰렛', () => {
    const chips = { game: 'onecard', bank: { a: { n: 900, debt: 0 }, b: { n: 1200, debt: 0 }, c: { n: 400, debt: 500 } }, startNet: { a: 1000, b: 1000, c: 1000 }, log: [] };
    expect(standings(chips)).toEqual({ a: -100, b: 200, c: -1100 });
    expect(pickLast(chips, ['a', 'b', 'c'], 1)?.seat).toBe('c');
    const mini = { game: 'minigames', total: { a: 3, b: 3, c: 7 }, log: [] };
    const seen = new Set<string>();
    for (let r = 0; r < 50; r++) {
      const p = pickLast(mini, ['a', 'b', 'c'], r)!;
      expect(p.roulette).toBe(true);
      seen.add(p.seat);
    }
    expect([...seen].sort()).toEqual(['a', 'b']);
    const dicey = { game: 'chuiniu', s: { lose: 'dice' }, alive: { a: 0, b: 2, c: 0 }, out: ['c', 'a'], log: [] };
    expect(pickLast(dicey, ['a', 'b', 'c'], 1)?.seat).toBe('c'); // 먼저 탈락한 사람
  });
});

describe('룰 카드 · 게임 흐름 (설계안 7-2)', () => {
  const OC = withRuleCards(onecard);
  it('끝나면 꼴찌에게 3장이 나오고, 꼴찌만 고를 수 있고, 고른 카드는 다음 판 스위치가 된다', () => {
    // 사람 셋이 아무것도 안 하면 시간이 지날 때마다 먹다가 파산해서 끝난다 (15장)
    let { st, now } = playOut(OC, OC.init({ bust: 15 }, ctx(0, humans), 5), humans);
    expect(st.phase).toBe('final');
    st = OC.tick(st, ctx(now + 1, humans)) ?? st;
    const o = st.cardOffer!;
    expect(o.offers).toHaveLength(3);
    expect(new Set(o.offers).size).toBe(3);
    expect(o.pick).toBe('');
    // 둘이 파산해서 똑같이 100 을 잃었다 → 룰렛으로 그중 하나
    expect(st.out).toContain(o.picker);
    expect(o.roulette).toBe(st.out.length > 1);
    expect((OC.publicView(st) as { cardOffer: unknown }).cardOffer).toEqual(o);
    expect(OC.tick(st, ctx(now + 60_000, humans))).toBeNull(); // 사람은 기다린다
    const other = humans.map((x) => x.id).find((x) => x !== o.picker)!;
    expect(OC.apply(st, other, { type: 'card', id: o.offers[0] }, ctx(now + 2, humans))).toEqual({ error: '꼴찌만 룰 카드를 골라요' });
    expect(OC.apply(st, o.picker, { type: 'card', id: 'nope' }, ctx(now + 2, humans))).toEqual({ error: '없는 카드예요' });
    const picked = OC.apply(st, o.picker, { type: 'card', id: o.offers[1] }, ctx(now + 2, humans));
    if (isError(picked)) throw new Error(picked.error);
    expect(pickedCard(picked)).toBe(o.offers[1]);
    expect(picked.log.some((e) => e.kind === 'card')).toBe(true);
    // 다음 판 전에는 몇 번이든 바꿔 고른다 (0.90.0). 적힌 줄은 마지막 것 하나만
    const again = OC.apply(picked, o.picker, { type: 'card', id: o.offers[0] }, ctx(now + 3, humans));
    if (isError(again)) throw new Error(again.error);
    expect(pickedCard(again)).toBe(o.offers[0]);
    expect(again.log.filter((e) => e.kind === 'card')).toHaveLength(1);
    expect(OC.apply(again, o.picker, { type: 'card', id: o.offers[0] }, ctx(now + 4, humans))).toBe(again);
    expect(OC.apply(again, other, { type: 'card', id: o.offers[1] }, ctx(now + 4, humans))).toEqual({ error: '꼴찌만 룰 카드를 골라요' });
    expect(OC.tick(again, ctx(now + 60_000, humans))).toBeNull(); // 저절로 다시 고르지 않는다
    // 다음 판: 심판이 고른 카드를 settings._card 로 넘긴다
    const next = OC.init({ ...onecard.defaultSettings, _card: pickedCard(picked) }, ctx(now + 10, humans), 6);
    expect(next.ruleCard).toBe(o.offers[1]);
  });
  it('NPC 가 꼴찌면 2.5초 뒤 스스로 고른다', () => {
    const seats = [seat('n', { isNpc: true, npcLevel: 'easy' }), seat('m', { isNpc: true, npcLevel: 'hard' })];
    const MG = withRuleCards(minigames);
    let { st, now } = playOut(MG, MG.init({}, ctx(0, seats), 3), seats, 500);
    st = MG.tick(st, ctx(now + 1, seats)) ?? st;
    expect(st.cardOffer?.pick).toBe('');
    st = MG.tick(st, ctx(now + 1 + NPC_PICK_MS, seats)) ?? st;
    expect(st.cardOffer!.offers).toContain(st.cardOffer!.pick);
  });
  it('다음 판에 카드를 붙이면 스위치가 바뀌고, 화면에 띠로 보인다. 맞지 않는 카드는 안 붙는다', () => {
    const OCw = withRuleCards(onecard);
    const st = OCw.init({ _card: 'oc-double' }, ctx(0, humans), 1);
    expect(st.s.atk).toBe('double');
    expect(st.ruleCard).toBe('oc-double');
    expect((OCw.publicView(st) as { ruleCard: string }).ruleCard).toBe('oc-double');
    const half = OCw.init({ ...onecard.defaultSettings, _card: 'halftime' }, ctx(0, humans), 1);
    expect(half.s.time).toBe(10);
    const wrong = OCw.init({ _card: 'bj-soft17' }, ctx(0, humans), 1);
    expect(wrong.ruleCard).toBe('');
    expect((wrong.s as unknown as Record<string, unknown>).soft17).toBeUndefined();
    expect((wrong.s as unknown as Record<string, unknown>)._card).toBeUndefined();
  });
  it('감싸도 게임은 그대로 돈다: 행동 · 숨은 정보 · 배틀칩 · Firebase 왕복', () => {
    const BJ = GAMES.blackjack;
    let st = BJ.init({ ...BJ.defaultSettings, _card: 'bj-surrender' }, ctx(0, humans), 9);
    expect((st as unknown as { s: { surrender: string } }).s.surrender).toBe('on');
    const r = BJ.apply(st, 'a', { type: 'bet', amount: 50 }, ctx(100, humans));
    expect(isError(r)).toBe(false);
    st = r as typeof st;
    expect((st as unknown as { ruleCard: string }).ruleCard).toBe('bj-surrender');
    const pub = BJ.publicView(st) as Record<string, unknown>;
    expect(pub.shoe).toBeUndefined();
    expect(BJ.chips!(st)).toBeTruthy();
    const back = BJ.normalize(JSON.parse(JSON.stringify(st)));
    expect(back).toEqual(BJ.normalize(st));
    expect((back as unknown as { cardOffer: unknown }).cardOffer).toBeNull();
  });
  it('대기실의 진짜 게임은 모두 룰 카드로 감쌌다 (연습 주사위와 말판 여행만 빼고)', () => {
    for (const g of GAME_LIST) {
      const st = GAMES[g.id].init({ ...GAMES[g.id].defaultSettings }, ctx(0, humans), 1) as unknown as Record<string, unknown>;
      if (g.id === 'practice' || g.id === 'trip') expect(st.ruleCard).toBeUndefined();
      else expect(st.ruleCard).toBe('');
    }
  });
});

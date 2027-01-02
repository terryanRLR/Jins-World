// 상대 방해 스위치 (가족 피드백 2026-12-25): 어디에 있나, 기본은 켬, 끄면 남을 괴롭힐 길이 없나, NPC 끼리도 끝까지 되나.
import { describe, expect, it } from 'vitest';
import { HINDER_KINDS, INTRO_MS, MINI_DEFAULTS, minigames, type MiniAction, type MiniState } from '../../src/engine/minigames';
import { MINI_LEVELS, howOf, type MiniKind } from '../../src/engine/miniMath';
import { GAMES } from '../../src/engine/registry';
import { applyCard, cardsFor } from '../../src/engine/ruleCards';
import { ONECARD_DEFAULTS, npcView, ocRules, onecard, type OnecardState } from '../../src/engine/onecard';
import { COLOR_JOKER, npcDecide } from '../../src/engine/onecardMath';
import { doMove, movesOf, newMan, npcMove, walk, type Cast, type Man, type Men } from '../../src/engine/yutMath';
import { yut } from '../../src/engine/yut';
import { sevens } from '../../src/engine/sevens';
import { canPlay } from '../../src/engine/sevensMath';
import { gostop, type GostopState } from '../../src/engine/gostop';
import { advance, startLocal } from '../../src/local/session';
import { localRuleRows, ruleRows } from '../../src/ui/lobbyRules';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const npcs = (...l: NpcLevel[]) => l.map((n, i) => seat(`N${i}`, { isNpc: true, npcLevel: n }));
const people = ['a', 'b', 'c'].map((x) => seat(x));
const off = { hinder: 'off' } as const;
const wash = <T,>(g: { normalize(r: unknown): T }, s: unknown): T => g.normalize(JSON.parse(JSON.stringify(s)));
/** NPC 만 앉혀서 끝까지 */
function run(id: string, set: Record<string, unknown>, seats: SeatInfo[], seed: number, look: (st: any, was: any) => void = () => {}) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const g = GAMES[id]; let now = 1_000; let st: any = wash(g, g.init(set, { now, seats }, seed)); let n = 0; // eslint-disable-line @typescript-eslint/no-explicit-any
  for (; st.phase !== 'final' && n < 20_000; n++) { now += 500; const r = g.tick(st, { now, seats }); if (r) { const was = st; st = wash(g, r); look(st, was); } }
  expect(st.phase, `${id} ${seed}`).toBe('final'); return st;
}
const net = (st: any) => Object.values(st.bank as Record<string, { n: number; debt?: number }>).reduce((s, b) => s + b.n - (b.debt ?? 0), 0); // eslint-disable-line @typescript-eslint/no-explicit-any

describe('상대 방해 스위치', () => {
  it('남을 괴롭힐 수 있는 게임에 같은 이름으로 있고, 기본은 켬이다', () => {
    const has = Object.entries(GAMES).filter(([, g]) => g.settingsSchema?.some((d) => d.key === 'hinder')).map(([id]) => id); expect(has.sort()).toEqual(['bloom', 'gostop', 'kart', 'minigames', 'onecard', 'ring', 'sevens', 'trip', 'yut']);
    for (const id of has) { const row = ruleRows(id, id === 'minigames' ? { pick: 'zoo' } : id === 'bloom' ? { mode: 'field' } : {}).find((r) => r.def.key === 'hinder')!; expect(row).toMatchObject({ value: 'on', text: '켬', changed: false }); expect(row.def.label).toBe('상대 방해'); expect(row.def.help).toMatch(/^끄면/); expect((GAMES[id].normalize({ s: { hinder: '?' } }) as unknown as { s: { hinder: string } }).s.hinder).toBe('on'); }
  });
  it('미니게임에서는 뜻이 있는 게임을 골랐을 때만 보이고, 폰 하나 모드에는 없다', () => {
    const sees = (pick: string, key: string) => ruleRows('minigames', { pick }).some((r) => r.def.key === key);
    for (const k of [...HINDER_KINDS, 'series', 'battle']) expect(sees(k, 'hinder'), k).toBe(true); for (const k of ['race', 'golf', 'tangram', 'bell', 'draw', 'bomb']) expect(sees(k, 'hinder'), k).toBe(false);
    for (const k of ['zoo', 'series', 'battle']) expect(sees(k, 'life'), k).toBe(true); expect(sees('duel', 'life')).toBe(false); expect(localRuleRows('minigames', {}).some((r) => ['hinder'].includes(r.def.key))).toBe(false);
  });
  it('하는 법이 스위치를 따라 바뀐다', () => {
    for (const k of HINDER_KINDS) for (const lv of MINI_LEVELS) { const on = howOf(k, lv); const no = howOf(k, lv, off); expect(no).not.toBe(on); expect(no).not.toMatch(/남의 숲|상대 창고|운석이 날아가요|다른 사람 숲/); } expect(howOf('zoo', 'normal', { life: 'life' })).toMatch('하트'); expect(howOf('zoo', 'normal')).toMatch('점수'); expect(howOf('golf', 'easy', off)).toBe(howOf('golf', 'easy'));
expect(MINI_DEFAULTS.hinder).toBe('on');
  });
});

describe('⚔️ 배틀 미니게임', () => {
  const start = (kind: MiniKind, seats: SeatInfo[], seed: number, o: Partial<MiniState['s']> = off) => wash(minigames, minigames.tick(minigames.init({ twist: 'off', pick: kind, rounds: 1, life: 'life', ...o }, { now: 0, seats }, seed), { now: INTRO_MS, seats })!);
  const send = (st: MiniState, who: string, a: MiniAction, now: number) => minigames.apply(st, who, a, { now, seats: people });
  it('밤송이 · 반품 · 운석을 아무도 못 보낸다', () => {
    let st = start('zoo', people, 3); const r = send(st, 'a', { type: 'send', n: 5, load: 2 }, st.goAt + 5_000); expect(isError(r)).toBe(false); expect((r as MiniState).bt.box).toEqual([]); expect((r as MiniState).bt.load.a).toBe(2);
    st = start('duel', people, 3); expect((send(st, 'a', { type: 'send', n: 5, sky: '11111111' }, st.goAt + 5_000) as MiniState).bt).toMatchObject({ box: [], sky: { a: '11111111' } });
    for (const k of ['zoo', 'duel', 'war'] as const) { st = start(k, people, 3); const t = st.goAt + 20_000; expect(send(st, 'a', { type: 'throw', to: 'b' }, t)).toHaveProperty('error'); const out = send(st, 'c', { type: 'out', v: 9_000 }, t) as MiniState; expect(send(out, 'c', { type: 'throw', to: 'b' }, t + 30_000)).toHaveProperty('error'); }
  });
  it('먼저 떨어진 사람은 구경만 한다. 켜 두면 지금처럼 끼어든다', () => {
    for (const [k, v] of [['ice', '3'], ['snow', 'melt:b'], ['siege', ''], ['flick', '']] as const) for (const hinder of ['on', 'off'] as const) {
      const st = start(k, people, 3, { hinder }); const gone = { ...st, bt: { ...st.bt, out: { c: 1 }, hp: { ...st.bt.hp, c: 0 } } }; const r = send(gone, 'c', { type: 'move', v }, st.goAt + 500);
      if (hinder === 'off') expect(r, k).toEqual({ error: '지금은 구경만 해요' }); else if (v) expect(isError(r), k).toBe(false);
    }
  });
  it.each(HINDER_KINDS)('%s: NPC 끼리 끝까지 되고, 떨어진 자리는 아무것도 안 한다', (kind) => {
    for (const n of [2, 4, 7]) for (let s = 1; s <= 3; s++) { const seats = npcs(...Array.from({ length: n }, (_, i) => (['easy', 'normal', 'hard'] as const)[(i + s) % 3])); let st = start(kind, seats, s * 13); let now = st.goAt;
      for (; st.phase === 'go' && now < st.goAt + 400_000;) { now += 500; const r = minigames.tick(st, { now, seats }); if (!r) continue; st = wash(minigames, r); expect(st.bt.box).toEqual([]); expect(st.bt.shots).toEqual([]); if (st.bt.step === 'pick') for (const x of Object.keys(st.bt.out)) expect(st.votes[x]).toBeUndefined(); else if (['snow', 'siege', 'flick'].includes(kind)) for (const [x, t] of Object.entries(st.bt.out)) if (t < st.bt.turn) expect(st.bt.moves[x]).toBeUndefined(); }
      expect(st.phase).toBe('result'); expect(Object.values(st.rank)).toContain(1); }
  }, 60_000);
});

describe('🃏 원카드', () => {
  it('끄면 공격 · 건너뛰기 · 외치기 벌칙이 없다. 다른 규칙은 그대로', () => {
    const st = onecard.init({ ...off, atk: 'double', spadeA: 'on', block3: 'on' }, { now: 0, seats: people }, 7); expect(ocRules(st.s)).toMatchObject({ atk: [0, 0, 0, 0], j: false, spadeA: false, block3: false, q: true, k: true, seven: true }); expect(st.s.call).toBe('off'); expect(ONECARD_DEFAULTS.hinder).toBe('on');
    const t: OnecardState = { ...st, turn: 'a', dir: 1, attack: 0, pile: [8], suit: 0, hands: { a: [COLOR_JOKER, 1, 30], b: [20, 21], c: [22, 23] } }; for (const card of [COLOR_JOKER, 1]) { const r = onecard.apply(t, 'a', { type: 'play', cards: [card] }, { now: 100, seats: people }) as OnecardState; expect(isError(r)).toBe(false); expect(r.attack).toBe(0); expect(r.turn).toBe('b'); }
    const jack = onecard.apply({ ...t, hands: { ...t.hands, a: [10, 30, 31] } }, 'a', { type: 'play', cards: [10] }, { now: 100, seats: people }) as OnecardState; expect(jack.turn).toBe('b');
    for (const lv of ['easy', 'normal', 'hard'] as const) expect(npcDecide(npcView(t, 'a'), lv, 3).choice.type).toBe('play');
  });
  it('끄면 뜻 없는 스위치를 숨기고, 공격 두 배 카드도 안 나온다', () => {
    const keys = ruleRows('onecard', off).map((r) => r.def.key); for (const k of ['atk', 'j', 'call', 'spadeA', 'block3', 'noJokerBlock']) expect(keys).not.toContain(k); for (const k of ['q', 'k', 'seven', 'bust', 'multi']) expect(keys).toContain(k);
    const all = cardsFor('onecard', { ...ONECARD_DEFAULTS }).map((x) => x.id); expect(all).toContain('oc-double'); expect(cardsFor('onecard', { ...ONECARD_DEFAULTS, ...off }).map((x) => x.id)).toEqual(all.filter((x) => x !== 'oc-double')); expect(applyCard('oc-double', 'onecard', { ...off, atk: 'basic' })).toEqual({ ...off, atk: 'basic' });
  });
  it('NPC 끼리 끝까지: 아무도 공격을 안 받고 카드가 그대로다', () => { for (let s = 1; s <= 12; s++) { const st = run('onecard', off, npcs('easy', 'normal', 'hard', 'normal').slice(0, 2 + (s % 3)), s, (x) => { expect(x.attack).toBe(0); expect(x.callSeat).toBe(''); if (x.phase === 'play') expect(Object.values(x.hands as number[][]).flat().length + x.deck.length + x.pile.length).toBe(54); }); expect(net(st)).toBe(1000 * Object.keys(st.bank).length); } });
});

describe('🐴 윷놀이', () => {
  const put = (...v: Cast[]): Man => v.reduce<Man>((m, x) => walk(m, x)!.man, newMan());
  it('끄면 남의 말과 같은 자리에 같이 선다. 켜면 잡는다', () => {
    const men: Men = [[put(2), newMan()], [put(5), newMan()]]; const mv = movesOf(men, 0, [3]).find((m) => m.to === 5)!; expect(doMove(men, 0, mv).caught).toEqual([[1, 0]]); const r = doMove(men, 0, mv, false); expect(r.caught).toEqual([]); expect(r.men[0][0].at).toBe(5); expect(r.men[1][0].at).toBe(5);
    for (const lv of ['easy', 'normal', 'hard'] as const) expect(npcMove(men, 0, [3, 1], lv, true, true, 5, false).move).not.toBeNull();
  });
  it('NPC 끼리 끝까지: 아무 말도 안 잡힌다. 두 편도 된다', () => { let shared = 0; for (let s = 1; s <= 8; s++) { const st = run('yut', { ...off, pieces: 2, mode: s % 2 ? 'solo' : 'team' }, npcs('easy', 'normal', 'hard', 'hard'), s, (x) => { expect(x.moved?.caught ?? []).toEqual([]); const at = (x.men as Man[][]).map((l) => new Set(l.map((m) => m.at).filter((v) => v !== 0 && v !== 99))); if (at.some((a, i) => at.some((b, j) => i < j && [...a].some((v) => b.has(v))))) shared++; }); expect(net(st)).toBe(4000); } expect(shared).toBeGreaterThan(0); expect(yut.defaultSettings.hinder).toBe('on'); });
});

describe('7️⃣ 세븐', () => {
  it('끄면 낼 카드가 있을 때 패스하지 못한다', () => {
    for (const hinder of ['on', 'off'] as const) for (let s = 1; s < 12; s++) { const st = sevens.init({ hinder }, { now: 0, seats: people }, s); const can = st.hands[st.turn].some((c) => canPlay(c, st.board)); expect(isError(sevens.apply(st, st.turn, { type: 'pass' }, { now: 100, seats: people }))).toBe(hinder === 'off' && can); }
  });
  it('NPC 끼리 끝까지: 낼 수 있는데 넘긴 적이 없다', () => { for (let s = 1; s <= 10; s++) { const st = run('sevens', off, npcs('hard', 'hard', 'normal', 'easy'), s, (x, was) => { if (x.last && x.last.card === null && x.last.at !== was.last?.at) expect(was.hands[x.last.seat].some((c: number) => canPlay(c, was.board))).toBe(false); }); expect(net(st)).toBe(4000); } });
});

describe('🎴 고스톱', () => {
  it('끄면 쪽 · 따닥 · 싹쓸이 · 폭탄을 해도 피를 안 뺏는다. NPC 끼리 끝까지', () => {
    let shouts = 0; for (let s = 1; s <= 10; s++) { const st = run('gostop', { ...off, rounds: 3 }, npcs('hard', 'normal', 'easy'), s, (x: GostopState) => { expect(x.last?.stole ?? []).toEqual([]); if (x.last?.words.some((w) => ['쪽', '따닥', '싹쓸이', '폭탄'].includes(w))) shouts++; if (x.phase === 'play') expect([...x.deck, ...x.floor, ...Object.values(x.hands).flat(), ...Object.values(x.got).flat()].length).toBe(48); }); expect(net(st)).toBe(3000); } expect(shouts).toBeGreaterThan(3);
    let stole = 0; for (let s = 1; s <= 4; s++) run('gostop', { rounds: 3 }, npcs('hard', 'normal', 'easy'), s, (x: GostopState) => { stole += x.last?.stole.length ?? 0; }); expect(stole).toBeGreaterThan(0); expect(gostop.defaultSettings.hinder).toBe('on');
  });
});

describe('📱 폰 하나 모드', () => {
  it.each(['onecard', 'yut', 'sevens', 'gostop'])('%s: 방해를 꺼도 시작하고 이어진다', (game) => {
    let S = startLocal(game, [{ id: 'A', name: 'A', isNpc: false }, { id: 'N', name: 'N', isNpc: true, npcLevel: 'normal' }] as never, off, 5); expect((S.full as unknown as { s: { hinder: string } }).s.hinder).toBe('off'); S = advance(S, 5_000); expect(S.full).toBeTruthy();
  });
});

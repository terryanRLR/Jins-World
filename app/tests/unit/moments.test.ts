// 게임 중 연출: NPC 끼리 실제로 돌려 보며 「무슨 일이 있었나」를 제대로 뽑는지, 숨은 정보가 새지 않는지 본다.
import { describe, expect, it } from 'vitest';
import { GAMES } from '../../src/engine/registry';
import { BOUNCES, MOMENT_MAX, ROLL_MS, SHOUT_MS, SHOUT_WORD, START_FRESH_MS, holdMs, momentsOf, type Moment } from '../../src/engine/moments';
import { READ_MS, winShow } from '../../src/engine/winShow';
import { RESULT_MS as DICE_MS } from '../../src/engine/dice';
import type { BaseState, SeatInfo } from '../../src/engine/types';

type Any = Record<string, any>;
const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const seatsOf = (n: number, human = -1): SeatInfo[] => Array.from({ length: n }, (_, i) => ({
  id: `S${i}`, isNpc: i !== human, role: 'player', awayMs: 0, brb: false, ...(i !== human ? { npcLevel: (['hard', 'normal', 'easy'] as const)[i % 3] } : {}),
}));
const view = (game: string, full: BaseState): Any => { const raw = copy(GAMES[game].publicView(full)) as object; return { ...raw, ...(GAMES[game].normalize(raw) as object) }; };

/** 끝까지 돌리며 걸음마다 부른다 */
function run(game: string, set: Any, seed: number, each: (a: Any, b: Any, m: Moment[], fa: Any, fb: Any, na: number, nb: number) => void, o: { n?: number; human?: number; chips?: number } = {}) {
  const R = GAMES[game]; const seats = seatsOf(o.n ?? 5, o.human);
  let chips = Object.fromEntries(seats.map((x) => [x.id, { n: o.chips ?? 1000, debt: 0 }])); let now = 1000;
  const ctx = () => ({ now, seats, chips });
  let full = R.normalize(R.init({ ...(R.defaultSettings as object), ...set }, ctx(), seed)) as Any; let v = view(game, full as BaseState);
  each({}, v, momentsOf(null, v, 0, now), {}, full, 0, now);
  for (let i = 0; i < 4000 && v.phase !== 'final'; i++) {
    const [fa, a, na] = [full, v, now]; now += 500;
    const next = R.tick(full as BaseState, ctx());
    if (next) { full = R.normalize(copy(next)) as Any; v = view(game, full as BaseState); chips = R.chips?.(full as BaseState) ?? chips; }
    if (next || game === 'chuiniu') each(a, v, momentsOf(a, v, na, now), fa, full, na, now);
  }
}
const CASES: [string, Any][] = [
  ['dice', { mode: 'big', dice: 3 }], ['dice', { mode: 'greed' }], ['dice', { mode: 'duel' }], ['dice', { mode: 'guess' }], ['dice', { mode: 'target' }], ['yacht', {}],
  ['chuiniu', { pi: 'on' }], ['chuiniu', { lose: 'dice' }], ['blackjack', { split: 3, surrender: 'on', insurance: 'on' }], ['onecard', { call: 'on' }], ['onecard', { multi: 'on', call: 'off' }],
  ['thief', {}], ['liar', {}], ['hula', { stop: 'on' }], ['sevenpoker', {}], ['holdem', {}], ['indian', {}], ['tycoon', { eight: 'on' }], ['sevens', {}],
  ['yut', {}], ['yut', { mode: 'team', nak: 'on', again: 'off' }], ['jjirit', {}], ['jjirit', { topic: 'face' }], ['chosung', {}], ['chosung', { win: 'first', hint: 'off' }], ['bingo', {}], ['bingo', { size: 3, lines: 2, rounds: 3 }], ['seotda', {}], ['seotda', { deal: 'one' }], ['relay', {}], ['mywords', {}], ['mywords', { who: 'mix', rounds: 1 }], ['mafia', {}], ['mafia', { reveal: 'off', first: 'on' }], ['dots', { star: 'on' }], ['gostop', {}], ['gostop', { seats: 2, bak: 'off' }],
];
/** 규칙이 숨기는 것을 아무거나로 바꾼다 (장수는 그대로) */
const scramble = (f: Any): Any => {
  const g = copy(f); const zero = (x: number[]) => (!Array.isArray(x) ? x : x.map((_, i) => (i * 7) % 52));
  for (const k of ['hands', 'dropped', 'got']) if (g[k] && !Array.isArray(g[k])) for (const x of Object.keys(g[k])) g[k][x] = zero(g[k][x]);
  for (const k of ['deck', 'shoe']) if (g[k]) g[k] = zero(g[k]);
  if (g.game === 'liar') g.pile = zero(g.pile);
  if (g.game === 'chuiniu') for (const x of Object.keys(g.players)) g.players[x].dice = g.players[x].dice.map(() => 6);
  if (g.game === 'indian') for (const x of Object.keys(g.cards)) g.cards[x] = 0;
  if (g.game === 'blackjack' && !g.holeShown && g.dealer.length > 1) g.dealer[1] = 9;
  if (g.game === 'chosung') { g.word = '바꿈'; g.npcDue = {}; g.open = [0]; g.used = ['바꿈']; }
  if (g.game === 'jjirit') { if (g.phase === 'play') for (const x of Object.keys(g.words)) if (!g.hit[x]) g.words[x] = '바꿈'; g.npcDue = {}; g.used = { word: [1], face: [2] }; g.wrap = 5; }
  if (g.game === 'seotda') { for (const x of Object.keys(g.hands)) g.hands[x] = g.hands[x].map((_: number, i: number) => i); g.deck = []; }
  if (g.game === 'relay') { g.words = g.words.map(() => '바꿈'); g.books = g.books.map((b: Any[]) => b.map((p) => ({ ...p, text: '바꿈', ink: ['005050'], ok: true }))); g.npcDue = {}; g.claps = {}; }
  if (g.game === 'mywords') { for (const x of Object.keys(g.words)) g.words[x] = '바꿈'; g.plan = []; g.picX = { ...g.picX, words: ['바꿈'], word: '바꿈', near: {}, plan: [], say: {} }; if (g.pic.step !== 'show') g.author = 'x'; g.npcDue = {}; }
  if (g.game === 'mafia') { if (g.phase !== 'result' && g.phase !== 'final') for (const x of Object.keys(g.roles)) g.roles[x] = 'citizen'; for (const x of Object.keys(g.picks)) g.picks[x] = 'x'; g.found = {}; g.kept = ''; g.bonus = {}; g.npcDue = {}; }
  if (g.game === 'bingo') for (const x of Object.keys(g.boards)) g.boards[x] = [...g.boards[x]].reverse();
  for (const k of ['callNpc', 'thanksNpc']) if (g[k]) g[k] = {};
  g.rng = 1;
  return g;
};
const OPEN = new Set(['result', 'final', 'reveal']);

describe('게임 중 순간', () => {
  it.each(CASES)('%s %j: 끝까지 돌려도 모양이 맞다', (game, set) => {
    let total = 0;
    for (const seed of [3, 11]) run(game, set, seed, (_a, b, list) => {
      total += list.length;
      expect(list.length).toBeLessThanOrEqual(MOMENT_MAX);
      for (const m of list) {
        if (m.seat !== undefined) expect(b.participants).toContain(m.seat);
        for (const x of m.seats ?? []) expect(b.participants).toContain(x);
        expect(m.at).toBeGreaterThanOrEqual(0);
        expect(m.at).toBeLessThanOrEqual(1500);
        expect(m.cue === 'shout').toBe(m.loud === 3);
        if (m.shout) expect(m.word).toBeTruthy();
        if (m.n !== undefined) expect(Number.isFinite(m.n)).toBe(true);
      }
    });
    expect(total).toBeGreaterThan(5);
  });

  it.each(CASES.filter(([g]) => !['dice', 'yacht'].includes(g)))('%s %j: 숨은 카드 · 주사위를 바꿔치기해도 연출이 같다', (game, set) => {
    let looked = 0;
    run(game, set, 5, (a, b, list, fa, fb, na, nb) => {
      if (!a.phase || OPEN.has(b.phase) || OPEN.has(a.phase)) return;
      looked++;
      expect(momentsOf(view(game, scramble(fa) as BaseState), view(game, scramble(fb) as BaseState), na, nb)).toEqual(list);
    });
    expect(looked).toBeGreaterThan(5);
  });

  it('거짓말 카드: 낼 때는 몇 장인지만. 카드 그림이 없다', () => {
    let n = 0;
    run('liar', {}, 4, (_a, _b, list) => { for (const m of list) if (m.cue === 'place') { n++; expect(m.cards).toBeUndefined(); } });
    expect(n).toBeGreaterThan(10);
  });

  it('카이는 판마다 한 번, 컵은 사람마다 한 번 열린다', () => {
    let kai = 0; let open = 0; let rounds = 0; let last = 0;
    run('chuiniu', {}, 9, (_a, b, list) => { if (b.round !== last) { last = b.round; rounds++; } for (const m of list) { if (m.shout === 'kai') kai++; if (m.cue === 'open') open++; } });
    expect(kai).toBe(rounds);
    expect(open).toBe(rounds * 5);
  });

  it('큰 외침이 저마다 한 번은 나온다', () => {
    const seen = new Set<string>();
    const look = (game: string, set: Any, seeds: number, o = {}) => { for (let s = 1; s <= seeds; s++) run(game, set, s, (_a, _b, list) => list.forEach((m) => m.shout && seen.add(m.shout)), o); };
    look('chuiniu', { pi: 'on' }, 8); look('onecard', { call: 'on', atk: 'double', bust: 15 }, 12, { human: 0 }); look('onecard', { call: 'on' }, 6);
    look('liar', {}, 2); look('hula', { stop: 'on' }, 10); look('gostop', {}, 6, { n: 3 }); look('hula', {}, 30); look('tycoon', {}, 8, { n: 4 }); look('blackjack', {}, 2); look('yacht', {}, 4); look('yut', { pieces: 2 }, 3); look('bingo', { size: 3 }, 1);
    look('dice', { mode: 'duel' }, 4); look('dice', { mode: 'greed' }, 2); look('holdem', { cap: 0 }, 20, { chips: 220 });
    expect(Object.keys(SHOUT_WORD).filter((k) => !seen.has(k))).toEqual([]);
  }, 30000);

  it('같은 화면 · 처음 본 화면 · 늦게 본 새 판은 틀지 않는다', () => {
    run('holdem', {}, 2, (a, b, _l, _fa, _fb, _na, nb) => {
      expect(momentsOf(b, b, nb, nb + 500)).toEqual([]);
      if (a.phase && b.phaseAt < nb - START_FRESH_MS) expect(momentsOf(null, b, 0, nb)).toEqual([]);
    });
    const first = { game: 'holdem', phase: 'bet', phaseAt: 1000, round: 3, participants: ['a', 'b'], log: [] };
    expect(momentsOf(null, first, 0, 1000 + START_FRESH_MS + 1)).toEqual([]);
    expect(momentsOf(null, first, 0, 1200).map((m) => m.cue)).toEqual(['shuffle', 'deal']);
    expect(momentsOf(null, { ...first, phase: 'result' }, 0, 1200)).toEqual([]);
    expect(momentsOf(null, null, 0, 0)).toEqual([]);
  });

  it('승자 연출은 주사위 · 외침을 기다려도 결과 시간 안에 끝난다', () => {
    expect(ROLL_MS).toBeLessThan(900); expect(SHOUT_MS).toBeLessThanOrEqual(1200);
    expect(BOUNCES[BOUNCES.length - 1]).toBe(1);
    let held = 0;
    for (const [game, set] of CASES) run(game, set, 7, (_a, b, _l, _fa, _fb, _na, nb) => {
      const w = b.phase === 'result' ? winShow(b, nb) : null; if (!w) return;
      expect(w.hold).toBe(holdMs(b)); if (w.hold) held++;
      if (game === 'dice') expect(w.hold + w.ms).toBeLessThanOrEqual(DICE_MS - READ_MS);
    });
    expect(held).toBeGreaterThan(5);
  });
});

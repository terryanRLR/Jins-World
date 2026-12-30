// 모두 동시에 하는 게임의 공평함: 아직 안 끝난 사람이 남의 주사위 · 합 · 기록 · 심사를 미리 볼 수 없어야 한다.
// 심판이 가진 전체 상태에서 「숨겨야 할 것」만 아무렇게나 바꿔도, 모두에게 가는 공개 화면은 글자 하나 달라지지 않아야 한다.
import { describe, expect, it } from 'vitest';
import { GAMES } from '../../src/engine/registry';
import { momentsOf } from '../../src/engine/moments';
import { SOLO_KINDS } from '../../src/engine/miniMath';
import { act, startLocal, viewOf, type LocalSeat } from '../../src/local/session';
import { CATS } from '../../src/engine/yachtMath';
import type { BaseState, SeatInfo } from '../../src/engine/types';

type Any = Record<string, any>;
const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const npcs = (n: number): SeatInfo[] => Array.from({ length: n }, (_, i) => ({ id: `S${i}`, isNpc: true, role: 'player', awayMs: 0, brb: false, npcLevel: (['hard', 'normal', 'easy'] as const)[i % 3] }));
const people = (n: number): SeatInfo[] => npcs(n).map((x) => ({ ...x, isNpc: false, npcLevel: undefined }));
const pub = (game: string, full: Any): Any => { const raw = copy(GAMES[game].publicView(full as BaseState)) as object; return { ...raw, ...(GAMES[game].normalize(raw) as object) }; };
const mine = (game: string, full: Any, x: string): Any => GAMES[game].withMine!(pub(game, full), copy(GAMES[game].privateView(full as BaseState, x)), x) as Any;
const flip = (d: number[]) => d.map((v) => 7 - v);

/** 끝나기 전에 숨겨야 하는 것을 다른 값으로 바꾼다. only 가 있으면 그 사람 것만 */
function scramble(f: Any, only?: string): Any {
  const g = copy(f); const hit = (x: string) => !only || x === only;
  if (g.game === 'dice') for (const x of Object.keys(g.players)) if (hit(x)) {
    const p = g.players[x];
    if (['big', 'hand', 'duel'].includes(g.s.mode)) { p.dice = flip(p.dice); if (p.dice.length) p.left = (p.left + 1) % 3; }
    if (p.pick) p.pick = '바꿈';
    if (p.expr) { p.expr = [1]; p.value = 999; p.at = 1; }
  }
  if (g.game === 'yacht') for (const x of Object.keys(g.players)) if (hit(x)) {
    const p = g.players[x];
    if (p.rolls > 0) { p.dice = flip(p.dice); p.held = p.held.map((v: boolean) => !v); p.rolls = (p.rolls % 3) + 1; }
    if (p.done) { const to = CATS.find((c) => p.sheet[c] === undefined) ?? p.last; const v = p.sheet[p.last]; delete p.sheet[p.last]; p.sheet[to] = v + 5; p.last = to; }
  }
  if (g.game === 'practice') for (const x of Object.keys(g.rolls)) if (hit(x)) g.rolls[x] = flip(g.rolls[x]);
  if (g.game === 'minigames') {
    for (const x of Object.keys(g.res)) if (hit(x)) g.res[x] += 17;
    for (const x of Object.keys(g.judge)) if (hit(x)) g.judge[x] = !g.judge[x];
    for (const x of Object.keys(g.votes)) if (hit(x)) g.votes[x] = '바꿈';
    for (const x of Object.keys(g.bots ?? {})) if (hit(x)) { g.bots[x].grid = [...g.bots[x].grid].reverse().join(''); g.bots[x].i += 3; }
    for (const x of Object.keys(g.zoos ?? {})) if (hit(x)) { g.zoos[x].cells = [...g.zoos[x].cells].reverse().join(''); g.zoos[x].combo += 3; g.zoos[x].used = g.zoos[x].used.map((v: number) => v + 1); }
    // 열 만들기 종: 누가 언제 쳤나 · 다음 카드. 그림 맞히기: 낱말과 NPC 가 그릴 선
    if (g.kind === 'bell') { g.bellX.rings = g.bellX.rings.map((r: Any) => ({ ...r, t: r.t + 333 })); g.bellX.plan = {}; g.bellX.nextAt += 777; g.bellX.quiet += 5; }
    if (g.kind === 'tug') g.tugX = { hits: { k9: { S0: '9999' } } };
    if (g.kind === 'draw') { g.picX = { ...g.picX, word: '바꿈', words: ['바꿈', '바꿈둘', '바꿈셋'], plan: [], say: {}, near: { S0: '바꿈' }, used: ['바꿈'] }; }
  }
  return g;
}
const LIVE: Record<string, string> = { dice: 'play', yacht: 'play', practice: 'roll', minigames: 'go' };

function run(game: string, set: Any, seed: number, each: (prev: Any | null, full: Any, now: number, ctx: Any) => void, seats = npcs(5), steps = 3000) {
  const R = GAMES[game]; let now = 1000;
  const chips = Object.fromEntries(seats.map((x) => [x.id, { n: 1000, debt: 0 }]));
  let full = R.normalize(R.init({ ...(R.defaultSettings as object), ...set }, { now, seats, chips }, seed)) as Any;
  each(null, full, now, { now, seats, chips });
  for (let i = 0; i < steps && full.phase !== 'final'; i++) {
    now += 400;
    const next = R.tick(full as BaseState, { now, seats, chips });
    if (!next) continue;
    const prev = full; full = R.normalize(copy(next)) as Any;
    each(prev, full, now, { now, seats, chips });
  }
}

const CASES: [string, Any][] = [
  ['dice', { mode: 'big', dice: 1, rerolls: 2 }], ['dice', { mode: 'big', dice: 3 }], ['dice', { mode: 'hand' }], ['dice', { mode: 'duel' }], ['dice', { mode: 'guess' }], ['dice', { mode: 'target' }],
  ['yacht', {}], ['practice', {}], ...SOLO_KINDS.map((k): [string, Any] => ['minigames', { pick: k, rounds: 1 }]), ['minigames', { pick: 'tug', rounds: 1 }], ['minigames', { pick: 'ice', rounds: 1 }], ['minigames', { pick: 'snow', rounds: 1 }], ['minigames', { pick: 'siege', rounds: 1 }], ['minigames', { pick: 'flick', rounds: 1 }], ['minigames', { pick: 'duel', rounds: 1 }], ['minigames', { pick: 'zoo', rounds: 1 }], ['minigames', { pick: 'pinball', rounds: 1 }], ['minigames', { pick: 'bubble', rounds: 1 }], ['minigames', { pick: 'bell', rounds: 1 }], ['minigames', { pick: 'draw', rounds: 1 }],
];

describe('확정하기 전에는 남의 것이 안 보인다', () => {
  it.each(CASES)('%s %j: 숨은 값을 바꿔도 공개 화면과 연출이 그대로다', (game, set) => {
    let changed = 0; let looked = 0;
    run(game, set, 7, (prev, full, now) => {
      if (full.phase !== LIVE[game] || looked > 400) return;
      looked++;
      const other = scramble(full);
      if (JSON.stringify(other) !== JSON.stringify(full)) changed++;
      expect(pub(game, other)).toEqual(pub(game, full));
      if (prev && prev.phase === LIVE[game] && prev.turn === full.turn) expect(momentsOf(pub(game, scramble(prev)), pub(game, other), now - 400, now)).toEqual(momentsOf(pub(game, prev), pub(game, full), now - 400, now));
    }, npcs(5), game === 'practice' ? 60 : 3000);
    expect(looked).toBeGreaterThan(0);
    if (game !== 'minigames') expect(changed).toBeGreaterThan(3);
  });

  it.each(CASES.filter(([g]) => g !== 'minigames'))('%s %j: 내 화면에는 내 것만 있다 (남의 것을 바꿔도 같다)', (game, set) => {
    run(game, set, 11, (_p, full) => {
      if (full.phase !== LIVE[game]) return;
      const me = 'S1';
      const v = mine(game, full, me);
      for (const x of full.participants) if (x !== me) expect(mine(game, scramble(full, x), me)).toEqual(v);
      if (game === 'practice') expect(v.rolls[me]).toEqual(full.rolls[me]);
      else { expect(v.players[me].dice).toEqual(full.players[me].dice); expect(v.players[me].done).toBe(full.players[me].done); }
      if (game === 'yacht') expect(v.players[me].sheet).toEqual(full.players[me].sheet);
    }, npcs(4), game === 'practice' ? 60 : 3000);
  });

  it('NPC 도 남의 주사위를 안 본다: 끝낸 사람의 눈을 바꿔도 하는 일이 같다', () => {
    for (const [game, set] of [['dice', { mode: 'big', dice: 1 }], ['dice', { mode: 'big', dice: 3 }], ['dice', { mode: 'hand', rerolls: 2 }], ['yacht', {}]] as [string, Any][]) {
      let n = 0;
      run(game, set, 5, (_p, full, now, ctx) => {
        if (full.phase !== 'play') return;
        for (const x of full.participants) {
          const others = full.participants.filter((y: string) => y !== x);
          // x 만 움직이게 하고, 남의 숨은 값만 바꾼 것과 견준다
          const solo = (f: Any): Any => { const g = copy(f); if (game === 'dice') for (const y of others) g.players[y].npcAt = now + 1e9; else for (const y of others) g.npcAt[y] = now + 1e9; return g; };
          let alt = full; for (const y of others) alt = scramble(alt, y);
          const go = (f: Any) => (GAMES[game].tick(solo(f) as BaseState, { seats: ctx.seats, chips: ctx.chips, now: now + 3000 }) as Any | null);
          const a = go(full); const b = go(alt);
          if (!a || !b || a.phase !== 'play' || a.turn !== full.turn || a.round !== full.round) continue;
          n++;
          expect(b.players[x]).toEqual(a.players[x]);
        }
      });
      expect(n).toBeGreaterThan(20);
    }
  });

  it('지난 라운드 · 지난 게임의 내 것이 남아 있어도 합치지 않는다', () => {
    const R = GAMES.dice; const seats = people(2); const ctx = { now: 1000, seats };
    const st = R.init({ ...(R.defaultSettings as object), mode: 'big' }, ctx, 3);
    const old = { round: 1, key: 5, dice: [6, 6], left: 0 };
    expect((R.withMine!(pub('dice', st as Any), old, 'S0') as Any).players.S0.dice).toEqual([]);
    const M = GAMES.minigames; const go = { ...pub('minigames', M.init({ ...(M.defaultSettings as object), pick: 'mash' }, ctx, 3) as Any), phase: 'go', phaseAt: 9000, round: 1 };
    expect((M.withMine!(go, { round: 1, key: 4000, res: 50 }, 'S0') as Any).res).toEqual({});
    expect((M.withMine!(go, { round: 1, key: 9000, res: 50 }, 'S0') as Any).res).toEqual({ S0: 50 });
    expect(M.withMine!(go, null, 'S0')).toBe(go);
  });

  it('모두 끝나면 가려 둔 주사위가 한꺼번에 열린다', () => {
    let opened = 0; let ends = 0;
    run('dice', { mode: 'big', dice: 2, rounds: 5 }, 9, (prev, full, now) => {
      if (!prev) return;
      const list = momentsOf(pub('dice', prev), pub('dice', full), now - 400, now);
      if (prev.phase === 'play' && full.phase === 'play' && prev.round === full.round) expect(list.filter((m) => m.dice)).toEqual([]);
      if (prev.phase === 'play' && full.phase !== 'play') {
        ends++;
        const o = list.filter((m) => m.cue === 'open'); expect(o).toHaveLength(1);
        opened += o[0].seats!.length;
        for (const x of full.participants) expect(pub('dice', full).players[x].dice).toHaveLength(2);
      }
    });
    expect(ends).toBe(5); expect(opened).toBeGreaterThanOrEqual(20);
  });

  it('요트: 모두 고르면 그 차례에 낸 것이 함께 나온다. 요트 외침도 그때', () => {
    let turns = 0;
    run('yacht', {}, 3, (prev, full) => {
      if (!prev || prev.turn === full.turn) { if (prev && full.phase === 'play') expect(full.log.filter((e: Any) => e.kind === 'yyacht')).toEqual(prev.log.filter((e: Any) => e.kind === 'yyacht')); return; }
      turns++;
      for (const x of full.participants) { const s = full.shown[x]; expect(s.dice).toHaveLength(5); expect(full.players[x].sheet[s.cat]).toBe(s.pts); }
    });
    expect(turns).toBe(11);
  });

  it('낱말 폭탄 심사: 몇 명이 심사했는지만 보이고, 내 것은 나만 안다', () => {
    const M = GAMES.minigames; const seats = people(3);
    let st = M.init({ ...(M.defaultSettings as object), pick: 'wordbomb' }, { now: 0, seats }, 4) as Any;
    let now = 0; while (st.phase !== 'go') { now += 500; st = M.tick(st as BaseState, { now, seats }) ?? st; }
    const [j1, j2] = seats.map((x) => x.id).filter((x) => x !== st.holder);
    st = M.apply(st as BaseState, st.holder, { type: 'word', text: '사과' }, { now: now + 200, seats }) as Any;
    st = M.apply(st as BaseState, j1, { type: 'judge', ok: false }, { now: now + 400, seats }) as Any;
    expect(pub('minigames', st)).toMatchObject({ judge: {}, judged: { [j1]: true } });
    expect(mine('minigames', st, j1).judge).toEqual({ [j1]: false });
    expect(mine('minigames', st, j2).judge).toEqual({});
  });

  it('폰 하나 모드: 폰을 넘겨받은 사람에게도, 아무도 안 든 화면에도 앞사람 주사위가 안 보인다', () => {
    const human = (id: string): LocalSeat => ({ id, name: id, face: '🐻', bg: '#fff', color: '#fff', isNpc: false });
    for (const [game, set] of [['dice', { mode: 'big', dice: 2 }], ['yacht', {}]] as [string, Any][]) {
      let s = startLocal(game, [human('L0'), human('L1')], set, 5);
      const r = act(s, 'L0', { type: 'roll' }); if ('error' in r) throw new Error(r.error); s = r;
      const dice = (who: string) => ((viewOf(s, who).state as Any).players.L0.dice as number[]).length;
      expect(dice('L0')).toBeGreaterThan(0);
      expect(dice('L1')).toBe(0);
      expect(dice('')).toBe(0);
    }
  });
});

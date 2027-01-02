// 오늘의 기록 (설계안 7-3)
import { describe, expect, it } from 'vitest';
import {
  addGame, emptyRecord, endedAt, funStats, gameEntry, mvpText, mvps, newLines, normalizeRecord, resultText, standingText, standings, tally, tallyThrow, topHighlights,
  type DayRecord,
} from '../../src/engine/record';
import { LOCAL_GAMES, advance, startLocal, type LocalSeat } from '../../src/local/session';
import { roundWinners } from '../../src/engine/streak';
import { GAMES, GAME_LIST } from '../../src/engine/registry';
import type { BaseState, LogEntry } from '../../src/engine/types';

const npc = (id: string, name: string): LocalSeat => ({ id, name, face: '🦉', bg: '#eee', color: '#ccc', isNpc: true, npcLevel: 'normal' });
const SEATS = [npc('a', '아빠'), npc('b', '엄마'), npc('c', '진')];
const NAMES = { a: '아빠', b: '엄마', c: '진' };
type St = BaseState & Record<string, unknown>;

/** NPC 셋이 게임 하나를 끝까지 하면서, 심판처럼 상태가 바뀔 때마다 기록한다 */
function playAndRecord(game: string, seed: number, rec: DayRecord, key: string, seats = SEATS) {
  let s = startLocal(game, seats, {}, seed);
  let prev: St | null = null;
  for (let i = 0; i < 20_000; i++) {
    const cur = s.full as St;
    if (cur !== prev) {
      tally(rec, newLines(prev?.log, cur.log), cur, NAMES);
      if ((cur as { phase?: string }).phase === 'final') {
        const g = gameEntry(cur, 1000 + i);
        if (g) addGame(rec, key, g);
        return cur;
      }
      prev = cur;
    }
    s = advance(s, 500);
  }
  throw new Error(`${game} 가 끝나지 않았어요`);
}

describe('오늘의 기록', () => {
  it('새 기록 줄만 고른다 (같은 순간 같은 줄 둘도 구별)', () => {
    const a: LogEntry = { at: 1, kind: 'round', n: 1 };
    const loan: LogEntry = { at: 2, kind: 'loan', seats: ['a'], n: 500 };
    expect(newLines([a], [a, loan, loan])).toEqual([loan, loan]);
    expect(newLines([a, loan], [a, loan, loan])).toEqual([loan]);
    expect(newLines(undefined, [a])).toEqual([a]);
  });

  it('달밤 마피아(넷)는 승점이 가장 높은 사람이 1등이고, 이긴 편은 연승으로 센다', () => {
    const rec = emptyRecord(0); const st = playAndRecord('mafia', 5, rec, 'm', [...SEATS, npc('d', '할머니')]);
    expect(rec.games.m.win.length).toBeGreaterThan(0); expect(Object.keys(rec.games.m.pts!).sort()).toEqual(['a', 'b', 'c', 'd']); const end = st.log.find((e) => e.kind === 'mfgood' || e.kind === 'mfbad'); expect(end?.seats?.length).toBeGreaterThan(0); expect(roundWinners(end!)).toEqual(end?.seats);
  });
  it('배틀칩 게임을 NPC 끼리 끝까지 하면 판마다 한 줄씩 쌓이고, 배틀칩 합이 맞다', () => {
    const rec = emptyRecord(0);
    // 라이어 찾기는 사람이 셋 있어야 해서 따로 (liarfind.test.ts). 몸으로 말해요도 사람만 해서 아래에서. 달밤 마피아는 넷부터라 아래에서
    // 배틀칩이 없는 게임은 아래 「배틀칩이 없는 게임도 적는다」에서
    const games = LOCAL_GAMES.filter((g) => g !== 'liarfind' && g !== 'bodytalk' && g !== 'mafia' && g !== 'jjirit' && g !== 'kart' && g !== 'bloom' && g !== 'bunsik' && g !== 'kimjang' && g !== 'cockpit' && g !== 'kong' && g !== 'tank' && g !== 'ring' && g !== 'raid');
    games.forEach((g, i) => playAndRecord(g, 7 + i, rec, `s${i}`));
    expect(Object.keys(rec.games)).toHaveLength(games.length);
    for (const g of Object.values(rec.games)) {
      expect(Object.keys(g.net).sort()).toEqual(['a', 'b', 'c']);
      for (const w of g.win) expect(g.net[w]).toBe(Math.max(...Object.values(g.net)));
    }
    const table = standings(rec);
    for (const s of table) {
      expect(s.net).toBe(Object.values(rec.games).reduce((sum, g) => sum + (g.net[s.seat] ?? 0), 0));
      expect(s.games).toBe(games.length);
    }
    const top = mvps(rec);
    if (top.length) expect(top[0].seat).toBe(table[0].seat);
    // 같은 판을 두 번 적지 않는다
    expect(addGame(rec, 's0', { game: 'dice', at: 1, net: {}, win: [] })).toBe(false);
    // 명장면은 사람 말로, 이름이 들어 있다
    for (const h of rec.hl) expect(h.t.length).toBeGreaterThan(0);
    expect(rec.names).toEqual(NAMES);
  });

  it('던지기 셈과 웃긴 통계', () => {
    const rec = emptyRecord(0);
    tallyThrow(rec, 'a', 'b', true);
    tallyThrow(rec, 'a', 'b', true);
    tallyThrow(rec, 'c', 'b', false);
    tallyThrow(rec, 'b', 'a', true);
    const fun = Object.fromEntries(funStats(rec).map((f) => [f.key, f]));
    expect(fun.tomato).toMatchObject({ seat: 'b', n: 2 });
    expect(fun.thrown).toMatchObject({ seat: 'a', n: 2 });
    expect(fun.loan).toBeUndefined();
  });

  it('카이 성공은 카이 부른 사람이 이겼을 때만, 명장면은 점수 높은 3개를 시간 순서로', () => {
    const rec = emptyRecord(0);
    const kaiWin: LogEntry = { at: 10, kind: 'cres', seats: ['a', 'b'], n: 3 };
    tally(rec, [kaiWin], { game: 'chuiniu', log: [], caller: 'a' } as St, NAMES);
    tally(rec, [{ at: 20, kind: 'cres', seats: ['b', 'c'], n: 5 }], { game: 'chuiniu', log: [], caller: 'c' } as St, NAMES);
    expect(rec.c.a?.kai).toBe(1);
    expect(rec.c.b?.kai).toBeUndefined();
    tally(rec, [
      { at: 30, kind: 'obust', seats: ['c'], n: 15 },
      { at: 40, kind: 'owin', seats: ['a'], n: 90 },
      { at: 50, kind: 'mboom', seats: ['b'] },
    ], { game: 'onecard', log: [] } as St, NAMES);
    const hl = topHighlights(rec);
    expect(hl).toHaveLength(3);
    expect(hl.map((h) => h.at)).toEqual([10, 30, 50]);
    expect(hl[1].t).toContain('진');
  });

  it('Firebase 에서 온 값 (빈 칸 지워짐 · 옛 판) 을 다듬는다', () => {
    expect(normalizeRecord(null, 5)).toEqual(emptyRecord(5));
    expect(normalizeRecord({ v: 99 }, 5)).toEqual(emptyRecord(5));
    const r = normalizeRecord({ v: 1, since: 3, games: { s1: { game: 'dice', at: 4 } }, hl: [{ at: 1, t: '짠', s: 2 }] }, 5);
    expect(r.games.s1).toEqual({ game: 'dice', at: 4, net: {}, win: [] });
    expect(r.c).toEqual({});
    expect(r.hl).toHaveLength(1);
  });
});

describe('배틀칩이 없는 게임도 적는다', () => {
  const VERSUS = ['jjirit', 'kart', 'bloom', 'tank', 'ring'];
  const TEAM = ['bunsik', 'kimjang', 'kong', 'cockpit', 'raid'];

  it.each(VERSUS)('%s: 끝까지 하면 승점이 가장 높은 사람이 1등', (g) => {
    const rec = emptyRecord(0); const st = playAndRecord(g, 11, rec, 's1');
    const e = rec.games.s1; const pts = st.points as Record<string, number>;
    expect(e.game).toBe(g); expect(e.net).toEqual({}); expect(e.pts).toEqual(pts);
    const top = Math.max(...Object.values(pts));
    expect(e.win).toEqual(Object.values(pts).every((x) => x === top) ? [] : Object.keys(pts).filter((x) => pts[x] === top));
    for (const s of standings(rec)) expect(s).toMatchObject({ games: 1, chips: 0, net: 0, together: 0 });
  });

  it.each(TEAM)('%s: 1등은 없고 모은 별과 같이 한 사람을 적는다', (g) => {
    const rec = emptyRecord(0); playAndRecord(g, 11, rec, 's1');
    const e = rec.games.s1;
    expect(e.win).toEqual([]); expect(e.team!.seats.sort()).toEqual(['a', 'b', 'c']);
    expect(e.team!.most).toBeGreaterThan(0); expect(e.team!.stars).toBeGreaterThanOrEqual(0); expect(e.team!.stars).toBeLessThanOrEqual(e.team!.most);
    expect(resultText(e, (x) => x)).toBe(`🤝 다 같이 ★ ${e.team!.stars}/${e.team!.most}`);
    expect(mvps(rec)).toEqual([]);
    for (const s of standings(rec)) { expect(s).toMatchObject({ wins: 0, games: 0, together: 1 }); expect(standingText(s)).toBe('협동 1판'); }
  });

  it('라이어 찾기: 사람 셋이 가만히 있어도 끝나고 한 판이 적힌다', () => {
    const seats = ['a', 'b', 'c'].map((id) => ({ id, isNpc: false, role: 'player' as const, awayMs: 0, brb: false }));
    const r = GAMES.liarfind; let st = r.init(r.defaultSettings, { now: 0, seats }, 5) as St;
    for (let now = 500; st.phase !== 'final' && now < 3_600_000; now += 500) st = (r.tick(st, { now, seats }) as St | null) ?? st;
    expect(st.phase).toBe('final');
    const e = gameEntry(st, 1)!; expect(e.game).toBe('liarfind'); expect(Object.keys(e.pts!).sort()).toEqual(['a', 'b', 'c']); expect(e.win.length).toBeLessThan(3);
  });

  it('몸으로 말해요: 셋이면 저마다, 넷이면 두 편으로 한 판이 적힌다. 이긴 편은 모두 1등', () => {
    const r = GAMES.bodytalk;
    for (const ids of ['abc', 'abcd']) {
      const seats = [...ids].map((id) => ({ id, isNpc: false, role: 'player' as const, awayMs: 0, brb: false })); let st = r.init(r.defaultSettings, { now: 0, seats }, 5) as St & { phase: string; round: number; actor: string; judge: string; n: number };
      for (let now = 500; st.phase !== 'final' && now < 3_600_000; now += 500) { st = ((r.tick(st, { now, seats }) as St | null) ?? st) as typeof st; if (st.phase === 'play' && st.round === 1 && st.n === 1) st = r.apply(st, st.judge || st.actor, { type: 'hit', n: 1, seat: [...ids].find((x) => x !== st.actor) }, { now, seats }) as typeof st; }
      const e = gameEntry(st, 1)!; expect(e.game).toBe('bodytalk'); expect(Object.keys(e.pts!).sort()).toEqual([...ids]); expect(e.win).toHaveLength(2); // 몸짓한 사람과 맞힌 사람 · 이긴 편 둘
    }
  });

  it('고를 수 있는 게임은 연습 주사위 말고 모두 적히는 게임이다', () => {
    // 새 게임을 넣고 여기서 걸리면: 승점(points)을 두거나, 협동이면 record.ts 의 TEAM_STARS 에 한 줄
    const seats = ['a', 'b', 'c', 'd'].map((id) => ({ id, isNpc: false, role: 'player' as const, awayMs: 0, brb: false }));
    for (const g of GAME_LIST) {
      const st = GAMES[g.id].init(GAMES[g.id].defaultSettings, { now: 0, seats }, 3);
      expect([g.id, gameEntry(st, 0) !== null]).toEqual([g.id, g.id !== 'practice']);
    }
  });

  const pts = (win: string[], p: Record<string, number>, at = 1) => ({ game: 'tank', at, net: {}, win, pts: p });

  it('편을 나눈 탱크와 링은 이긴 편이 모두 1등', () => {
    for (const g of ['tank', 'ring']) {
      const st = { game: g, log: [], points: { a: 10, b: 3, c: 10, d: 3 } } as unknown as St;
      expect(gameEntry(st, 1)!.win).toEqual(['a', 'c']);
    }
  });

  it('비긴 판과 혼자 한 판은 1등이 없고, 혼자 한 판은 성적에도 안 들어간다', () => {
    const tie = gameEntry({ game: 'bloom', log: [], points: { a: 5, b: 5 } } as unknown as St, 1)!;
    const solo = gameEntry({ game: 'kart', log: [], points: { a: 10 } } as unknown as St, 2)!;
    expect([tie.win, solo.win]).toEqual([[], []]);
    expect(resultText(tie, (x) => x)).toBe('비겼어요'); expect(resultText(solo, (x) => x)).toBe('혼자 했어요');
    const rec = emptyRecord(0); addGame(rec, 's1', solo); expect(standings(rec)).toEqual([]); expect(mvps(rec)).toEqual([]);
  });

  it('MVP: 배틀칩 게임과 아닌 게임의 1등을 똑같이 세고, 이긴 수와 배틀칩이 같으면 나란히', () => {
    const rec = emptyRecord(0);
    addGame(rec, 's1', { game: 'dice', at: 1, net: { a: 900, b: -900 }, win: ['a'] });
    addGame(rec, 's2', pts(['b'], { a: 3, b: 10 }, 2)); addGame(rec, 's3', pts(['b'], { a: 3, b: 10 }, 3));
    addGame(rec, 's4', { game: 'kong', at: 4, net: {}, win: [], team: { seats: ['a', 'b', 'c'], stars: 3, most: 3 } });
    expect(mvps(rec).map((s) => s.seat)).toEqual(['b']);
    expect(mvpText(mvps(rec)[0])).toBe('2번 1등 · 배틀칩 -900 🪙');
    expect(standings(rec).map(standingText)).toEqual(['3판 중 2번 1등 · 협동 1판', '3판 중 1번 1등 · 협동 1판', '협동 1판']);
    const even = emptyRecord(0); addGame(even, 's1', pts(['a', 'c'], { a: 10, b: 3, c: 10 }));
    expect(mvps(even).map((s) => s.seat)).toEqual(['a', 'c']); expect(mvpText(mvps(even)[0])).toBe('1번 1등');
  });

  it('Firebase 를 다녀와도 그대로이고(빈 칸은 지워져서 온다), 옛 기록과 섞여도 읽힌다', () => {
    const trip = (v: unknown) => JSON.parse(JSON.stringify(v, (_, x) => (x && typeof x === 'object' && Object.keys(x).length === 0 ? undefined : x)));
    const rec = emptyRecord(1);
    addGame(rec, 's1', { game: 'dice', at: 1, net: { a: 30, b: -30 }, win: ['a'] });
    addGame(rec, 's2', pts([], { a: 0, b: 0 }, 2));
    addGame(rec, 's3', { game: 'bunsik', at: 3, net: {}, win: [], team: { seats: ['a', 'b'], stars: 0, most: 9 } });
    expect(normalizeRecord(trip(rec), 9)).toEqual(rec);
    expect(standings(normalizeRecord(trip(rec), 9))).toEqual(standings(rec));
  });

  it('쉬는 시간이 있었으면 그만큼 뒤가 끝난 때', () => {
    expect(endedAt({ game: 'kart', log: [{ at: 100, kind: 'final' }], pause: { shift: 50 } } as unknown as BaseState, 9)).toBe(150);
    expect(endedAt({ game: 'kart', log: [] }, 9)).toBe(9);
  });
});

// 오늘의 기록 (설계안 7-3)
import { describe, expect, it } from 'vitest';
import {
  addGame, emptyRecord, funStats, gameEntry, mvp, newLines, normalizeRecord, standings, tally, tallyThrow, topHighlights,
  type DayRecord,
} from '../../src/engine/record';
import { LOCAL_GAMES, advance, startLocal, type LocalSeat } from '../../src/local/session';
import { roundWinners } from '../../src/engine/streak';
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

  it('달밤 마피아(넷)는 배틀칩이 없어서 판은 안 적고, 이긴 편은 연승으로 센다', () => {
    const rec = emptyRecord(0); const st = playAndRecord('mafia', 5, rec, 'm', [...SEATS, npc('d', '할머니')]);
    expect(Object.keys(rec.games)).toEqual([]); const end = st.log.find((e) => e.kind === 'mfgood' || e.kind === 'mfbad'); expect(end?.seats?.length).toBeGreaterThan(0); expect(roundWinners(end!)).toEqual(end?.seats);
  });
  it('네 게임을 NPC 끼리 끝까지 하면 판마다 한 줄씩 쌓이고, 배틀칩 합이 맞다', () => {
    const rec = emptyRecord(0);
    // 라이어 찾기는 사람이 셋 있어야 해서 따로 (liarfind.test.ts). 달밤 마피아는 넷부터라 아래에서
    // 장보기 카트는 배틀칩이 없어서 판을 안 적는다
    const games = LOCAL_GAMES.filter((g) => g !== 'liarfind' && g !== 'mafia' && g !== 'kart' && g !== 'bloom' && g !== 'bunsik' && g !== 'kimjang' && g !== 'cockpit' && g !== 'kong' && g !== 'tank' && g !== 'ring');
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
    const top = mvp(rec);
    if (top) expect(top.seat).toBe(table[0].seat);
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

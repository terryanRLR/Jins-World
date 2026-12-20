// 업적 · 칭호 (설계안 7-1): 해낸 일 세기 · 기록 합치기 · 내 코드
import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, FLASH_MS, newTracker, scan, titleText } from '../../src/engine/achievements';
import { COLOR_JOKER } from '../../src/engine/onecardMath';
import {
  CODE_ALPHABET, addCounts, cleanCode, emptyProgress, formatCode, mergeProgress, newCode,
  normalizeProgress, withTitle,
} from '../../src/profile/progress';
import type { LogEntry } from '../../src/engine/types';

const ME = 's1';

/** 처음 본 상태로 tracker 를 시작한 뒤, 새 줄이 붙은 상태를 보여 준다 */
function after(base: Record<string, unknown>, newLines: LogEntry[], start: LogEntry[] = [{ at: 1, kind: 'round' }]) {
  const t = newTracker();
  expect(scan(t, { ...base, log: start }, ME)).toEqual([]);
  return { t, ids: scan(t, { ...base, log: [...start, ...newLines] }, ME) };
}

describe('해낸 일 세기', () => {
  it('들어오기 전 기록은 세지 않는다', () => {
    const t = newTracker();
    expect(scan(t, { game: 'dice', log: [{ at: 5, kind: 'loan', seats: [ME], n: 500 }] }, ME)).toEqual([]);
    // 같은 상태를 다시 받아도 그대로
    expect(scan(t, { game: 'dice', log: [{ at: 5, kind: 'loan', seats: [ME], n: 500 }] }, ME)).toEqual([]);
  });

  it('가족 대출: 같은 순간 두 번 빌려도 두 번 센다, 남의 대출은 안 센다', () => {
    const { ids } = after({ game: 'chuiniu' }, [
      { at: 9, kind: 'loan', seats: [ME], n: 500 },
      { at: 9, kind: 'loan', seats: [ME], n: 500 },
      { at: 9, kind: 'loan', seats: ['s2'], n: 500 },
    ]);
    expect(ids).toEqual(['loan', 'loan']);
  });

  it('블랙잭 귀신: 블랙잭으로 이긴 판만 (딜러도 블랙잭이면 비김이라 안 센다)', () => {
    const base = { game: 'blackjack', participants: [ME], players: { [ME]: { hands: [{ outcome: 'bj' }] } } };
    expect(after(base, [{ at: 9, kind: 'bjres', seats: [ME] }]).ids).toEqual(['bjgod']);
    const push = { ...base, players: { [ME]: { hands: [{ outcome: 'push' }] } } };
    expect(after(push, [{ at: 9, kind: 'bjres', seats: [] }]).ids).toEqual([]);
    const proxy = { ...base, players: { [ME]: { proxy: true, hands: [{ outcome: 'bj' }] } } };
    expect(after(proxy, [{ at: 9, kind: 'bjres', seats: [ME] }]).ids).toEqual([]);
  });

  it('욕심쟁이: 3판 연속 버스트, 중간에 한 판이라도 안 터지면 처음부터', () => {
    const t = newTracker();
    const bust = { game: 'blackjack', participants: [ME], players: { [ME]: { hands: [{ outcome: 'bust' }] } } };
    const win = { game: 'blackjack', participants: [ME], players: { [ME]: { hands: [{ outcome: 'win' }] } } };
    const log: LogEntry[] = [{ at: 1, kind: 'round' }];
    scan(t, { ...bust, log }, ME);
    const round = (st: object, at: number) => { log.push({ at, kind: 'bjres', seats: [] }); return scan(t, { ...st, log: [...log] }, ME); };
    expect(round(bust, 10)).toEqual([]);
    expect(round(bust, 20)).toEqual([]);
    expect(round(win, 30)).toEqual([]);
    expect(round(bust, 40)).toEqual([]);
    expect(round(bust, 50)).toEqual([]);
    expect(round(bust, 60)).toEqual(['greedy']);
  });

  it('거짓말 탐지기 · 허풍선이 (추이니우)', () => {
    const kai = { game: 'chuiniu', caller: ME, bidder: 's2', counts: { [ME]: 2, s2: 0 }, players: {} };
    expect(after(kai, [{ at: 9, kind: 'cres', seats: [ME, 's2'], n: 3 }]).ids).toEqual(['liedet']);
    // 카이를 했지만 진 경우
    expect(after(kai, [{ at: 9, kind: 'cres', seats: ['s2', ME], n: 6 }]).ids).toEqual([]);
    const bluff = { game: 'chuiniu', caller: 's2', bidder: ME, counts: { [ME]: 0, s2: 4 }, players: {} };
    expect(after(bluff, [{ at: 9, kind: 'cres', seats: [ME, 's2'], n: 4 }]).ids).toEqual(['bluff']);
    const honest = { ...bluff, counts: { [ME]: 1, s2: 3 } };
    expect(after(honest, [{ at: 9, kind: 'cres', seats: [ME, 's2'], n: 4 }]).ids).toEqual([]);
  });

  it('조커 피해자: 맨 위가 컬러 조커일 때 공격을 받으면', () => {
    const st = { game: 'onecard', pile: [3, 52, COLOR_JOKER], proxy: {} };
    expect(after(st, [{ at: 9, kind: 'otake', seats: [ME], n: 12 }]).ids).toEqual(['joker']);
    expect(after({ ...st, pile: [3, 52] }, [{ at: 9, kind: 'otake', seats: [ME], n: 5 }]).ids).toEqual([]);
    expect(after(st, [{ at: 9, kind: 'otake', seats: ['s2'], n: 7 }]).ids).toEqual([]);
  });

  it('상태를 봐야 하는 일은, 그 뒤에 일이 더 생겼으면 (늦게 받음) 세지 않는다', () => {
    const st = { game: 'onecard', pile: [COLOR_JOKER], proxy: {} };
    expect(after(st, [{ at: 9, kind: 'otake', seats: [ME], n: 7 }, { at: 12, kind: 'oatk', seats: ['s2'], n: 2 }]).ids).toEqual([]);
  });

  it('번개손: 반응속도 200ms 미만, 부정출발은 아님', () => {
    const st = (ms: number) => ({ game: 'minigames', kind: 'reaction', res: { [ME]: ms }, proxy: {} });
    const line: LogEntry[] = [{ at: 9, kind: 'mres', seats: [ME], n: 1 }];
    expect(after(st(FLASH_MS - 1), line).ids).toEqual(['flash']);
    expect(after(st(FLASH_MS), line).ids).toEqual([]);
    expect(after(st(-1), line).ids).toEqual([]);
    expect(after({ ...st(150), kind: 'mash' }, line).ids).toEqual([]);
  });

  it('수학 천재: 목표 숫자 모드에서 딱 맞추면 (이겨도, 아무도 못 이겨도)', () => {
    const st = { game: 'dice', s: { mode: 'target' }, target: 24, participants: [ME], players: { [ME]: { value: 24 } } };
    expect(after(st, [{ at: 9, kind: 'dwin', seats: [ME], n: 100 }]).ids).toEqual(['math']);
    expect(after({ ...st, players: { [ME]: { value: 23 } } }, [{ at: 9, kind: 'dwin', seats: ['s2'], n: 100 }]).ids).toEqual([]);
    expect(after({ ...st, s: { mode: 'big' } }, [{ at: 9, kind: 'dwin', seats: [ME], n: 100 }]).ids).toEqual([]);
  });
});

describe('기록과 칭호', () => {
  it('횟수를 채우면 업적을 얻고, 한 번만 알린다', () => {
    let p = emptyProgress();
    for (let i = 0; i < 4; i++) {
      const r = addCounts(p, ['bjgod'], 100 + i);
      expect(r.fresh).toEqual([]);
      p = r.p;
    }
    const r = addCounts(p, ['bjgod'], 200);
    expect(r.fresh).toEqual(['bjgod']);
    expect(r.p.got.bjgod).toBe(200);
    expect(addCounts(r.p, ['bjgod'], 300).fresh).toEqual([]);
  });

  it('얻은 칭호만 붙일 수 있다', () => {
    const p = addCounts(emptyProgress(), ['joker'], 5).p;
    expect(withTitle(p, 'joker', 6).title).toBe('joker');
    expect(withTitle(p, 'bjgod', 6).title).toBe('');
    expect(titleText('joker')).toBe('🃏 조커 피해자');
    expect(titleText('없는칭호')).toBe('');
  });

  it('폰 기록과 서버 기록을 합친다: 큰 횟수 · 먼저 얻은 때 · 서버 칭호', () => {
    const server = { ...emptyProgress(), title: 'loan', c: { loan: 3, bjgod: 1 }, got: { loan: 50 } };
    const phone = { ...emptyProgress(), title: 'joker', c: { loan: 1, joker: 1, bjgod: 4 }, got: { loan: 40, joker: 60 } };
    const m = mergeProgress(server, phone);
    expect(m.c).toEqual({ loan: 3, bjgod: 4, joker: 1 });
    expect(m.got).toEqual({ loan: 40, joker: 60 });
    expect(m.title).toBe('loan');
    expect(mergeProgress({ ...server, title: '' }, phone).title).toBe('joker');
  });

  it('서버에서 온 이상한 값은 걸러 낸다 (Firebase 는 빈 칸을 지운다)', () => {
    expect(normalizeProgress(null)).toEqual(emptyProgress());
    expect(normalizeProgress({ v: 1, at: 3, c: { loan: 2, bad: 'x', neg: -1 } }).c).toEqual({ loan: 2 });
  });

  it('업적마다 id 가 다르고, 보안 규칙이 받는 모양이다', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]{1,12}$/);
  });
});

describe('내 코드', () => {
  it('헷갈리는 글자 없이 8자리', () => {
    for (let i = 0; i < 200; i++) {
      const c = newCode();
      expect(c).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    }
    expect(CODE_ALPHABET).not.toMatch(/[01IO]/);
  });
  it('사람이 친 코드를 다듬는다', () => {
    expect(cleanCode('k7qm-4x2b')).toBe('K7QM4X2B');
    expect(cleanCode(' K7QM 4X2B ')).toBe('K7QM4X2B');
    expect(cleanCode('K7QM4X2')).toBeNull();
    expect(cleanCode('K7QM4X2O')).toBeNull();
    expect(formatCode('K7QM4X2B')).toBe('K7QM-4X2B');
  });
});

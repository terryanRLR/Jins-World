// 승자 연출 (오빠 요청 2026-12-22): 단계 문턱 · 모든 게임이 승자와 금액을 맞게 말하는지 · 다시 틀지 않기 · 소리 나는 폰
import { describe, expect, it } from 'vitest';
import {
  BUMP_MAX, FINAL_MIN, FRESH_MS, LOSS_STEPS, READ_MS, WIN_STEPS, chipFlow, levelOf, lossText, showMs, watchWin, winLevel, winShow, type WinShow,
} from '../../src/engine/winShow';
import { LOCAL_GAMES, advance, startLocal, viewOf, type LocalSeat } from '../../src/local/session';
import { GAMES } from '../../src/engine/registry';
import { roundWinners } from '../../src/engine/streak';
import { winVoice } from '../../src/sound/winSound';

describe('승자 연출 · 단계', () => {
  it('문턱: 100 · 250 · 500 · 1000 에서 한 단계씩', () => {
    expect([1, 99, 100, 249, 250, 499, 500, 999, 1000, 13650].map(levelOf)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });
  it('표는 금액 · 길이가 함께 커진다', () => {
    for (let i = 1; i < WIN_STEPS.length; i++) {
      expect(WIN_STEPS[i].from).toBeGreaterThan(WIN_STEPS[i - 1].from);
      expect(WIN_STEPS[i].ms).toBeGreaterThan(WIN_STEPS[i - 1].ms);
      expect(WIN_STEPS[i].level).toBe(i + 1);
    }
  });
  it('가진 것의 반 넘게 벌거나 귀한 족보면 한 단계 위, 하지만 잭팟은 1000 부터', () => {
    expect(winLevel(80, 1000)).toBe(1);
    expect(winLevel(80, 100)).toBe(2);
    expect(winLevel(300, 1000, true)).toBe(4);
    expect(winLevel(900, 100, true)).toBe(BUMP_MAX);
    expect(winLevel(1000, 5000)).toBe(5);
    expect(winLevel(0, 0)).toBe(1);
  });
  it('연출이 끝난 뒤 결과를 볼 시간이 남는다', () => {
    for (const s of WIN_STEPS) for (const r of [4000, 5000, 6000, 7000, 8000]) expect(showMs(s.level, r)).toBeLessThanOrEqual(r - READ_MS);
    expect(showMs(5, 4000)).toBe(4000 - READ_MS);
    expect(showMs(5)).toBe(WIN_STEPS[4].ms);
  });
  it('많이 잃었을 때만 위로한다', () => {
    expect(lossText(40)).toBe('');
    for (const s of LOSS_STEPS) expect(lossText(s.from)).toBe(s.text);
    expect(lossText(99999)).toBe(LOSS_STEPS[0].text);
  });
});

const seats = (n: number): LocalSeat[] => Array.from({ length: n }, (_, i) => ({ id: `S${i}`, name: `n${i}`, face: '🐻', bg: '', color: '', isNpc: true, npcLevel: (['easy', 'normal', 'hard'] as const)[i % 3] }));

/** NPC 끼리 끝까지 돌리면서 결과마다 화면에 넘어가는 것(공개 화면)으로 승자를 뽑는다 */
function playAll(game: string, settings: Record<string, unknown>, seed: number, n = 4) {
  let s = startLocal(game, seats(n), settings, seed);
  const shows: { w: WinShow; st: Record<string, unknown>; full: Record<string, unknown> }[] = [];
  const phases: string[] = [];
  for (let i = 0; i < 60000; i++) {
    const st = viewOf(s, '').state as Record<string, unknown>;
    const w = winShow(st, s.clock);
    if (st.phase === 'result' && !w) phases.push(`${st.round}`);
    if (w && shows[shows.length - 1]?.w.key !== w.key) shows.push({ w, st, full: s.full as unknown as Record<string, unknown> });
    if (st.phase === 'final') break;
    s = advance(s, 250);
  }
  return { shows, silent: phases };
}

const CASES: [string, Record<string, unknown>][] = [
  ...(['big', 'duel', 'greed', 'target', 'guess', 'hand'].map((mode) => ['dice', { mode }]) as [string, Record<string, unknown>][]),
  ['chuiniu', {}], ['chuiniu', { lose: 'dice' }], ['blackjack', {}], ['onecard', { rounds: 3 }], ['thief', { rounds: 3 }], ['liar', {}], ['hula', { rounds: 3 }],
  ['sevenpoker', {}], ['holdem', {}], ['tycoon', {}], ['sevens', { rounds: 3 }], ['yacht', {}], ['minigames', {}],
  ['yut', { pieces: 2 }], ['yut', { mode: 'team', pieces: 2, rounds: 3 }],
  ['chosung', {}], ['jjirit', {}], ['bingo', {}], ['bingo', { size: 3, lines: 1, rounds: 3 }], ['seotda', {}], ['seotda', { deal: 'one', tie: 'split' }], ['relay', {}], ['mafia', { rounds: 3 }], ['dots', { rounds: 3, size: 4 }], ['kart', {}], ['kart', { rounds: 3, laps: 2 }], ['bloom', {}], ['bloom', { rounds: 3, mode: 'field', time: 60 }], ['cockpit', {}], ['cockpit', { time: 60, pace: 'easy' }], ['bunsik', {}], ['bunsik', { shop: 'market', time: 60 }], ['kimjang', {}], ['kimjang', { yard: 'hill', len: 'short', mob: 'hard' }], ['kong', { len: 'short', taste: 'mild' }], ['kong', { taste: 'hot' }], ['tank', { time: 120 }], ['raid', { taste: 'easy' }], ['ring', { time: 120 }], ['ring', { time: 120, side: 'team', mode: 'score' }], ['tank', { time: 120, side: 'team', mode: 'last' }], ['gostop', { rounds: 3 }], ['gostop', { seats: 2 }],
];

describe('승자 연출 · 모든 게임', () => {
  it('폰 하나 모드 게임은 (사람만 하는 라이어 찾기 · 몸으로 말해요 빼고) 빠짐없이 본다', () => {
    expect(LOCAL_GAMES.filter((g) => g !== 'liarfind' && g !== 'bodytalk' && !CASES.some(([x]) => x === g))).toEqual([]);
  });
  for (const [game, set] of CASES) {
    it(`${game} ${JSON.stringify(set)}: 판마다 승자 · 금액이 규칙 코드와 같다`, () => {
      for (const seed of [3, 11]) {
        const { shows, silent } = playAll(game, set, seed);
        expect(silent).toEqual([]); // 결과인데 아무 말이 없는 판이 없다
        const rounds = shows.filter((x) => x.w.kind !== 'final');
        if (game !== 'yacht' && game !== 'relay') expect(rounds.length).toBeGreaterThan(0);
        for (const { w, st, full } of rounds) {
          expect(w.ms).toBeGreaterThanOrEqual(600);
          if (w.kind === 'none') { expect(w.stars).toEqual([]); expect(w.why).not.toBe(''); continue; }
          expect(w.stars.length).toBeGreaterThan(0);
          // 자리 칸에 보이는 숫자와 승자판의 숫자가 같다
          const pay = st.payout as Record<string, number> | undefined;
          if (w.unit === 'chip' && pay) for (const x of w.winners) expect(w.delta[x]).toBe(pay[x]);
          if (w.unit === 'chip') for (const x of w.winners) expect(w.delta[x]).toBeGreaterThan(-1);
          // 연승 불꽃이 세는 승자와 같은 사람 (도둑잡기 · 대부호 · 세븐은 1등만 세어서 뺀다)
          const log = (full.log as { kind: string; seats?: string[]; at: number }[]).filter((e) => e.at <= (full.phaseAt as number));
          const last = [...log].reverse().map((e) => roundWinners(e as never)).find((v) => v !== null);
          if (!['thief', 'tycoon', 'sevens'].includes(game) && (set.mode !== 'greed') && last) expect([...w.winners].sort()).toEqual([...last].sort());
          const f = chipFlow(w);
          for (const x of f.from) expect(w.delta[x]).toBeLessThan(0);
          for (const x of f.to) expect(w.winners).toContain(x);
        }
        const end = shows.find((x) => x.w.kind === 'final');
        if (end) expect(end.w.level).toBeGreaterThanOrEqual(FINAL_MIN);
        expect(new Set(shows.map((x) => x.w.key)).size).toBe(shows.length);
      }
    });
  }
  it('인디언 포커: 이마 카드로 이긴 까닭을 말한다', () => {
    const base = { game: 'indian', phase: 'result', phaseAt: 1000, round: 2, s: { deck: 'full' }, participants: ['a', 'b'], folded: {}, cards: { a: 12, b: 3 }, winners: ['a'], payout: { a: 60, b: -60 }, bank: { a: { n: 1060, debt: 0 }, b: { n: 940, debt: 0 } }, log: [] };
    expect(winShow(base, 1000)).toMatchObject({ kind: 'win', stars: ['a'], why: '이마에 K 🙈', level: 1, delta: { a: 60, b: -60 } });
    expect(winShow({ ...base, folded: { b: true } }, 1000)?.why).toBe('모두 폴드해서');
  });
  it('라이어 찾기: 라이어가 이기면 라이어, 아니면 시민 모두', () => {
    const base = { game: 'liarfind', phase: 'result', phaseAt: 0, round: 1, participants: ['a', 'b', 'c'], reveal: { liar: 'b', word: '사과', liarWord: '', votes: {} }, points: {}, log: [] };
    expect(winShow({ ...base, outcome: 'liar' }, 0)).toMatchObject({ stars: ['b'], unit: 'point', delta: { b: 3 } });
    expect(winShow({ ...base, outcome: 'citizens' }, 0)).toMatchObject({ stars: ['a', 'c'], delta: { a: 1, c: 1 } });
  });
  it('몸으로 말해요: 이긴 편이 모두 1등, 비기면 아무도', () => {
    const base = { game: 'bodytalk', phase: 'final', phaseAt: 0, round: 4, s: { side: 'team' }, participants: ['a', 'b', 'c', 'd'], log: [] };
    expect(winShow({ ...base, points: { a: 7, b: 4, c: 7, d: 4 } }, 0)).toMatchObject({ kind: 'final', stars: ['a', 'c'], unit: 'point' });
  });
  it('연습 주사위: 가장 높은 합', () => {
    const st = { game: 'practice', phase: 'result', phaseAt: 0, round: 1, participants: ['a', 'b'], winners: ['b'], rolls: { a: [1, 2], b: [5, 6] }, scores: { b: 1 }, log: [] };
    expect(winShow(st, 0)).toMatchObject({ kind: 'win', stars: ['b'], unit: 'none', why: '합 11', level: 1 });
    expect(winShow({ ...st, winners: [] }, 0)?.kind).toBe('none');
  });
  it('홀덤에서 판돈을 나누면 split', () => {
    const st = { game: 'holdem', phase: 'result', phaseAt: 0, round: 1, participants: ['a', 'b', 'c'], winners: ['a', 'b'], shown: { a: { name: '투 페어', cat: 2, best: [] } }, payout: { a: 41, b: 40, c: -81 }, bank: { a: { n: 1041, debt: 0 } }, log: [] };
    expect(winShow(st, 0)).toMatchObject({ kind: 'split', why: '투 페어', special: false });
  });
  it('추이니우는 컵을 다 연 순간부터, 결과 단계로 넘어가도 같은 판', () => {
    let s = startLocal('chuiniu', seats(3), {}, 5);
    let openKey = ''; let openAt = 0;
    for (let i = 0; i < 20000 && !openKey; i++) {
      s = advance(s, 100);
      const w = winShow(viewOf(s, '').state, s.clock);
      if (w) { openKey = w.key; openAt = s.clock; expect((s.full as unknown as { phase: string }).phase).toBe('reveal'); expect(s.clock - w.at).toBeLessThan(FRESH_MS); }
    }
    while ((s.full as unknown as { phase: string }).phase === 'reveal') s = advance(s, 100);
    expect(s.clock).toBeGreaterThan(openAt);
    expect(winShow(viewOf(s, '').state, s.clock)?.key).toBe(openKey);
  });
  it('모르는 상태 · 진행 중이면 조용하다', () => {
    expect(winShow(null, 0)).toBeNull();
    expect(winShow({ game: 'holdem', phase: 'bet', phaseAt: 0, log: [] }, 0)).toBeNull();
    for (const g of Object.keys(GAMES)) expect(() => winShow(GAMES[g].normalize({ game: g, phase: 'result' }), 0)).not.toThrow();
  });
});

describe('승자 연출 · 한 번만 튼다', () => {
  const w = { key: 'holdem:1:3', at: 10_000 };
  it('눈앞에서 끝난 판만 튼다', () => {
    expect(watchWin('holdem:1:2', w, 10_200)).toEqual({ seen: w.key, play: true });
    expect(watchWin('', w, 10_200).play).toBe(true);
  });
  it('새로고침 · 다시 들어옴 · 늦게 봄 · 화면 꺼짐 · 같은 판이면 안 튼다', () => {
    expect(watchWin(null, w, 10_100)).toEqual({ seen: w.key, play: false });
    expect(watchWin('holdem:1:2', w, 10_000 + FRESH_MS + 1).play).toBe(false);
    expect(watchWin('holdem:1:2', w, 10_100, true).play).toBe(false);
    expect(watchWin(w.key, w, 10_100).play).toBe(false);
  });
  it('첫 화면이 진행 중이었으면 그 판부터 튼다', () => {
    const a = watchWin(null, null, 9000);
    expect(a).toEqual({ seen: '', play: false });
    expect(watchWin(a.seen, w, 10_100).play).toBe(true);
  });
});

describe('승자 연출 · 어느 폰에서 소리가 나나', () => {
  const w = { kind: 'win' as const, unit: 'chip' as const, winners: ['a'], delta: { a: 600, b: -500, c: -100 } };
  it('한자리 모드: 이긴 사람 폰만 크게, 크게 잃은 사람은 자기 폰에서 살짝', () => {
    expect(winVoice(w, 'a', 'a', true, 250)).toEqual({ main: 'mine', lose: false });
    expect(winVoice(w, 'b', 'a', true, 250)).toEqual({ main: 'off', lose: true });
    expect(winVoice(w, 'c', 'a', true, 250)).toEqual({ main: 'off', lose: false });
  });
  it('한자리 모드에서 NPC 가 이기면 방장 폰(lead)만', () => {
    const n = { ...w, winners: ['npc'], delta: { npc: 600, b: -600 } };
    expect(winVoice(n, 'b', 'c', true, 250).main).toBe('off');
    expect(winVoice(n, 'c', 'c', true, 250).main).toBe('other');
  });
  it('따로 있으면 모두 낸다', () => {
    expect(winVoice(w, 'c', 'a', false, 250).main).toBe('other');
    expect(winVoice(w, 'a', 'a', false, 250).main).toBe('mine');
  });
});

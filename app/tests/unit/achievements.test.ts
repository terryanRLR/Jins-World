// 업적 · 칭호 (설계안 7-1): 해낸 일 세기 · 기록 합치기 · 내 코드
import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, ACH_SHELVES, FLASH_MS, PLAY_GAMES, achById, countOf, newTracker, playedKey, scan, titleText } from '../../src/engine/achievements';
import { GAMES, GAME_LIST } from '../../src/engine/registry';
import type { BaseState, SeatInfo } from '../../src/engine/types';
import { DICE_ICON_ART, MEDAL_ART, GAME_ICON_ART, MINI_ICON_ART } from '../../src/ui/gameIconArt';
import { MORE_ICON_ART, MORE_MINI_ART } from '../../src/ui/moreIconArt';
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
    expect(after(base, [{ at: 9, kind: 'bjres', seats: [ME] }]).ids).toEqual(['champ', 'bjgod']);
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
    expect(after(kai, [{ at: 9, kind: 'cres', seats: [ME, 's2'], n: 3 }]).ids).toEqual(['champ', 'liedet']);
    // 카이를 했지만 진 경우
    expect(after(kai, [{ at: 9, kind: 'cres', seats: ['s2', ME], n: 6 }]).ids).toEqual([]);
    const bluff = { game: 'chuiniu', caller: 's2', bidder: ME, counts: { [ME]: 0, s2: 4 }, players: {} };
    expect(after(bluff, [{ at: 9, kind: 'cres', seats: [ME, 's2'], n: 4 }]).ids).toEqual(['champ', 'bluff']);
    const honest = { ...bluff, counts: { [ME]: 1, s2: 3 } };
    expect(after(honest, [{ at: 9, kind: 'cres', seats: [ME, 's2'], n: 4 }]).ids).toEqual(['champ']);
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

  it('번개손: 반응속도 평균 230ms 미만', () => {
    const st = (ms: number) => ({ game: 'minigames', kind: 'reaction', res: { [ME]: ms }, proxy: {} });
    const line: LogEntry[] = [{ at: 9, kind: 'mres', seats: [ME], n: 1 }];
    const won = ['minichamp', 'champ']; // 1등이기도 하다
    expect(after(st(FLASH_MS - 1), line).ids).toEqual([...won, 'flash']);
    expect(after(st(FLASH_MS), line).ids).toEqual(won);
    expect(after(st(-1), line).ids).toEqual(won);
    expect(after({ ...st(150), kind: 'mash' }, line).ids).toEqual(won);
  });

  it('수학 천재: 목표 숫자 모드에서 딱 맞추면 (이겨도, 아무도 못 이겨도)', () => {
    const st = { game: 'dice', s: { mode: 'target' }, target: 24, participants: [ME], players: { [ME]: { value: 24 } } };
    expect(after(st, [{ at: 9, kind: 'dwin', seats: [ME], n: 100 }]).ids).toEqual(['champ', 'math']);
    expect(after({ ...st, players: { [ME]: { value: 23 } } }, [{ at: 9, kind: 'dwin', seats: ['s2'], n: 100 }]).ids).toEqual([]);
    expect(after({ ...st, s: { mode: 'big' } }, [{ at: 9, kind: 'dwin', seats: [ME], n: 100 }]).ids).toEqual(['champ']);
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

describe('새 칭호 (0.72.0)', () => {
  const line = (kind: string, seats: string[], n?: number): LogEntry => ({ at: 9, kind, seats, ...(n === undefined ? {} : { n }) });
  /** [게임, 줄, 얻는 것] : champ (이긴 판) 은 따로 본다 */
  const got = (game: string, l: LogEntry, more: object = {}) => after({ game, participants: [ME, 's2'], ...more }, [l]).ids.filter((x) => x !== 'champ');

  it('줄에 적힌 자리의 뜻을 헷갈리지 않는다: 한 사람과 당한 사람', () => {
    expect(got('onecard', line('ocatch', [ME, 's2']))).toEqual(['catcher']);
    expect(got('onecard', line('ocatch', ['s2', ME]))).toEqual([]);
    expect(got('liar', line('lcall', ['s2', ME], 1))).toEqual(['wolfboy']);
    expect(got('liar', line('lcall', ['s2', ME], 0))).toEqual([]); // 진짜였다
    expect(got('liar', line('lcall', [ME, 's2'], 1))).toEqual([]);
    expect(got('yut', line('ucatch', [ME, 's2'], 2))).toEqual(['hunter']);
    expect(got('yut', line('ucatch', ['s2', ME], 2))).toEqual([]);
  });
  it('숫자가 뜻인 줄: 윷과 모, 혁명과 되돌리기, 몇 고, 족보, 라이어의 승리', () => {
    expect(got('yut', line('ubig', [ME], 5))).toEqual(['mo']); expect(got('yut', line('ubig', [ME], 4))).toEqual([]);
    expect(got('tycoon', line('dfrev', [ME], 1))).toEqual(['rebel']); expect(got('tycoon', line('dfrev', [ME], 0))).toEqual([]);
    expect([2, 3, 4].map((n) => got('gostop', line('gsgo', [ME], n)))).toEqual([[], ['gogogo'], []]); // 4고까지 가도 3고는 한 번
    expect(got('holdem', line('pbig', [ME], 6))).toEqual(['pokerface']); expect(got('holdem', line('pbig', [ME], 5))).toEqual([]);
    expect(got('liarfind', line('fwin', [ME], 1))).toEqual(['actor']); expect(got('liarfind', line('fwin', [ME], 0))).toEqual([]);
    expect(got('bodytalk', line('bttold', [ME], 5))).toEqual(['mime']); expect(got('bodytalk', line('bttold', [ME], 4))).toEqual([]); expect(got('bodytalk', line('bttold', ['s2'], 9))).toEqual([]); expect(got('bodytalk', line('btwin', ['s2'], 9))).toEqual([playedKey('bodytalk')]);
    expect(got('mafia', line('mfbad', [ME]))).toEqual(['shadow']); expect(got('mafia', line('mfgood', [ME, 's2']))).toEqual(['guard']);
    expect(got('gostop', line('gs:싹쓸이', [ME]))).toEqual(['broom']); expect(got('gostop', line('gs:뻑', [ME]))).toEqual([]);
  });
  it('욕심 주사위 1등만 돼지 저금통, 다른 주사위 놀이는 아니다', () => {
    expect(got('dice', line('dwin', [ME], 50), { s: { mode: 'greed' }, players: {} })).toEqual(['piggy']);
    expect(got('dice', line('dwin', [ME], 50), { s: { mode: 'big' }, players: {} })).toEqual([]);
    expect(got('dice', line('dwin', ['s2'], 50), { s: { mode: 'greed' }, players: {} })).toEqual([]);
    expect(got('dice', line('dwin', [ME, 's2'], 50), { s: { mode: 'greed' }, players: {} })).toEqual([]); // 모두 비김
  });
  it('NPC 가 대신 한 판은 하나도 안 센다', () => {
    for (const l of [line('kartwin', [ME]), line('gswin', [ME], 100), line('final', [])]) expect(after({ game: 'kart', participants: [ME], proxy: { [ME]: true } }, [l]).ids).toEqual([]);
  });
  it('게임을 끝까지 하면 그 게임을 해 본 것으로. 구경한 사람은 아니다', () => {
    expect(after({ game: 'kart', participants: [ME] }, [line('final', [])]).ids).toEqual([playedKey('kart')]);
    expect(after({ game: 'kart', participants: ['s2'] }, [line('final', [])]).ids).toEqual([]);
  });
  it('돌아가며 쉬는 게임: 마지막 판을 쉬었어도 한 판이라도 꼈으면 해 본 것이다', () => {
    const t = newTracker(); const log: LogEntry[] = [{ at: 1, kind: 'round' }];
    scan(t, { game: 'gostop', participants: [ME, 's2', 's3'], log }, ME); expect(scan(t, { game: 'gostop', participants: ['s2', 's3', 's4'], log: [...log, { at: 9, kind: 'final' }] }, ME)).toEqual([playedKey('gostop')]);
  });
  it('여행가 · 박사: 같은 게임을 여러 번 해도 한 가지', () => {
    let p = emptyProgress(); const see = (id: string) => countOf(achById(id)!, p);
    for (let i = 0; i < 30; i++) p = addCounts(p, [playedKey('yut')], i).p;
    expect(see('tourist')).toBe(1);
    const fresh = PLAY_GAMES.flatMap((g, i) => { const r = addCounts(p, [playedKey(g)], 100 + i); p = r.p; return r.fresh; });
    expect(fresh).toEqual(['tourist', 'doctor']);
  });
  it('칭호 부자: 다른 칭호 스무 개. 스무 번째를 얻는 순간 함께', () => {
    let p = emptyProgress(); const ids = ACHIEVEMENTS.filter((a) => !a.from).slice(0, 20);
    ids.forEach((a, i) => { for (let k = 0; k < a.need; k++) { const r = addCounts(p, [a.id], i); p = r.p; if (k === a.need - 1) expect(r.fresh).toEqual(i === 19 ? [a.id, 'rich'] : [a.id]); } });
  });
  it('예전에 얻은 칭호 아홉은 그대로 있다', () => {
    for (const id of ['bjgod', 'greedy', 'liedet', 'bluff', 'joker', 'flash', 'math', 'loan', 'tomato']) expect(achById(id), id).toBeDefined();
  });
  it('저장하는 칸 이름이 안 겹치고 보안 규칙이 받는 모양이다. 모든 게임에 그림이, 모든 등급에 메달이 있다', () => {
    const keys = [...ACHIEVEMENTS.map((a) => a.id), ...PLAY_GAMES.map(playedKey)];
    expect(new Set(keys).size).toBe(keys.length); for (const k of keys) expect(k).toMatch(/^[a-z0-9]{1,12}$/);
    // 시험 중(trial)인 게임은 가족이 못 하니 칭호에서도 뺀다. 공개할 때 PLAY_GAMES 와 칭호에 넣는다
    const trial = GAME_LIST.filter((g) => g.trial).map((g) => g.id); expect([...PLAY_GAMES, ...trial, 'practice'].sort()).toEqual(Object.keys(GAMES).sort());
    for (const g of Object.keys(GAMES)) expect(GAME_ICON_ART[g] ?? MORE_ICON_ART[g], g).toMatch(/^<svg /);
    // 미니게임 고르기의 칸(미니게임 · 섞기)마다 그림이 하나씩. 남는 그림도 없다
    const minis = GAMES.minigames.settingsSchema!.find((d) => d.key === 'pick')!.options.map((o) => String(o.value));
    const miniArt = { ...MORE_MINI_ART, ...MINI_ICON_ART }; expect(Object.keys(miniArt).sort()).toEqual([...minis].sort()); expect(new Set(Object.values(miniArt)).size).toBe(minis.length);
    // 주사위 마당의 모드도
    expect(Object.keys(DICE_ICON_ART).sort()).toEqual(GAMES.dice.settingsSchema!.find((d) => d.key === 'mode')!.options.map((o) => String(o.value)).sort());
    for (const a of ACHIEVEMENTS) { expect(MEDAL_ART[a.tier]).toBeDefined(); expect(MEDAL_ART[-a.tier]).toBeDefined(); expect(ACH_SHELVES.some((h) => h.id === a.shelf), a.id).toBe(true); }
  });
});

describe('진짜 게임을 돌려도 칭호가 세어진다 (NPC 끼리)', () => {
  const seats: SeatInfo[] = ['s1', 's2', 's3', 's4'].map((id) => ({ id, isNpc: true, role: 'player', awayMs: 0, brb: false, npcLevel: 'normal' }));
  /** 게임 하나를 끝까지. 0.5초마다 방처럼 공개 화면만 보고 센다 */
  function play(game: string, settings: object, seed: number) {
    const R = GAMES[game]; let now = 1_800_000_000_000; const ctx = () => ({ now, seats, chips: {} });
    const view = (st: BaseState) => JSON.parse(JSON.stringify(R.publicView(st)));
    let st = R.init({ ...(R.defaultSettings as object), ...settings } as never, ctx(), seed) as BaseState;
    const tr = seats.map(() => newTracker()); const ids = seats.map(() => [] as string[]); let done = false;
    for (let i = 0; i < 12_000 && !done; i++) {
      seats.forEach((x, k) => ids[k].push(...scan(tr[k], view(st), x.id)));
      done = (st as { phase?: string }).phase === 'final'; now += 500; st = (R.tick(st, ctx()) as BaseState | null) ?? st;
    }
    expect(done, `${game} 이 안 끝남`).toBe(true); return ids;
  }
  const CASES: [string, object, string[]][] = [
    ['dice', { mode: 'greed' }, []], ['yacht', {}, []], ['chuiniu', {}, ['liedet']], ['blackjack', {}, []], ['onecard', {}, []], ['thief', {}, ['thiefreg']],
    ['liar', {}, ['wolfboy']], ['hula', {}, []], ['sevenpoker', {}, ['pokerface']], ['holdem', {}, ['pokerface']], ['indian', {}, ['dosa']], ['tycoon', {}, ['jaebeol']], ['sevens', {}, ['lucky7']],
    ['seotda', {}, ['ddaeng']], ['gostop', {}, ['broom']], ['yut', {}, ['mo', 'hunter']], ['bingo', {}, ['bingo']], ['dots', {}, ['landlord']], ['chosung', {}, ['sejong']], ['jjirit', {}, ['soulmate']],
    ['relay', {}, ['telepath']], ['mafia', {}, ['guard', 'shadow']], ['mywords', {}, ['insider']], ['minigames', { pick: 'mash', rounds: 3 }, ['minichamp']], ['kart', {}, ['racer']], ['bunsik', {}, ['boss']], ['kimjang', { yard: 'yard' }, ['jangdok']], ['cockpit', { time: 60 }, ['skipper']], ['kong', { len: 'short', taste: 'mild' }, ['kongking']], ['bloom', {}, ['gardener']], ['tank', { time: 120 }, ['tanker']], ['raid', { taste: 'easy' }, ['slayer']], ['ring', { time: 120 }, ['ringking']],
  ];
  it.each(CASES)('%s', (game, settings, want) => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const ids = play(game, settings, seed * 7919);
      // 끝까지 한 게임은 자리마다 딱 한 번
      for (const list of ids) { expect(list.filter((x) => x === playedKey(game)).length).toBe(1); for (const x of list) { seen.add(x); expect(x.startsWith('p') || achById(x), x).toBeTruthy(); } }
      if (seed >= 2 && want.every((x) => seen.has(x))) break;
    }
    expect(want.filter((x) => !seen.has(x))).toEqual([]);
    // 우당탕 분식집 · 김장독을 지켜라 · 콩알총 대소동 · 거대 대장 토벌은 온 가족이 한편이라 이긴 판으로 안 센다
    if (game !== 'mywords' && game !== 'bunsik' && game !== 'kimjang' && game !== 'cockpit' && game !== 'kong' && game !== 'raid') expect(seen.has('champ')).toBe(true);
  }, 60_000);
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

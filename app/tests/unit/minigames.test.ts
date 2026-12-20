import { describe, expect, it } from 'vitest';
import {
  minigames, MINI_DEFAULTS, INTRO_MS, RESULT_MS, GRACE_MS, ASK_MS, allowedKinds,
  type MiniSettings, type MiniState,
} from '../../src/engine/minigames';
import {
  KINDS, REACTION_FALSE, countShakes, countTaps, judgeNunchi, makeQuiz, quizAnswer, rankBy, reactionResult,
  type MiniKind,
} from '../../src/engine/miniMath';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[], chips?: Ctx['chips']): Ctx => ({ now, seats, chips });
const four = [seat('a'), seat('b'), seat('c'), seat('d')];

function ok(r: ReturnType<typeof minigames.apply>): MiniState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
/** 한 가지 게임으로 시작해서 소개를 넘긴다 */
function go(kind: MiniKind, seats = four, seed = 7, s: Partial<MiniSettings> = {}): MiniState {
  const st = minigames.init({ pick: kind, ...s }, ctx(0, seats), seed);
  expect(st.phase).toBe('intro');
  expect(st.kind).toBe(kind);
  return minigames.tick(st, ctx(INTRO_MS, seats))!;
}
const act = (st: MiniState, who: string, a: Parameters<typeof minigames.apply>[2], now: number, seats = four) =>
  minigames.apply(st, who, a, ctx(now, seats));

describe('미니게임 · 셈', () => {
  it('순위는 같은 값이면 같고, 점수는 나보다 아래인 사람 수', () => {
    expect(rankBy({ a: 3, b: 5, c: 3, d: 1 })).toEqual({ rank: { a: 2, b: 1, c: 2, d: 4 }, pts: { a: 1, b: 3, c: 1, d: 0 } });
  });
  it('반응속도는 초록이 실제로 그려진 때부터 잰다. 초록 전 · 0.1초 안은 부정출발', () => {
    expect(reactionResult(1000, 1250)).toBe(250);
    expect(reactionResult(1700, 1950)).toBe(250); // 화면이 늦게 그려진 폰도 손해가 없다
    expect(reactionResult(null, 900)).toBe(REACTION_FALSE);
    expect(reactionResult(1000, 990)).toBe(REACTION_FALSE);
    expect(reactionResult(1000, 1060)).toBe(REACTION_FALSE);
  });
  it('연타는 1초에 25번(40ms)보다 빠른 것은 무시한다', () => {
    expect(countTaps([0, 100, 200, 300])).toBe(4);
    expect(countTaps([0, 10, 20, 30, 40, 50, 80])).toBe(3);
    expect(countTaps(Array.from({ length: 1000 }, (_, i) => i * 41))).toBe(250);
  });
  it('흔들기는 문턱을 넘었다가 내려와야 다시 센다', () => {
    const s = (t: number, a: number) => ({ t, a });
    expect(countShakes([s(0, 2), s(50, 20), s(100, 25), s(200, 3), s(300, 18), s(320, 2), s(330, 30)])).toBe(2);
  });
  it('눈치게임: 0.3초 안에 같이 누르면 둘 다 탈락, 받은 순서와 상관없다', () => {
    const presses = [{ seat: 'a', at: 1000 }, { seat: 'b', at: 2000 }, { seat: 'c', at: 2200 }, { seat: 'd', at: 3000 }];
    const g = judgeNunchi(presses);
    expect(g).toEqual([
      { n: 1, seats: ['a'], at: 1000, clash: false },
      { n: 2, seats: ['b', 'c'], at: 2000, clash: true },
      { n: 2, seats: ['d'], at: 3000, clash: false },
    ]);
    expect(judgeNunchi([...presses].reverse())).toEqual(g);
    expect(judgeNunchi([{ seat: 'a', at: 0 }, { seat: 'b', at: 299 }, { seat: 'c', at: 598 }])[0].seats).toEqual(['a', 'b', 'c']);
  });
  it('폭탄 문제: 보기 넷 중에 답이 있고, 음수가 없다', () => {
    let rng = 1;
    for (let i = 0; i < 500; i++) {
      const q = makeQuiz(rng);
      rng = q.rng;
      expect(new Set(q.quiz.choices).size).toBe(4);
      expect(q.quiz.choices).toContain(quizAnswer(q.quiz));
      expect(Math.min(...q.quiz.choices)).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('미니게임 · 신호등 반응속도 (설계안 11장 완료 기준: 인터넷 속도와 상관없이 공정)', () => {
  it('결과가 늦게 와도 · 순서가 바뀌어도 잰 시간으로 순위를 매긴다. 부정출발은 꼴찌', () => {
    const play = (delays: Record<string, number>) => {
      let st = go('reaction');
      const ms: Record<string, number> = { a: 310, b: 240, c: 405 };
      expect(minigames.publicView(st)).toHaveProperty('greenAt', st.greenAt);
      // d 는 초록 전에 눌렀다
      st = ok(act(st, 'd', { type: 'result', v: REACTION_FALSE }, st.greenAt - 500));
      // 도착 시각 = 초록 + 잰 시간 + 인터넷 지연. 늦게 온 순서대로 처리한다
      const order = Object.keys(ms).sort((x, y) => (st.greenAt + ms[x] + delays[x]) - (st.greenAt + ms[y] + delays[y]));
      for (const x of order) st = ok(act(st, x, { type: 'result', v: ms[x] }, st.greenAt + ms[x] + delays[x]));
      st = minigames.tick(st, ctx(st.greenAt + 3_000, four))!;
      expect(st.phase).toBe('result');
      return st;
    };
    const fast = play({ a: 0, b: 0, c: 0 });
    const slow = play({ a: 50, b: 2_500, c: 10 }); // b 는 인터넷이 2.5초 느리다
    for (const st of [fast, slow]) {
      expect(st.rank).toEqual({ b: 1, a: 2, c: 3, d: 4 });
      expect(st.pts).toEqual({ b: 3, a: 2, c: 1, d: 0 });
    }
  });
  it('초록 전에는 부정출발만 받고, 마감이 지나면 안 받는다. 안 누른 사람은 꼴찌', () => {
    let st = go('reaction');
    expect(act(st, 'a', { type: 'result', v: 250 }, st.greenAt - 100)).toEqual({ error: '아직 초록이 아니에요' });
    expect(act(st, 'a', { type: 'result', v: 250 }, st.deadline + 1)).toEqual({ error: '시간이 지났어요' });
    st = ok(act(st, 'a', { type: 'result', v: 40 }, st.greenAt + 300)); // 0.1초보다 빠르면 부정출발
    expect(st.res.a).toBe(REACTION_FALSE);
    expect(act(st, 'a', { type: 'result', v: 250 }, st.greenAt + 400)).toEqual({ error: '이미 냈어요' });
    st = ok(act(st, 'b', { type: 'result', v: 500 }, st.greenAt + 600));
    st = minigames.tick(st, ctx(st.deadline, four))!;
    expect(st.rank.b).toBe(1);
    expect(st.rank.a).toBe(2);
    expect(st.rank.c).toBe(2); // 안 누른 사람도 부정출발과 같은 꼴찌
  });
  it('NPC 는 난이도대로 (쉬움 450 · 보통 330 · 어려움 250 근처), 초록 뒤 정해 둔 시각에 낸다', () => {
    const lv: Record<string, number[]> = { easy: [], normal: [], hard: [] };
    for (let seed = 0; seed < 300; seed++) {
      const seats = (['easy', 'normal', 'hard'] as NpcLevel[]).map((l) => seat(l, { isNpc: true, npcLevel: l }));
      let st = go('reaction', seats, seed);
      expect(Object.keys((minigames.publicView(st) as MiniState).res)).toEqual([]); // 미리 정한 결과는 안 보인다
      let now = st.phaseAt;
      while (st.phase === 'go') { now += 100; st = minigames.tick(st, ctx(now, seats)) ?? st; }
      for (const l of Object.keys(lv)) lv[l].push(st.res[l]);
    }
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    expect(avg(lv.easy)).toBeGreaterThan(400);
    expect(avg(lv.normal)).toBeGreaterThan(290);
    expect(avg(lv.normal)).toBeLessThan(370);
    expect(avg(lv.hard)).toBeLessThan(280);
  });
});

describe('미니게임 · 연타왕 · 흔들기왕', () => {
  it('끝난 뒤에 숫자를 내고, 많은 사람이 위. 너무 큰 숫자는 자른다', () => {
    let st = go('mash');
    expect(act(st, 'a', { type: 'result', v: 60 }, st.goAt + 3000)).toEqual({ error: '아직 끝나지 않았어요' });
    st = ok(act(st, 'a', { type: 'result', v: 60 }, st.endAt + 100));
    st = ok(act(st, 'b', { type: 'result', v: 9999 }, st.endAt + 2500)); // 늦게 와도 3초 안이면 받는다
    expect(st.res.b).toBe(250);
    st = ok(act(st, 'c', { type: 'result', v: 60 }, st.endAt + 200));
    expect(act(st, 'd', { type: 'result', v: 70 }, st.endAt + GRACE_MS + 1)).toEqual({ error: '시간이 지났어요' });
    st = minigames.tick(st, ctx(st.deadline, four))!;
    expect(st.rank).toEqual({ b: 1, a: 2, c: 2, d: 4 });
  });
  it('흔들기는 끄면 연속 모드에 안 나온다', () => {
    expect(allowedKinds({ ...MINI_DEFAULTS, shake: 'off' }, 4)).not.toContain('shake');
    expect(allowedKinds(MINI_DEFAULTS, 4)).toEqual(KINDS);
    expect(allowedKinds(MINI_DEFAULTS, 1)).not.toContain('vote'); // 사람이 하나면 투표 · 밸런스는 빼고
  });
});

describe('미니게임 · 눈치게임', () => {
  it('서버가 찍은 시각으로 판정한다. 동시에 누른 둘과 끝까지 못 누른 사람이 탈락', () => {
    let st = go('nunchi');
    const t = st.goAt;
    // 받은 순서: c, b (c 가 늦게 도착했지만 먼저 눌렀다), a, d 는 안 누름
    st = ok(act(st, 'c', { type: 'press', at: t + 1000 }, t + 1400));
    st = ok(act(st, 'b', { type: 'press', at: t + 1150 }, t + 1450)); // c 와 0.15초 차이 → 둘 다 탈락
    st = ok(act(st, 'a', { type: 'press', at: t + 2000 }, t + 2100));
    expect(act(st, 'a', { type: 'press' }, t + 2200)).toEqual({ error: '이미 눌렀어요' });
    expect(minigames.tick(st, ctx(t + 2200, four))).toBeNull(); // 0.3초 동안은 더 기다린다
    st = minigames.tick(st, ctx(t + 2500, four))!;
    expect(st.phase).toBe('result');
    expect(st.rank).toEqual({ a: 1, b: 2, c: 2, d: 2 });
    // 시각을 믿을 수 없으면(미래) 받은 시각으로
    let st2 = go('nunchi');
    st2 = ok(act(st2, 'a', { type: 'press', at: st2.goAt + 99_999 }, st2.goAt + 500));
    expect(st2.presses[0].at).toBe(st2.goAt + 500);
  });
  it('NPC 끼리 해도 끝난다. 어려움은 남이 막 누른 순간을 피해서 덜 부딪힌다', () => {
    const clash: Record<string, number> = { easy: 0, hard: 0 };
    for (const lv of ['easy', 'hard'] as NpcLevel[]) {
      for (let seed = 0; seed < 300; seed++) {
        const seats = [0, 1, 2, 3, 4].map((i) => seat(`${lv}${i}`, { isNpc: true, npcLevel: lv }));
        let st = go('nunchi', seats, seed);
        let now = st.phaseAt;
        while (st.phase === 'go') { now += 500; st = minigames.tick(st, ctx(now, seats)) ?? st; }
        expect(st.phase).toBe('result');
        clash[lv] += judgeNunchi(st.presses).filter((g) => g.clash).length;
      }
    }
    expect(clash.hard).toBeLessThan(clash.easy);
  });
});

describe('미니게임 · 폭탄 돌리기', () => {
  it('맞히면 다음 사람에게, 틀리면 새 문제. 터지면 든 사람이 진다. 터지는 시각은 안 보인다', () => {
    let st = go('bomb');
    expect(st.explodeAt).toBeGreaterThan(st.goAt);
    expect(minigames.publicView(st)).not.toHaveProperty('explodeAt');
    const h = st.holder;
    expect(act(st, st.participants.find((x) => x !== h)!, { type: 'answer', v: 1 }, st.goAt + 100)).toEqual({ error: '폭탄을 든 사람만 답해요' });
    const wrong = st.quiz.choices.find((c) => c !== quizAnswer(st.quiz))!;
    st = ok(act(st, h, { type: 'answer', v: wrong }, st.goAt + 500));
    expect(st.holder).toBe(h);
    st = ok(act(st, h, { type: 'answer', v: quizAnswer(st.quiz) }, st.goAt + 900));
    expect(st.holder).not.toBe(h);
    expect(st.passes).toBe(1);
    const now = st.explodeAt;
    const holder = st.holder;
    st = minigames.tick(st, ctx(now, four))!;
    expect(st.phase).toBe('result');
    expect(st.loser).toBe(holder);
    expect(st.pts[holder]).toBe(0);
    expect(Object.values(st.rank).filter((r) => r === 1)).toHaveLength(3);
  });
  it('NPC 가 들면 스스로 푼다', () => {
    const seats = [seat('a', { isNpc: true, npcLevel: 'hard' }), seat('b', { isNpc: true, npcLevel: 'easy' })];
    let st = go('bomb', seats, 3);
    let now = st.goAt;
    while (st.phase === 'go') { now += 500; st = minigames.tick(st, ctx(now, seats)) ?? st; }
    expect(st.passes).toBeGreaterThan(2);
    expect(['a', 'b']).toContain(st.loser);
  });
});

describe('미니게임 · 우리 가족 투표 · 밸런스 게임', () => {
  const mixed = [seat('a'), seat('b'), seat('c'), seat('n', { isNpc: true, npcLevel: 'hard' })];
  it('NPC 는 안 끼고, 질문을 직접 쓸 수 있고, 누가 누구를 골랐는지는 안 보인다. 가장 많이 뽑힌 사람을 고른 사람이 이긴다', () => {
    let st = go('vote', mixed);
    expect(st.phase).toBe('ask');
    expect(st.participants).toEqual(['a', 'b', 'c']);
    expect(st.question.length).toBeGreaterThan(3);
    expect(act(st, 'n', { type: 'vote', to: 'a' }, 100, mixed)).toEqual({ error: '이번 게임은 사람만 해요' });
    st = ok(act(st, 'b', { type: 'ask', text: '  가장   많이 먹을 사람은?  ' }, st.phaseAt + 2000, mixed));
    expect(st.question).toBe('가장 많이 먹을 사람은?');
    expect(st.phase).toBe('go');
    expect(act(st, 'a', { type: 'vote', to: 'n' }, st.phaseAt + 100, mixed)).toEqual({ error: '이 방 사람만 고를 수 있어요' });
    st = ok(act(st, 'a', { type: 'vote', to: 'c' }, st.phaseAt + 100, mixed));
    st = ok(act(st, 'b', { type: 'vote', to: 'c' }, st.phaseAt + 200, mixed));
    const pub = JSON.stringify(minigames.publicView(st));
    expect(pub).not.toContain('"votes"');
    expect(minigames.privateView(st, 'a')).toEqual({ round: 1, vote: 'c' });
    st = ok(act(st, 'c', { type: 'vote', to: 'a' }, st.phaseAt + 300, mixed));
    st = minigames.tick(st, ctx(st.phaseAt + 400, mixed))!;
    expect(st.phase).toBe('result');
    expect(st.tally).toEqual({ c: 2, a: 1 });
    expect(st.rank).toEqual({ a: 1, b: 1, c: 3 });
  });
  it('질문을 안 바꾸면 시간이 지나 그대로 투표', () => {
    let st = go('vote', mixed);
    st = minigames.tick(st, ctx(st.phaseAt + ASK_MS, mixed))!;
    expect(st.phase).toBe('go');
    expect(st.custom).toBe(false);
  });
  it('밸런스: 적게 고른 쪽이 지고, 같으면 모두 이긴다. 안 고르면 진다', () => {
    let st = go('balance', mixed);
    expect(st.optA).not.toBe('');
    st = ok(act(st, 'a', { type: 'pick', v: 'a' }, st.phaseAt + 100, mixed));
    st = ok(act(st, 'b', { type: 'pick', v: 'b' }, st.phaseAt + 100, mixed));
    st = ok(act(st, 'b', { type: 'pick', v: 'a' }, st.phaseAt + 200, mixed)); // 마감 전에는 바꿀 수 있다
    st = ok(act(st, 'c', { type: 'pick', v: 'b' }, st.phaseAt + 300, mixed));
    st = minigames.tick(st, ctx(st.phaseAt + 400, mixed))!;
    expect(st.tally).toEqual({ a: 2, b: 1 });
    expect(st.rank).toEqual({ a: 1, b: 1, c: 3 });
    let tie = go('balance', mixed, 9);
    tie = ok(act(tie, 'a', { type: 'pick', v: 'a' }, tie.phaseAt + 100, mixed));
    tie = ok(act(tie, 'b', { type: 'pick', v: 'b' }, tie.phaseAt + 100, mixed));
    tie = minigames.tick(tie, ctx(tie.deadline, mixed))!;
    expect(tie.rank).toEqual({ a: 1, b: 1, c: 3 });
  });
});

describe('미니게임 · 연속 모드 · 대리 · 보너스', () => {
  it('무작위 5판 (같은 게임이 붙어 나오지 않음), 총점 1 · 2 · 3등에게 50 · 30 · 10', () => {
    const seats = (['easy', 'normal', 'hard'] as NpcLevel[]).map((l) => seat(l, { isNpc: true, npcLevel: l }));
    let st = minigames.init({}, ctx(0, seats), 42);
    let now = 0;
    for (let i = 0; i < 2000 && st.phase !== 'final'; i++) { now += 500; st = minigames.tick(st, ctx(now, seats)) ?? st; }
    expect(st.phase).toBe('final');
    expect(st.kinds).toHaveLength(5);
    for (let i = 1; i < 5; i++) expect(st.kinds[i]).not.toBe(st.kinds[i - 1]);
    expect(st.kinds.some((k) => k === 'vote' || k === 'balance')).toBe(false); // 사람이 없으면 투표 · 밸런스는 안 나온다
    const sum = Object.values(st.bonus).reduce((a, b) => a + b, 0);
    expect([90, 100, 110, 130, 150]).toContain(sum); // 동점이면 같은 등수 보너스
    for (const x of Object.keys(st.bonus)) expect(st.bank[x].n).toBe(1000 + st.bonus[x]);
    expect(now).toBeLessThan(5 * 60_000); // 한 판 30초 ~ 2분
  });
  it('자리를 비운 사람은 「보통」 NPC 가 대신 한다', () => {
    const seats = [seat('a', { awayMs: 20_000 }), seat('b')];
    let st = go('mash', seats);
    expect(st.proxy.a).toBe(true);
    st = minigames.tick(st, ctx(st.endAt + 400, seats))!;
    expect(st.res.a).toBeGreaterThan(40);
    expect(st.log.some((e) => e.kind === 'proxy')).toBe(true);
  });
  it('NPC 끼리 300게임 총점: 쉬움 < 보통 < 어려움', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    const sum: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    for (let g = 0; g < 300; g++) {
      const order = levels.map((_, i) => levels[(i + g) % 3]);
      const seats = order.map((lv) => seat(lv, { isNpc: true, npcLevel: lv }));
      let st = minigames.init({}, ctx(0, seats), 7000 + g);
      let now = 0;
      for (let i = 0; i < 3000 && st.phase !== 'final'; i++) { now += 500; st = minigames.tick(st, ctx(now, seats)) ?? st; }
      expect(st.phase).toBe('final');
      for (const lv of levels) sum[lv] += st.total[lv];
    }
    expect(sum.easy).toBeLessThan(sum.normal);
    expect(sum.normal).toBeLessThan(sum.hard);
  });
  it('Firebase 를 거쳐도 그대로, 빈칸은 채운다', () => {
    const seats = [seat('a'), seat('b')];
    const st = go('bomb', seats);
    expect(minigames.normalize(JSON.parse(JSON.stringify(st)))).toEqual(st);
    const back = minigames.normalize({ game: 'minigames', s: { rounds: '3' }, phase: 'go' });
    expect(back.presses).toEqual([]);
    expect(back.quiz.choices).toEqual([]);
    expect(back.s.rounds).toBe(3);
    expect(back.s.pick).toBe('series');
    expect(RESULT_MS).toBeGreaterThan(0);
  });
});

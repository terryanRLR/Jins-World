// 라이어 찾기 (오빠 요청 2026-12-21)
import { describe, expect, it } from 'vitest';
import {
  liarfind, LIARFIND_DEFAULTS, CHOICES, CITIZEN_WIN, LIAR_WIN, RESULT_MS, VOTE_MS, WORD_MS, speakerOf, tally,
  type LiarFindAction, type LiarFindSettings, type LiarFindState,
} from '../../src/engine/liarfind';
import { LIAR_TOPICS } from '../../src/data/liarWords';
import { GAMES, catOf } from '../../src/engine/registry';
import { cardsFor, standings } from '../../src/engine/ruleCards';
import { describe as say } from '../../src/ui/summary';
import { roundWinners } from '../../src/engine/streak';
import { LOCAL_GAMES, act, advance, pendingHumans, pendingSeats, startLocal, type LocalSeat, type LocalSession } from '../../src/local/session';
import { isError, type Ctx, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[]): Ctx => ({ now, seats });
const four = [seat('a'), seat('b'), seat('c'), seat('d')];

function ok(r: ReturnType<typeof liarfind.apply>): LiarFindState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
const start = (s: Partial<LiarFindSettings> = {}, seats = four, seed = 7) => liarfind.init(s, ctx(0, seats), seed);
const doIt = (st: LiarFindState, who: string, a: LiarFindAction, now = 1000) => ok(liarfind.apply(st, who, a, ctx(now, four)));
/** 모두 낱말 보고, 모두 설명을 마친다 */
function toVote(st0: LiarFindState): LiarFindState {
  let st = st0;
  for (const x of st.participants) st = doIt(st, x, { type: 'seen' });
  while (st.phase === 'talk') st = doIt(st, speakerOf(st), { type: 'done' });
  return st;
}
function voteAll(st0: LiarFindState, target: (voter: string) => string): LiarFindState {
  let st = st0;
  for (const x of st.participants) st = doIt(st, x, { type: 'vote', seat: target(x) });
  return st;
}

describe('라이어 찾기 · 판', () => {
  it('사람만 참가하고 (NPC 는 쉰다), 세 명이 안 되면 기다린다', () => {
    const st = start({}, [seat('a'), seat('b'), seat('n', { isNpc: true, npcLevel: 'hard' })]);
    expect(st.phase).toBe('wait');
    const s4 = start({}, [...four, seat('n', { isNpc: true })]);
    expect(s4.participants).toEqual(['a', 'b', 'c', 'd']);
    expect(s4.participants).toContain(s4.liar);
  });
  it('모두 같은 낱말, 라이어만 「너는 라이어」. 공개 상태에는 낱말 · 라이어가 없다', () => {
    const st = start();
    expect(st.phase).toBe('word');
    const topic = LIAR_TOPICS.find((t) => t.id === st.topic)!;
    expect(topic.words).toContain(st.word);
    for (const x of st.participants) {
      const p = liarfind.privateView(st, x) as { word: string; liar: boolean };
      if (x === st.liar) expect(p).toMatchObject({ word: '', liar: true });
      else expect(p).toMatchObject({ word: st.word, liar: false });
    }
    const pub = JSON.stringify(liarfind.publicView(st));
    expect(pub).not.toContain(st.word);
    expect((liarfind.publicView(st) as { liar: string }).liar).toBe('');
  });
  it('바보 라이어: 라이어도 같은 주제의 다른 낱말을 받고 라이어인 줄 모른다', () => {
    const st = start({ mode: 'fool' });
    const p = liarfind.privateView(st, st.liar) as { word: string; liar: boolean };
    expect(p.liar).toBe(false);
    expect(p.word).not.toBe(st.word);
    expect(LIAR_TOPICS.find((t) => t.id === st.topic)!.words).toContain(p.word);
  });
  it('모두 봤으면 차례대로 설명, 내 차례만 「다 말했어요」, 바퀴를 다 돌면 투표', () => {
    let st = start({ laps: 2 });
    for (const x of st.participants) st = doIt(st, x, { type: 'seen' });
    expect(st.phase).toBe('talk');
    const first = speakerOf(st);
    expect(isError(liarfind.apply(st, st.order[1], { type: 'done' }, ctx(1000, four)))).toBe(true);
    for (let i = 0; i < 8; i++) st = doIt(st, speakerOf(st), { type: 'done' });
    expect(st.phase).toBe('vote');
    expect(first).toBe(st.order[0]);
    // 다음 판은 다른 사람부터
    expect(start({}, four, 7).order[0]).toBe('a');
  });
  it('라이어가 아닌 사람이 뽑히면 라이어 +3', () => {
    let st = toVote(start());
    const wrong = st.participants.find((x) => x !== st.liar)!;
    st = voteAll(st, (v) => (v === wrong ? st.liar : wrong));
    expect(st.phase).toBe('result');
    expect(st.outcome).toBe('liar');
    expect(st.points[st.liar]).toBe(LIAR_WIN);
    expect(st.reveal?.word).toBe(st.word);
  });
  it('라이어가 뽑히면 보기 8개로 마지막 기회: 맞히면 라이어, 틀리면 나머지 모두 +1', () => {
    let st = toVote(start());
    const liar = st.liar;
    const other = st.participants.find((x) => x !== liar)!;
    st = voteAll(st, (v) => (v === liar ? other : liar));
    expect(st.phase).toBe('guess');
    expect(st.choices).toHaveLength(CHOICES);
    expect(st.choices).toContain(st.word);
    expect((liarfind.publicView(st) as { liar: string }).liar).toBe(liar);
    expect(isError(liarfind.apply(st, other, { type: 'guess', word: st.word }, ctx(1000, four)))).toBe(true);
    const right = doIt(st, liar, { type: 'guess', word: st.word });
    expect(right.outcome).toBe('liar');
    const wrongWord = st.choices.find((w) => w !== st.word)!;
    const wrong = doIt(st, liar, { type: 'guess', word: wrongWord });
    expect(wrong.outcome).toBe('citizens');
    for (const x of st.participants) expect(wrong.points[x]).toBe(x === liar ? 0 : CITIZEN_WIN);
  });
  it('투표가 같으면 아무도 안 뽑혀서 라이어 승리. 투표는 끝날 때까지 누구를 골랐는지 숨긴다', () => {
    expect(tally({ a: 'b', b: 'a' })).toBe('');
    expect(tally({ a: 'b', b: 'c', c: 'b' })).toBe('b');
    let st = toVote(start());
    st = doIt(st, 'a', { type: 'vote', seat: 'b' });
    expect((liarfind.publicView(st) as { votes: Record<string, string> }).votes).toEqual({ a: '?' });
    expect(liarfind.privateView(st, 'a')).toMatchObject({ vote: 'b' });
  });
  it('시간: 낱말은 다 본 것으로, 설명은 다음 사람으로, 투표는 기권, 맞히기는 시민 승', () => {
    let st = start();
    st = liarfind.tick(st, ctx(WORD_MS + 1, four))!;
    expect(st.phase).toBe('talk');
    const t = st.deadline + 1;
    st = liarfind.tick(st, ctx(t, four))!;
    expect(st.speaker).toBe(1);
    while (st.phase === 'talk') st = liarfind.tick(st, ctx(st.deadline + 1, four))!;
    expect(st.phase).toBe('vote');
    st = liarfind.tick(st, ctx(st.phaseAt + VOTE_MS + 1, four))!;
    expect(st.phase).toBe('result');
    expect(st.outcome).toBe('liar');
    st = liarfind.tick(st, ctx(st.phaseAt + RESULT_MS + 1, four))!;
    expect(st.round).toBe(2);
  });
  it('끝나면 점수가 가장 낮은 사람이 룰 카드를 고른다', () => {
    const st = { ...start(), points: { a: 3, b: 1, c: 2, d: 0 } };
    expect(standings(st as never)).toEqual({ a: 3, b: 1, c: 2, d: 0 });
  });
});

describe('라이어 찾기 · 붙는 곳', () => {
  it('파티 탭 · 룰 카드 · 요약 · 연승', () => {
    expect(GAMES.liarfind).toBeDefined();
    expect(catOf('liarfind')).toBe('party');
    const ids = cardsFor('liarfind', LIARFIND_DEFAULTS as unknown as Record<string, unknown>).map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['lf-fool', 'lf-twice']));
    expect(say({ at: 0, kind: 'fwin', seats: ['a'], n: 1 }, { a: '아빠' })).toBe('🕵️ 라이어 아빠 승리!');
    expect(roundWinners({ at: 0, kind: 'fwin', seats: ['a', 'b'] })).toEqual(['a', 'b']);
    for (const t of LIAR_TOPICS) expect(new Set(t.words).size).toBeGreaterThanOrEqual(CHOICES * 2);
  });
  it('폰 하나 모드: 낱말 보기 · 투표는 한 명씩, 설명은 시계로, 끝까지 된다', () => {
    expect(LOCAL_GAMES).toContain('liarfind');
    const human = (id: string): LocalSeat => ({ id, name: id, face: '🐻', bg: '#fff', color: '#fff', isNpc: false });
    const seats = [human('L0'), human('L1'), human('L2'), { ...human('L3'), isNpc: true }];
    let s: LocalSession = startLocal('liarfind', seats, { rounds: 3 }, 5);
    const st = () => s.full as unknown as LiarFindState;
    expect(pendingSeats(s.full).sort()).toEqual(['L0', 'L1', 'L2']);
    for (let i = 0; i < 20_000 && st().phase !== 'final'; i++) {
      const p = pendingHumans(s);
      if (p.length === 0) { s = advance(s, 500); continue; }
      const me = p[0];
      const a = st().phase === 'word' ? { type: 'seen' }
        : st().phase === 'vote' ? { type: 'vote', seat: st().participants.find((x) => x !== me) }
          : { type: 'guess', word: st().choices[0] };
      const r = act(s, me, a);
      if ('error' in r) throw new Error(r.error);
      s = r;
    }
    expect(st().phase).toBe('final');
  });
  it('Firebase 가 빈칸을 지워도 채운다', () => {
    const st = start();
    expect(liarfind.normalize(JSON.parse(JSON.stringify(st)))).toEqual(st);
    const back = liarfind.normalize(JSON.parse(JSON.stringify({ ...st, seen: undefined, votes: undefined, choices: undefined, s: { ...st.s, talk: '30', topic: '없음' } })));
    expect(back.seen).toEqual({});
    expect(back.votes).toEqual({});
    expect(back.choices).toEqual([]);
    expect(back.s.talk).toBe(30);
    expect(back.s.topic).toBe('roulette');
  });
});

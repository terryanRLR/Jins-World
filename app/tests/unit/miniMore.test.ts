// 🧨 폭탄 낱말 돌리기
import { describe, expect, it } from 'vitest';
import { minigames, INTRO_MS, JUDGE_MS, MINI_DEFAULTS, WORD_MAX_MS, allowedKinds, type MiniState } from '../../src/engine/minigames';
import { HUMAN_ONLY, SOLO_KINDS } from '../../src/engine/miniMath';
import { WORD_TOPICS } from '../../src/data/questions';
import { isError, type Ctx, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[]): Ctx => ({ now, seats });
const ok = (r: ReturnType<typeof minigames.apply>): MiniState => {
  if (isError(r)) throw new Error(r.error);
  return r;
};
function go(kind: string, seats: SeatInfo[], seed = 7): MiniState {
  const st = minigames.init({ twist: 'off', pick: kind as never }, ctx(0, seats), seed);
  return minigames.tick(st, ctx(INTRO_MS, seats))!;
}
describe('🧨 폭탄 낱말 돌리기', () => {
  const withNpc = [seat('a'), seat('b'), seat('c'), seat('n', { isNpc: true, npcLevel: 'hard' })];
  const say = (st: MiniState, who: string, text: string, now: number, seats = withNpc) => minigames.apply(st, who, { type: 'word', text }, ctx(now, seats));
  const judge = (st: MiniState, who: string, okv: boolean, now: number, seats = withNpc) => minigames.apply(st, who, { type: 'judge', ok: okv }, ctx(now, seats));
  const others = (st: MiniState) => st.participants.filter((x) => x !== st.holder);

  it('사람만 하고, 주제가 있다', () => {
    const st = go('wordbomb', withNpc);
    expect(HUMAN_ONLY).toContain('wordbomb');
    expect(SOLO_KINDS).not.toContain('wordbomb');
    expect(st.participants).toEqual(['a', 'b', 'c']);
    expect(WORD_TOPICS).toContain(st.topic);
    expect(st.participants).toContain(st.holder);
    expect(minigames.apply(st, 'n', { type: 'judge', ok: true }, ctx(st.goAt, withNpc))).toEqual({ error: '이번 게임은 사람만 해요' });
    expect(allowedKinds(MINI_DEFAULTS, 1)).not.toContain('wordbomb');
    expect(allowedKinds(MINI_DEFAULTS, 2)).toContain('wordbomb');
  });
  it('👍 가 많거나 같으면 다음 사람에게 넘어간다. 심사하는 동안 폭탄 시계는 멈춘다', () => {
    let st = go('wordbomb', withNpc);
    const h = st.holder;
    const [j1, j2] = others(st);
    const boom = st.explodeAt;
    expect(say(st, j1, '사과', st.goAt)).toEqual({ error: '폭탄을 든 사람만 써요' });
    st = ok(say(st, h, '  사과  ', st.goAt + 1000));
    expect(st.word).toBe('사과');
    expect(st.explodeAt).toBe(boom + JUDGE_MS);
    expect(say(st, h, '배', st.goAt + 1100)).toEqual({ error: '심사하고 있어요' });
    expect(judge(st, h, true, st.goAt + 1100)).toEqual({ error: '자기 낱말은 심사하지 않아요' });
    st = ok(judge(st, j1, true, st.goAt + 1200));
    expect(minigames.tick(st, ctx(st.goAt + 1300, withNpc))).toBeNull(); // 아직 한 명 남음
    st = ok(judge(st, j2, false, st.goAt + 1400));
    st = minigames.tick(st, ctx(st.goAt + 1500, withNpc))!;
    expect(st.words).toEqual(['사과']);
    expect(st.passes).toBe(1);
    expect(st.holder).not.toBe(h);
    expect(st.word).toBe('');
    // 이미 나온 낱말은 안 된다
    expect(say(st, st.holder, '사 과', st.goAt + 1600)).toEqual({ error: '벌써 나온 낱말이에요' });
  });
  it('👎 가 많으면 폭탄이 그대로 있고 다시 써야 한다', () => {
    let st = go('wordbomb', withNpc);
    const h = st.holder;
    const [j1, j2] = others(st);
    st = ok(say(st, h, '자동차', st.goAt + 500));
    st = ok(judge(st, j1, false, st.goAt + 600));
    st = ok(judge(st, j2, false, st.goAt + 700));
    st = minigames.tick(st, ctx(st.goAt + 800, withNpc))!;
    expect(st.holder).toBe(h);
    expect(st.words).toEqual([]);
    expect(st.log.some((e) => e.kind === 'mnope' && e.seats?.[0] === h)).toBe(true);
  });
  it('아무도 심사하지 않으면 3초 뒤 통과', () => {
    let st = go('wordbomb', withNpc);
    const h = st.holder;
    st = ok(say(st, h, '바나나', st.goAt + 500));
    expect(minigames.tick(st, ctx(st.goAt + 500 + JUDGE_MS - 1, withNpc))).toBeNull();
    st = minigames.tick(st, ctx(st.goAt + 500 + JUDGE_MS, withNpc))!;
    expect(st.words).toEqual(['바나나']);
    expect(st.holder).not.toBe(h);
  });
  it('터지면 들고 있던 사람이 꼴찌. 터지는 시각은 숨긴다', () => {
    let st = go('wordbomb', withNpc);
    expect(st.explodeAt - st.goAt).toBeLessThanOrEqual(WORD_MAX_MS);
    const pub = minigames.publicView(st) as Record<string, unknown>;
    expect(pub.explodeAt).toBeUndefined();
    const h = st.holder;
    st = minigames.tick(st, ctx(st.explodeAt, withNpc))!;
    expect(st.phase).toBe('result');
    expect(st.loser).toBe(h);
    expect(st.rank[h]).toBe(3);
    expect(st.log.some((e) => e.kind === 'mboom')).toBe(true);
  });
  it('Firebase 를 거쳐도 그대로', () => {
    let st = go('wordbomb', withNpc);
    st = ok(say(st, st.holder, '수박', st.goAt + 500));
    st = ok(judge(st, others(st)[0], true, st.goAt + 600));
    expect(minigames.normalize(JSON.parse(JSON.stringify(st)))).toEqual(st);
    const back = minigames.normalize({ game: 'minigames', phase: 'go' });
    expect(back.words).toEqual([]);
    expect(back.judge).toEqual({});
  });
});

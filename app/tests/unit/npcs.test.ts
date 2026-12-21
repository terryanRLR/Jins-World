// NPC 넣을 때 난이도 고르기 (오빠 요청 2026-12-21)
import { describe, expect, it } from 'vitest';
import { LEVELS, LEVEL_LABEL, NPCS, nextLevel, pickNpc } from '../../src/data/npcs';

describe('NPC 난이도 고르기', () => {
  it('난이도를 안 고르면 예전처럼 안 쓴 첫 성격 · 그 성격의 난이도', () => {
    expect(pickNpc([])).toMatchObject({ npc: 'turtle', level: 'easy' });
    expect(pickNpc(['turtle'])).toMatchObject({ npc: 'owl', level: 'normal' });
  });
  it('고른 난이도는 늘 그대로. 성격은 어울리는 것부터, 없으면 안 쓴 첫 성격', () => {
    expect(pickNpc([], 'hard')).toMatchObject({ npc: 'fox', level: 'hard' });
    expect(pickNpc(['fox'], 'hard')).toMatchObject({ npc: 'turtle', level: 'hard' });
    expect(pickNpc(['turtle'], 'easy')).toMatchObject({ npc: 'rabbit', level: 'easy' });
    for (const l of LEVELS) expect(pickNpc(NPCS.map((n) => n.npc), l).level).toBe(l);
  });
  it('다섯 성격을 다 쓰면 난이도에 어울리는 성격이 또 나온다', () => {
    expect(pickNpc(NPCS.map((n) => n.npc), 'hard').npc).toBe('fox');
  });
  it('난이도 바꾸기는 쉬움 → 보통 → 어려움 → 쉬움, 모르면 보통 다음', () => {
    expect(nextLevel('easy')).toBe('normal');
    expect(nextLevel('normal')).toBe('hard');
    expect(nextLevel('hard')).toBe('easy');
    expect(nextLevel(undefined)).toBe('hard');
    expect(LEVELS.map((l) => LEVEL_LABEL[l])).toEqual(['쉬움', '보통', '어려움']);
  });
});

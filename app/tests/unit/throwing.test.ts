// 던지기 (설계안 5-4)
import { describe, expect, it } from 'vitest';
import {
  BLOCK_TEXT, THROWABLES, THROW_COOLDOWN_MS, npcReaction, throwBlock, throwableOf,
} from '../../src/engine/throwing';
import { achById } from '../../src/engine/achievements';
import { addCounts, emptyProgress } from '../../src/profile/progress';

describe('던지기', () => {
  it('설계안의 다섯 가지를 던진다', () => {
    expect(THROWABLES.map((t) => t.emoji)).toEqual(['🍅', '💖', '💦', '🌸', '🔨']);
    expect(throwableOf('🍅')?.mark).toBe('tomato');
    expect(throwableOf('😂')).toBeUndefined();
  });

  it('나한테 · 빈자리 · 던지기 금지 · 3초 안에 또는 막는다', () => {
    const now = 10_000;
    expect(throwBlock('s1', 's1', {}, 0, now)).toBe('self');
    expect(throwBlock('s1', 's2', undefined, 0, now)).toBe('gone');
    expect(throwBlock('s1', 's2', { noThrow: true }, 0, now)).toBe('blocked');
    expect(throwBlock('s1', 's2', {}, now - THROW_COOLDOWN_MS + 1, now)).toBe('cooldown');
    expect(throwBlock('s1', 's2', {}, now - THROW_COOLDOWN_MS, now)).toBeNull();
    expect(throwBlock('s1', 's2', { isNpc: true }, 0, now)).toBeNull();
    for (const k of Object.keys(BLOCK_TEXT)) expect(BLOCK_TEXT[k as keyof typeof BLOCK_TEXT].length).toBeGreaterThan(0);
  });

  it('NPC 는 토마토를 맞으면 😱, 하트 · 꽃이면 🥰', () => {
    expect(npcReaction('🍅')).toBe('😱');
    expect(npcReaction('🔨')).toBe('😱');
    expect(npcReaction('💖')).toBe('🥰');
    expect(npcReaction('🎉')).toBeNull();
  });

  it('토마토 투수: 토마토 50개를 던지면 얻는다', () => {
    expect(achById('tomato')?.need).toBe(50);
    let p = emptyProgress();
    let fresh: string[] = [];
    for (let i = 0; i < 50; i++) ({ p, fresh } = addCounts(p, ['tomato'], i));
    expect(fresh).toEqual(['tomato']);
    expect(p.got.tomato).toBe(49);
  });
});

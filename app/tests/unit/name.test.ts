import { describe, expect, it } from 'vitest';
import { composeName, displayNames, charCount, suggestParts } from '../../src/profile/name';

describe('이름 만들기', () => {
  it('세 칸을 띄어쓰기로 잇는다', () => {
    expect(composeName({ mod: '번개손', title: '엄마', emoji: '⚡' }, '🐰')).toEqual({ text: '번개손 엄마 ⚡', auto: false });
  });
  it('빈칸은 건너뛴다', () => {
    expect(composeName({ mod: '', title: '엄마', emoji: '' }, '🐰').text).toBe('엄마');
    expect(composeName({ mod: '허풍쟁이', title: '  ', emoji: '🦊' }, '🐰').text).toBe('허풍쟁이 🦊');
    expect(composeName({ mod: '', title: '', emoji: '🐰' }, '🐻').text).toBe('🐰');
  });
  it('셋 다 비우면 아바타 동물 이름을 자동으로 쓴다', () => {
    expect(composeName({ mod: '', title: '', emoji: '' }, '🐰')).toEqual({ text: '토끼', auto: true });
  });
  it('12글자까지만 쓴다 (이모지는 한 글자)', () => {
    const n = composeName({ mod: '치킨 먹고 싶은', title: '우리집 아빠', emoji: '🍗' }, '🐻');
    expect(charCount(n.text)).toBe(12);
  });
  it('🎲 추천은 목록 안에서 고른다', () => {
    const s = suggestParts(() => 0);
    expect(s.mod).toBe('번개손');
    expect(s.emoji).toBe('⚡');
  });
});

describe('방 안에서 보이는 이름', () => {
  it('자동 이름은 늘 숫자가 붙는다', () => {
    const r = displayNames([
      { id: 'a', name: '토끼', auto: true, joinedAt: 1 },
      { id: 'b', name: '토끼', auto: true, joinedAt: 2 },
    ]);
    expect(r).toEqual({ a: '토끼1', b: '토끼2' });
  });
  it('같은 이름은 먼저 온 사람은 그대로, 다음부터 숫자', () => {
    const r = displayNames([
      { id: 'b', name: '엄마', joinedAt: 5 },
      { id: 'a', name: '엄마', joinedAt: 1 },
      { id: 'c', name: '아빠', joinedAt: 3 },
    ]);
    expect(r).toEqual({ a: '엄마', b: '엄마2', c: '아빠' });
  });
  it('직접 쓴 「토끼」와 자동 「토끼」는 서로 안 섞인다', () => {
    const r = displayNames([
      { id: 'a', name: '토끼', joinedAt: 1 },
      { id: 'b', name: '토끼', auto: true, joinedAt: 2 },
    ]);
    expect(r).toEqual({ a: '토끼', b: '토끼1' });
  });
});

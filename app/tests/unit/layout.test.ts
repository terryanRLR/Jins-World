// 화면 모드 (오빠 요청 2026-12-21): 자동 · 세로 · 가로
import { describe, expect, it } from 'vitest';
import { isShort, isWide } from '../../src/ui/layout';

describe('화면 모드', () => {
  it('가로 · 세로를 고르면 화면 크기와 상관없이 그대로', () => {
    expect(isWide('wide', 390, 844)).toBe(true);
    expect(isWide('tall', 1920, 1080)).toBe(false);
  });
  it('자동: 옆으로 길고 폭 700 이상이면 가로 (컴퓨터 · 태블릿 가로 · 폰 눕힘)', () => {
    expect(isWide('auto', 1440, 900)).toBe(true); // 노트북
    expect(isWide('auto', 1180, 820)).toBe(true); // 태블릿 가로
    expect(isWide('auto', 844, 390)).toBe(true); // 폰 눕힘
    expect(isWide('auto', 820, 1180)).toBe(false); // 태블릿 세로
    expect(isWide('auto', 390, 844)).toBe(false); // 폰 세로
    expect(isWide('auto', 640, 360)).toBe(false); // 작은 폰 눕힘은 세로 화면 그대로
  });
  it('키가 낮은 가로는 short (조금 작게)', () => {
    expect(isShort(844, 390)).toBe(true);
    expect(isShort(1440, 900)).toBe(false);
  });
});

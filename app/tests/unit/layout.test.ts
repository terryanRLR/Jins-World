// 화면 모드 (오빠 요청 2026-12-21): 자동 · 세로 · 가로
import { describe, expect, it } from 'vitest';
import { isPhone, isShort, isWide } from '../../src/ui/layout';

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
    expect(isWide('auto', 640, 360)).toBe(true); // 작은 폰 눕힘도 가로 (0.85.0)
    expect(isWide('auto', 540, 330)).toBe(false); // 두 칸으로 나누기엔 좁다
    expect(isWide('auto', 640, 600)).toBe(false); // 좁은 창은 세로 그대로
  });
  it('폰은 세우든 눕히든 폰, 태블릿과 컴퓨터는 아니다', () => {
    for (const [w, h] of [[390, 844], [844, 390], [360, 580], [430, 932]]) expect(isPhone(w, h), `${w}x${h}`).toBe(true);
    for (const [w, h] of [[820, 1180], [1180, 820], [1366, 768], [768, 1024]]) expect(isPhone(w, h), `${w}x${h}`).toBe(false);
  });
  it('키가 낮은 가로는 short (조금 작게)', () => {
    expect(isShort(844, 390)).toBe(true);
    expect(isShort(1440, 900)).toBe(false);
  });
});

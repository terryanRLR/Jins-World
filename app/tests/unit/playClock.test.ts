// 놀이 시계 (ui/mini/playClock.ts): 폰에서 혼자 도는 미니게임이 쉬는 시간에 같이 서나
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

type Clock = typeof import('../../src/ui/mini/playClock');
let C: Clock;

describe('놀이 시계', () => {
  beforeEach(async () => { vi.resetModules(); C = await import('../../src/ui/mini/playClock'); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] }); });
  afterEach(() => { vi.useRealTimers(); });

  it('멈춘 동안 안 가고, 멈췄던 곳부터 이어진다', () => {
    const game = { gap: 0 }; const clock = () => performance.now() - game.gap; // 게임 시계
    const t0 = C.playNow() - clock(); vi.advanceTimersByTime(1_000);
    C.stopPlay(true, clock()); const at = C.playNow(); const g = clock(); expect(C.isStopped()).toBe(true);
    vi.advanceTimersByTime(60_000); expect(C.playNow()).toBe(at); expect(C.toPlay(performance.now())).toBe(at);
    game.gap += 60_000; C.stopPlay(false, clock()); expect(clock()).toBe(g); expect(C.playNow()).toBe(at);
    vi.advanceTimersByTime(500); expect(C.playNow() - clock()).toBeCloseTo(t0, 5);
  });
  it('심판이 조금 먼저 멈췄어도 다시 시작하면 게임 시계와 맞고, 뒤로는 안 간다', () => {
    const a = C.playNow(); vi.advanceTimersByTime(1_000); C.stopPlay(true, 1_000); vi.advanceTimersByTime(9_000);
    C.stopPlay(false, 800); expect(C.playNow()).toBe(a + 1_000); // 심판은 0.2초 앞에서 멈췄다
    vi.advanceTimersByTime(200); expect(C.playNow()).toBeCloseTo(a + 1_000, 5); vi.advanceTimersByTime(300); expect(C.playNow()).toBeCloseTo(a + 1_300, 5);
  });
  it('미뤄 둔 일은 쉬는 동안 기다렸다가 남은 만큼 지나서 한다', () => {
    const f = vi.fn(); C.playLater(f, 1_000); const no = vi.fn(); C.stopLater(C.playLater(no, 300));
    vi.advanceTimersByTime(600); C.stopPlay(true, 600); vi.advanceTimersByTime(30_000); expect(f).not.toHaveBeenCalled();
    C.stopPlay(false, 600); vi.advanceTimersByTime(300); expect(f).not.toHaveBeenCalled(); vi.advanceTimersByTime(250); expect(f).toHaveBeenCalledTimes(1); expect(no).not.toHaveBeenCalled();
  });
  it('미니게임 화면은 진짜 시계를 바로 쓰지 않는다 (쓰면 쉬는 동안 혼자 간다)', () => {
    const dir = new URL('../../src/ui/mini/', import.meta.url);
    for (const f of readdirSync(dir)) if (f !== 'playClock.ts') expect(readFileSync(new URL(f, dir), 'utf8').replace(/^\s*\/\/.*$/gm, ''), f).not.toMatch(/performance\.now|Date\.now/);
  });
});

// 🗺️ × 🎪 판과 돌발 규칙이 같이 나올 때
import { describe, expect, it } from 'vitest';
import { minigames } from '../../src/engine/minigames';
import { BOARD_KINDS, boardCount } from '../../src/engine/mini/boards';
import { TWIST_IDS, clash, twistsFor } from '../../src/engine/mini/twist';
import { shakeScore, tapScore } from '../../src/engine/miniCourse';
import type { MiniKind } from '../../src/engine/miniMath';

const seats = ['a', 'b', 'c'].map((id) => ({ id, isNpc: false, role: 'player' as const, awayMs: 0, brb: false }));
describe('판 × 돌발 규칙', () => {
  it('안 어울리는 짝은 안 나오고, 어느 판에서도 돌발 규칙이 하나는 남는다', () => {
    for (const k of BOARD_KINDS) for (let b = 0; b < boardCount(k); b++) { const list = twistsFor(k, 'normal', 4, b); expect(list).toContain('double'); expect(list.some((x) => clash(x, k, b))).toBe(false); }
    expect(twistsFor('meteor', 'normal', 4, 4)).not.toContain('fast'); expect(twistsFor('meteor', 'normal', 4, 0)).toContain('fast'); expect(twistsFor('bomb', 'normal', 4, 2)).not.toContain('flip');
    let both = 0; for (const k of BOARD_KINDS) for (let s = 1; s < 80; s++) { const st = minigames.init({ pick: k as MiniKind }, { now: 0, seats }, s * 131); if (st.tw) { both++; expect(clash(st.tw as (typeof TWIST_IDS)[number], k, st.bd), `${k} ${st.bd} ${st.tw}`).toBe(false); } } expect(both).toBeGreaterThan(100);
  });
  it('끝까지 피버여도 술래에게 들키면 깎인다', () => {
    const look: [number, number][] = [[2_000, 3_000]]; expect(tapScore([100, 200, 300, 400, 500, 600, 2_500], 'easy', look, true)).toEqual({ v: 7, caught: 1 });
    expect(shakeScore([{ t: 100, a: 30 }, { t: 180, a: 1 }, { t: 500, a: 30 }], 'easy', [], true)).toEqual({ v: 4, caught: 0 });
  });
});

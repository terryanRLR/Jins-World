import { describe, expect, it } from 'vitest';
import {
  opValue, handOf, compareHands, evalExpr, validExpr, allExprs, npcHold, npcExpr, handScore, expectedAfterReroll,
} from '../../src/engine/diceMath';
import { rngNext } from '../../src/engine/rng';

describe('계산법', () => {
  it('합 · 곱 · 합×곱 · 차', () => {
    expect(opValue('sum', [3, 5])).toBe(8);
    expect(opValue('prod', [3, 5])).toBe(15);
    expect(opValue('sumprod', [3, 5])).toBe(120);
    expect(opValue('range', [2, 6, 4])).toBe(4);
  });
});

describe('족보', () => {
  it('세 개 > 연속 > 한 쌍 > 합', () => {
    const order = [[1, 1, 1], [4, 5, 6], [1, 2, 3], [6, 6, 1], [2, 2, 6], [6, 5, 3]].map(handOf);
    for (let i = 0; i < order.length - 1; i++) expect(compareHands(order[i], order[i + 1])).toBeGreaterThan(0);
  });
  it('같은 족보는 숫자로, 완전히 같으면 0', () => {
    expect(compareHands(handOf([3, 3, 5]), handOf([3, 5, 3]))).toBe(0);
    expect(compareHands(handOf([3, 3, 6]), handOf([3, 3, 5]))).toBeGreaterThan(0);
    expect(handOf([2, 4, 3]).label).toBe('연속 2-3-4');
  });
});

describe('목표 숫자 식', () => {
  it('× 를 먼저 계산한다', () => {
    expect(evalExpr([2, '+', 3, '×', 4])).toBe(14);
    expect(evalExpr([6, '−', 2, '−', 1])).toBe(3);
    expect(evalExpr([2, '+'])).toBeNull();
  });
  it('주사위를 모두 한 번씩만 써야 한다', () => {
    expect(validExpr([5, '×', 2], [2, 5])).toBe(true);
    expect(validExpr([5, '×', 5], [2, 5])).toBe(false);
    expect(validExpr([5], [2, 5])).toBe(false);
    expect(validExpr([5, '÷' as never, 2], [2, 5])).toBe(false);
  });
  it('식 목록은 순서 × 기호를 다 만든다', () => {
    expect(allExprs([1, 2, 3])).toHaveLength(6 * 9);
  });
});

describe('NPC 는 어려울수록 잘한다', () => {
  function play(level: 'easy' | 'normal' | 'hard', score: (d: number[]) => number, n: number, games = 1500) {
    let rng = 12345;
    let total = 0;
    for (let g = 0; g < games; g++) {
      let dice: number[] = [];
      for (let i = 0; i < n; i++) { const r = rngNext(rng); rng = r.state; dice.push(1 + Math.floor(r.value * 6)); }
      for (let left = 1; left > 0; left--) {
        const h = npcHold(dice, score, level, rng);
        rng = h.rng;
        if (!h.keep) break;
        dice = dice.map((d, i) => { if (h.keep![i]) return d; const r = rngNext(rng); rng = r.state; return 1 + Math.floor(r.value * 6); });
      }
      total += score(dice);
    }
    return total / games;
  }
  it('큰 수 (곱, 주사위 2개)', () => {
    const s = (d: number[]) => opValue('prod', d);
    const [e, nn, h] = (['easy', 'normal', 'hard'] as const).map((l) => play(l, s, 2));
    expect(nn).toBeGreaterThan(e);
    expect(h).toBeGreaterThanOrEqual(nn - 0.2);
  });
  it('족보 (주사위 3개)', () => {
    const [e, nn, h] = (['easy', 'normal', 'hard'] as const).map((l) => play(l, handScore, 3));
    expect(nn).toBeGreaterThan(e);
    expect(h).toBeGreaterThan(nn);
  });
  it('평균 계산: 아무것도 안 남기고 다시 굴리면 합의 평균은 7', () => {
    expect(expectedAfterReroll([1, 1], [false, false], (d) => d[0] + d[1])).toBeCloseTo(7);
  });
  it('어려움 NPC 는 목표 숫자를 가장 가깝게 만든다', () => {
    const { expr } = npcExpr([3, 4, 5], 23, 'hard', 1);
    expect(evalExpr(expr)).toBe(23); // 3+4×5
  });
});

describe('어려움 NPC: 남의 주사위를 안 보고 이길 확률로', async () => {
  const { npcAim, opValue } = await import('../../src/engine/diceMath');
  const sum = (d: number[]) => opValue('sum', d);
  it('주사위 하나: 상대가 많을수록 더 큰 눈을 노린다', () => {
    expect(npcAim([3], sum, 'big:sum', 1, 1, 1)).toEqual([false]);
    expect(npcAim([5], sum, 'big:sum', 1, 1, 1)).toBeNull();
    expect(npcAim([4], sum, 'big:sum', 1, 4, 1)).toEqual([false]);
    expect(npcAim([6], sum, 'big:sum', 1, 7, 1)).toBeNull();
  });
  it('주사위 둘: 6 은 남기고 작은 것만 다시', () => {
    expect(npcAim([6, 1], sum, 'big:sum', 1, 3, 1)).toEqual([true, false]);
    expect(npcAim([1, 6], sum, 'big:sum', 2, 3, 2)).toEqual([false, true]);
  });
});

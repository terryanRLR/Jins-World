import { describe, expect, it } from 'vitest';
import { rngNext, rollDie, shuffle } from '../../src/engine/rng';

describe('시드 난수', () => {
  it('같은 시드면 같은 순서', () => {
    const a = [rngNext(42)]; const b = [rngNext(42)];
    for (let i = 0; i < 10; i++) { a.push(rngNext(a[i].state)); b.push(rngNext(b[i].state)); }
    expect(a).toEqual(b);
  });
  it('주사위는 1~6만, 모든 눈이 나온다', () => {
    let s = 7; const seen = new Set<number>();
    for (let i = 0; i < 600; i++) { const r = rollDie(s); s = r.state; seen.add(r.value); }
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it('섞기는 같은 카드를 그대로 갖고 순서만 바꾼다', () => {
    const deck = Array.from({ length: 54 }, (_, i) => i);
    const r = shuffle(deck, 123);
    expect([...r.items].sort((x, y) => x - y)).toEqual(deck);
    expect(r.items).not.toEqual(deck);
  });
});

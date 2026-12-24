import { describe, expect, it } from 'vitest';
import { GAMES, GAME_CATS, GAME_LIST, catOf, catsWithGames } from '../../src/engine/registry';
import { LOCAL_GAMES } from '../../src/local/session';

describe('대기실 게임 묶음 (확장안 3-1 · 5-1)', () => {
  it('모든 게임이 목록에 있고, 묶음 · 한 줄 설명이 있다', () => {
    expect(Object.keys(GAMES).sort()).toEqual(GAME_LIST.map((g) => g.id).sort());
    const cats = GAME_CATS.map((c) => c.id);
    for (const g of GAME_LIST) {
      expect(cats, g.id).toContain(g.cat);
      expect(g.blurb.length, g.id).toBeGreaterThan(0);
    }
  });
  it('묶음 다섯이 다 보이고, 게임이 없는 묶음은 탭이 안 보인다', () => {
    expect(catsWithGames().map((c) => c.id)).toEqual(['dice', 'card', 'mini', 'party', 'board']);
    expect(catsWithGames(['yut', 'dice']).map((c) => c.id)).toEqual(['dice', 'board']);
  });
  it('시험 중인 게임은 ?try 로 연 폰의 목록에만 있고, 규칙은 모든 폰이 안다', () => {
    const trial = GAME_LIST.filter((g) => g.trial); for (const g of trial) expect(GAMES[g.id], g.id).toBeDefined(); expect(catsWithGames(['kart']).length).toBe(GAME_LIST.find((g) => g.id === 'kart')!.trial ? 0 : 1); expect(catsWithGames(['kart'], true).map((c) => c.id)).toEqual(['mini']);
  });
  it('카드게임은 카드 탭, 주사위는 주사위 탭', () => {
    expect(['blackjack', 'onecard', 'thief', 'liar'].map(catOf)).toEqual(['card', 'card', 'card', 'card']);
    expect(['dice', 'chuiniu', 'practice'].map(catOf)).toEqual(['dice', 'dice', 'dice']);
    expect(catOf('minigames')).toBe('mini');
    expect(catOf('없는게임')).toBe('dice');
  });
  it('폰 하나 모드는 할 수 있는 게임이 든 탭만', () => {
    const cats = catsWithGames(LOCAL_GAMES).map((c) => c.id);
    expect(cats).toEqual(['dice', 'card', 'mini', 'party', 'board']);
    expect(catsWithGames(['minigames']).map((c) => c.id)).toEqual(['mini']);
  });
});

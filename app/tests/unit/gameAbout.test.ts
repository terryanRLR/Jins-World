import { describe, expect, it } from 'vitest';
import { DICE_ABOUT, GAME_ABOUT, MINI_ABOUT, type About, type AboutLine } from '../../src/data/gameAbout';
import { MODE_INFO } from '../../src/engine/dice';
import { HUMAN_ONLY, KINDS } from '../../src/engine/miniMath';
import { GAMES, GAME_LIST, aboutOf } from '../../src/engine/registry';
import { localRuleRows, picksGame, ruleRows } from '../../src/ui/lobbyRules';
import { lookAt } from '../../src/ui/About';

const lines: [string, About][] = [...Object.entries(GAME_ABOUT), ...Object.entries(DICE_ABOUT), ...Object.entries(MINI_ABOUT)];

describe('게임 설명 (가족 피드백: 제목만으로는 잘 모르겠다)', () => {
  it('모든 게임 · 미니게임 · 주사위 놀이에 설명이 있고, 없는 게임의 설명은 없다', () => {
    expect(Object.keys(GAME_ABOUT).sort()).toEqual(GAME_LIST.map((g) => g.id).sort());
    expect(Object.keys(MINI_ABOUT).sort()).toEqual(['series', 'race', 'battle', ...KINDS].sort());
    expect(Object.keys(DICE_ABOUT).sort()).toEqual(Object.keys(MODE_INFO).sort());
    expect(aboutOf('golf')).toBeUndefined();
  });
  it('짧고, 문장으로 끝난다', () => {
    for (const [id, a] of lines) {
      expect(a.play.length, id).toBeGreaterThan(15);
      expect(a.play.length, id).toBeLessThanOrEqual(85);
      expect(a.win.length, id).toBeLessThanOrEqual(60);
      for (const t of [a.play, a.win]) expect(t, id).toMatch(/[요다!]\.?$/);
    }
    for (const [id, a] of [...Object.entries(DICE_ABOUT), ...Object.entries(MINI_ABOUT)] as [string, AboutLine][]) {
      expect(a.blurb.length, id).toBeLessThanOrEqual(22);
      expect(a.blurb, id).not.toBe(a.play);
    }
  });
  it('사람만 하는 미니게임은 그렇다고 적혀 있다', () => {
    const noted = Object.entries(MINI_ABOUT as Record<string, AboutLine>).filter(([, a]) => a.note).map(([id]) => id);
    expect(noted.sort()).toEqual([...HUMAN_ONLY].sort());
  });
  it('게임을 고르는 스위치는 둘뿐이고, 칸마다 그림과 이름을 나눌 수 있다', () => {
    const found = Object.entries(GAMES).flatMap(([id, g]) => (g.settingsSchema ?? []).filter(picksGame).map((d) => `${id}.${d.key}`));
    expect(found.sort()).toEqual(['dice.mode', 'minigames.pick']);
    for (const [game, key] of [['dice', 'mode'], ['minigames', 'pick']]) {
      for (const o of ruleRows(game, {}).find((r) => r.def.key === key)!.def.options) expect(o.label).toMatch(/^[^\s가-힣]+ [가-힣]/);
    }
    expect(localRuleRows('minigames', {}).filter((r) => picksGame(r.def)).length).toBe(1);
  });
  it('가리키는 칸 → 물어본 칸 → 고른 칸 순서로 보인다', () => {
    expect(lookAt('a', 'b', 'c')).toBe('a');
    expect(lookAt(null, 'b', 'c')).toBe('b');
    expect(lookAt(null, null, 'c')).toBe('c');
  });
});

import { describe, expect, it } from 'vitest';
import { GAME_LIST, GAMES } from '../../src/engine/registry';
import { SOLO_KINDS } from '../../src/engine/miniMath';
import { localRuleRows, ruleRows } from '../../src/ui/lobbyRules';

describe('대기실 규칙 한눈에 보기', () => {
  it('아무것도 안 바꾸면 모든 게임에서 「바뀜」 표시가 없고 글자가 다 있다', () => {
    for (const g of GAME_LIST) {
      for (const r of ruleRows(g.id, {})) {
        expect(r.changed, `${g.id}.${r.def.key}`).toBe(false);
        expect(r.def.options.some((o) => o.value === r.value && o.label === r.text), `${g.id}.${r.def.key}`).toBe(true);
      }
    }
  });
  it('바꾼 스위치만 표시한다', () => {
    const d = GAMES.onecard.settingsSchema![0];
    const other = d.options.find((o) => o.value !== ruleRows('onecard', {})[0].value)!;
    const rows = ruleRows('onecard', { [d.key]: other.value });
    expect(rows.filter((r) => r.changed).map((r) => r.def.key)).toEqual([d.key]);
    expect(rows[0].text).toBe(other.label);
  });
  it('다른 스위치에 따라 숨는 줄은 빼고, 한 열쇠는 한 줄만 나온다', () => {
    for (const mode of ['big', 'guess', 'target', 'hand', 'duel', 'greed']) {
      const keys = ruleRows('dice', { mode }).map((r) => r.def.key);
      expect(new Set(keys).size, mode).toBe(keys.length);
    }
    expect(ruleRows('dice', { mode: 'greed' }).some((r) => r.def.key === 'goal')).toBe(true);
    expect(ruleRows('dice', { mode: 'big' }).some((r) => r.def.key === 'goal')).toBe(false);
  });
  it('모르는 게임이면 빈 목록', () => { expect(ruleRows('nope', {})).toEqual([]); });
  it('폰 하나 모드: 뜻 없는 스위치를 빼고, 미니게임은 한 명씩 되는 것만', () => {
    for (const [game, key] of [['onecard', 'call'], ['thief', 'peek'], ['liar', 'callers'], ['hula', 'thanks']]) {
      expect(ruleRows(game, {}).some((r) => r.def.key === key), game).toBe(true);
      expect(localRuleRows(game, {}).some((r) => r.def.key === key), game).toBe(false);
    }
    const pick = localRuleRows('minigames', {}).find((r) => r.def.key === 'pick')!;
    expect(pick.def.options.map((o) => o.value).sort()).toEqual(['series', ...SOLO_KINDS].sort());
  });
});

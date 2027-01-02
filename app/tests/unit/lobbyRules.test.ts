import { describe, expect, it } from 'vitest';
import { GAME_LIST, GAMES } from '../../src/engine/registry';
import { SOLO_KINDS } from '../../src/engine/miniMath';
import { lobbyReady, localRuleRows, ruleRows } from '../../src/ui/lobbyRules';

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

describe('누구의 준비를 기다리나', () => {
  const humans: [string, { ready?: boolean }][] = [['a', {}], ['b', { ready: true }], ['c', {}]];
  it('다 있으면 준비 안 한 사람을 기다린다 (시작을 누르는 나 · 방장은 빼고)', () => {
    expect(lobbyReady(humans, {}, 'a', 'a')).toEqual({ here: ['a', 'b', 'c'], gone: [], notReady: ['c'], waiting: ['c'] });
    expect(lobbyReady(humans, {}, 'b', 'a')).toMatchObject({ notReady: ['a', 'c'], waiting: ['c'] });
  });
  it('자리를 비운 사람은 준비를 했든 안 했든 안 기다린다. 돌아오면 다시 기다린다', () => {
    expect(lobbyReady(humans, { c: true }, 'a', 'a')).toEqual({ here: ['a', 'b'], gone: ['c'], notReady: [], waiting: [] });
    expect(lobbyReady(humans, { b: true, c: true }, 'a', 'a')).toMatchObject({ gone: ['b', 'c'], notReady: [] });
    expect(lobbyReady(humans, { c: false }, 'a', 'a')).toMatchObject({ gone: [], notReady: ['c'] });
  });
  it('방장이던 폰이 꺼져도 새 방장이 시작할 수 있고, 내 폰은 늘 있는 사람이다', () => {
    expect(lobbyReady(humans, { a: true, c: true }, 'b', 'b')).toMatchObject({ here: ['b'], gone: ['a', 'c'], notReady: [] });
    expect(lobbyReady(humans, { a: true }, 'a', 'a')).toMatchObject({ here: ['a', 'b', 'c'], gone: [] });
  });
});

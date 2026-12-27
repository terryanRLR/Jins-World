// 폰의 게임 고르기 목록 (0.85.0): 빠진 게임이 없는지, 한 번에 골라지는지, 찾기가 되는지
import { describe, expect, it } from 'vitest';
import { GAME_CATS, GAME_LIST, GAMES } from '../../src/engine/registry';
import { gameEntries, keyOf, PICK_KEY, search } from '../../src/ui/catalog';

const all = gameEntries({ trial: true });
describe('폰의 게임 고르기 목록', () => {
  it('모든 게임이 있고, 미니게임과 주사위 놀이는 하나하나 펼쳐진다', () => {
    for (const g of GAME_LIST) expect(all.some((e) => e.game === g.id), g.id).toBe(true);
    for (const [game, key] of Object.entries(PICK_KEY)) {
      const def = GAMES[game].settingsSchema!.find((d) => d.key === key)!;
      expect(all.filter((e) => e.game === game).map((e) => e.set!.value).sort()).toEqual(def.options.map((o) => String(o.value)).sort());
    }
    expect(new Set(all.map((e) => e.key)).size).toBe(all.length);
  });
  it('칸마다 이름과 한 줄 설명, 자세한 설명이 있다', () => {
    for (const e of all) { expect(e.title, e.key).toBeTruthy(); expect(e.blurb, e.key).toBeTruthy(); expect(e.about?.play, e.key).toBeTruthy(); expect(e.about?.win, e.key).toBeTruthy(); expect(GAME_CATS.some((c) => c.id === e.cat), e.key).toBe(true); }
  });
  it('미니게임 갈래의 짧은 이름이 겹치지 않는다', () => {
    const m = new Map(all.filter((e) => e.cat === 'mini').map((e) => [e.shelf, e.shelfShort]));
    expect(new Set(m.values()).size).toBe(m.size); for (const s of m.values()) expect(s.length).toBeLessThanOrEqual(4);
  });
  it('지금 고른 것의 열쇠가 언제나 목록에 있다', () => {
    for (const g of GAME_LIST) expect(all.some((e) => e.key === keyOf(g.id)), g.id).toBe(true);
    expect(keyOf('minigames', { pick: 'golf' })).toBe('minigames:golf'); expect(keyOf('onecard', { pick: 'golf' })).toBe('onecard');
  });
  it('찾기: 이름 한 글자 · 초성 · 설명', () => {
    expect(search(all, '골프')[0].key).toBe('minigames:golf');
    expect(search(all, 'ㅋㅌ').some((e) => e.key === 'kart')).toBe(true);
    expect(search(all, 'ㅇㅋㄷ')[0].key).toBe('onecard');
    expect(search(all, ' ')).toEqual([]); expect(search(all, '없는게임이름')).toEqual([]);
  });
  it('폰 하나 모드는 한 명씩 되는 것만', () => {
    const solo = gameEntries({ only: ['onecard', 'minigames'], solo: true });
    expect(solo.every((e) => e.game === 'onecard' || e.game === 'minigames')).toBe(true);
    expect(solo.some((e) => e.key === 'minigames:golf')).toBe(true); expect(solo.some((e) => e.key === 'minigames:vote')).toBe(false);
  });
});

// 효과음을 숫자로 그려서 잰다: 찢어지지 않나 · 크기 차례가 맞나 · 너무 길지 않나.
import { describe, expect, it } from 'vitest';
import type { Moment, ShoutKind } from '../../src/engine/moments';
import { SHOUT_WORD } from '../../src/engine/moments';
import { hears, shakeInHand, soundOf, tick } from '../../src/sound/playSound';
import { playWin } from '../../src/sound/winSound';
import { measure } from './fakeAudio';

const m = (x: Partial<Moment>): Moment => ({ cue: 'place', loud: 1, at: 0, ...x });
const P = ['a', 'b', 'c', 'd', 'e'];
const SMALL: Partial<Moment>[] = [
  { cue: 'deal', seats: P, n: 7 }, { cue: 'draw', n: 1 }, { cue: 'place', n: 1 }, { cue: 'fold' }, { cue: 'sweep' }, { cue: 'aim' }, { cue: 'chips', n: 3 },
  { cue: 'knock' }, { cue: 'coin' }, { cue: 'bid', n: 5 }, { cue: 'spin' }, { cue: 'good' }, { cue: 'shuffle' },
];
const MIDDLE: Partial<Moment>[] = [
  { cue: 'shuffle' }, { cue: 'flip', n: 1 }, { cue: 'pair', cards: [1, 2] }, { cue: 'push', n: 8 }, { cue: 'roll', dice: [1, 2] }, { cue: 'roll', dice: [1, 2, 3, 4, 5] }, { cue: 'shake' },
  { cue: 'open', n: 3 }, { cue: 'strike', n: 5 }, { cue: 'block' }, { cue: 'bust' }, { cue: 'out' }, { cue: 'last' }, { cue: 'draw', n: 7 },
];
const kinds = Object.keys(SHOUT_WORD) as ShoutKind[];
const small = SMALL.map((x) => ({ x, r: measure(() => { soundOf(m({ ...x, loud: 1 }), true); }) }));
const middle = MIDDLE.map((x) => ({ x, r: measure(() => { soundOf(m({ ...x, loud: 2 }), true); }) }));
const shouts = kinds.map((k) => ({ x: k, r: measure(() => { soundOf(m({ cue: 'shout', loud: 3, shout: k }), true); }) }));
const wins = ([1, 2, 3, 4, 5] as const).map((l) => measure(() => { playWin(l, { main: 'mine', lose: false }); }, 4));
const mean = (a: { r: { loud: number } }[]) => a.reduce((s, v) => s + v.r.loud, 0) / a.length;

describe('효과음', () => {
  it('모두 들리고, 아무것도 찢어지지 않는다', () => {
    for (const { x, r } of [...small, ...middle, ...shouts]) {
      expect(r.peak, JSON.stringify(x)).toBeGreaterThan(0.04);
      expect(r.peak, JSON.stringify(x)).toBeLessThan(0.95);
    }
    for (const r of wins) expect(r.peak).toBeLessThan(0.95);
  });

  it('가벼운 동작 < 눈에 띄는 일 < 외침 < 대박 · 잭팟', () => {
    expect(mean(small) * 1.4).toBeLessThan(mean(middle));
    expect(mean(middle) * 1.4).toBeLessThan(mean(shouts));
    // 어떤 외침도 가장 큰 가벼운 소리보다 크고, 잭팟보다 작다
    const top = Math.max(...small.map((v) => v.r.loud));
    for (const { x, r } of shouts) { expect(r.loud, x).toBeGreaterThan(top * 1.2); expect(r.loud, x).toBeLessThan(wins[4].loud * 0.85); expect(r.loud, x).toBeLessThan(wins[3].loud); }
    for (let i = 1; i < 5; i++) expect(wins[i].loud).toBeGreaterThan(wins[i - 1].loud * 0.98);
  });

  it('자주 나는 소리는 짧다', () => {
    for (const { x, r } of small) expect(r.len, JSON.stringify(x)).toBeLessThan(0.95);
    for (const { x, r } of [...middle, ...shouts]) expect(r.len, JSON.stringify(x)).toBeLessThan(1.15);
    expect(measure(() => { shakeInHand(); }).len).toBeLessThan(0.4);
    expect(measure(() => { tick(3); }).len).toBeLessThan(0.1);
  });

  it('한꺼번에 겹쳐도 찢어지지 않는다', () => {
    const r = measure(() => { playWin(5, { main: 'mine', lose: true }); for (const k of ['kai', 'joker', 'boom'] as const) soundOf(m({ cue: 'shout', loud: 3, shout: k }), true); for (let i = 0; i < 4; i++) soundOf(m({ cue: 'roll', loud: 2, dice: [1, 2, 3] }), true); });
    expect(r.peak).toBeLessThan(0.99);
  });

  it('남이 한 일은 작게, 외침은 누가 해도 같다', () => {
    const a = measure(() => { soundOf(m({ cue: 'push', loud: 2, n: 8, seat: 'a' }), true); }).loud; const b = measure(() => { soundOf(m({ cue: 'push', loud: 2, n: 8, seat: 'a' }), false); }).loud;
    expect(b).toBeLessThan(a * 0.85);
    const c = measure(() => { soundOf(m({ cue: 'shout', loud: 3, shout: 'onecard', seat: 'a' }), true); }).loud; const d = measure(() => { soundOf(m({ cue: 'shout', loud: 3, shout: 'onecard', seat: 'a' }), false); }).loud;
    expect(Math.abs(c - d)).toBeLessThan(c * 0.1);
  });

  it('한자리 모드에서는 일마다 폰 한 대에서만 난다', () => {
    const human = (x: string) => x !== 'npc'; const phones = ['a', 'b', 'c'];
    const who = (seat: string | undefined, together: boolean) => phones.filter((p) => hears({ seat }, p, together, human, 'a'));
    expect(who('b', true)).toEqual(['b']); expect(who('npc', true)).toEqual(['a']); expect(who(undefined, true)).toEqual(['a']); expect(who('b', false)).toEqual(phones);
  });
});

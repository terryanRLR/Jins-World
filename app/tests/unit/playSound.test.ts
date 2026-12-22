// 효과음을 숫자로 그려서 잰다: 찢어지지 않나 · 크기 차례가 맞나 · 너무 길지 않나.
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { Moment, ShoutKind } from '../../src/engine/moments';
import { SHOUT_WORD } from '../../src/engine/moments';
import { hears, shakeInHand, soundOf, tick } from '../../src/sound/playSound';
import { playWin } from '../../src/sound/winSound';
import { CEIL } from '../../src/sound/sfx';
import { measure } from './fakeAudio';

// 소리는 낼 때마다 조금씩 다르다. 시험에서는 씨앗을 정해 늘 같은 순서로 뽑고 (시험 도구도 사이사이 난수를 써서 순서가 밀리니, 잴 때마다 씨앗을 다시 정한다), 대신 소리마다 여러 번 뽑아 가장 센 것을 본다
let seed = 20261222;
const spy = vi.spyOn(Math, 'random').mockImplementation(() => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; });
afterAll(() => spy.mockRestore());
const DRAWS = 16;
/** 마지막 문에 이보다 세게 들어오면 그 소리가 너무 큰 것 */
const HOT = 0.95;
const worst = (make: () => void, sec = 0.9) => Math.max(...Array.from({ length: DRAWS }, (_, i) => { seed = 1000 + i * 77; return measure(make, sec).came; }));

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
  it('모두 들린다', () => {
    for (const { x, r } of [...small, ...middle, ...shouts]) expect(r.peak, JSON.stringify(x)).toBeGreaterThan(0.04);
  });

  it('소리마다 여러 번 뽑아도 찢어질 만큼 세지 않다', () => {
    for (const [loud, list] of [[1, SMALL], [2, MIDDLE]] as const) for (const x of list) expect(worst(() => { soundOf(m({ ...x, loud }), true); }), JSON.stringify(x)).toBeLessThan(HOT);
    for (const k of kinds) expect(worst(() => { soundOf(m({ cue: 'shout', loud: 3, shout: k }), true); }), k).toBeLessThan(HOT);
    for (const l of [3, 4, 5] as const) expect(Math.max(...[0, 1, 2].map((i) => { seed = 500 + i; return measure(() => { playWin(l, { main: 'mine', lose: false }); }, 3).came; })), `승자 ${l}`).toBeLessThan(HOT);
  }, 60000);

  it('무엇이 겹쳐도 스피커로 나가는 값은 정한 끝을 넘지 않는다', () => {
    for (const r of wins) expect(r.peak).toBeLessThanOrEqual(CEIL);
    const all = measure(() => { playWin(5, { main: 'mine', lose: true }); for (const k of kinds) soundOf(m({ cue: 'shout', loud: 3, shout: k }), true); for (let i = 0; i < 6; i++) soundOf(m({ cue: 'roll', loud: 2, dice: [1, 2, 3] }), true); });
    expect(all.peak).toBeGreaterThan(0.5);
    expect(all.peak).toBeLessThanOrEqual(CEIL);
    expect(CEIL).toBeLessThan(1);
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

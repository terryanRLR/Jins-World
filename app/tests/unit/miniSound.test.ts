// 미니게임 효과음을 숫자로 그려서 잰다: 들리나 · 찢어지지 않나 · 자주 나는 소리는 짧고 작은가.
import { describe, expect, it } from 'vitest';
import * as S from '../../src/sound/miniSound';
import { playWin } from '../../src/sound/winSound';
import { measure } from './fakeAudio';

const OFTEN: Record<string, () => void> = {
  count: () => S.count(2), good: () => S.good(1), good9: () => S.good(9), bad: S.bad, lamp: S.lamp, pump: () => S.pump(80), slosh: S.slosh, tock: () => S.tock(1), flagUp: () => S.flagUp(true), flagDown: () => S.flagUp(false),
  flagBack: S.flagBack, whistle: S.whistle, star: () => S.starUp(3), near: S.near, siren: S.siren, zoom: S.zoom, plop: () => S.plop(3), perfect: () => S.perfect(4), pressed: () => S.pressed(3, false), fuse: S.fuse, toss: S.toss,
};
const BIG: Record<string, () => void> = {
  clear: S.clear, giveUp: S.giveUp, green: S.green, fever: S.fever, liftoff: S.liftoff, cork: S.cork, stopGood: () => S.stopped(40), stopBad: () => S.stopped(900), shieldOn: S.shieldOn, shieldPop: S.shieldPop, blast: () => S.blast(6), blastBig: () => S.blast(18),
  crumble: S.crumble, wave: S.wave, grow: S.grow, fall: S.fall, clash: () => S.pressed(3, true),
};
const run = (o: Record<string, () => void>) => Object.entries(o).map(([k, f]) => ({ k, r: measure(f) }));
const often = run(OFTEN); const big = run(BIG);

describe('미니게임 효과음', () => {
  it('모두 들리고, 아무것도 찢어지지 않는다', () => {
    for (const { k, r } of [...often, ...big]) { expect(r.peak, k).toBeGreaterThan(0.03); expect(r.peak, k).toBeLessThan(0.95); }
  });
  it('자주 나는 소리는 짧고, 어떤 소리도 잭팟보다 크지 않다', () => {
    const jackpot = measure(() => { playWin(5, { main: 'mine', lose: false }); }, 4).loud;
    for (const { k, r } of often) expect(r.len, k).toBeLessThan(0.55);
    for (const { k, r } of [...often, ...big]) { expect(r.len, k).toBeLessThan(1.3); expect(r.loud, k).toBeLessThan(jackpot); }
    const mean = (a: typeof often) => a.reduce((s, v) => s + v.r.loud, 0) / a.length;
    expect(mean(often) * 1.3).toBeLessThan(mean(big));
  });
  it('운석이 한꺼번에 터져도 찢어지지 않는다', () => {
    expect(measure(() => { S.blast(18); S.crumble(); S.wave(); S.siren(); S.starUp(5); S.near(); }).peak).toBeLessThan(0.99);
  });
});

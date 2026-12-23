// 미니게임 효과음을 숫자로 그려서 잰다: 들리나 · 찢어지지 않나 · 자주 나는 소리는 짧고 작은가.
import { afterAll, describe, expect, it, vi } from 'vitest';
import * as S from '../../src/sound/miniSound';
import { playWin } from '../../src/sound/winSound';
import { CEIL } from '../../src/sound/sfx';
import { measure } from './fakeAudio';

// 소리는 낼 때마다 조금씩 다르다. 시험에서는 씨앗을 정해 늘 같은 순서로 뽑고 (시험 도구도 사이사이 난수를 써서 순서가 밀리니, 잴 때마다 씨앗을 다시 정한다), 소리마다 여러 번 뽑아 가장 센 것을 본다 (playSound.test.ts 와 같다)
let seed = 20261222;
const spy = vi.spyOn(Math, 'random').mockImplementation(() => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; });
afterAll(() => spy.mockRestore());
const HOT = 0.95;
const worst = (make: () => void) => Math.max(...Array.from({ length: 12 }, (_, i) => { seed = 1000 + i * 77; return measure(make, 1.2).came; }));

const OFTEN: Record<string, () => void> = {
  count: () => S.count(2), good: () => S.good(1), good9: () => S.good(9), bad: S.bad, lamp: S.lamp, pump: () => S.pump(80), slosh: S.slosh, tock: () => S.tock(1), flagUp: () => S.flagUp(true), flagDown: () => S.flagUp(false),
  flagBack: S.flagBack, whistle: S.whistle, star: () => S.starUp(3), near: S.near, siren: S.siren, zoom: S.zoom, plop: () => S.plop(3), perfect: () => S.perfect(4), pressed: () => S.pressed(3, false), fuse: S.fuse, toss: S.toss,
  brick: () => S.brick(1), brick9: () => S.brick(9), chip: S.chip, steel: S.steel, paddle: () => S.paddle(0.5), dropBall: S.dropBall, pickUp: S.pickUp, flick: S.flick, munch: () => S.munch(1, 3), munch4: () => S.munch(4, 7), land: S.land,
  hop: S.hop, yum: S.yum, pack: S.pack, hurl: S.hurl, thud: S.thud, nudge: S.nudge, turnBox: S.turnBox, putBox: () => S.putBox(false), putHard: () => S.putBox(true), blocked: S.blocked, stretch: () => S.stretch(0.4), stretchMax: () => S.stretch(1), brolly: S.brolly, drizzle: S.drizzle, card: S.card, roll: S.roll, gotIt: S.gotIt, clack: () => S.clack(20), clackHard: () => S.clack(120), tumble: S.tumble, knock: S.knock, putt: () => S.putt(1), cushion: () => S.cushion(90), boing: S.boing, sandy: S.sandy,
};
const BIG: Record<string, () => void> = {
  clear: S.clear, giveUp: S.giveUp, green: S.green, fever: S.fever, liftoff: S.liftoff, cork: S.cork, stopGood: () => S.stopped(40), stopBad: () => S.stopped(900), shieldOn: S.shieldOn, shieldPop: S.shieldPop, blast: () => S.blast(6), blastBig: () => S.blast(18),
  crumble: S.crumble, wave: S.wave, grow: S.grow, fall: S.fall, clash: () => S.pressed(3, true), power: S.power, zap: S.zap, iceBreak: S.iceBreak, plunge: S.plunge, poof: S.poof, incoming: S.incoming, twang: S.twang, splat: () => S.splat(9), splatBig: () => S.splat(14), popAir: S.popAir, glug: S.glug, ship1: () => S.shipOut(1, 1), ship4: () => S.shipOut(4, 6), comeBack: () => S.comeBack(4), rushBell: S.rushBell, spillOver: S.spillOver, ding: S.ding, flickOff: S.flickOff, chop: S.chop, cupIn: S.cupIn,
};
const run = (o: Record<string, () => void>) => Object.entries(o).map(([k, f]) => ({ k, r: measure(f) }));
const often = run(OFTEN); const big = run(BIG);

describe('미니게임 효과음', () => {
  it('모두 들린다', () => { for (const { k, r } of [...often, ...big]) expect(r.peak, k).toBeGreaterThan(0.03); });
  it('소리마다 여러 번 뽑아도 찢어질 만큼 세지 않다', () => {
    const over = Object.entries({ ...OFTEN, ...BIG }).map(([k, f]) => [k, Math.round(worst(f) * 100) / 100] as const).filter(([, v]) => v >= HOT);
    expect(over).toEqual([]);
  }, 60000);
  it('자주 나는 소리는 짧고, 어떤 소리도 잭팟보다 크지 않다', () => {
    const jackpot = measure(() => { playWin(5, { main: 'mine', lose: false }); }, 4).loud;
    for (const { k, r } of often) expect(r.len, k).toBeLessThan(0.55);
    for (const { k, r } of [...often, ...big]) { expect(r.len, k).toBeLessThan(1.3); expect(r.loud, k).toBeLessThan(jackpot); }
    const mean = (a: typeof often) => a.reduce((s, v) => s + v.r.loud, 0) / a.length;
    expect(mean(often) * 1.3).toBeLessThan(mean(big));
  });
  it('운석이 한꺼번에 터져도 찢어지지 않는다', () => {
    expect(measure(() => { S.blast(18); S.crumble(); S.wave(); S.siren(); S.starUp(5); S.near(); }).peak).toBeLessThanOrEqual(CEIL);
  });
});

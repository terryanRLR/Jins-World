// 🎣 얼음낚시: 모두 같은 호수, 채기와 밀당의 셈, 큰 놈, 나올 수 있는 점수, NPC, 소리
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  FISH, FI_DT, FI_MS, GIANT_MS, HANDS, LAND_MS, WARN_MS, chainBonus, fishEnd, fishMax, fishNpc, fishPack, fishPlan, inRun, inWarn, isFish, isGiant, isUnder, makeLake, playFishing, startFishing, stepFishing, tapFishing, type Bite, type FiEvent, type FiRun, type FishId, type Lake,
} from '../../src/engine/mini/fishing';
import { boardCount, seedFor } from '../../src/engine/mini/boards';
import { picker } from '../../src/engine/mini/pick';
import { skillOf, twistsFor } from '../../src/engine/mini/twist';
import { clampResult, courseDetail, courseMs, courseValue, easeResult, lakeOf, npcCourse } from '../../src/engine/miniCourse';
import { KINDS, MINI_LEVELS, SOLO_KINDS, groupOf, type MiniLevel } from '../../src/engine/miniMath';
import * as F from '../../src/sound/fishingSound';
import { CEIL } from '../../src/sound/sfx';
import { measure } from './fakeAudio';

const SEEDS = Array.from({ length: 24 }, (_, i) => 1 + i * 89_478_485); const IDS = Object.keys(FISH) as FishId[];
/** 시험용: 한 놈만 있는 호수. 0.8초에 와서 1.5초에 문다 */
const one = (id: FishId, more: Partial<Bite> = {}): Lake => { const b: Bite = { id, cm: FISH[id].cm[0], pts: FISH[id].pts[0], come: 800, fakes: [], at: 1_500, win: 1_000, runs: [], side: 1, ...more }; return { ms: 90_000, bd: 0, list: [b], giants: [], huge: false }; };
const go = (l: Lake, r: FiRun, ms: number, held: boolean | ((r: FiRun) => boolean), lv: MiniLevel = 'normal') => { const out: FiEvent[] = []; for (let t = 0; t < ms; t += FI_DT) out.push(...stepFishing(l, r, typeof held === 'function' ? held(r) : held, lv)); return out; };
const hook = (l: Lake, lv: MiniLevel = 'normal') => { const r = startFishing(l); go(l, r, 1_550, false, lv); expect(tapFishing(r, lv)).toEqual({ type: 'strike', just: true }); return r; };
/** 시킨 대로 하는 손: 쉴 때 감고, 힘쓸 때 놓는다 */
const wise = (r: FiRun) => !inRun(r) && !inWarn(r) && r.pull < 0.9;

describe('🎣 호수', () => {
  it('같은 시드면 모두 같은 호수고, 판마다 다르다', () => {
    for (const lv of MINI_LEVELS) for (const s of SEEDS) { expect(makeLake(s, lv)).toEqual(makeLake(s, lv)); expect(lakeOf(s, lv)).toEqual(makeLake(s, lv)); } expect(makeLake(1, 'normal')).not.toEqual(makeLake(5, 'normal'));
    const kinds = (bd: number) => { const n: Partial<Record<FishId, number>> = {}; for (const s of SEEDS) for (const b of makeLake(seedFor('fishing', s, bd), 'normal').list.slice(0, 12)) n[b.id] = (n[b.id] ?? 0) + 1; return n; };
    expect(boardCount('fishing')).toBe(4); expect(kinds(1).gold!).toBeGreaterThan((kinds(0).gold ?? 0) * 2); expect(kinds(3).chest!).toBeGreaterThan(20); expect(kinds(0).chest).toBeUndefined();
    const fakes = (bd: number, lv: MiniLevel) => SEEDS.reduce((a, s) => a + makeLake(seedFor('fishing', s, bd), lv).list.reduce((x, b) => x + b.fakes.length, 0), 0); expect(fakes(0, 'easy')).toBe(0); for (const lv of MINI_LEVELS) expect(fakes(2, lv)).toBeGreaterThan(fakes(0, lv) * 1.3);
  });
  it('차례가 맞다: 온다 → 가짜 → 진짜. 가짜 입질과 진짜는 안 겹친다', () => {
    for (const lv of MINI_LEVELS) for (const s of SEEDS) for (const huge of [false, true]) { const l = makeLake(s, lv, huge); for (const b of [...l.list, ...l.giants.map((g) => g.b)]) {
      let t = b.come; for (const f of b.fakes) { expect(f).toBeGreaterThanOrEqual(t); t = f + 300; } expect(b.at).toBeGreaterThanOrEqual(t + 140); expect(b.at).toBeLessThan(7_500); expect(b.win).toBeGreaterThan(500);
      expect(b.runs.length > 0).toBe(!!FISH[b.id].rest); for (let i = 1; i < b.runs.length; i++) expect(b.runs[i][0] - b.runs[i - 1][1]).toBeGreaterThan(800); if (b.runs[0]) expect(b.runs[0][0]).toBeGreaterThan(WARN_MS);
    } }
  });
  it('엄청 큰 놈은 한 판에 한 번, 돌발 규칙 「큰 놈만 문다」에는 세 번. 끌어올릴 시간이 남았을 때 온다', () => {
    const seen = new Set<FishId>(); for (const s of SEEDS) { const l = makeLake(s, 'normal'); expect(l.giants.length).toBe(1); expect(l.list.some((b) => isGiant(b.id))).toBe(false); const h = makeLake(s, 'normal', true); expect(h.giants.length).toBe(3); expect(h.giants[0].b.id).not.toBe(h.giants[1].b.id); for (const g of [...l.giants, ...h.giants]) { expect(isGiant(g.b.id)).toBe(true); expect(g.from).toBeLessThan(FI_MS - 20_000); seen.add(g.b.id); } expect(h.list.every((b) => ['trout', 'rainbow', 'burbot'].includes(b.id))).toBe(true); }
    expect(seen.size).toBe(4);
  });
  it('이름은 다 다르고 크기와 점수가 말이 된다', () => { expect(new Set(IDS.map((k) => FISH[k].name)).size).toBe(IDS.length); for (const k of IDS) { expect(FISH[k].cm[1]).toBeLessThan(1_000); expect(FISH[k].pts[0]).toBeLessThanOrEqual(FISH[k].pts[1]); } expect(Math.min(...IDS.filter(isGiant).map((k) => FISH[k].pts[0]))).toBeGreaterThan(Math.max(...IDS.filter((k) => !isGiant(k)).map((k) => FISH[k].pts[1])) * 2); expect(isFish('boot')).toBe(false); });
});

describe('🎣 채기', () => {
  it('아무도 없을 때는 괜찮고, 가짜에 속으면 도망가고, 쑥 들어갈 때 채야 걸린다', () => {
    const l = one('crucian', { fakes: [900] }); const a = startFishing(l); go(l, a, 400, false); expect(tapFishing(a, 'normal')).toEqual({ type: 'lure' }); expect(a.mode).toBe('wait'); expect(go(l, a, 600, false).map((e) => e.type)).toEqual(['come', 'fake']); expect(tapFishing(a, 'normal')).toMatchObject({ type: 'lost', why: 'scare' }); expect(tapFishing(a, 'normal')).toBeNull(); expect(go(l, a, 900, false).map((e) => e.type)).toEqual(['cast']);
    const b = startFishing(l); expect(go(l, b, 1_550, false).at(-1)!.type).toBe('dive'); expect(isUnder(b)).toBe(true); go(l, b, 600, false); expect(tapFishing(b, 'normal')).toEqual({ type: 'strike', just: false }); expect(b.far).toBe(1); expect(hook(l).far).toBeLessThan(1);
    const c = startFishing(l); expect(go(l, c, 2_600, false).at(-1)).toMatchObject({ type: 'lost', why: 'late' });
  });
  it('쉬움에서는 일찍 눌러도 같은 물고기가 다시 온다', () => { const l = one('crucian'); const r = startFishing(l); go(l, r, 1_200, false, 'easy'); expect(tapFishing(r, 'easy')).toEqual({ type: 'early' }); expect(r.mode).toBe('wait'); expect(r.b.id).toBe('crucian'); expect(go(l, r, 1_300, false, 'easy').some((e) => e.type === 'dive')).toBe(true); expect(tapFishing(r, 'easy')).toMatchObject({ type: 'strike' }); expect(l.list[0].at).toBe(1_500); });
});

describe('🎣 밀당', () => {
  it('꾹 누르면 감기고 팽팽해지고, 떼면 풀린다. 끝까지 팽팽하면 끊어진다', () => {
    const l = one('burbot'); const r = hook(l); go(l, r, 500, true); expect(r.pull).toBeGreaterThan(0.6); expect(r.far).toBeLessThan(0.82); const was = r.far; go(l, r, 300, false); expect(r.pull).toBeLessThan(0.5); expect(r.far).toBeGreaterThan(was); expect(go(l, r, 3_000, true).find((e) => e.type === 'lost')).toMatchObject({ why: 'snap' }); expect(r.chain).toBe(0);
  });
  it('힘쓸 때 감으면 금방 끊어지고, 놓고 기다리면 괜찮다', () => {
    const l = one('burbot', { runs: [[600, 1_900]] }); const bad = hook(l); const e = go(l, bad, 1_700, true); expect(e.map((x) => x.type)).toContain('burst'); expect(e.at(-1)).toMatchObject({ type: 'lost', why: 'snap' });
    const ok = hook(l); const all = go(l, ok, 9_000, wise); const got = all.slice(0, all.findIndex((x) => x.type === 'land') + 1); expect(got.map((x) => x.type)).toEqual(expect.arrayContaining(['warn', 'burst', 'calm', 'land'])); expect(got.some((x) => x.type === 'lost')).toBe(false);
  });
  it('놓고만 있으면 바늘이 빠진다. 쉬움은 안 빠진다', () => { const l = one('trout'); expect(go(l, hook(l), 3_200, false).at(-1)).toMatchObject({ type: 'lost', why: 'slip' }); expect(go(l, hook(l, 'easy'), 9_000, false, 'easy').some((e) => e.type === 'lost')).toBe(false); });
  it('팽팽할수록 빨리 감긴다', () => { const l = one('burbot'); const time = (hi: number, lo: number) => { const r = hook(l); let on = true; let ms = 0; while (r.mode === 'fight') { if (r.pull > hi) on = false; else if (r.pull < lo) on = true; stepFishing(l, r, on, 'normal'); ms += FI_DT; } expect(r.n).toBe(1); return ms; }; expect(time(0.92, 0.7)).toBeLessThan(time(0.5, 0.3) * 0.85); });
  it('어린아이처럼 꾹 누르고만 있어도 빙어는 낚인다', () => { for (const lv of MINI_LEVELS) expect(go(one('smelt'), hook(one('smelt'), lv), 1_600, true, lv).some((e) => e.type === 'land'), lv).toBe(true); });
  it('어느 난이도에서나 시킨 대로 하면 모두 낚을 수 있다. 큰 놈도 15초 안에', () => {
    for (const lv of MINI_LEVELS) for (const s of SEEDS) { const l = makeLake(s, lv, true); for (const b of [...makeLake(s, lv).list.slice(0, 14), ...l.giants.map((g) => g.b)]) { const q = { ...l, list: [b], giants: [] }; const r = startFishing(q); go(q, r, b.at + 200, false, lv); tapFishing(r, lv); const e = go(q, r, 15_000, wise, lv).find((x) => x.type === 'land' || x.type === 'lost'); expect(e, `${lv} ${s} ${b.id}`).toMatchObject({ type: 'land' }); } }
  });
  it('이어서 낚을수록 점수가 커지고, 장화는 가장 큰 놈이 못 된다', () => {
    expect([1, 2, 6, 20].map((n) => chainBonus(100, n))).toEqual([100, 110, 150, 150]); const l = one('smelt'); const r = hook(l); const p = FISH.smelt.pts[0]; expect(go(l, r, 2_000, true).find((e) => e.type === 'land')).toMatchObject({ gain: p, chain: 1 }); expect(r).toMatchObject({ score: p, n: 1, best: FISH.smelt.cm[0], bestId: 'smelt', bag: ['smelt'] });
    const boot = one('boot'); const q = hook(boot); go(boot, q, 5_000, wise); expect(q.n).toBeGreaterThan(0); expect(q.best).toBe(0); expect(q.score).toBe(5);
  });
  it('큰 놈은 오기 전에 알려 주고, 얼음이 두 번 갈라지고, 놓쳐도 조금 준다', () => {
    const b = makeLake(1, 'normal').giants[0].b; const l: Lake = { ...one('smelt', { at: 60_000 }), giants: [{ from: 0, b }] }; const r = startFishing(l); r.mode = 'lost'; expect(go(l, r, 900, false).at(-1)).toMatchObject({ type: 'omen' }); go(l, r, b.at + 100, false); expect(tapFishing(r, 'normal')!.type).toBe('strike'); const lost = { ...r }; const e = go(l, r, 14_000, wise); expect(e.filter((x) => x.type === 'crack').map((x) => (x as { n: number }).n)).toEqual([1, 2]); expect(e.some((x) => x.type === 'land')).toBe(true); expect(GIANT_MS).toBeGreaterThan(LAND_MS);
    lost.far = 0.4; lost.hot = 9_999; lost.pull = 1; const x = stepFishing(l, lost, true, 'normal').find((y) => y.type === 'lost') as { gain: number }; expect(x.gain).toBeGreaterThan(20); expect(lost.score).toBe(x.gain);
  });
  it('끝나는 순간 끌어올리던 놈은 온 만큼 절반을 준다. 늦게 들어와도 큰 놈을 만난다', () => {
    const l = one('burbot'); const r = hook(l); r.far = 0.5; expect(fishEnd(r)).toBe(Math.round(FISH.burbot.pts[0] * 0.25)); const v = fishEnd(r); r.t = FI_MS - 1; expect(stepFishing(l, r, false, 'normal').at(-1)).toEqual({ type: 'end' }); expect(r.score).toBe(v); expect(fishEnd(r)).toBe(v); expect(stepFishing(l, r, true, 'normal')).toEqual([]);
    const lake = makeLake(3, 'normal'); const late = startFishing(lake, lake.giants[0].from + 5_000); expect(late.g).toBe(0); expect(startFishing(lake, lake.giants[0].from + 20_000).g).toBe(1);
  });
});

describe('🎣 점수와 NPC', () => {
  it('마구 누르기는 손해다', () => {
    for (const lv of MINI_LEVELS) { let mash = 0; let fair = 0; for (const s of SEEDS.slice(0, 8)) { const l = makeLake(s, lv); const r = startFishing(l); let k = 0; while (r.mode !== 'end') { if (++k % 8 === 0) tapFishing(r, lv); stepFishing(l, r, k % 8 < 4, lv); } mash += r.score; fair += playFishing(l, lv, HANDS.easy, picker(s)).score; } expect(mash, lv).toBeLessThan(fair * (lv === 'easy' ? 1 : 0.5)); }
  });
  it('NPC 는 어느 호수에서나 쉬움 < 보통 < 어려움이고, 사람이 낼 수 있는 점수만 낸다', () => {
    for (const lv of MINI_LEVELS) for (let bd = 0; bd < 4; bd++) { const mean = (['easy', 'normal', 'hard'] as const).map((n) => SEEDS.reduce((a, s) => { const q = seedFor('fishing', s % 2e9, bd); const x = npcCourse('fishing', n, s * 3, q, lv); expect(clampResult('fishing', x.v, q, lv)).toBe(x.v); expect(x.at).toBe(FI_MS + 300); return a + x.v / 1000; }, 0) / SEEDS.length); expect(mean[0] * 1.08, `${lv} ${bd}`).toBeLessThan(mean[1]); expect(mean[1] * 1.05, `${lv} ${bd}`).toBeLessThan(mean[2]); }
  });
  it('「큰 놈만 문다」에서 NPC 의 점수를 로봇으로 잰 만큼 늘린다', () => {
    for (const lv of MINI_LEVELS) { expect(twistsFor('fishing', lv, 4)).toEqual(expect.arrayContaining(['double', 'fast', 'huge'])); let a = 0; let b = 0; for (const s of [...SEEDS, ...SEEDS.map((x) => x + 7)]) { a += Math.floor(easeResult('fishing', fishNpc(makeLake(s, lv), 'normal', lv, picker(s)), skillOf('huge', 'fishing'), s, lv) / 1000); b += Math.floor(fishNpc(makeLake(s, lv, true), 'normal', lv, picker(s)) / 1000); } expect(Math.abs(a / b - 1), lv).toBeLessThan(0.2); }
  });
  it('나올 수 없는 결과는 자른다. 거의 완벽한 손도 그 안에 든다', () => {
    const top = { react: 160, sd: 0, fool: 0, hi: 0.98, lo: 0.93, see: 120, miss: 0 }; for (const s of SEEDS) for (const huge of [false, true]) { const r = playFishing(makeLake(s, 'easy', huge), 'easy', top, picker(s)); expect(fishPack(r.score, r.best)).toBeLessThan(fishMax(FI_MS)); }
    expect(clampResult('fishing', 9e12, 3, 'normal')).toBe(fishMax(FI_MS)); expect(clampResult('fishing', -4, 3, 'normal')).toBe(0); expect(clampResult('fishing', 9e12, 3, 'normal', 10_000)).toBeLessThan(fishMax(FI_MS) / 5);
    expect(courseDetail('fishing', fishPack(1_240, 187), 1, 'normal')).toBe('1,240점 · 👑 187cm'); expect(courseDetail('fishing', fishPack(80, 32), 1, 'normal')).toBe('80점 · 🐟 32cm'); expect(courseDetail('fishing', 0, 1, 'normal')).toBe('0점'); expect(courseValue('fishing', fishPack(500, 40))).toBeGreaterThan(courseValue('fishing', fishPack(500, 39))); expect(courseValue('fishing', fishPack(501, 0))).toBeGreaterThan(courseValue('fishing', fishPack(500, 900)));
  });
  it('경쟁 갈래에 있고 폰 하나 모드에서도 된다. 쉬울수록 넉넉하다', () => { expect(KINDS).toContain('fishing'); expect(groupOf('fishing')).toBe('race'); expect(SOLO_KINDS).toContain('fishing'); expect(courseMs('fishing', 1, 'easy')).toBe(FI_MS); const P = MINI_LEVELS.map(fishPlan); for (const k of ['win', 'grace', 'slack'] as const) { expect(P[0][k]).toBeGreaterThan(P[1][k]); expect(P[1][k]).toBeGreaterThan(P[2][k]); } });
});

describe('🎣 소리', () => {
  // 소리는 낼 때마다 조금씩 다르다: 씨앗을 정해 늘 같은 순서로 뽑고, 여러 번 뽑아 가장 센 것을 본다 (miniSound.test.ts 와 같다)
  let seed = 1; let spy: { mockRestore(): void }; beforeAll(() => { spy = vi.spyOn(Math, 'random').mockImplementation(() => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }); }); afterAll(() => spy.mockRestore());
  const worst = (f: () => void) => Math.max(...Array.from({ length: 8 }, (_, i) => { seed = 1_000 + i * 77; return measure(f, 1.6).came; }));
  it('들리지만 찢어지지 않고, 자주 나는 것은 짧고 작다', () => {
    const often = [F.cast, F.nibble, () => F.reel(0.2), () => F.reel(1), F.creak, F.junk, F.away, () => F.thrash(false)]; const big = [F.dive, () => F.strike(true), F.snap, () => F.landed(1), () => F.landed(6), F.omen, F.crack, F.leap, () => F.thrash(true)];
    for (const [i, f] of [...often, ...big].entries()) { const m = measure(f, 2); expect(m.peak, `${i}`).toBeGreaterThan(0.02); expect(worst(f), `${i}`).toBeLessThan(0.95); expect(m.len, `${i}`).toBeLessThan(i < often.length ? 0.55 : 1.4); }
    expect(measure(() => F.reel(0.5)).loud).toBeLessThan(measure(F.dive).loud * 0.6); expect(measure(() => { F.leap(); F.reel(1); F.creak(); F.crack(); }, 2).peak).toBeLessThanOrEqual(CEIL);
  });
});

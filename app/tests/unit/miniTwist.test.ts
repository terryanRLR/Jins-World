// 🎪 돌발 규칙 (engine/mini/twist.ts): 얼마나 자주, 모두에게 똑같이, 받는 점수, NPC, 끄기, 늦게 온 사람, 빠른 시계
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INTRO_MS, MINI_DEFAULTS, TWIST_MS, introMs, minigames, type MiniAction, type MiniState } from '../../src/engine/minigames';
import { TWISTS, TWIST_IDS, drawTwist, goalOf, isTwist, paceOf, sameMs, timesOf, twistText, twistsFor, type TwistId } from '../../src/engine/mini/twist';
import { KINDS, MINI_LEVELS, judgeNunchi, quizAnswer, type MiniKind } from '../../src/engine/miniMath';
import { COURSE_KINDS, FAKE_MS, clampResult, courseMs, courseValue, isCourse, npcCourse, pairsOf, signalsOf, trickSignals, type CourseKind } from '../../src/engine/miniCourse';
import { isBattle, maxHp } from '../../src/engine/mini/battle';
import { BR_MS, bricksMax, startBricks, stepBricks } from '../../src/engine/mini/bricks';
import { MOON_G, SL_MS, botAim, impsLeft, pop, poppable, shoot, slingSet, startSling, stepSling } from '../../src/engine/mini/sling';
import { RAINBOW, canShoot, shoot as bubbleShoot, startBubble, stepBubble } from '../../src/engine/mini/bubble';
import { startPinball, stepPinball, dropBall, canDrop } from '../../src/engine/mini/pinball';
import { picker } from '../../src/engine/mini/pick';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, npcLevel?: NpcLevel, more: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: !!npcLevel, role: 'player', awayMs: 0, brb: false, ...(npcLevel ? { npcLevel } : {}), ...more } as SeatInfo);
const family = ['a', 'b', 'c', 'd'].map((x) => seat(x)); const ctx = (now: number, seats: SeatInfo[], at?: number): Ctx => ({ now, at, seats, chips: {} } as unknown as Ctx);
const wash = (st: MiniState): MiniState => minigames.normalize(JSON.parse(JSON.stringify(st)));
const shown = (st: MiniState) => JSON.parse(JSON.stringify(minigames.publicView(st))) as MiniState;
/** 이 규칙이 나온 판의 소개 화면 */
function found(kind: MiniKind, tw: TwistId, seats = family, o: Partial<MiniState['s']> = {}): MiniState {
  for (let s = 1; s < 4_000; s++) { const st = minigames.init({ pick: kind, rounds: 1, ...o }, ctx(0, seats), s * 101); if (st.tw === tw) return wash(st); } throw new Error(`안 나온다: ${kind} ${tw}`);
}
const go = (st: MiniState, seats = family) => wash(minigames.tick(st, ctx(introMs(st), seats))!);
const act = (st: MiniState, who: string, a: MiniAction, now: number, seats = family) => { const r = minigames.apply(st, who, a, ctx(now, seats, now)); if (isError(r as never)) throw new Error(JSON.stringify(r)); return wash(r as MiniState); };
function toEnd(st0: MiniState, now0: number, seats: SeatInfo[], most = 400_000): { st: MiniState; now: number } { let st = st0; let now = now0; while (st.phase !== 'result' && now < now0 + most) { now += 250; const r = minigames.tick(st, ctx(now, seats)); if (r) st = wash(r); } return { st, now }; }

describe('🎪 돌발 규칙: 무엇이 얼마나', () => {
  it('모든 게임에 어울리는 것이 있고, 글이 빠짐없다', () => {
    expect(KINDS.length).toBeGreaterThanOrEqual(39);
    for (const k of KINDS) for (const lv of MINI_LEVELS) { const list = twistsFor(k, lv, 4); expect(list, k).toContain('double'); expect(list.length, `${k} ${lv}`).toBeGreaterThan(k === 'rhythm' && lv === 'easy' ? 0 : 1); for (const id of list) expect(twistText(id, k).length).toBeGreaterThan(8); }
    for (const id of TWIST_IDS) { expect(TWISTS[id].title.length).toBeLessThanOrEqual(12); expect(TWISTS[id].kinds.length).toBeGreaterThan(0); }
    expect(twistsFor('bomb', 'normal', 2)).not.toContain('hop'); expect(twistsFor('vote', 'normal', 2)).not.toContain('minor'); expect(twistsFor('mash', 'hard', 4)).not.toContain('swap'); expect(isTwist('')).toBe(false);
  });
  it('가끔만 나온다: 한 판이면 절반이 안 되고, 다섯 판이면 두세 번. 세 판부터는 적어도 한 번', () => {
    const count = (rounds: number) => { let sum = 0; let zero = 0; let row = 0; const N = 400; for (let g = 1; g <= N; g++) { const p = picker(g * 37); const past: string[] = []; for (let r = 1; r <= rounds; r++) past.push(drawTwist(KINDS[p.int(0, KINDS.length - 1)], 'normal', 4, r, rounds, past, [], p) || '-'); const n = past.filter((x) => x !== '-').length; sum += n; if (!n) zero++; if (n === rounds) row++; } return { mean: sum / N, zero: zero / N, all: row / N }; };
    const one = count(1); expect(one.mean).toBeGreaterThan(0.35); expect(one.mean).toBeLessThan(0.55);
    for (const r of [3, 5, 7]) { const c = count(r); expect(c.zero, `${r}판`).toBe(0); expect(c.mean / r).toBeGreaterThan(0.3); expect(c.mean / r).toBeLessThan(0.55); expect(c.all).toBeLessThan(0.1); }
  });
  it('여러 가지가 골고루 나오고, 방금 나온 것은 쉰다', () => {
    let st = minigames.init({ pick: 'series', rounds: 7 }, ctx(0, family), 5); const seen: string[] = []; let now = 0; let used = {}; let near = 0;
    for (let g = 0; g < 60; g++) { st = minigames.init({ pick: 'series', rounds: 7 }, { ...ctx(now, family), seen: used } as Ctx, 900 + g * 13); used = { twist: st.used.twist ?? (used as { twist?: number[] }).twist ?? [] }; if (st.tw) { if (seen[seen.length - 1] === st.tw && st.tw !== 'double') near++; seen.push(st.tw); } now += 1_000; }
    expect(new Set(seen).size).toBeGreaterThan(8); expect(near).toBe(0);
  });
  it('마지막 판에는 「점수 두 배」가 가장 많다', () => { let two = 0; let n = 0; for (let g = 1; g < 500; g++) { const t = drawTwist('meteor', 'normal', 4, 5, 5, ['-', 'fast', '-', '-'], [], picker(g * 7)); if (t) { n++; if (t === 'double') two++; } } expect(two / n).toBeGreaterThan(0.5); });
  it('기본은 켬. 끄면 한 번도 안 나오고, 예전 방처럼 값이 없으면 켬', () => {
    expect(MINI_DEFAULTS.twist).toBe('on'); expect(minigames.settingsSchema?.find((f) => f.key === 'twist')?.options?.length).toBe(2);
    for (let s = 1; s < 200; s++) expect(minigames.init({ pick: 'series', rounds: 7, twist: 'off' }, ctx(0, family), s * 17).tw).toBe('');
    expect(minigames.init({ twist: '이상한 값' as never }, ctx(0, family), 3).s.twist).toBe('on'); expect(minigames.normalize({ game: 'minigames' }).s.twist).toBe('on');
  });
});

describe('🎪 돌발 규칙: 심판', () => {
  it('시작하기 전에 알려 주고, 그만큼 소개가 길다. 모두에게 똑같이 보인다', () => {
    const st = found('meteor', 'fast'); expect(st.phase).toBe('intro'); expect(introMs(st)).toBe(INTRO_MS + TWIST_MS); expect(introMs({})).toBe(INTRO_MS);
    expect(minigames.tick(st, ctx(INTRO_MS + TWIST_MS - 10, family))).toBeNull(); expect(shown(st).tw).toBe('fast'); expect(shown(st).tws).toEqual(['fast']); expect(shown(st)).not.toHaveProperty('used');
    const on = go(st); expect(on.phase).toBe('go'); expect(on.tw).toBe('fast');
  });
  it('판이 넘어가면 규칙도 바뀌고, 모든 게임이 끝까지 간다 (NPC 끼리, 규칙마다)', () => {
    const npcs = [seat('E', 'easy'), seat('N', 'normal'), seat('H', 'hard'), seat('M', 'normal')]; let n = 0;
    for (const id of TWIST_IDS) for (const k of TWISTS[id].kinds) {
      if (id === 'double' && k !== 'stack' && k !== 'ice') continue; if (['vote', 'balance', 'wordbomb'].includes(k)) continue; const st = found(k, id, npcs); const r = toEnd(go(st, npcs), introMs(st), npcs); expect(r.st.phase, `${k} ${id}`).toBe('result');
      expect(Object.values(r.st.rank).every((x) => x >= 1), `${k} ${id}`).toBe(true); const max = Math.max(...Object.values(r.st.pts)); expect(max, `${k} ${id}`).toBeLessThanOrEqual(3 * timesOf(id)); for (const v of Object.values(r.st.bt.hp)) expect(Number.isFinite(v)).toBe(true); n++;
    }
    expect(n).toBeGreaterThan(40);
  }, 60_000);
  it('점수 두 배: 순위는 그대로, 받는 점수만 두 배', () => {
    const run = (tw: 'double' | '') => { let st = go({ ...found('stack', 'double'), tw }); const t = st.goAt + 5_000; st = act(st, 'a', { type: 'result', v: 9 }, t); st = act(st, 'b', { type: 'result', v: 5 }, t); st = act(st, 'c', { type: 'result', v: 3 }, t); st = act(st, 'd', { type: 'result', v: 1 }, t); return toEnd(st, t, family).st; };
    expect(run('').pts).toEqual({ a: 3, b: 2, c: 1, d: 0 }); expect(run('double').pts).toEqual({ a: 6, b: 4, c: 2, d: 0 }); expect(run('double').total).toEqual({ a: 6, b: 4, c: 2, d: 0 }); expect(run('double').rank).toEqual(run('').rank);
  });
  it('1.5배 빠르게: 그만큼 일찍 끝나고, 놀이 시각으로 낸 결과를 그대로 받는다', () => {
    for (const k of TWISTS.fast.kinds as CourseKind[]) { const st = go(found(k, 'fast')); expect(st.endAt - st.goAt, k).toBe(Math.round(courseMs(k, st.seed, 'normal') / 1.5)); }
    const v = 4_000 * 100 + 30; expect(clampResult('meteor', v, 7, 'normal', 20_500, 'fast') % 100).toBe(30); expect(clampResult('meteor', v, 7, 'normal', 20_500) % 100).toBeLessThan(23);
  });
  it('끝까지 피버: 두 배까지 받고, 규칙이 없을 때의 한도는 그대로', () => { expect(clampResult('mash', 9_999, 1, 'normal', Infinity, 'fever')).toBeGreaterThan(clampResult('mash', 9_999, 1, 'normal')); expect(clampResult('mash', 9_999, 1, 'normal', Infinity, 'fever')).toBeLessThanOrEqual(500); });
  it('적은 쪽이 이겨요: 투표와 밸런스가 거꾸로', () => {
    const vote = (tw: 'minor' | '') => { let st = go({ ...found('balance', 'minor'), tw }); const now = st.phaseAt + 100; if (st.phase === 'ask') st = act(st, 'a', { type: 'ready' }, now); for (const [x, v] of [['a', 'a'], ['b', 'a'], ['c', 'a'], ['d', 'b']] as const) st = act(st, x, { type: 'pick', v }, now + 200); return toEnd(st, now, family).st; };
    expect(vote('').rank).toEqual({ a: 1, b: 1, c: 1, d: 4 }); expect(vote('minor').rank).toEqual({ d: 1, a: 2, b: 2, c: 2 });
    let st = go(found('vote', 'minor')); const now = st.phaseAt + 100; if (st.phase === 'ask') st = act(st, 'a', { type: 'ready' }, now); for (const [x, to] of [['a', 'b'], ['b', 'b'], ['c', 'b'], ['d', 'a']]) st = act(st, x, { type: 'vote', to }, now + 200); expect(toEnd(st, now, family).st.rank.d).toBe(1);
  });
  it('아무에게나 폴짝: 나를 뺀 누구에게나 간다', () => {
    let st = go(found('bomb', 'hop')); const to = new Set<string>(); let now = introMs(st) + 100; let next = 0; const N = 60;
    for (let i = 0; i < N && st.phase === 'go'; i++) { const who = st.holder; st = { ...act(st, who, { type: 'answer', v: quizAnswer(st.quiz) }, (now += 100)), explodeAt: 9e9 }; expect(st.holder).not.toBe(who); to.add(st.holder); if (st.holder === family[(family.findIndex((x) => x.id === who) + 1) % 4].id) next++; }
    expect(to.size).toBe(4); expect(next / N).toBeLessThan(0.65); expect(next / N).toBeGreaterThan(0.08);
  });
  it('눈치게임은 0.7초, 종은 아홉, 하트는 하나', () => {
    const press = [{ seat: 'a', at: 0 }, { seat: 'b', at: 500 }]; expect(judgeNunchi(press, sameMs('')).some((g) => g.clash)).toBe(false); expect(judgeNunchi(press, sameMs('wide')).some((g) => g.clash)).toBe(true);
    expect(goalOf('nine')).toBe(9); expect(go(found('bell', 'nine')).bell.goal).toBe(9);
    for (const k of ['ice', 'snow', 'war'] as const) { const st = go(found(k, 'heart')); expect(Object.values(st.bt.hp), k).toEqual([1, 1, 1, 1]); expect(maxHp(k, 'normal')).toBeGreaterThan(1); }
    const snow = go(found('snow', 'ammo')); expect(new Set(Object.values(snow.bt.ammo))).toEqual(new Set([3])); const ice = go(found('ice', 'crack')); expect([...ice.bt.tiles].filter((c) => c === '#').length).toBeGreaterThan(5);
    for (let i = 0; i < 6; i++) expect(Math.abs(go(found('siege', 'storm', family, { level: MINI_LEVELS[i % 3] })).bt.wind)).toBeGreaterThanOrEqual(4);
  });
  it('종 NPC 는 아홉에 치고 열에는 거의 안 친다', () => { const npcs = [seat('E', 'normal'), seat('N', 'normal'), seat('H', 'hard')]; let hit = 0; let score = 0; for (let i = 0; i < 3; i++) { const st0 = minigames.init({ pick: 'bell', rounds: 1, twist: 'off' }, ctx(0, npcs), 77 + i); const st = go({ ...st0, tw: 'nine' }, npcs); const e = toEnd(st, introMs(st), npcs).st; hit += e.bell.bells; score += Object.values(e.bell.score).reduce((a, b) => a + b, 0); } expect(hit).toBeGreaterThan(8); expect(score).toBeGreaterThan(15); });
  it('늦게 온 사람은 다음 판부터, 하던 사람은 그대로. 자리를 비운 사람의 대리도 같은 규칙', () => {
    const st0 = found('mash', 'fever'); const late = [...family, seat('z')]; const st = wash(minigames.tick(st0, ctx(introMs(st0), late))!); expect(st.participants).not.toContain('z'); const seats = [seat('a'), seat('b', undefined, { awayMs: 60_000 }), seat('c'), seat('d')]; const g = go(st0, seats); expect(g.proxy.b ?? g.npcDue.b).toBeTruthy(); expect(toEnd(g, introMs(st0), seats).st.phase).toBe('result');
  });
  it('예전 앱이 만든 상태(규칙 칸이 없음)도 읽는다', () => { const old = JSON.parse(JSON.stringify(go(minigames.init({ pick: 'stack', rounds: 1, twist: 'off' }, ctx(0, family), 3)))); delete old.tw; delete old.tws; delete old.s.twist; const st = minigames.normalize(old); expect(st.tw).toBe(''); expect(st.tws).toEqual([]); expect(introMs(st)).toBe(INTRO_MS); expect(toEnd(st, 5_000, family).st.phase).toBe('result'); });
});

describe('🎪 돌발 규칙: NPC 와 점수', () => {
  it('어느 규칙에서든 쉬움 < 보통 < 어려움이고, 받을 수 있는 점수 안이다', () => {
    for (const k of COURSE_KINDS) for (const lv of MINI_LEVELS) for (const tw of twistsFor(k, lv, 4)) {
      const mean = (n: NpcLevel) => { let s = 0; const N = 60; for (let i = 1; i <= N; i++) { const seed = i * 733 + 5; const r = npcCourse(k, n, i * 91 + 7, seed, lv, tw); expect(clampResult(k, r.v, seed, lv, Infinity, tw), `${k} ${lv} ${tw}`).toBe(r.v); expect(r.at).toBeLessThanOrEqual(courseMs(k, seed, lv, tw) + 1_000); s += Math.max(-1e6, courseValue(k, r.v)); } return s / N; };
      const [e, m, h] = (['easy', 'normal', 'hard'] as const).map(mean); expect(e, `${k} ${lv} ${tw}`).toBeLessThan(m); expect(m, `${k} ${lv} ${tw}`).toBeLessThan(h);
    }
  }, 60_000);
  it('공이 우르르 · 달나라 · 무지개: 사람(로봇)에게도 NPC 와 같은 쪽으로 달라진다', () => {
    const bricks = (many: boolean) => { let s = 0; for (let k = 1; k <= 12; k++) { const r = startBricks(k * 31, 'normal', many); const seen: number[] = []; for (let t = 16; t <= BR_MS; t += 16) { const b = r.balls.filter((x) => x.vy > 0).sort((x, y) => y.y - x.y)[0]; seen.push(b?.x ?? 50); stepBricks(r, k * 31, 'normal', seen[Math.max(0, seen.length - 14)], t); } expect(r.score).toBeLessThan(bricksMax(BR_MS)); s += r.score; } return s; }; expect(bricks(true) / bricks(false)).toBeGreaterThan(1.3);
    const r = startBubble(9, 'normal', 0, 0, true); let rain = 0; for (let t = 50; t < 60_000; t += 50) { if (canShoot(r)) { if (r.now === RAINBOW) rain++; bubbleShoot(r, 'normal', Math.sin(t) * 0.9); } stepBubble(r, 'normal', t, true); } expect(rain / r.shots).toBeGreaterThan(0.25);
    const pin = startPinball(5, 0, 0, undefined, true); stepPinball(pin, 'normal', 600, true); if (canDrop(pin)) dropBall(pin); expect(pin.balls.length).toBe(2);
  }, 30_000);
  it('달나라: 어느 탑이든 무너뜨릴 수 있다', () => { let left = 0; for (const lv of MINI_LEVELS) { const set = slingSet(11, lv); const p = picker(4); const q = startSling(set, lv, MOON_G); let wait = 0; while (q.mode !== 'end' && q.t < SL_MS) { if (q.mode === 'play' && q.ready && q.t > wait) { const a = botAim(q, p, 0.05); if (a) { shoot(q, a.dx, a.dy, a.pow); wait = q.t + 1_800; } } if (poppable(q) && q.t > wait - 1_100) pop(q); stepSling(set, q, lv); } expect(q.k, lv).toBeGreaterThan(1); expect(q.w.g).toBe(MOON_G); left += impsLeft(q); } expect(left).toBeLessThan(20); });
  it('속임수 잔치: 초록이 되는 때는 그대로, 가짜 불이 훨씬 많고 초록 바로 앞에는 없다', () => { let more = 0; for (let s = 1; s < 60; s++) for (const lv of MINI_LEVELS) { const a = signalsOf(s, lv); const b = trickSignals(s, lv); expect(b.map((x) => x.green)).toEqual(a.map((x) => x.green)); for (const x of b) { more += x.fakes.length; x.fakes.forEach((f, i) => { expect(f.t + FAKE_MS).toBeLessThan(x.green - 200); if (i) expect(f.t).toBeGreaterThanOrEqual(x.fakes[i - 1].t + FAKE_MS); }); } } expect(more / (59 * 9)).toBeGreaterThan(1.5); });
  it('안 보여 줘요: NPC 도 미리 외우지 못한다', () => { let a = 0; let b = 0; for (let i = 1; i <= 40; i++) { a += courseValue('pairs', npcCourse('pairs', 'hard', i * 17, i * 31, 'normal').v); b += courseValue('pairs', npcCourse('pairs', 'hard', i * 17, i * 31, 'normal', 'blind').v); } expect(b).toBeLessThan(a * 1.05); expect(pairsOf(3, 'normal').length).toBeGreaterThan(0); expect(isCourse('pairs') && !isBattle('pairs')).toBe(true); });
});

describe('🎪 돌발 규칙: 빠른 놀이 시계', () => {
  type Clock = typeof import('../../src/ui/mini/playClock'); let C: Clock;
  beforeEach(async () => { vi.resetModules(); C = await import('../../src/ui/mini/playClock'); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] }); }); afterEach(() => { vi.useRealTimers(); });
  it('1.5배로 가고, 바꾸는 순간에는 안 튄다. 끝나면 제 빠르기로', () => { const a = C.playNow(); vi.advanceTimersByTime(1_000); C.setPace(paceOf('fast')); expect(C.playNow()).toBeCloseTo(a + 1_000, 5); vi.advanceTimersByTime(1_000); expect(C.playNow()).toBeCloseTo(a + 2_500, 5); C.setPace(1); vi.advanceTimersByTime(1_000); expect(C.playNow()).toBeCloseTo(a + 3_500, 5); });
  it('쉬는 시간에는 서고, 다시 가도 빠르기가 그대로. 미뤄 둔 일도 그만큼 일찍', () => {
    C.setPace(1.5); const f = vi.fn(); C.playLater(f, 1_500); vi.advanceTimersByTime(600); expect(f).not.toHaveBeenCalled(); const at = C.playNow(); C.stopPlay(true, 600); vi.advanceTimersByTime(30_000); expect(C.playNow()).toBe(at); C.stopPlay(false, 600); expect(C.playNow()).toBeCloseTo(at, 5); vi.advanceTimersByTime(350); expect(f).not.toHaveBeenCalled(); vi.advanceTimersByTime(150); expect(f).toHaveBeenCalledTimes(1);
    const b = C.playNow(); vi.advanceTimersByTime(1_000); expect(C.playNow()).toBeCloseTo(b + 1_500, 5);
  });
  it('쉬는 동안 빠르기를 바꿔도 멈춘 시각은 그대로', () => { C.setPace(1.5); vi.advanceTimersByTime(500); C.stopPlay(true, 500); const at = C.playNow(); C.setPace(1); expect(C.playNow()).toBe(at); vi.advanceTimersByTime(900); C.stopPlay(false, 500); vi.advanceTimersByTime(100); expect(C.playNow()).toBeCloseTo(at + 100, 5); });
});

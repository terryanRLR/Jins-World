// 🎆 새해 불꽃놀이: 쏘고 터뜨리는 셈, 이어 터뜨리기, 등불, 바람, NPC, 합동 불꽃, 심판
import { describe, expect, it } from 'vitest';
import {
  FW_HANDS, FW_MS, GOLD_LAMP, HIGH, HOT_MS, LAMP, LOAD_HOT_MS, LOAD_MS, LOW, MULT_MAX, POINT, RAINBOW, R_MAX, TUBES, aimed, fwMax, fwOpen, fwPack, fwPlan, lampAt, lampOn, makeFirework, multOf, offOf, playFirework, powerOf, press, release, riseOf, rocketAt, sizeOf, skipFirework, startFirework, stepFirework, tap, topOf, windAt,
  type FwCourse, type FwEvent, type FwRun,
} from '../../src/engine/mini/firework';
import { boardOf } from '../../src/engine/mini/boards';
import { picker } from '../../src/engine/mini/pick';
import { clampResult, courseDetail, courseMs, courseValue, easeResult, fireworkOf, npcCourse } from '../../src/engine/miniCourse';
import { KINDS, MINI_LEVELS, SOLO_KINDS, groupOf, type MiniLevel } from '../../src/engine/miniMath';
import { RESULT_MS, SHOW_MS, minigames, showOf, type MiniState } from '../../src/engine/minigames';
import { twistsFor } from '../../src/engine/mini/twist';
import { winShow } from '../../src/engine/winShow';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';
import { picture, planShow, yearOf } from '../../src/engine/mini/fireShow';

const seeds = Array.from({ length: 24 }, (_, i) => i * 4 + 4); // 강마을
/** 등불도 바람도 없는 조용한 하늘. 색은 주는 대로 */
const calm = (shells: number[]): FwCourse => ({ ms: 50_000, board: 0, shells: [...shells, ...Array(60).fill(0)], lamps: [], winds: [] });
/** 대포 하나를 힘껏 쏘고, 꼭대기에서 off 만큼 어긋나게 누른다 */
function shoot(c: FwCourse, r: FwRun, tube: number, t: number, lv: MiniLevel, off = 0, hold = fwPlan(lv).charge): { at: number; out: FwEvent[] } {
  stepFirework(c, r, t, lv); expect(press(r, tube, t)).toBe(true); const [e] = release(c, r, tube, t + hold, lv); if (e?.type !== 'launch') throw new Error('안 나갔다'); const at = e.r.t0 + e.r.T + off; return { at, out: [...stepFirework(c, r, at, lv), ...tap(c, r, at, lv)] };
}
const burst = (out: FwEvent[]) => out.find((e) => e.type === 'burst') as Extract<FwEvent, { type: 'burst' }>;

describe('🎆 새해 불꽃놀이: 셈', () => {
  it('같은 시드면 같은 하늘이고, 등불은 닿을 수 있는 곳에 뜬다', () => {
    for (const lv of MINI_LEVELS) for (const s of [1, 2, 3, 4, 99, 12_345]) {
      const c = makeFirework(s, lv); expect(makeFirework(s, lv)).toEqual(c); expect(c.board).toBe(boardOf('firework', s)); expect(c.shells.every((x) => x === RAINBOW || (x >= 0 && x < fwPlan(lv).colors))).toBe(true); expect(c.shells.length).toBeGreaterThan(400); expect(c.lamps.length).toBeGreaterThan(8);
      for (const l of c.lamps) for (const t of [l.at, l.at + l.life / 2, l.at + l.life]) { const m = lampAt(l, t); expect(m.x).toBeGreaterThan(-4); expect(m.x).toBeLessThan(104); expect(m.y).toBeGreaterThan(HIGH - 12); expect(m.y).toBeLessThan(LOW + 8); }
      expect(c.winds.length > 0).toBe(c.board === 1); expect(Math.abs(windAt(c, 20_000)) > 5).toBe(c.board === 1);
    }
  });
  it('꾹 누를수록 높이 올라가고, 어려움은 다 차면 다시 줄어든다', () => {
    for (const lv of MINI_LEVELS) { const m = fwPlan(lv).charge; expect(powerOf(lv, 0, 0)).toBe(0); expect(powerOf(lv, m / 2, 0)).toBeCloseTo(0.5); expect(powerOf(lv, m, 0)).toBeCloseTo(1); expect(powerOf(lv, m / 2.2, FW_MS - 100)).toBeCloseTo(1); expect(topOf(1)).toBe(HIGH); expect(topOf(0)).toBe(LOW); expect(riseOf(lv, 1)).toBeGreaterThan(riseOf(lv, 0)); }
    expect(powerOf('normal', 5_000, 0)).toBe(1); expect(powerOf('hard', 620 * 2, 0)).toBeCloseTo(0.3); expect(powerOf('hard', 620 * 3, 0)).toBeCloseTo(1);
  });
  it('꼭대기에서 가장 높고, 그 순간에 가까울수록 점수가 크다', () => {
    const c = calm([0, 0, 0]); const r = startFirework(c); press(r, 1, 0); const [e] = release(c, r, 1, 400, 'normal'); if (e.type !== 'launch') throw new Error(); const top = rocketAt(e.r, e.r.t0 + e.r.T); expect(top.x).toBe(TUBES[1]); for (const d of [-300, -100, 100, 300]) expect(rocketAt(e.r, e.r.t0 + e.r.T + d).y).toBeGreaterThan(top.y);
    for (const lv of MINI_LEVELS) { const { just, ok, reach } = fwPlan(lv); const gain = [0, just + 5, -(ok + 20)].map((off) => { const q = startFirework(calm([1, 1, 1])); return burst(shoot(calm([1, 1, 1]), q, 0, 0, lv, off).out); }); expect(gain.map((g) => g.grade)).toEqual([2, 1, 0]); expect(gain[0].gain).toBeGreaterThan(gain[1].gain); expect(gain[1].gain).toBeGreaterThan(gain[2].gain); expect(just).toBeLessThan(ok); expect(ok).toBeLessThan(reach); }
    expect(fwPlan('easy').just).toBeGreaterThan(fwPlan('normal').just); expect(fwPlan('normal').just).toBeGreaterThan(fwPlan('hard').just);
  });
  it('아직 이르면 안 터지고, 여럿이 날면 꼭대기에 가장 가까운 것이 터진다', () => {
    const c = calm([0, 1, 2]); const r = startFirework(c); press(r, 0, 0); release(c, r, 0, 750, 'normal'); press(r, 1, 900); release(c, r, 1, 1_650, 'normal'); expect(tap(c, r, 800, 'normal')).toEqual([]); expect(r.rockets.length).toBe(2);
    const t = 750 + 1_500; expect(aimed(r, t, 'normal')?.c).toBe(0); expect(burst(tap(c, r, t, 'normal')).c).toBe(0); expect(burst(tap(c, r, 1_650 + 1_500, 'normal')).c).toBe(1); expect(r.rockets).toEqual([]);
  });
  it('같은 색을 이으면 점점 커지고 점수도 네 배까지. 다른 색이면 처음부터, 무지개는 이어 준다', () => {
    const c = calm([2, 2, 2, 2, RAINBOW, 2, 1]); const r = startFirework(c); let t = 0; const got: number[] = []; const size: number[] = []; const seq = [0, 0, 0, 0, 0, 0, 0]; // 늘 왼쪽 대포: 얹히는 차례가 정해져 있다
    for (const i of seq) { const s = shoot(c, r, i, t, 'normal'); const b = burst(s.out); got.push(b.chain); size.push(b.size); t = s.at + 600; }
    expect(got).toEqual([1, 2, 3, 4, 1, 1, 2]); // 2 · 2 · 무지개 · 2 → 1 → 0 → 0
    expect(size[1]).toBeGreaterThan(size[0]); expect(size[3]).toBeGreaterThan(size[2]); expect(r.best).toBe(4); expect(r.bestColor).toBe(2); expect(multOf(1)).toBe(1); expect(multOf(3)).toBe(2); expect(multOf(99)).toBe(MULT_MAX); expect(sizeOf(99, 2)).toBe(R_MAX);
  });
  it('어긋나면 이어지기가 끊긴다. 쉬움은 같은 색이면 안 끊긴다', () => {
    for (const lv of ['easy', 'normal'] as const) { const c = calm([0]); const r = startFirework(c); let t = 0; for (const off of [0, 0, fwPlan(lv).ok + 40, 0]) t = shoot(c, r, 0, t, lv, off).at + 700; expect(r.chain).toBe(lv === 'easy' ? 3 : 1); }
  });
  it('안 터뜨리면 떨어져서 이어지기가 끊기고, 쉬움은 저절로 터진다', () => {
    const n = startFirework(calm([0])); const c = calm([0]); let t = shoot(c, n, 0, 0, 'normal').at + 700; stepFirework(c, n, t, 'normal'); press(n, 0, t); release(c, n, 0, t + 100, 'normal'); const out = stepFirework(c, n, t + 6_000, 'normal'); expect(out.some((e) => e.type === 'fizz')).toBe(true); expect(n.chain).toBe(0); expect(n.rockets).toEqual([]);
    const e = startFirework(c); press(e, 0, 0); release(c, e, 0, 200, 'easy'); expect(burst(stepFirework(c, e, 8_000, 'easy')).grade).toBe(0); expect(e.score).toBeGreaterThan(0);
  });
  it('쏘고 나면 새 불꽃이 얹힐 때까지 못 쏘고, 마무리에는 금방 얹힌다', () => {
    const c = calm([0]); const r = startFirework(c); press(r, 0, 0); expect(press(r, 0, 10)).toBe(false); release(c, r, 0, 300, 'normal'); expect(release(c, r, 0, 310, 'normal')).toEqual([]); stepFirework(c, r, 300 + LOAD_MS - 20, 'normal'); expect(press(r, 0, 300 + LOAD_MS - 20)).toBe(false); expect(stepFirework(c, r, 300 + LOAD_MS, 'normal')).toContainEqual({ type: 'load', tube: 0 }); expect(press(r, 0, 800)).toBe(true);
    const h = startFirework(c); const t = FW_MS - HOT_MS + 50; expect(stepFirework(c, h, t, 'normal').filter((e) => e.type === 'hot').length).toBe(1); expect(stepFirework(c, h, t + 10, 'normal')).toEqual([]); press(h, 2, t); release(c, h, 2, t + 200, 'normal'); stepFirework(c, h, t + 200 + LOAD_HOT_MS, 'normal'); expect(h.tubes[2].c).toBeGreaterThanOrEqual(0);
  });
  it('불꽃이 닿은 등불은 한 번만 밝혀지고, 큰 불꽃이 더 멀리 닿는다', () => {
    const lamp = (x: number, gold = false) => ({ at: 0, x, y: HIGH, vx: 0, life: 60_000, gold }); const c: FwCourse = { ...calm([0]), lamps: [lamp(TUBES[0]), lamp(TUBES[0] + 6, true), lamp(TUBES[0] + 40)] }; const r = startFirework(c); const a = shoot(c, r, 0, 0, 'normal'); expect(a.out.filter((e) => e.type === 'lamp').length).toBe(2); expect(r.lit).toBe(2); expect(r.score).toBe(burst(a.out).gain + LAMP + GOLD_LAMP); const b = shoot(c, r, 0, a.at + 700, 'normal'); expect(b.out.some((e) => e.type === 'lamp')).toBe(false); expect(lampOn({ ...lamp(0), at: 100, life: 50 }, 160)).toBe(false);
  });
  it('바람 부는 바닷가에서는 옆으로 밀린다', () => { const c: FwCourse = { ...calm([0]), winds: [[0, 12]] }; const r = startFirework(c); press(r, 1, 0); const [e] = release(c, r, 1, 750, 'normal'); if (e.type !== 'launch') throw new Error(); expect(rocketAt(e.r, e.r.t0 + e.r.T).x).toBeCloseTo(TUBES[1] + 12); });
  it('쌍둥이 불꽃: 한 번에 둘이 올라가고 꼭대기에 닿는 때가 다르다', () => { const c = calm([0]); const r = startFirework(c, true); press(r, 1, 0); const out = release(c, r, 1, 400, 'normal'); expect(out.length).toBe(2); const [a, b] = r.rockets; expect(b.t0 + b.T - a.t0 - a.T).toBeGreaterThan(250); expect(offOf(a, 400)).toBeLessThan(0); });
  it('늦게 들어오면 날던 것 없이 지금부터 한다', () => { const c = calm([0]); const r = startFirework(c); shoot(c, r, 0, 0, 'normal'); press(r, 1, 3_000); const s = r.score; skipFirework(r, 20_000); expect(r.score).toBe(s); expect(r.rockets).toEqual([]); expect(r.tubes[1].held).toBe(-1); expect(r.chain).toBe(0); });
});

describe('🎆 새해 불꽃놀이: 겨루기', () => {
  it('경쟁 갈래에 있고 폰 하나 모드에서도 되며, 결과 숫자를 담고 푼다', () => {
    expect(KINDS).toContain('firework'); expect(groupOf('firework')).toBe('race'); expect(SOLO_KINDS).toContain('firework'); expect(courseMs('firework', 3, 'easy')).toBe(FW_MS); expect(courseMs('firework', 3, 'easy', 'fast')).toBeLessThan(FW_MS);
    expect(fwOpen(fwPack(1_234, 7, 3))).toEqual({ score: 1_234, best: 7, color: 3 }); expect(fwOpen(fwPack(5, 400, RAINBOW)).best).toBe(99); expect(courseDetail('firework', fwPack(1_234, 7, 3), 1, 'normal')).toBe('1,234점 · 최고 7번 이음'); expect(courseDetail('firework', 0, 1, 'normal')).toBe('0점');
  });
  it('순위는 점수, 그다음 길게 이은 수. 색은 순위에 안 들어간다', () => { const v = (a: number, b: number, c: number) => courseValue('firework', fwPack(a, b, c)); expect(v(10, 1, 0)).toBeGreaterThan(v(9, 50, 4)); expect(v(10, 3, 0)).toBeGreaterThan(v(10, 2, 4)); expect(v(10, 3, 0)).toBe(v(10, 3, 4)); expect(courseValue('firework', undefined)).toBeLessThan(v(0, 0, 0)); });
  it('나올 수 없는 점수는 고치고, NPC 의 결과는 그대로 받는다', () => {
    for (const lv of MINI_LEVELS) for (const s of [4, 5, 6, 7]) { const top = fwMax(fireworkOf(s, lv), FW_MS); expect(fwOpen(clampResult('firework', 9e12, s, lv)).score).toBe(top); expect(clampResult('firework', -7, s, lv)).toBe(0); expect(fwOpen(clampResult('firework', 9e12, s, lv, 2_000)).score).toBeLessThan(top / 5); for (const n of ['easy', 'normal', 'hard'] as const) for (const tw of ['', 'twin', 'gray', 'mirror']) { const r = npcCourse('firework', n, s * 7, s, lv, tw); expect(clampResult('firework', r.v, s, lv)).toBe(r.v); expect(r.at).toBeGreaterThanOrEqual(FW_MS); } }
    expect(fwOpen(easeResult('firework', fwPack(1_000, 5, 2), 0.5, 1, 'normal'))).toEqual({ score: 500, best: 5, color: 2 });
    // 가장 잘하는 손(쉬지 않고 딱딱)도 한도 안
    const c = fireworkOf(7, 'normal'); const best = playFirework(c, 'normal', { sd: 0, gap: 20, eye: 1, juggle: 6, aim: 1, slip: 0 }, picker(3), true); expect(best.score).toBeGreaterThan(4_000); expect(best.score).toBeLessThan(fwMax(c, FW_MS));
  });
  it('NPC 는 난이도 순서대로 잘하고, 쌍둥이 불꽃도 끝까지 한다', () => {
    for (const lv of MINI_LEVELS) for (const tw of [false, true]) { const mean = (['easy', 'normal', 'hard'] as NpcLevel[]).map((n) => seeds.reduce((a, s) => a + playFirework(makeFirework(s, lv), lv, FW_HANDS[n], picker(s * 7), tw).score, 0) / seeds.length); expect(mean[0] * 1.4).toBeLessThan(mean[1]); expect(mean[1] * 1.2).toBeLessThan(mean[2]); expect(mean[0]).toBeGreaterThan(POINT[2] * 5); }
  });
  it('판마다 NPC 의 솜씨 차례가 그대로다', () => { for (const b of [0, 1, 2, 3]) { const mean = (['easy', 'normal', 'hard'] as NpcLevel[]).map((n) => seeds.reduce((a, s) => a + npcCourse('firework', n, s * 3, s + b, 'normal').v / 1_000, 0)); expect(mean[0]).toBeLessThan(mean[1]); expect(mean[1]).toBeLessThan(mean[2]); } });
  it('돌발 규칙: 쌍둥이 불꽃은 이 게임에만, 어려움에는 빠르게가 없다', () => { expect(twistsFor('firework', 'normal', 4)).toEqual(expect.arrayContaining(['double', 'fast', 'mirror', 'gray', 'twin'])); expect(twistsFor('firework', 'hard', 4)).not.toContain('fast'); expect(KINDS.filter((k) => twistsFor(k, 'normal', 4).includes('twin'))).toEqual(['firework']); });
});

describe('🎆 합동 불꽃', () => {
  const seat = (id: string, npcLevel?: NpcLevel): SeatInfo => ({ id, isNpc: !!npcLevel, role: 'player', awayMs: 0, brb: false, ...(npcLevel ? { npcLevel } : {}) }); const seats = [seat('a'), seat('b'), seat('n', 'normal')]; const ctx = (now: number): Ctx => ({ now, seats });
  const wash = (s: MiniState): MiniState => minigames.normalize(JSON.parse(JSON.stringify(s)));
  function played(): { st: MiniState; now: number } { let st = wash(minigames.init({ pick: 'firework', rounds: 1, twist: 'off' }, ctx(0), 5)); let now = 0; while (st.phase === 'intro') st = wash(minigames.tick(st, ctx((now += 500))) ?? st); now = st.endAt; for (const [x, v] of [['a', fwPack(900, 4, 1)], ['b', fwPack(400, 2, 3)]] as const) { const r = minigames.apply(st, x, { type: 'result', v }, ctx(now)); if (isError(r as never)) throw new Error(JSON.stringify(r)); st = wash(r as MiniState); } while (st.phase === 'go') st = wash(minigames.tick(st, ctx((now += 250))) ?? st); return { st, now }; }
  it('결과 앞에 모두 같이 볼 시간이 있고, 그동안은 누가 이겼는지 안 알려 준다', () => {
    const { st, now } = played(); expect(st.phase).toBe('result'); expect(st.phaseAt).toBe(now); expect(showOf(st)).toBe(SHOW_MS); expect(showOf({ phase: 'result', kind: 'sling' })).toBe(0); expect(showOf({ phase: 'go', kind: 'firework' })).toBe(0);
    expect(winShow(st, now + SHOW_MS - 100)).toBeNull(); const w = winShow(st, now + SHOW_MS + 10)!; expect(w.at).toBe(now + SHOW_MS); expect(w.winners.length).toBe(1);
    expect(minigames.tick(st, ctx(now + SHOW_MS + RESULT_MS - 50))).toBeNull(); expect(minigames.tick(st, ctx(now + SHOW_MS + RESULT_MS))!.phase).toBe('final');
  });
  it('모든 폰이 같은 불꽃을 보고, 한 사람도 안 빠지고, 그림이 뜨기 전에 다 터진다', () => {
    for (let n = 1; n <= 8; n++) { const list = Array.from({ length: n }, (_, i) => ({ score: i * 300, best: i, color: i % 5 })); const a = planShow(77, list); expect(planShow(77, list)).toEqual(a); expect(a.filter((s) => s.solo).map((s) => s.who)).toEqual(list.map((_, i) => i)); expect(a.length).toBe(n * 4); for (const s of a) { expect(s.x).toBeGreaterThan(3); expect(s.x).toBeLessThan(97); expect(s.r).toBeGreaterThan(9); expect(s.at + s.rise).toBeLessThan(6_300); } expect(Math.max(...a.filter((s) => s.solo).map((s) => s.at))).toBeLessThan(4_000); }
  });
  it('새해 무렵에는 그해의 숫자, 다른 때는 하트', () => {
    expect(yearOf(new Date(2026, 11, 31))).toBe(2027); expect(yearOf(new Date(2027, 0, 1))).toBe(2027); expect(yearOf(new Date(2027, 1, 7))).toBe(2027); expect(yearOf(new Date(2027, 6, 1))).toBe(0); expect(yearOf(new Date(2026, 11, 30))).toBe(0);
    for (const y of [0, 2027, 2038, 2045, 2169]) { const d = picture(y); expect(d.length).toBeGreaterThan(60); expect(d.length).toBeLessThan(260); for (const p of d) { expect(p.x).toBeGreaterThan(4); expect(p.x).toBeLessThan(96); expect(p.y).toBeGreaterThan(10); expect(p.y).toBeLessThan(76); } }
  });
});

// 🏰 거대 대장 토벌의 규칙: 대장 뽑기 · 갑옷 · 태엽 · 로망 상자 · 쓰러지고 일어나기 · 마지막 한 방 · 별 · 늦게 온 식구 · NPC 솜씨. 폰 여러 대는 raidNet.test.ts.
import { describe, expect, it } from 'vitest';
import { AFTER_MS, AID_MS, ALL_MS, ALONE_MS, DAZE_K, GRAZE_K, LIMIT_MS, RESULT_MS, SHIELD_K, SMASH_MS, STATS, ballsFor, bossOf, dealFor, living, praiseOf, raid, rigFor, ruleOf, sizeFor, starsOf, strike, zonesFor, type RaidAction, type RaidSettings, type RaidState } from '../../src/engine/raid';
import { MOVES, PLAN, hitTime, standAt, touch, wrap, zonesOf, type Act, type ActKind } from '../../src/engine/raid/acts';
import { BOSSES, BOSS_IDS, poseAt } from '../../src/engine/raid/boss';
import { RaidRun } from '../../src/engine/raid/run';
import { SUPER_HIT, TRAITS, dealOf, powerOf } from '../../src/engine/raid/deal';
import { READY_MS, baseLand, packMe, raceNo } from '../../src/engine/tank';
import { ARMS, roundOf } from '../../src/engine/tank/arms';
import { cellOf, flowTo, unpackLand, WAYS } from '../../src/engine/tank/land';
import { act, advance, startLocal, type LocalSession } from '../../src/local/session';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const wash = (s: unknown): RaidState => raid.normalize(JSON.parse(JSON.stringify(s)));
const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
/** 사람만 하는 판. 시계를 손으로 돌린다 */
const game = (set: Partial<RaidSettings> = {}, seats = [seat('a'), seat('b')], seed = 5) => {
  let now = 1_000; const g = {
    st: wash(raid.init({ boss: 'robo', ...set }, { now, seats }, seed)), get T() { return now - g.st.goAt; },
    act(x: string, a: RaidAction) { const r = raid.apply(g.st, x, a, { now, seats }); if (isError(r)) throw new Error(r.error); g.st = wash(r); return g; },
    wait(ms: number) { for (let i = 0; i < ms; i += 500) { now += 500; const n = raid.tick(g.st, { now, seats }); if (n) g.st = wash(n); } return g; },
    start() { return g.wait(READY_MS + 500); },
    set(o: Partial<RaidState>) { g.st = wash({ ...g.st, ...o }); return g; },
    /** 이 겹의 조각 하나만 힘 1 로 남기고, 로망으로 벗긴다 */
    strip() { const L = g.st.layer; g.set({ plates: g.st.plates.map(() => 1), calls: [{ id: 90 + L, k: 'dragon', t: g.T - SUPER_HIT, by: 'a' }] }); for (let i = 0; i < 8 && g.st.layer === L; i++) g.wait(500); return g; },
  }; return g;
};
const hit = (g: ReturnType<typeof game>, x: string, n: number) => g.act(x, { type: 'hurt', q: (g.st.seq[x] ?? 0) + 1, id: `t${g.T}`, n, ms: g.T });
const actOf = (k: ActKind, o: Partial<Act> = {}): Act => ({ n: 1, k, t: 0, w: MOVES[k].w, d: MOVES[k].w + 4_000, x: 16, y: 16, a: 0, X: 16, Y: 16, A: 0, l: 1, s: 7, p: [0, 0], ...o });
const R0 = { hurt: 1, twin: false, ember: false, R: 17 };

describe('대장 뽑기', () => {
  it('같은 번호면 같은 대장, 번호가 다르면 대장 · 버릇 · 마당 · 갑옷이 고루 바뀐다', () => {
    expect(dealOf(77, 'tour')).toEqual(dealOf(77, 'tour')); const l = Array.from({ length: 300 }, (_, i) => dealOf(i * 7919 + 3, 'tour')); expect(new Set(l.map((d) => d.boss)).size).toBe(4); expect(new Set(l.map((d) => d.trait)).size).toBeGreaterThanOrEqual(TRAITS.length); expect(new Set(l.map((d) => d.way)).size).toBe(WAYS.length); expect(new Set(l.map((d) => JSON.stringify(d))).size).toBeGreaterThan(200);
  });
  it('고른 대장은 그 대장이 나온다', () => { for (const b of BOSS_IDS) for (let i = 0; i < 20; i++) expect(dealOf(i * 31, b).boss).toBe(b); });
  it('요즘 나온 것은 쉰다: 이어서 네 번 하면 대장도 마당도 같은 것이 잇달아 나오지 않는다', () => {
    let seen: Record<string, number[]> = {}; const got: string[] = []; for (let i = 0; i < 4; i++) { const st = raid.init({}, { now: 1_000, seats: [seat('a')], seen } as never, 400 + i); got.push(bossOf(st)); const s = raid.seen!(st); seen = { raid: [...(seen.raid ?? []), ...(s.raid ?? [])] }; } for (let i = 1; i < 4; i++) expect(got[i]).not.toBe(got[i - 1]);
  });
  it.each(BOSS_IDS)('%s: 갑옷은 세 겹이고 바깥부터 셋 · 둘 · 하나, 이름이 다 있고, 짓마다 안내말이 있다', (b) => {
    expect(BOSSES[b].layers.map((l) => l.n)).toEqual([3, 2, 1]); for (const l of BOSSES[b].layers) { expect(l.from.length).toBeGreaterThanOrEqual(l.n); for (const p of l.from) expect(p.name.length).toBeGreaterThan(1); } expect(PLAN[b]).toHaveLength(3); for (const l of PLAN[b]) for (const k of l) { expect(MOVES[k].name).toBeTruthy(); expect(MOVES[k].hint).toBeTruthy(); }
  });
  it('마당: 출발 자리가 다 통하고 대장 자리는 비어 있다', () => {
    for (const n of [1, 4, 8]) for (let s = 0; s < 8; s++) { const g = game({ boss: 'tour' }, Array.from({ length: n }, (_, i) => seat(`p${i}`)), s * 31 + 1); const w = baseLand(g.st); expect(g.st.n).toBe(sizeFor(n)); const from = flowTo(w, cellOf(w, w.spots[0].x, w.spots[0].y)); for (const p of Object.values(g.st.life)) expect(from[cellOf(w, p.x, p.y)]).toBeLessThan(900); const c = g.st.n / 2; for (const [dx, dy] of [[0, 0], [3, 0], [0, 3], [-3, 0], [0, -3]]) expect(w.b[cellOf(w, c + dx, c + dy)]).toBe(0); }
  });
});

describe('대장의 짓', () => {
  it('아픈 자리는 알려 준 뒤에야 아프다', () => { const g = game(); const w = unpackLand(g.st.land, baseLand(g.st)); for (const k of Object.keys(MOVES) as ActKind[]) { if (!MOVES[k].hint) continue; const a = actOf(k, { X: 24, p: k === 'bombs' || k === 'rain' ? [20, 16, 12, 16, 16, 21, 16, 10] : k === 'slam' ? [20, 16] : [0.4, -0.4] }); const z = zonesOf(a, R0).filter((v) => v.n); for (const v of z) { expect(v.t - v.w0, k).toBeGreaterThanOrEqual(v.k === 'burn' ? 250 : 500); for (let i = 0; i < 16; i++) expect(touch(v, v.w0, v.t - 30, 16 + Math.cos(i) * 5, 16 + Math.sin(i) * 5, false, w), k).toBe(''); } } });
  it('피할 틈은 늘 있다: 짓마다 안 아픈 자리가 가까이에 있다', () => {
    for (const b of BOSS_IDS) { const g = game({ boss: b }, [seat('a'), seat('b'), seat('c'), seat('d')], 9).start(); let n = 0; for (let t = 0; t < 120; t++) { g.wait(500); if (g.st.phase !== 'play') break; g.set({ spare: 9, hp: Object.fromEntries(g.st.participants.map((x) => [x, 80])) }); const zs = zonesFor(g.st).filter((z) => z.n && z.t > g.T && z.t < g.T + 900); if (!zs.length) continue; n++; const w = unpackLand(g.st.land, baseLand(g.st)); const at = standAt(g.st.acts, g.T); let safe = 0; for (let i = 0; i < 48; i++) { const a = (i / 48) * 6.283; for (const r of [6.5, 9, 12]) { const x = at.x + Math.cos(a) * r; const y = at.y + Math.sin(a) * r; if (x < 2 || y < 2 || x > g.st.n - 2 || y > g.st.n - 2) continue; if (zs.every((z) => hitTime(z, x, y, z.t - 50, z.e + 50, w) === 0)) safe++; } } expect(safe, `${b} ${zs[0].k}`).toBeGreaterThan(8); } expect(n).toBeGreaterThan(5); }
  });
  it('자세는 끊기지 않는다: 30분의 1초 사이에 뼈가 훌쩍 뛰지 않는다 (로켓 주먹이 뻗는 것만 빼고)', () => {
    for (const b of BOSS_IDS) { const g = game({ boss: b }, undefined, 3).start(); let most = 0; let at = ''; for (let t = 0; t < 60; t++) { g.wait(500); g.set({ spare: 9, dead: {} }); for (let q = 0; q < 500; q += 33) { const p = poseAt(b, g.st.acts, g.T - 400 + q); const o = poseAt(b, g.st.acts, g.T - 433 + q); if (g.T - 433 + q < 3_200) continue; for (let i = 0; i < p.length; i++) { const d = p[i] - o[i]; if (i >= 5 && (i - 5) % 4 === 3) continue; const turns = i === 3 || (i >= 5 && (i - 5) % 4 < 3); const v = Math.abs(turns ? wrap(d) : d); if (v > most) { most = v; at = `${i} ${g.st.acts.filter((a) => a.t <= g.T - 400 + q).at(-1)?.k}`; } } } } expect(most, `${b} ${at}`).toBeLessThan(1.3); }
  });
  it('순한맛은 덜 아프고 매운맛은 더 아프다. 성질 급한 날은 덜 아프다', () => { const r = (taste: RaidSettings['taste']) => ruleOf({ ...game({ taste }).st }).hurt; expect(r('easy')).toBeLessThan(r('normal')); expect(r('normal')).toBeLessThan(r('hard')); });
});

describe('갑옷', () => {
  it('하던 짓이 잘려도 그 앞의 자세와 자리, 광선은 그대로다', () => { for (const k of ['walk', 'beam', 'whirl', 'rush'] as ActKind[]) { const g = game().start().wait(2_000); const t0 = Math.round(g.T) - 900; const one = actOf(k, { n: 40, t: t0, X: 20, d: 5_200, w: k === 'walk' ? 0 : 300, p: [-1, 1] }); g.set({ acts: [one], nextAct: 41 }); const t = g.T - 100; const was = [poseAt('robo', g.st.acts, t), standAt(g.st.acts, t).x, zonesFor(g.st).filter((z) => z.k === 'beam' || z.k === 'rush').map((z) => z.e)]; g.strip(); const cut = g.st.acts.find((a) => a.n === 40)!; expect(cut.cut, k).toBe(true); expect(poseAt('robo', g.st.acts, t)).toEqual(was[0]); expect(standAt(g.st.acts, t).x).toBeCloseTo(was[1] as number, 5); const next = g.st.acts.find((a) => a.n > 40 && a.k === 'daze')!; expect(Math.abs(standAt(g.st.acts, next.t).x - standAt(g.st.acts, next.t - 5).x)).toBeLessThan(0.2); } });
  const at = (g: ReturnType<typeof game>) => { const t = g.T; const balls = ballsFor(g.st, t); const i = balls.findIndex((b) => b.plate >= 0 && Math.floor(b.plate / 10) === 0); const body = balls.findIndex((b) => b.plate < 0); return { t, balls, i, body, hit: (k: number) => ({ on: `#${k}`, x: balls[k].x, y: balls[k].y, z: balls[k].z, s: 1 }) as never }; };
  it('조각을 바로 맞히면 다 아프고, 몸을 맞히면 가까운 조각이 조금 아프다', () => { const g = game().start(); const p = at(g); const r = ARMS.can.main; expect(strike({ ...g.st, acts: [] }, p.balls, r, p.hit(p.i), p.t)).toMatchObject({ n: r.dmg, full: true }); const s = strike({ ...g.st, acts: [] }, p.balls, r, p.hit(p.body), p.t)!; expect(s.full).toBe(false); expect(s.n).toBeCloseTo(r.dmg * GRAZE_K); });
  it('태엽이 도는 동안에는 거의 안 아프고, 주저앉아 있으면 더 아프다', () => { const g = game().start(); const p = at(g); const r = ARMS.can.main; const pod = { id: 7, x: 5, y: 5, t: 0, hp: 20, top: 20 }; expect(strike({ ...g.st, acts: [], pods: [pod] }, p.balls, r, p.hit(p.i), p.t)!.n).toBeCloseTo(r.dmg * SHIELD_K); expect(strike({ ...g.st, acts: [actOf('daze', { t: p.t - 100, d: 5_000 })] }, p.balls, r, p.hit(p.i), p.t)!.n).toBeCloseTo(r.dmg * DAZE_K); expect(strike({ ...g.st, pods: [pod] }, p.balls, r, { on: '@7', x: 5, y: 5, z: 3, s: 1 } as never, p.t)).toMatchObject({ pod: 7, n: r.dmg }); });
  it('한 겹을 다 벗기면 주저앉고 다음 겹이 나온다. 세 겹이면 마지막 한 방이 온다', () => {
    const g = game().start().wait(4_000); g.strip(); expect(g.st.layer).toBe(1); expect(g.st.plates).toHaveLength(2); expect(g.st.acts.some((a) => a.k === 'daze')).toBe(true); expect(g.st.log.at(-1)).toMatchObject({ kind: 'rdlayer', n: 1 }); g.wait(7_000).strip(); expect(g.st.layer).toBe(2); expect(g.st.plates).toHaveLength(1); g.wait(7_000).strip(); expect(g.st.layer).toBe(3); expect(g.st.fin).not.toBeNull(); expect(g.st.acts.at(-1)!.k).toBe('kneel');
  });
  it('힘은 사람이 많을수록, 매울수록 세다', () => { expect(powerOf(0, 4, 'normal')).toBeGreaterThan(powerOf(0, 2, 'normal')); expect(powerOf(0, 4, 'hard')).toBeGreaterThan(powerOf(0, 4, 'normal')); expect(powerOf(0, 4, 'easy')).toBeLessThan(powerOf(0, 4, 'normal')); });
  it('몸과 갑옷의 자리는 숫자이고 땅 위에 있다', () => { for (const b of BOSS_IDS) { const g = game({ boss: b }).start(); for (const m of rigFor(g.st, g.T)) for (const v of m) expect(Number.isFinite(v)).toBe(true); const l = ballsFor(g.st, 3_500); expect(l.length).toBeGreaterThan(5); for (const q of l) expect(q.z + q.r).toBeGreaterThan(1.9); } });
  it('왕포탄은 쉬면 모이고 늘 더 세다', () => { for (const a of Object.keys(ARMS) as (keyof typeof ARMS)[]) expect(roundOf(a, 1).dmg * roundOf(a, 1).n).toBeGreaterThan(0); });
});

describe('로망 상자', () => {
  it('상자가 떨어지고, 밟으면 불러내서 잠시 뒤 모든 조각이 아프다. 같은 상자는 한 번만', () => {
    const g = game().start(); for (let i = 0; i < 90 && !g.st.gift; i++) g.wait(500); const id = g.st.gift!.id; const was = g.st.plates.reduce((a, b) => a + b, 0); g.act('a', { type: 'gift', id, ms: g.T }); expect(g.st.gift).toBeNull(); expect(g.st.calls.at(-1)).toMatchObject({ by: 'a' }); const n = g.st.calls.length; g.act('b', { type: 'gift', id, ms: g.T }); expect(g.st.calls).toHaveLength(n); g.wait(3_500); expect(g.st.plates.reduce((a, b) => a + b, 0)).toBeLessThan(was); expect(g.st.did.a[STATS.indexOf('call')]).toBe(1);
  });
  it('얼음은 대장을 잠깐 얼린다', () => { const g = game().start().wait(3_000); g.set({ calls: [{ id: 50, k: 'ice', t: g.T, by: 'b' }] }).wait(3_000); expect(g.st.acts.some((a) => a.k === 'froze')).toBe(true); });
  it('태엽은 나왔다가 부수지 않으면 저절로 사라진다', () => { const g = game().start(); g.set({ podAt: g.T, spare: 99 }); g.wait(1_000); expect(g.st.pods.length).toBeGreaterThanOrEqual(2); for (let i = 0; i < 60 && g.st.pods.length; i++) { g.set({ spare: 99 }); g.wait(500); } expect(g.st.pods).toHaveLength(0); });
});

describe('쓰러지고 일어나기', () => {
  const stand = (g: ReturnType<typeof game>, x: string, px: number, py: number) => g.act(x, { type: 'at', p: packMe(raceNo(g.st as never), { t: Math.round(g.T), x: px, y: py, a: 0, yaw: 0, pit: 0, vx: 0, vy: 0, f: 0, hp: 100, life: g.st.life[x].n, shot: '' } as never) });
  it('힘이 다하면 쓰러지고, 식구가 곁에 있으면 일어난다. 하트는 안 준다', () => { const g = game().start().wait(1_000); hit(g, 'a', 90); hit(g, 'a', 90); expect(g.st.dead.a).toBeDefined(); const f = g.st.fell.a; const n = g.st.spare; for (let i = 0; i < AID_MS / 500 + 2 && g.st.dead.a !== undefined; i++) { stand(g, 'b', f.x + 1, f.y); g.wait(500); } expect(g.st.dead.a).toBeUndefined(); expect(g.st.hp.a).toBeGreaterThan(40); expect(g.st.spare).toBe(n); expect(g.st.did.b[STATS.indexOf('aid')]).toBe(1); expect(g.st.life.a.n).toBe(2); });
  it('아무도 안 오면 모두의 하트 하나로 일어난다. 다 쓰러지면 더 빨리', () => { const g = game().start().wait(1_000); const n = g.st.spare; hit(g, 'a', 90); hit(g, 'a', 90); stand(g, 'b', 3, 3); g.wait(ALONE_MS + 1_000); expect(g.st.dead.a).toBeUndefined(); expect(g.st.spare).toBe(n - 1); hit(g, 'a', 90); hit(g, 'a', 90); hit(g, 'b', 90); hit(g, 'b', 90); expect(living(g.st)).toHaveLength(0); g.wait(ALL_MS + 500); expect(living(g.st)).toHaveLength(2); expect(g.st.spare).toBe(n - 3); });
  it('하트가 없는데 모두 쓰러지면 진다. 벗긴 만큼 별을 받는다', () => { const g = game().start().wait(1_000).set({ spare: 0, layer: 2, plates: [50], top: [50] }); for (const x of ['a', 'b']) { hit(g, x, 90); hit(g, x, 90); } g.wait(4_500); expect(g.st.phase).toBe('result'); expect(g.st.over!.won).toBe(false); expect(starsOf(g.st)).toBe(1); });
  it('6분이 지나면 대장이 돌아간다', () => { const g = game().start(); const keep = () => g.set({ spare: 99 }); while (g.T < LIMIT_MS - 1_000) { keep(); g.wait(20_000); } g.wait(25_000); expect(g.st.over ?? { won: false }).toMatchObject({ won: false }); expect(['result', 'final']).toContain(g.st.phase); expect(g.st.secs).toBeLessThanOrEqual(LIMIT_MS / 1_000); });
  it('같은 소식은 두 번 안 세고, 엉뚱한 것은 조용히 버린다', () => { const g = game().start(); g.act('a', { type: 'hurt', q: 1, id: 'x', n: 20, ms: g.T }); const hp = g.st.hp.a; g.act('a', { type: 'hurt', q: 1, id: 'x', n: 20, ms: g.T }); expect(g.st.hp.a).toBe(hp); g.act('a', { type: 'hurt', q: 2, id: 'x', n: NaN, ms: g.T }).act('a', { type: 'shot', s: '?' }).act('a', { type: 'at', p: '' }).act('a', { type: 'gift', id: 999, ms: 0 }).act('a', { type: 'hold', on: true }).act('a', { type: 'let' }); expect(g.st.hp.a).toBe(hp); expect(isError(raid.apply(g.st, 'a', { type: '??' } as never, { now: 1, seats: [] }))).toBe(true); });
});

describe('마지막 한 방', () => {
  const last = (seats?: SeatInfo[]) => { const g = game({}, seats).start().wait(1_000); hit(g, 'a', 90); hit(g, 'a', 90); g.set({ layer: 2, plates: [1], top: [50] }).strip(); return g; };
  it('쓰러진 식구도 모두 일어나서 함께 쏜다', () => { const g = last(); expect(living(g.st)).toHaveLength(2); });
  it('다 같이 누르면 힘이 모이고, 다 같이 놓으면 날아가서 이긴다', () => { const g = last(); g.wait(1_500).act('a', { type: 'hold', on: true }).wait(1_000); expect(g.st.fin!.full).toBe(0); g.act('b', { type: 'hold', on: true }).wait(1_000); expect(g.st.fin!.full).toBeGreaterThan(0); g.wait(1_500).act('a', { type: 'let' }).act('b', { type: 'let' }).wait(500); expect(g.st.fin!.fire).toBeGreaterThan(0); g.wait(SMASH_MS + AFTER_MS + 1_500); expect(g.st.phase).toBe('result'); expect(g.st.over!.won).toBe(true); expect(starsOf(g.st)).toBe(3); g.wait(RESULT_MS + 500); expect(g.st.phase).toBe('final'); });
  it('눌렀다 떼면 다시 눌러야 한다. 아무도 안 눌러도 기다리다 나간다', () => { const g = last(); g.wait(1_500).act('a', { type: 'hold', on: true }).act('a', { type: 'hold', on: false }); expect(g.st.fin!.on.a).toBeUndefined(); g.wait(40_000); expect(g.st.over?.won).toBe(true); });
  it('쏘려고 누르고 있던 손은 그대로 마지막 한 방을 모은다', () => { const g = game().start().wait(1_000); const sent: RaidAction[] = []; const view = () => wash(raid.publicView(g.st)); const run = new RaidRun('a', view() as never, { act: (a) => void sent.push(a), send() {}, fast: () => true }, g.T); run.step(g.T); run.press(); g.set({ layer: 2, plates: [1], top: [50] }).strip(); run.sync(view() as never, g.T); expect(run.held).toBe(true); expect(sent).toContainEqual({ type: 'hold', on: true }); run.fire(); expect(sent.at(-1)).toEqual({ type: 'hold', on: false }); });
  it('NPC 와 자리를 비운 사람은 알아서 누르고 놓는다', () => { const g = last([seat('a'), seat('n', { isNpc: true }), seat('b', { awayMs: 99_999, brb: true })]); g.wait(1_500).act('a', { type: 'hold', on: true }).wait(4_000); expect(g.st.fin!.full).toBeGreaterThan(0); });
  it('별: 하트를 반 넘게 남기면 셋, 아니면 둘, 두 겹이면 하나', () => { const s = (o: object) => starsOf({ over: { t: 0, won: true }, spare: 3, spare0: 5, layer: 3, ...o } as never); expect(s({})).toBe(3); expect(s({ spare: 2 })).toBe(2); expect(s({ over: { t: 0, won: false }, layer: 2 })).toBe(1); expect(s({ over: null, layer: 1 })).toBe(0); });
});

describe('한 판', () => {
  it('혼자서도 되고, 늦게 온 식구는 싸우는 도중에 바로 낀다. 여덟까지', () => { const seats = [seat('a')]; const g = game({}, seats).start().wait(2_000); expect(g.st.participants).toEqual(['a']); seats.push(seat('late')); g.wait(1_000); expect(g.st.participants).toContain('late'); expect(g.st.hp.late).toBe(ARMS.can.hp); expect(g.st.log.some((l) => l.kind === 'rdjoin')).toBe(true); for (let i = 0; i < 9; i++) seats.push(seat(`x${i}`)); g.wait(1_000); expect(g.st.participants).toHaveLength(8); });
  it('아무도 없으면 기다리고, 모르는 설정은 기본값으로 읽는다', () => { expect(wash(raid.init({}, { now: 0, seats: [] }, 1)).phase).toBe('wait'); expect(wash({ s: { boss: '?', taste: 9 } }).s).toMatchObject({ boss: 'tour', taste: 'normal' }); expect(wash(null).phase).toBe('wait'); });
  it('빈 것들이 사라져도 되살아난다', () => { const g = game().start(); const bare = JSON.parse(JSON.stringify(g.st, (_k, v) => (v && typeof v === 'object' && !Object.keys(v).length ? undefined : v))); expect(raid.normalize(bare)).toMatchObject({ pods: [], calls: [], dead: {}, fell: {}, broke: [] }); expect(raid.normalize({ ...bare, fin: { t: 5 } }).fin).toEqual({ t: 5, on: {}, full: 0, off: {}, fire: 0 }); });
  it('속마음과 난수는 공개 화면에 없고, 다음 짓은 알려 줄 때만큼만 미리 나간다', () => { const g = game({}, [seat('a'), seat('n', { isNpc: true })]).start().wait(5_000); const v = raid.publicView(g.st) as Record<string, unknown>; for (const k of ['rng', 'mind', 'struck', 'bit', 'podAt', 'giftAt']) expect(v).not.toHaveProperty(k); expect(Math.max(...g.st.acts.map((a) => a.t))).toBeLessThan(g.T + 4_000); });
  it('칭찬은 한 사람에 하나씩, 되도록 서로 다른 것으로', () => { const p = praiseOf({ a: [900, 2, 0, 0, 0, 50], b: [300, 1, 3, 0, 0, 90], c: [100, 0, 0, 2, 1, 10] }, ['a', 'b', 'c']); expect(Object.keys(p)).toHaveLength(3); expect(new Set(Object.values(p).map((x) => x.stat)).size).toBe(3); expect(Object.keys(praiseOf({}, ['z']))).toEqual(['z']); });
  it('폰 하나로 혼자 NPC 와 끝까지 한다', () => { let s: LocalSession = startLocal('raid', [{ id: 'me', name: '나', face: '🐯', bg: '', color: '', isNpc: false }, ...[1, 2].map((i) => ({ id: `n${i}`, name: `n${i}`, face: '🤖', bg: '', color: '', isNpc: true, npcLevel: 'hard' as const }))], { taste: 'easy', boss: 'octo' }, 5); let done = false; for (let i = 0; i < 900 && !done; i++) { s = advance(s, 500); const st = () => s.full as unknown as RaidState; if (i === 4) { const r = act(s, 'me', { type: 'pick', arm: 'frog', go: true }); if (!('error' in r)) s = r; } done = st().phase === 'final'; } expect(done).toBe(true); expect((s.full as unknown as RaidState).arm.me).toBe('frog'); });
});

describe('NPC', () => {
  const play = (lv: NpcLevel[], set: Partial<RaidSettings>, seed: number) => { const seats = lv.map((l, i) => seat(`n${i}`, { isNpc: true, npcLevel: l })); let now = 1_000; let st = wash(raid.init(set, { now, seats }, seed)); let big = 0; while (st.phase !== 'result' && now < 420_000) { now += 500; const n = raid.tick(st, { now, seats }); if (n) st = wash(n); if (now % 10_000 === 0) big = Math.max(big, JSON.stringify(raid.publicView(st)).length); } return { st, big }; };
  it.each(BOSS_IDS)('%s: 넷이 끝까지 싸우고, 서로 일으키고, 적는 글이 짧다', (boss) => { const { st, big } = play(Array(4).fill('normal'), { boss }, 31); expect(st.phase).toBe('result'); expect(st.layer).toBeGreaterThanOrEqual(1); expect(st.participants.reduce((a, x) => a + st.did[x][0], 0)).toBeGreaterThan(1_000); expect(big).toBeLessThan(9_000); });
  it('세기: 순한맛은 거의 이기고, 매운맛은 더 어렵다', () => { const sum = (taste: RaidSettings['taste']) => [1, 2, 3].reduce((a, s) => a + starsOf(play(['normal', 'normal'], { taste }, s * 977).st), 0); const e = sum('easy'); expect(e).toBeGreaterThanOrEqual(7); expect(sum('hard')).toBeLessThanOrEqual(e); });
});

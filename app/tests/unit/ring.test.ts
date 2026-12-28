// 🥊 으라차차 링의 규칙: 링 · 무기 · 몸(걷기 · 뛰기 · 날아가기 · 붙잡기) · 맞기 · 목숨과 점수 · 구름 위 장난 · 편 · 순위 · NPC 솜씨. 폰 여러 대는 ringNet.test.ts.
import { describe, expect, it } from 'vitest';
import { BACK_MS, HEAL, HURRY_MS, KO_POINTS, LIVES, READY_MS, RING_DEFAULTS, SAFE_MS, TOSS_MS, groundOf, living, raceNo, rankOf, readMove, ring, type RingAction, type RingSettings, type RingState } from '../../src/engine/ring';
import { ARMS, ARM_IDS, DREAM_ARMS, HOME_ARMS, HP, away, chargeMs, heavy, lenOf, moveOf, type ArmId } from '../../src/engine/ring/arms';
import { DOWN, FELL_Z, FREE, HANG, HELD, STUN, begin, blowOf, dangerBlow, dangerTall, dive, farther, frozen, hurt, leap, newBody, shotAt, shotEnd, stepBody, touches, zoneAt, zoneEnd, zoneHits, zoneN, type Body, type Happen } from '../../src/engine/ring/body';
import { RINGS, WARN, dangers, edgeOf, innerOf, inside, ringOf, sizeAt, spotOf, tideOf, windOf } from '../../src/engine/ring/rings';
import { ACT_LEN, LINE_LEN, Track, packAct, packMe, readAct, unpackMe, type Act } from '../../src/engine/ring/line';
import { act, advance, startLocal, type LocalSession } from '../../src/local/session';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const wash = (s: unknown): RingState => ring.normalize(JSON.parse(JSON.stringify(s)));
const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const still = { x: 0, y: 0 }; const sand = ringOf('sand', 4);
/** 몸 하나를 ms 만큼 굴린다. 무슨 일이 있었나 돌려준다 */
const roll = (b: Body, ms: number, o: { g?: typeof sand; arm?: ArmId; go?: { x: number; y: number }; brake?: boolean; from?: number } = {}): Happen[] => { const out: Happen[] = []; const t0 = o.from ?? 0; for (let t = 16; t <= ms; t += 16) stepBody(b, o.g ?? sand, o.arm ?? 'bang', o.go ?? still, t0 + t, 16, o.brake ?? false, (h) => out.push(h)); return out; };

describe('링 열', () => {
  it.each(RINGS.map((r) => r.id))('%s: 서는 자리는 모두 링 위이고 끝에서 떨어져 있으며 서로 겹치지 않는다', (id) => {
    for (const n of [2, 5, 8]) { const g = ringOf(id, n); const spots = Array.from({ length: n }, (_, i) => spotOf(g, i, n)); for (const s of spots) { expect(inside(g, s.x, s.y)).toBe(true); expect(edgeOf(g, s.x, s.y).d).toBeGreaterThan(0.7); } for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) expect(Math.hypot(spots[i].x - spots[j].x, spots[i].y - spots[j].y)).toBeGreaterThan(1.3); }
    expect(ringOf(id, 8).R).toBeGreaterThan(ringOf(id, 2).R);
  });
  it('도넛은 가운데에도 구멍이 있다', () => { expect(inside(ringOf('donut', 4), 0, 0)).toBe(false); expect(inside(sand, 0, 0)).toBe(true); });
});

describe('무기 열여섯', () => {
  it('저마다 다르고, 설명이 짧고, 다 톡톡톡 · 꾹 · 재주가 있다', () => {
    expect(HOME_ARMS).toHaveLength(8); expect(DREAM_ARMS).toHaveLength(8); expect(DREAM_ARMS[0]).toBe('flame'); for (const f of [(a: ArmId) => ARMS[a].trick.name, (a: ArmId) => ARMS[a].emoji, (a: ArmId) => ARMS[a].name]) expect(new Set(ARM_IDS.map(f)).size).toBe(16);
    for (const a of ARM_IDS) { const x = ARMS[a]; for (const k of ['1', '2', '3', 'h', 's', 'a']) expect(moveOf(a, k), a + k).not.toBeNull(); expect(x.name.length).toBeLessThan(8); expect(x.text.length).toBeLessThan(26); expect(x.trick.text.length).toBeLessThan(40); expect(moveOf(a, 'h')!.kb).toBeGreaterThan(moveOf(a, '1')!.kb); expect(moveOf(a, 'h')!.n).toBeGreaterThan(moveOf(a, '1')!.n); }
  });
  it('한 방에 지는 무기는 없다: 가장 센 것도 힘의 4분의 1이 안 된다', () => { for (const a of ARM_IDS) for (const m of Object.values(ARMS[a].moves)) expect(Math.round(m.n * heavy(1))).toBeLessThan(HP / 4); });
  it('모을수록 세지고, 힘이 없을수록 멀리 날아간다', () => { expect(heavy(1)).toBeGreaterThan(heavy(0)); expect(farther(HP)).toBeLessThan(farther(50)); expect(farther(50)).toBeLessThan(farther(0)); expect(blowOf('bang', 'h', 1, 0, 0, 0, 1, 0).n).toBeGreaterThan(blowOf('bang', 'h', 0, 0, 0, 0, 1, 0).n); });
  it('닿는 거리와 쪽이 맞아야 맞는다. 쿵은 뛰면 피한다', () => { const m = moveOf('hand', '1')!; expect(touches(m, 0, 0, 0, 0, 2, 0, 0)).toBe(true); expect(touches(m, 0, 0, 0, 0, 2.6, 0, 0)).toBe(false); expect(touches(m, 0, 0, 0, Math.PI, 2, 0, 0)).toBe(false); const h = moveOf('bang', 'h')!; expect(touches(h, 0, 0, 0, 0, -1.5, 0, 0)).toBe(true); expect(touches(h, 0, 0, 0, 0, -1.5, 0, 0.9)).toBe(false); });
  it('던진 것은 앞으로 날아가 떨어지고, 귤 잔치는 사방으로 간다', () => { const m = moveOf('gyul', '1')!; const e = shotEnd(m); expect(shotAt(m, 0, 0, 0, 0, e).x).toBeGreaterThan(4); const s = moveOf('gyul', 's')!; const all = Array.from({ length: s.shot!.fan! }, (_, i) => shotAt(s, i, 0, 0, 0, 0.3)); expect(Math.abs(all.reduce((a, p) => a + p.x, 0))).toBeLessThan(0.01); expect(new Set(all.map((p) => p.x.toFixed(2) + p.y.toFixed(2))).size).toBe(10); });
  it('효자손은 끌어당기고, 샅바는 들어 던진다', () => { const p = blowOf('hand', 's', 0, 0, 0, 0, 4, 0); expect(Math.cos(p.dir)).toBeLessThan(-0.9); const g = blowOf('ssireum', 's', 0, 0, 0, 0, 1, 0); expect(g.hold).toBeGreaterThan(300); const b = newBody(1, 0, 0); hurt(b, g, 80, 'pan', 0); expect(b.st).toBe(HELD); expect(roll(b, 1_200)).toContain('tossed'); expect(b.x).toBeGreaterThan(2); });
});

describe('로망 무기', () => {
  it('저마다 필살기가 있고, 모으는 데 오래 걸리고, 끝나면 빈틈이 크다. 집안 물건에는 없다', () => {
    for (const a of HOME_ARMS) { expect(moveOf(a, 'f'), a).toBeNull(); expect(ARMS[a].last).toBeUndefined(); expect(chargeMs(a)).toBeLessThan(800); }
    for (const a of DREAM_ARMS) { const f = moveOf(a, 'f')!; expect(ARMS[a].last!.name.length, a).toBeLessThan(9); expect(ARMS[a].last!.text.length, a).toBeLessThan(42); expect(chargeMs(a)).toBeGreaterThan(1_000); let rest = f.rest; let x = f; for (let i = 0; x.then && i < 9; i++) { x = moveOf(a, x.then)!; rest = x.rest; } expect(rest, a).toBeGreaterThan(550); }
  });
  it('바닥에 터지는 필살기는 비킬 틈이 있다. 하나에 계속 맞아도 힘의 3분의 1쯤에서 끝난다', () => {
    for (const a of DREAM_ARMS) for (const [k, m] of Object.entries(ARMS[a].moves)) { if (!m.zone) continue; const z = m.zone; expect(zoneEnd(m), a + k).toBeLessThan(3_000); if (k === 'f') expect(m.wind + z.delay, a).toBeGreaterThan(430); if (z.way === 'spot') { let sum = 0; for (let i = 0; i < zoneN(m); i++) sum += blowOf(a, k, 1, 0, 0, 0, 0.5, 0, i).n; expect(sum, a + k).toBeLessThan(HP / 3); } }
  });
  it('불타는 검: 꾹 치면 불꽃이 앞으로 날아간다. 필살기는 앞으로 줄줄이 터지고 그 자리가 더 탄다', () => {
    expect(away(moveOf('flame', 'h')!)).toBe(true); const f = moveOf('flame', 'f')!; const o = { t: 100, x: 0, y: 0, a: 0, c: 1 }; const l = Array.from({ length: zoneN(f) }, (_, i) => zoneAt(f, o, i)); expect(l).toHaveLength(15); for (let i = 1; i < 5; i++) { expect(l[i].x).toBeGreaterThan(l[i - 1].x); expect(l[i].t).toBeGreaterThan(l[i - 1].t); } expect(l[5].x).toBe(l[0].x); expect(l[5].t).toBeGreaterThan(l[4].t); expect(blowOf('flame', 'f', 1, 0, 0, 0, 0.3, 0, 7).n).toBeLessThan(blowOf('flame', 'f', 1, 0, 0, 0, 0.3, 0, 0).n);
  });
  it('겨눈 자리는 모은 값(c)에 실려 가고, 흩어지는 자리도 폰마다 똑같다', () => { const m = moveOf('bolt', 's')!; expect(zoneAt(m, { t: 1, x: 1, y: 0, a: 0, c: 0.5 }, 0).x).toBeCloseTo(1 + m.zone!.far! / 2); const f = moveOf('bolt', 'f')!; const o = { t: 12_345, x: 0, y: 0, a: 1, c: 0.7 }; for (let i = 0; i < 6; i++) { const p = zoneAt(f, o, i); expect(p).toEqual(zoneAt(f, readAct(packAct({ k: 'f', m: 0, ...o }))!, i).t === p.t ? p : null); } });
  it('뛰면 불길은 넘고, 번개는 못 넘는다', () => { expect(zoneHits(1, moveOf('flame', 'f')!.zone!.tall, 0, 0, 0.3, 0, 1)).toBe(false); expect(zoneHits(1, moveOf('flame', 'f')!.zone!.tall, 0, 0, 0.3, 0, 0)).toBe(true); expect(zoneHits(1, moveOf('bolt', 's')!.zone!.tall, 0, 0, 0.3, 0, 1.5)).toBe(true); expect(zoneHits(1, 9, 0, 0, 1.4, 0, 0)).toBe(false); });
  it('얼면 꼼짝 못 하고, 맞으면 깨지고, 바로 또 얼지는 않는다', () => {
    const w = blowOf('frost', 's', 0, 0, 0, 0, 1, 0); const b = newBody(1, 0, 0); hurt(b, w, 90, 'pan', 0); expect(b.st).toBe(STUN); expect(frozen(b, 900)).toBe(true); roll(b, 900, { go: { x: 1, y: 0 } }); expect(b.st).toBe(STUN); expect(frozen(b, 1_400)).toBe(false); hurt(b, w, 80, 'pan', 1_500); expect(frozen(b, 1_550)).toBe(false); expect(b.to).toBeLessThan(2_000); const c = newBody(1, 0, 0); hurt(c, w, 90, 'pan', 0); hurt(c, blowOf('bang', '3', 0, 0, 0, 0, 1, 0), 70, 'pan', 300); expect(frozen(c, 301)).toBe(false); expect(c.fly).toBe(1); const d = newBody(1, 0, 0); hurt(d, w, 90, 'pan', 9_000); expect(frozen(d, 9_500)).toBe(true);
  });
  it('블랙홀은 가운데로 끌고 마지막에 바깥으로 뱉는다', () => { const n = zoneN(moveOf('grav', 's')!); const a = blowOf('grav', 's', 0, 0, 0, 0, 1.5, 0, 0); expect(Math.cos(a.dir)).toBeLessThan(-0.9); const z = blowOf('grav', 's', 0, 0, 0, 0, 1.5, 0, n - 1); expect(Math.cos(z.dir)).toBeGreaterThan(0.9); expect(z.up).toBeGreaterThan(3); });
  it('로켓은 도우미를 켜도 링 밖으로 끌고 나간다. 그래도 끝을 붙잡고 올라올 수 있다. 그림자 걸음은 안 맞고 지나간다', () => {
    const b = newBody(sand.R - 2, 0, 0); begin(b, 'rocket', 's', 0, 0); const h = roll(b, 3_500, { arm: 'rocket', brake: true }); expect(h).toContain('hang'); expect(h).toContain('climb'); const s = newBody(-3, 0, 0); begin(s, 'shade', 's', 0, 0); expect(s.safe).toBeGreaterThan(300); roll(s, 330, { arm: 'shade', brake: true }); expect(s.x).toBeGreaterThan(-0.8); expect(s.k).toBe('t');
  });
});

describe('화려한 링', () => {
  const wild = RINGS.filter((r) => r.wild).map((r) => r.id);
  it('터지는 자리는 링 위이고, 폰마다 똑같고, 나눠 물어도 같고, 끝으로 갈수록 많아지지 않는다', () => {
    expect(wild).toHaveLength(5); for (const id of wild) for (const seed of [3, 77_123]) { const g = ringOf(id, 6, seed); const all = dangers(g, 0, 180_000); expect(all).toEqual(dangers(ringOf(id, 6, seed), 0, 180_000)); for (const d of all) expect(Math.hypot(d.x, d.y)).toBeLessThan(g.R1 - 1); const cut: typeof all = []; for (let t = 0; t < 180_000; t += 777) cut.push(...dangers(g, t, Math.min(180_000, t + 777))); expect(cut.map((d) => d.t).sort((a, b) => a - b)).toEqual(all.map((d) => d.t).sort((a, b) => a - b)); const n = (a: number, b: number) => all.filter((d) => d.t >= a && d.t < b).length; expect(n(120_000, 180_000)).toBeLessThanOrEqual(n(20_000, 80_000) + 3); for (let i = 0; i < all.length; i++) expect(all.filter((d) => Math.abs(d.t - all[i].t) < 1_000).length).toBeLessThanOrEqual(3); }
    expect(WARN).toBeGreaterThanOrEqual(1_400); for (const r of RINGS.filter((x) => !x.wild)) { const g = ringOf(r.id, 4); expect(dangers(g, 0, 180_000)).toHaveLength(0); expect(sizeAt(g, 60_000)).toBe(g.R); expect(windOf(g, 60_000)).toEqual({ x: 0, y: 0 }); }
  });
  it('신전은 3초 흔들린 뒤에 좁아지고 다시 넓어진다. 좁아져도 나오는 자리는 남는다', () => { const g = ringOf('temple', 4); let small = 0; let warned = 0; for (let t = 0; t < 120_000; t += 100) { if (sizeAt(g, t) < g.R1) { small++; expect(tideOf(g, t).gone).toBeGreaterThanOrEqual(0); } else if (tideOf(g, t).shake) warned++; } expect(small).toBeGreaterThan(300); expect(warned).toBeGreaterThan(100); expect(innerOf(g)).toBeGreaterThan(g.R1 * 0.62 + 0.5); });
  it('바람은 밀지만 도우미가 있으면 가만히 서서 떨어지지는 않는다', () => { const g = ringOf('storm', 4, 9); const b = newBody(2, 0, 0); roll(b, 60_000, { g, brake: true }); expect(b.z).toBeGreaterThan(-0.01); let v = 0; for (let t = 0; t < 60_000; t += 300) { const w = windOf(g, t); v = Math.max(v, Math.hypot(w.x, w.y)); } expect(v).toBeGreaterThan(0.8); expect(v).toBeLessThan(1.4); });
  it('고래 물줄기는 높이 띄우고 조금만 아프다', () => { const d = dangers(ringOf('whale', 4), 0, 9_000)[0]; const w = dangerBlow(d, 0.5, 0); expect(w.up).toBeGreaterThan(9); expect(w.n).toBeLessThan(5); expect(dangerTall(d)).toBeGreaterThan(1); });
  it('링이 준 아픔은 누구 덕도 아니다', () => { const g = game().wait(READY_MS + 3_000); g.act('a', { type: 'hurt', q: 1, by: '', n: 12, ms: g.T }); expect(g.st.hp.a).toBe(HP - 12); expect(g.st.sc.b).toBe(0); });
  it('얌전한 링만 · 화려한 링만 · 집안 물건만 고를 수 있다', () => {
    for (let s = 0; s < 12; s++) { const now = { now: 0, seats: [seat('a'), seat('n', { isNpc: true })] }; const pick = (ringSet: string) => RINGS.find((r) => r.id === wash(ring.init({ ring: ringSet, arms: 'home' }, now, s * 31 + 1)).ring)!; expect(!!pick('calm').wild).toBe(false); expect(!!pick('wild').wild).toBe(true); expect(HOME_ARMS).toContain(wash(ring.init({ arms: 'home' }, now, s * 31 + 1)).arm.n); }
    const g = game({ arms: 'home' }); g.act('a', { type: 'pick', arm: 'flame' }); expect(g.st.arm.a).toBe('bang'); const h = game(); expect(h.st.arm.a).toBe('flame'); h.act('a', { type: 'pick', arm: 'drag' }); expect(h.st.arm.a).toBe('drag');
  });
});

describe('몸', () => {
  it('도우미를 켜면 걸어서는 안 떨어지고, 끄면 떨어진다', () => { for (const r of RINGS) { const g = ringOf(r.id, 4); const s = spotOf(g, 0, 4); const on = newBody(s.x, s.y, 0); roll(on, 6_000, { g, go: { x: 1, y: 0 }, brake: true }); expect(on.z, r.id).toBeGreaterThan(-0.1); } const off = newBody(0, 0, 0); expect(roll(off, 4_000, { go: { x: 1, y: 0 } })).toContain('hang'); });
  it('무기마다 빠르기가 다르다', () => { const far = (arm: ArmId) => { const b = newBody(-4, 0, 0); roll(b, 1_000, { arm, go: { x: 1, y: 0 } }); return b.x; }; expect(far('fan')).toBeGreaterThan(far('pan')); expect(far('pan')).toBeGreaterThan(far('bang')); });
  it('두 번까지 뛰고, 공중에서 누르면 엉덩방아를 찧는다', () => { const b = newBody(0, 0, 0); expect(leap(b, 0)).toBe(true); roll(b, 200); expect(leap(b, 200)).toBe(true); roll(b, 100, { from: 200 }); expect(leap(b, 300)).toBe(false); expect(dive(b, 300)).toBe(true); expect(roll(b, 600, { from: 300 })).toContain('slam'); expect(b.k === 'a' || b.k === '').toBe(true); });
  it('떨어지다 끝을 한 번 붙잡고 올라온다. 멀리 날아가면 못 잡는다', () => { const near = newBody(sand.R - 0.2, 0, 0); near.vx = 3; near.air = 1; near.z = 0.1; const h = roll(near, 2_500); expect(h).toContain('hang'); expect(h).toContain('climb'); expect(near.st).toBe(FREE); expect(inside(sand, near.x, near.y)).toBe(true); const far = newBody(sand.R, 0, 0); far.vx = 12; far.vz = 5; far.air = 1; far.z = 0.1; expect(roll(far, 3_000)).toEqual(['fell']); expect(far.z).toBe(FELL_Z); });
  it('힘이 다 있으면 가운데서 세게 맞아도 안 떨어지고, 힘이 없으면 끝까지 날아간다', () => { const fly = (hp: number) => { const b = newBody(0, 0, 0); hurt(b, blowOf('pan', 'h', 1, -1, 0, 0, 0, 0), hp, 'pan', 0); roll(b, 900); return b.x; }; expect(fly(86)).toBeLessThan(sand.R); expect(fly(5)).toBeGreaterThan(fly(86) * 1.6); });
  it('넘어지면 누웠다가 일어나고, 그동안은 안 맞는다', () => { const b = newBody(-3, 0, 0); hurt(b, blowOf('bang', '3', 0, -4, 0, 0, -3, 0), 90, 'pan', 0); let downAt = 0; for (let t = 16; t < 3_000 && !downAt; t += 16) stepBody(b, sand, 'pan', still, t, 16, true, (h) => { if (h === 'down') downAt = t; }); expect(b.st).toBe(DOWN); roll(b, 500, { from: downAt, arm: 'pan' }); expect(b.st).toBe(FREE); expect(b.safe).toBeGreaterThan(downAt + 900); });
  it('톡톡만 끝없이 이어지지 않는다: 다섯 번이면 날아가며 풀린다', () => { const b = newBody(0, 0, 0); let up = false; for (let i = 0; i < 5; i++) { hurt(b, blowOf('spring', '1', 0, -1, 0, 0, b.x, b.y), 60, 'pan', i * 250); up ||= b.air === 1; } expect(up).toBe(true); expect(b.lit).toBe(0); });
  it('고무줄은 튕기고, 아주 세면 넘어간다. 레코드는 가만히 서 있어도 돈다. 빙판은 미끄럽다', () => {
    const g = ringOf('rope', 4); const hit = (v: number) => { const b = newBody(g.R - 1.5, 0, 0); b.st = 1; b.to = 2_000; b.vx = v; return roll(b, 700, { g }); }; expect(hit(7)).toContain('boing'); expect(hit(16)).not.toContain('boing');
    const d = newBody(3, 0, 0); let most = 0; for (let t = 16; t < 9_000; t += 16) { stepBody(d, ringOf('disc', 4), 'pan', still, t, 16, true); most = Math.max(most, Math.abs(d.y)); } expect(most).toBeGreaterThan(0.8);
    const slide = (id: string) => { const b = newBody(-3, 0, 0); b.vx = 4; roll(b, 900, { g: ringOf(id, 4) }); return b.x; }; expect(slide('ice')).toBeGreaterThan(slide('sand') + 1);
  });
  it('우산은 떨어지다가도 돌아온다', () => { const b = newBody(sand.R + 0.9, 0, 0); b.air = 1; b.z = -1.9; b.vz = -3; b.hung = 1; begin(b, 'umb', 's', 0); roll(b, 2_600, { arm: 'umb', go: { x: -1, y: 0 }, brake: true }); expect(b.z).toBeGreaterThan(-0.1); expect(inside(sand, b.x, b.y)).toBe(true); });
});

/** 사람 둘이 하는 판. 시계를 손으로 돌린다 */
const game = (set: Partial<RingSettings> = {}, seats = [seat('a'), seat('b')], arms: Partial<Record<string, ArmId>> = {}) => {
  let now = 1_000; const g = { st: wash(ring.init({ ring: 'sand', ...set }, { now, seats }, 5)), get T() { return now - g.st.goAt; }, get now() { return now; }, seats, act(x: string, a: RingAction) { const r = ring.apply(g.st, x, a, { now, seats }); if (isError(r)) throw new Error(r.error); g.st = wash(r); return g; }, wait(ms: number) { for (let q = 0; q < ms; q += 500) { now += Math.min(500, ms - q); const n = ring.tick(g.st, { now, seats }); if (n) g.st = wash(n); } return g; } };
  for (const [x, a] of Object.entries(arms)) g.act(x, { type: 'pick', arm: a! }); return g;
};
type G = ReturnType<typeof game>;
const ouch = (g: G, to: string, by: string, n: number) => g.act(to, { type: 'hurt', q: (g.st.seq[to] ?? 0) + 1, by, n, ms: g.T }); const fall = (g: G, x: string) => g.act(x, { type: 'fall', q: (g.st.seq[x] ?? 0) + 1, ms: g.T });

describe('한 판', () => {
  it('무기를 고르고, 다 고르면 곧 시작한다. 시작한 뒤에 고른 것은 다시 나올 때 든다', () => {
    const g = game(); expect(g.st.phase).toBe('ready'); g.act('a', { type: 'pick', arm: 'umb', go: true }); expect(g.st.goAt).toBe(1_000 + READY_MS); g.act('b', { type: 'pick', arm: 'fan', go: true }); expect(g.st.goAt).toBe(1_000 + HURRY_MS); g.wait(HURRY_MS); expect(g.st.phase).toBe('play'); expect(g.st.arm).toEqual({ a: 'umb', b: 'fan' });
    g.act('a', { type: 'pick', arm: 'gyul' }); expect(g.st.arm.a).toBe('umb'); g.wait(1_000); fall(g, 'a'); g.wait(BACK_MS + 1_000); expect(g.st.arm.a).toBe('gyul'); expect(g.st.hp.a).toBe(HP); expect(g.st.life.a.n).toBe(2); expect(inside(groundOf(g.st), g.st.life.a.x, g.st.life.a.y)).toBe(true);
  });
  it('같은 무기를 둘이 골라도 된다', () => { const g = game({}, undefined, { a: 'pan', b: 'pan' }); expect(g.st.arm).toEqual({ a: 'pan', b: 'pan' }); });
  it('힘이 다 빠지거나 떨어지면 목숨이 준다. 방금 친 사람 덕이고, 혼자 떨어지면 아무 덕도 아니다. 같은 소식은 두 번 안 센다', () => {
    const g = game().wait(READY_MS + 3_000); ouch(g, 'b', 'a', 30); expect(g.st.hp.b).toBe(70); expect(g.st.sc.a).toBe(30); g.act('b', { type: 'hurt', q: 1, by: 'a', n: 30, ms: g.T }); expect(g.st.hp.b).toBe(70); fall(g, 'b'); expect(g.st.left).toEqual({ a: LIVES, b: LIVES - 1 }); expect(g.st.sc.a).toBe(30 + KO_POINTS); expect(g.st.ko.a).toBe(1); expect(g.st.feed.at(-1)).toMatchObject({ by: 'a', to: 'b', fell: true }); expect(living(g.st)).toEqual(['a']); expect(g.st.log.at(-1)).toMatchObject({ kind: 'rgko', seats: ['b', 'a'], n: 1 });
    g.wait(BACK_MS + 1_000); for (let i = 0; i < 3; i++) ouch(g, 'b', 'a', 40); expect(g.st.left.b).toBe(LIVES - 2); expect(g.st.feed.at(-1)!.fell).toBeUndefined(); fall(g, 'a'); expect(g.st.feed.at(-1)).toMatchObject({ by: '', to: 'a' }); expect(g.st.sc.b).toBe(0);
  });
  it('목숨 셋을 다 쓰면 나가고, 하나만 남으면 끝난다', () => { const g = game().wait(READY_MS + 1_000); for (let i = 1; i <= LIVES; i++) { g.wait(SAFE_MS); fall(g, 'b'); expect(g.st.left.b).toBe(LIVES - i); g.wait(BACK_MS + 500); } expect(g.st.out.b).toBeDefined(); g.wait(3_000); expect(g.st.phase).toBe('result'); expect(g.st.order).toEqual(['a', 'b']); expect(g.st.got).toEqual({ a: 10, b: 8 }); expect(g.st.log.at(-1)).toMatchObject({ kind: 'rgwin', seats: ['a'] }); g.wait(12_000); expect(g.st.phase).toBe('final'); });
  it('시간이 끝나면 남은 목숨, 그다음 남은 힘 차례', () => { const g = game({ time: 120 }).wait(READY_MS + 3_000); ouch(g, 'a', 'b', 20); g.wait(120_000); expect(g.st.phase).toBe('result'); expect(g.st.order[0]).toBe('b'); });
  it('점수 내기: 목숨은 안 줄고 점수 차례. 똑같으면 비긴다', () => { const g = game({ mode: 'score', time: 120 }).wait(READY_MS + 3_000); ouch(g, 'a', 'b', 40); fall(g, 'a'); expect(g.st.left.a).toBe(LIVES); g.wait(120_000); expect(g.st.order).toEqual(['b', 'a']); const h = game({ mode: 'score', time: 120 }).wait(READY_MS + 122_000); expect(h.st.place).toEqual({ a: 0, b: 0 }); });
  it('세 판이면 점수를 더하고 판마다 링이 다르다. 고른 무기는 다음 판에도 든다', () => { const g = game({ time: 120, rounds: 3, ring: 'mix', mode: 'score' }, undefined, { a: 'umb' }); const rings: string[] = []; for (let r = 1; r <= 3; r++) { expect(g.st.round).toBe(r); expect(g.st.arm.a).toBe('umb'); rings.push(g.st.ring); g.wait(READY_MS + 121_500); expect(g.st.phase).toBe('result'); g.wait(11_000); } expect(g.st.phase).toBe('final'); expect(g.st.points).toEqual({ a: 30, b: 30 }); for (let i = 1; i < 3; i++) expect(rings[i]).not.toBe(rings[i - 1]); });
  it('나간 사람은 구름 위에서 던진다. 방해를 끄면 물풍선도 주먹밥이 된다', () => {
    for (const hinder of ['on', 'off'] as const) { const g = game({ hinder }, [seat('a'), seat('b'), seat('c')]).wait(READY_MS + 1_000); const toss = (k: 'pop' | 'rice') => g.act('c', { type: 'toss', k, x: 1, y: 1 }); toss('pop'); expect(g.st.drops).toHaveLength(0); for (let i = 0; i < LIVES; i++) { fall(g, 'c'); g.wait(BACK_MS + 500); } expect(g.st.out.c).toBeDefined(); g.st.drops = []; toss('pop'); expect(g.st.drops.at(-1)?.k).toBe(hinder === 'on' ? 'pop' : 'rice'); toss('rice'); expect(g.st.drops).toHaveLength(1); g.st.toss.c -= TOSS_MS; g.act('c', { type: 'toss', k: 'rice', x: 30, y: 0 }); expect(g.st.drops).toHaveLength(1); toss('rice'); expect(g.st.drops).toHaveLength(2); }
  });
  it('주먹밥은 넘치지 않게 채운다', () => { const g = game().wait(READY_MS + 1_000); ouch(g, 'a', 'b', 40); g.st.drops = [{ id: 9, k: 'rice', x: 0, y: 0, t: 0, by: '' }]; g.act('a', { type: 'take', q: 2, id: 9, ms: g.T }); expect(g.st.hp.a).toBe(60 + HEAL); expect(g.st.drops).toHaveLength(0); g.act('b', { type: 'take', q: 1, id: 9, ms: g.T }); expect(g.st.hp.b).toBe(HP); });
  it('편: 같은 편 덕은 없고 함께 이긴다. 가족 대 로봇은 사람이 모두 한편', () => {
    const four = [seat('a'), seat('b'), seat('n1', { isNpc: true }), seat('n2', { isNpc: true })]; const t = game({ side: 'team' }, four); expect(t.st.side.a).not.toBe(t.st.side.b); expect(Object.values(t.st.side).sort()).toEqual([0, 0, 1, 1]); const g = game({ side: 'robots' }, four); expect(g.st.side).toEqual({ a: 0, b: 0, n1: 1, n2: 1 }); g.wait(READY_MS + 500); const was = g.st.sc.a; ouch(g, 'b', 'a', 30); expect(g.st.sc.a).toBe(was);
    const r = rankOf({ participants: ['a', 'b', 'c', 'd'], s: { ...RING_DEFAULTS, side: 'team' }, side: { a: 0, b: 1, c: 0, d: 1 }, sc: {}, ko: {}, out: { a: 5, b: 9, d: 20 }, left: { c: 1 }, hp: { c: 3 } }); expect(r.place).toEqual({ a: 0, c: 0, b: 1, d: 1 });
  });
  it('둘이 안 되면 기다리고, 모르는 설정은 기본값으로, 엉뚱한 행동은 조용히 버린다', () => {
    expect(wash(ring.init({}, { now: 0, seats: [seat('a')] }, 1)).phase).toBe('wait'); expect(wash({ s: { side: '?', mode: 3, ring: 'x', time: 7, rounds: 2, help: '', hinder: 5 } }).s).toEqual(RING_DEFAULTS); const g = game().wait(READY_MS + 1_000); const was = JSON.stringify(g.st);
    for (const a of [{ type: 'at', p: 'x' }, { type: 'at', p: 7 }, { type: 'hurt', q: 'a', by: 1, n: 3, ms: 2 }, { type: 'hit', to: 'b', act: 'x', ms: 1, x: 0, y: 0 }, { type: 'hit', to: 'b', act: 9 }, { type: 'toss', k: 'pop', x: 0, y: 0 }, { type: 'pick', arm: 'gun' }] as unknown as RingAction[]) g.act('a', a); expect(JSON.stringify(g.st)).toBe(was); expect(isError(ring.apply(g.st, 'a', { type: 'win' } as never, { now: g.now, seats: [] }))).toBe(true); g.act('손님', { type: 'pick', arm: 'pan' }); expect(JSON.stringify(g.st)).toBe(was);
    ouch(g, 'a', 'b', 9_999); expect(g.st.hp.a).toBe(HP - 40);
  });
  it('NPC 를 치면 심판이 받아 적는다. 같은 것은 한 번만, 멀리서 친 것은 안 받는다', () => {
    const g = game({}, [seat('a'), seat('n', { isNpc: true, npcLevel: 'easy' })], { a: 'bang' }).wait(READY_MS + 4_000); const t = Math.round(g.T); const p = Track.open(g.st.bot.n)!.at(t); const blow = (o: Partial<Act> = {}): Act => ({ k: '1', t: t - 200, x: p.x - 1, y: p.y, a: 0, c: 0, m: 2, ...o }); const send = (v: Act, x: number) => g.act('a', { type: 'hit', to: 'n', act: packAct(v), ms: t, x, y: p.y });
    send(blow({ t: t - 900 }), p.x - 9); expect(g.st.hp.n).toBe(HP); send(blow(), p.x - 1); expect(g.st.hp.n).toBe(HP - moveOf('bang', '1')!.n); expect(g.st.sc.a).toBe(moveOf('bang', '1')!.n); send(blow(), p.x - 1); expect(g.st.hp.n).toBe(HP - moveOf('bang', '1')!.n);
  });
  it('속마음과 난수는 공개 화면에 없다', () => { const g = game({}, [seat('a'), seat('n', { isNpc: true })]).wait(READY_MS + 3_000); const v = ring.publicView(g.st) as Record<string, unknown>; for (const k of ['rng', 'mind', 'foodAt', 'last']) expect(v[k]).toBeUndefined(); expect(g.st.mind.n).toBeDefined(); });
  it('폰이 보내는 줄은 되돌려도 거의 같고, 다른 판 것은 버린다', () => {
    const a: Act = { k: 'h', t: 12_300, x: -3.2, y: 5.5, a: 1.1, c: 0.6, m: 5 }; const m = { t: 12_345, x: 7.23, y: -4.56, z: 1.2, vx: -3, vy: 2, vz: 5.1, a: -1.2, s: 3, safe: true, hp: 88, life: 3, ack: '1ab', acts: [a, null] }; const l = packMe(77, m); expect(l).toHaveLength(LINE_LEN); expect(l.length).toBeLessThanOrEqual(64); expect(l).toMatch(/^[0-9a-z]+$/); const o = unpackMe(l, 77)!; for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'a'] as const) expect(o[k]).toBeCloseTo(m[k], 1); expect(o).toMatchObject({ t: 12_345, s: 3, safe: true, hp: 88, life: 3, ack: '1ab' }); expect(o.acts[0]).toMatchObject({ k: 'h', t: 12_300, m: 5 }); expect(o.acts[1]).toBeNull(); expect(unpackMe(l, 78)).toBeNull(); expect(packAct(a)).toHaveLength(ACT_LEN); expect(readAct(packAct(null))).toBeNull(); expect(readMove(`2${packAct(a)}`)).toMatchObject({ i: 2, act: { k: 'h' } }); expect(raceNo({ seed: 1, round: 1 })).not.toBe(raceNo({ seed: 1, round: 2 }));
  });
});

describe('NPC', () => {
  const play = (lv: NpcLevel[], set: Partial<RingSettings>, seed: number) => { const seats = lv.map((l, i) => seat(`n${i}`, { isNpc: true, npcLevel: l })); let now = 1_000; let st = wash(ring.init(set, { now, seats }, seed)); let step = 0; let big = 0; while (st.phase !== 'result' && step++ < 700) { now += 500; const n = ring.tick(st, { now, seats }); if (n) st = wash(n); big = Math.max(big, JSON.stringify(ring.publicView(st)).length); } expect(st.phase).toBe('result'); return { st, big }; };
  it.each(RINGS.map((w) => w.id))('%s 에서 여덟이 끝까지 싸우고, 적는 글이 짧다', (id) => { const { st, big } = play(Array(8).fill('normal'), { ring: id }, 31); expect(Object.values(st.ko).reduce((a, b) => a + b, 0)).toBeGreaterThan(5); expect(big).toBeLessThan(11_000); expect(st.order).toHaveLength(8); expect(Object.values(st.sc).every(Number.isFinite)).toBe(true); });
  it.each([['team', 'last'], ['robots', 'score'], ['solo', 'score']] as const)('%s · %s 도 끝난다', (side, mode) => { const { st } = play(['normal', 'hard', 'easy', 'normal'], { side, mode, time: 120 }, 12); expect(st.order).toHaveLength(4); });
  it('어려움 · 보통 · 쉬움 차례로 잘한다', () => { const best = (a: NpcLevel, b: NpcLevel) => { let w = 0; for (let s = 1; s <= 14; s++) { const { st } = play([a, b], {}, s * 91); if (st.order[0] === 'n0') w++; } return w; }; const hn = best('hard', 'normal'); const ne = best('normal', 'easy'); console.info('어려움이 보통을', hn, '보통이 쉬움을', ne, '/ 14'); expect(hn).toBeGreaterThanOrEqual(9); expect(ne).toBeGreaterThanOrEqual(11); }, 40_000);
  it('자리를 비운 사람은 NPC 가 맡는다', () => { const seats = [seat('a'), seat('b')]; const g = game({}, seats).wait(READY_MS + 3_000); seats[0].brb = true; g.wait(2_000); expect(g.st.bot.a).toBeDefined(); expect(g.st.proxy.a).toBe(true); expect(g.st.log.some((l) => l.kind === 'proxy')).toBe(true); });
  it('사람이 다 나가면 오래 안 기다린다', () => { const g = game({}, [seat('a'), seat('n1', { isNpc: true }), seat('n2', { isNpc: true })]).wait(READY_MS + 500); for (let i = 0; i < LIVES; i++) { fall(g, 'a'); g.wait(BACK_MS + 500); } g.wait(15_000); expect(['result', 'final']).toContain(g.st.phase); });
  it('폰 하나로 혼자 NPC 와 끝까지 한다', () => { let s: LocalSession = startLocal('ring', [{ id: 'me', name: '나', face: '🐯', bg: '', color: '', isNpc: false }, ...[1, 2].map((i) => ({ id: `n${i}`, name: `n${i}`, face: '🤖', bg: '', color: '', isNpc: true, npcLevel: 'normal' as const }))], { time: 120 }, 5); let done = false; for (let i = 0; i < 700 && !done; i++) { s = advance(s, 500); if (i === 4) { const r = act(s, 'me', { type: 'pick', arm: 'pan', go: true }); if (!('error' in r)) s = r; } done = (s.full as unknown as RingState).phase === 'final'; } expect(done).toBe(true); expect((s.full as unknown as RingState).arm.me).toBe('pan'); });
  it('동작의 길이가 말이 된다: 톡톡은 반 초, 꾹은 1초 안', () => { for (const a of ARM_IDS) { expect(lenOf(moveOf(a, '1')!)).toBeLessThan(560); expect(lenOf(moveOf(a, 'h')!)).toBeLessThan(1_000); } expect(HANG).toBeGreaterThan(0); });
});

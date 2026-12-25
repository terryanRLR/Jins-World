// 🛒 장보기 카트: 길 · 달리는 셈 · NPC · 규칙 (심판). 여러 폰이 같이 달리는 것은 kartNet.test.ts
import { describe, expect, it } from 'vitest';
import { CAP_MS, LAST_MS, LIVE_UNITS, POINTS, READY_MS, RESULT_MS, SPEEDS, type Speed, farOf, goalOf, kart, liveOf, raceNo, type KartSettings, type KartState } from '../../src/engine/kart';
import { BOX_AT, ITEMS, ITEM_IDS, MELON_MS, MELON_V, ONION_MS, ONION_REST, drawItem, hitOil, oilS, packBot, unpackBot, type Oil } from '../../src/engine/kart/bot';
import { AIR_MS, DT, KITE_MS, SAFE_MS, UMBRELLA_MS, SODA_MS, SPIN_MS, VBOOST, VMAX, boost, headOf, newKart, packKart, slip, stepKart, strike, takeOff, unpackKart, type Hands, type Kart, type KartEvent } from '../../src/engine/kart/drive';
import { TRACKS, clamp, findOn, onLap, passed, placeAt, spotAt, trackOf, wrapA } from '../../src/engine/kart/track';
import { packLive } from '../../src/engine/live';
import { act, advance, startLocal } from '../../src/local/session';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const t = trackOf('market');
const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const npc = (id: string, npcLevel: NpcLevel = 'normal') => seat(id, { isNpc: true, npcLevel });
const wash = (s: unknown) => kart.normalize(JSON.parse(JSON.stringify(s)));
const aim = (k: Kart, look = 14) => { const p = spotAt(t, k.S + look); return wrapA(Math.atan2(p.y - k.y, p.x - k.x) - k.a); };
/** 손 하나로 laps 바퀴 */
function drive(hand: (k: Kart, ms: number) => Hands, laps = 1, help = true) { const k = newKart(t, -5, 0); let ms = 0; const ev: Record<string, number> = {}; let slowest = 99; while (k.S < laps * t.len && ms < 400_000) { const out: KartEvent[] = []; stepKart(t, k, hand(k, ms), 1, help, out); ms += DT; for (const e of out) ev[e] = (ev[e] ?? 0) + 1; if (ms > 4_000) slowest = Math.min(slowest, k.v); expect(Math.abs(k.d)).toBeLessThanOrEqual(t.half + t.edge); } return { ms, ev, k, slowest }; }
const steady = (k: Kart): Hands => ({ steer: clamp(aim(k) * 3, -1, 1), slide: false });

class Table {
  now = 10_000; st: KartState;
  constructor(public seats: SeatInfo[], s: Partial<KartSettings> = {}, seed = 3) { this.st = wash(kart.init({ track: 'market', ...s }, this.ctx(), seed)); }
  ctx() { return { now: this.now, seats: this.seats }; }
  run(ms: number) { for (let q = 0; q < ms; q += 500) { this.now += 500; const n = kart.tick(this.st, this.ctx()); if (n) this.st = wash(n); } return this; }
  go() { while (this.st.phase === 'ready') this.run(500); return this; }
  get T() { return this.now - this.st.goAt; }
  act(id: string, a: Parameters<typeof kart.apply>[2]) { const r = kart.apply(this.st, id, a, this.ctx()); if (isError(r)) return r.error; this.st = wash(r); return null; }
  at(id: string, S: number, ms = this.T, v = 20) { return this.act(id, { type: 'at', p: packLive(raceNo(this.st), { t: ms, p: [S, 0, 0, v, 0] }, LIVE_UNITS) }); }
}

describe('길', () => {
  it.each(TRACKS.map((x) => [x.name, x.id]))('%s: 울타리가 접히지 않고, 다른 쪽 길과 겹치지 않는다', (_n, id) => {
    const q = trackOf(id); expect(q.len).toBeGreaterThan(300); const wide = q.half + q.edge; expect(1 / Math.max(...q.ks.map(Math.abs))).toBeGreaterThan(wide + 0.5);
    for (let i = 0; i < q.n; i += 3) for (let j = 0; j < q.n; j += 3) { const far = Math.min(Math.abs(i - j), q.n - Math.abs(i - j)) * q.step; if (far > 45) expect(Math.hypot(q.xs[i] - q.xs[j], q.ys[i] - q.ys[j])).toBeGreaterThan(wide * 2 + 2); }
  });
  it('거리와 옆 자리를 점으로 바꿨다가 되찾는다', () => { for (let s = 3; s < t.len; s += 17) for (const d of [-8, -3, 0, 4, 9]) { const p = placeAt(t, s, d); const f = findOn(t, p.x, p.y, s + 6); expect(Math.abs(f.d - d)).toBeLessThan(0.25); expect(Math.abs(wrapA(((f.s - s) / t.len) * Math.PI * 2)) * (t.len / Math.PI / 2)).toBeLessThan(1); } });
});

describe('달리기', () => {
  it('손을 안 대도 도우미가 끝까지 데려가고, 잘 몰면 그보다 빠르고, 미끄럼을 쓰면 더 빠르다', () => {
    const none = drive(() => ({ steer: 0, slide: false }), 3); const good = drive(steady, 3);
    const slide = drive((k) => { const e = aim(k, 16); const bend = Math.abs(spotAt(t, k.S + 10).k) > 1 / 50; return { steer: clamp(e * 3, -1, 1), slide: bend && (k.dr !== 0 || Math.abs(e) > 0.2) && k.ch < 1_250 }; }, 3);
    expect(good.ms).toBeLessThan(none.ms * 0.95); expect(slide.ev.boost).toBeGreaterThan(2); expect(slide.ms).toBeLessThan(good.ms); expect(good.ms / 3).toBeGreaterThan(20_000); expect(none.ms / 3).toBeLessThan(35_000);
  });
  it('마구 눌러도 멈추거나 갇히지 않는다', () => { for (let sd = 1; sd < 6; sd++) { let q = sd * 7919; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; let h: Hands = { steer: 0, slide: false }; let next = 0; const o = drive((_k, ms) => { if (ms > next) { h = { steer: Math.round(r() * 2 - 1), slide: r() < 0.4 }; next = ms + 200 + r() * 700; } return h; }, 1, false); expect(o.ms).toBeLessThan(120_000); expect(o.slowest).toBeGreaterThan(3); } });
  it('거꾸로 서도 저절로 돌아선다', () => { const k = newKart(t, 100, 0); k.a = k.m = wrapA(k.a + Math.PI); for (let i = 0; i < 60 * 5; i++) stepKart(t, k, { steer: 0, slide: false }, 1, false); expect(Math.abs(headOf(t, k))).toBeLessThan(1); });
  it('사이다는 더 빠르게, 풀밭은 더 느리게', () => {
    const k = newKart(t, 5, 0); for (let i = 0; i < 240; i++) stepKart(t, k, steady(k)); expect(k.v).toBeGreaterThan(VMAX * 0.9); boost(k, SODA_MS); for (let i = 0; i < 70; i++) stepKart(t, k, steady(k)); expect(k.v).toBeGreaterThan(VMAX * 1.15); expect(k.v).toBeLessThanOrEqual(VBOOST);
    const g = newKart(t, 5, 8); for (let i = 0; i < 240; i++) stepKart(t, g, { steer: 0, slide: false }, 1, false); expect(g.v).toBeLessThan(VMAX * 0.75);
  });
  it('참기름은 잠깐 돌고, 일어나면 밀어 주고, 얼마 동안 또 안 넘어진다', () => {
    const k = newKart(t, 5, 0); for (let i = 0; i < 200; i++) stepKart(t, k, steady(k)); expect(slip(k)).toBe(true); expect(slip(k)).toBe(false); const out: KartEvent[] = []; for (let ms = 0; ms < SPIN_MS + DT; ms += DT) stepKart(t, k, steady(k), 1, true, out);
    expect(out).toContain('rise'); expect(k.bo).toBeGreaterThan(0); expect(slip(k)).toBe(false); for (let ms = 0; ms < SAFE_MS; ms += DT) stepKart(t, k, steady(k)); expect(slip(k)).toBe(true);
  });
  it('글자로 줄였다 되살려도 거의 같다', () => { const k = newKart(t, 44, 1.2); for (let i = 0; i < 300; i++) stepKart(t, k, { steer: 0.7, slide: i > 100 }); const q = unpackKart(packKart(k))!; for (const x of Object.keys(k) as (keyof Kart)[]) expect(Math.abs(q[x] - k[x]), x).toBeLessThan(x === 'ch' || x === 'bo' || x === 'sp' || x === 'safe' ? 1 : 0.011); expect(packKart(k).length).toBeLessThan(72); expect(unpackKart('엉뚱')).toBeNull(); });
});

describe('새 아이템과 발판', () => {
  const fast = (q = t, S = 5, d = 0) => { const k = newKart(q, S, d); for (let i = 0; i < 200; i++) stepKart(q, k, { steer: 0, slide: false }); return k; };
  it('우산은 한 번 막아 주고 사라진다. 시간이 지나도 사라진다', () => { const k = fast(); k.sh = UMBRELLA_MS; expect(strike(k)).toBe('shield'); expect(k.sh).toBe(0); expect(k.sp).toBe(0); expect(strike(k)).toBeNull(); for (let i = 0; i < 90; i++) stepKart(t, k, steady(k)); expect(strike(k)).toBe('slip'); const o = fast(); o.sh = UMBRELLA_MS; for (let ms = 0; ms <= UMBRELLA_MS; ms += DT) stepKart(t, o, steady(o)); expect(o.sh).toBe(0); });
  it.each(TRACKS.map((x) => [x.name, x.id]))('%s: 방패연은 길 가운데로 날아가고 아무것도 안 밟는다', (_n, id) => { const q = trackOf(id); for (const S of [0, 0.3, 0.6, 0.9]) { const k = fast(q, S * q.len, 4); const S0 = k.S; takeOff(k); const out: KartEvent[] = []; for (let ms = 0; ms < KITE_MS + DT; ms += DT) { stepKart(q, k, { steer: 1, slide: true }, 1, true, out); if (k.fly > 0) expect(strike(k)).toBeNull(); } expect(out[0]).toBe('down'); expect(k.S - S0).toBeGreaterThan(75); expect(Math.abs(k.d)).toBeLessThan(1.2); expect(Math.hypot(k.x - placeAt(q, k.S, k.d).x, k.y - placeAt(q, k.S, k.d).y)).toBeLessThan(0.5); for (let i = 0; i < 60; i++) stepKart(q, k, { steer: 0, slide: false }); expect(Math.abs(headOf(q, k))).toBeLessThan(0.6); } });
  it('수박은 길을 따라 굴러 앞사람을 따라잡고, 굴린 때부터 제 시간만 산다', () => { const o: Oil = { id: 1, by: 'a', S: t.len - 10, d: 1, at: 1_000, k: 1 }; expect(oilS(o, 2_000) - o.S).toBeCloseTo(MELON_V, 5); const k = newKart(t, 23, 1); expect(hitOil(t, k, o, 2_000)).toBe(true); expect(hitOil(t, k, o, 1_200)).toBe(false); expect(hitOil(t, k, o, 1_000 + MELON_MS + 1)).toBe(false); expect(MELON_V).toBeGreaterThan(VBOOST); });
  it('바람 발판은 빨라지고, 뜀틀은 떠서 아무것도 안 밟다가 내려온다', () => {
    for (const x of TRACKS) { const q = trackOf(x.id); for (const [at, d] of q.pads) { expect(Math.abs(d)).toBeLessThan(q.half - 1); const k = newKart(q, at * q.len - 12, d); k.v = 18; const out: KartEvent[] = []; for (let i = 0; i < 70; i++) stepKart(q, k, { steer: 0, slide: false }, 1, true, out); expect(out, `${x.name} ${at}`).toContain('pad'); expect(k.v).toBeGreaterThan(VMAX); }
      for (const at of q.jumps) { const k = newKart(q, at * q.len - 12, 0); k.v = 18; const out: KartEvent[] = []; let up = 0; for (let i = 0; i < 150; i++) { stepKart(q, k, { steer: 0, slide: false }, 1, true, out); if (k.air > 0) { up += DT; expect(strike(k)).toBeNull(); } } expect(out.filter((e) => e === 'jump')).toHaveLength(1); expect(out).toContain('land'); expect(up).toBeGreaterThan(AIR_MS - 40); expect(up).toBeLessThan(AIR_MS + 40); } }
    expect(passed(t, -1, 0.5, 0)).toBe(true); expect(passed(t, t.len - 0.2, t.len + 0.2, 0)).toBe(true); expect(passed(t, 5, 5.3, 0)).toBe(false); expect(passed(t, 5.3, 5, 5.1 / t.len)).toBe(false);
  });
  it.each(TRACKS.map((x) => [x.name, x.id]))('%s: 손을 놓아도, 마구 눌러도 끝까지 간다', (_n, id) => { const q = trackOf(id); for (const wild of [false, true]) { const k = newKart(q, -5, 0); let ms = 0; let r = 7; while (k.S < q.len && ms < 200_000) { if (Math.round(ms) % 500 < 17) r = (r * 16807) % 2147483647; stepKart(q, k, wild ? { steer: (r % 3) - 1, slide: r % 5 === 0 } : { steer: 0, slide: false }, 1, !wild); ms += DT; } expect(ms / 1000).toBeLessThan(wild ? 90 : 45); } });
});

describe('NPC', () => {
  it('솜씨 순서대로 이기고, 가끔은 뒤집힌다', () => {
    const lv: NpcLevel[] = ['easy', 'normal', 'hard', 'easy', 'normal', 'hard']; const pts = { easy: 0, normal: 0, hard: 0 }; let upset = 0;
    for (let g = 0; g < 16; g++) { const x = new Table(lv.map((l, i) => npc(`N${i}`, l)), { hinder: g % 2 ? 'on' : 'off' }, g * 7919 + 1); while (x.st.phase !== 'result') x.run(500); const of = (id: string) => lv[Number(id.slice(1))]; for (const id of x.st.order) pts[of(id)] += x.st.got[id]; if (of(x.st.order[0]) !== 'hard' || of(x.st.order[1]) !== 'hard') upset++; expect(x.st.order.filter((id) => x.st.goal[id] === undefined)).toEqual([]); }
    expect(pts.hard).toBeGreaterThan(pts.normal); expect(pts.normal).toBeGreaterThan(pts.easy); expect(upset).toBeGreaterThan(0);
  });
  it('심판이 언제 셈하든 같은 길을 간다 (폰이 사이를 이어 그려도 안 어긋난다)', () => {
    const a = new Table([npc('N0', 'hard'), npc('N1')], {}, 9).go(); const b = new Table([npc('N0', 'hard'), npc('N1')], {}, 9).go(); a.run(20_000); b.now += 5_000; b.st = wash(kart.tick(b.st, b.ctx())); b.run(15_000);
    for (const x of ['N0', 'N1']) expect(Math.abs(farOf(a.st, x) - farOf(b.st, x))).toBeLessThan(1.5);
  });
  it('앞선 사람은 막고 흘리는 것, 뒤처진 사람은 따라잡는 것이 잘 나온다. 방해를 끄면 나만 빨라지는 것만', () => {
    const got = (place: number, on = true) => { const n = Object.fromEntries(ITEM_IDS.map((x) => [x, 0])); for (let i = 0; i < 2_000; i++) n[drawItem(i * 31 + 7, 1, i % 9, place, 6, on)]++; return n; }; const first = got(1); const last = got(6); const calm = got(5, false);
    expect(first.oil).toBeGreaterThan(last.oil * 1.8); expect(first.umbrella).toBeGreaterThan(last.umbrella * 2); expect(first.kite + first.onion).toBe(0); for (const x of ITEM_IDS) expect(last[x], x).toBeGreaterThan(30); expect(last.kite + last.chili + last.soda).toBeGreaterThan(900); for (const x of ITEM_IDS) if (ITEMS[x].rude) expect(calm[x], x).toBe(0); else expect(calm[x], x).toBeGreaterThan(100);
  });
});

describe('규칙', () => {
  it('준비 → 달리기 → 결과 → 끝. 점수는 순위대로', () => {
    const x = new Table([npc('N0'), npc('N1'), npc('N2')], { laps: 2 }); expect(x.st.phase).toBe('ready'); x.run(READY_MS); expect(x.st.phase).toBe('race'); while (x.st.phase === 'race') x.run(500);
    expect(x.st.order.map((id) => x.st.got[id])).toEqual(POINTS.slice(0, 3)); const ms = x.st.order.map((id) => x.st.goal[id]); expect([...ms].sort((a, b) => a - b)).toEqual(ms); x.run(RESULT_MS + 500); expect(x.st.phase).toBe('final');
  });
  it('세 판이면 점수를 더하고, 앞 판에서 늦은 사람이 앞에 선다', () => {
    const x = new Table([seat('a'), seat('b'), npc('N0')], { rounds: 3, laps: 2 }).go(); x.now += 45_000; x.at('a', goalOf(x.st) + 1, 44_000); x.at('b', 100, 44_000); expect(x.act('a', { type: 'goal', ms: 44_000 })).toBeNull(); while (x.st.phase !== 'ready') x.run(500);
    expect(x.st.round).toBe(2); expect(x.st.points.a).toBe(10); expect(x.st.participants[0]).toBe('b'); expect(x.st.participants[2]).toBe('N0'); expect(x.st.at).toEqual({});
  });
  it('말이 안 되는 자리와 골인은 안 받는다', () => {
    const x = new Table([seat('a'), seat('b')]).go().run(2_000); expect(x.at('a', 30)).toBeNull(); expect(farOf(x.st, 'a')).toBeCloseTo(30, 0); x.at('a', 900); expect(farOf(x.st, 'a')).toBeCloseTo(30, 0); x.at('a', 32, x.T + 9_000); expect(farOf(x.st, 'a')).toBeCloseTo(30, 0);
    expect(x.act('a', { type: 'goal', ms: 2_000 })).toContain('아직'); expect(x.act('a', { type: 'at', p: 'zzz' })).toBeNull(); expect(x.act('a', { type: 'goal', ms: NaN })).toContain('아직');
    const old = x.st.at.a; x.at('a', 31, 10); expect(x.st.at.a).toBe(old);
  });
  it('첫 사람이 들어오면 30초, 아무도 못 들어와도 끝은 난다', () => {
    const x = new Table([seat('a'), seat('b')], { laps: 2 }).go(); x.now += 45_000; x.at('a', goalOf(x.st) + 1, 44_500); x.at('b', 700, 44_500); x.act('a', { type: 'goal', ms: 44_500 }); x.run(LAST_MS - 1_000); expect(x.st.phase).toBe('race'); x.run(1_500); expect(x.st.phase).toBe('result'); expect(x.st.order).toEqual(['a', 'b']);
    const y = new Table([seat('a')]).go(); y.run(CAP_MS); expect(y.st.phase).toBe('result');
  });
  it('자리를 비우면 가던 곳에서 NPC 가 몰고, 돌아와 자리를 보내면 넘겨준다', () => {
    const x = new Table([seat('a'), seat('b')]).go().run(10_000); x.at('a', 150); x.at('b', 160); x.seats = [seat('a', { awayMs: 11_000 }), seat('b')]; x.run(500); expect(x.st.proxy.a).toBe(true); const S0 = farOf(x.st, 'a'); expect(S0).toBeGreaterThan(140); expect(S0).toBeLessThan(200); x.run(10_000); const S1 = farOf(x.st, 'a'); expect(S1).toBeGreaterThan(S0 + 120);
    x.seats = [seat('a'), seat('b')]; x.run(1_000); expect(x.st.bot.a).toBeDefined(); x.at('a', S1 + 18); expect(x.st.bot.a).toBeUndefined(); expect(x.st.proxy.a).toBeUndefined(); expect(farOf(x.st, 'a')).toBeCloseTo(S1 + 18, 0);
  });
  it('참기름: 바닥에 남고, 밟으면 없어지고, 방해나 아이템을 끄면 안 생긴다', () => {
    const x = new Table([seat('a'), seat('b')]).go().run(5_000); x.act('a', { type: 'oil', S: 60, d: 1 }); expect(x.st.oils).toHaveLength(1); x.act('a', { type: 'oil', S: 61, d: 1 }); expect(x.st.oils).toHaveLength(1); const o = x.st.oils[0]; const k = newKart(t, 60.4 + t.len, 0.6); expect(hitOil(t, k, o)).toBe(true); x.act('b', { type: 'slip', id: o.id }); expect(x.st.oils).toEqual([]);
    for (const s of [{ hinder: 'off' }, { items: 'off' }] as const) { const y = new Table([seat('a'), seat('b')], s).go().run(5_000); y.act('a', { type: 'oil', S: 60, d: 1 }); expect(y.st.oils).toEqual([]); }
    const z = new Table([npc('N0', 'hard'), npc('N1', 'hard'), npc('N2')], { hinder: 'off' }, 4).go(); while (z.st.phase === 'race') { z.run(500); expect(z.st.oils).toEqual([]); }
  });
  it('수박: 굴린 때부터 구르고, 맞으면 없어지고 굴린 사람에게 알려 준다. 우산이 막으면 안 알린다', () => {
    const x = new Table([seat('a'), seat('b')]).go().run(5_000); x.act('a', { type: 'melon', S: 60, d: 7, ms: x.T - 300 }); const o = x.st.oils[0]; expect(o.k).toBe(1); expect(o.at).toBeCloseTo(x.T - 300, 0); expect(o.d).toBeLessThan(t.half); x.act('a', { type: 'melon', S: 60, d: 0, ms: x.T }); expect(x.st.oils).toHaveLength(1); x.act('a', { type: 'oil', S: 50, d: 0 }); expect(x.st.oils).toHaveLength(2);
    x.act('b', { type: 'slip', id: o.id }); expect(x.st.oils).toHaveLength(1); expect(x.st.zap).toMatchObject({ by: 'a', to: 'b', id: o.id }); const z = x.st.zap; x.act('b', { type: 'slip', id: x.st.oils[0].id, ok: false }); expect(x.st.oils).toEqual([]); expect(x.st.zap).toEqual(z); x.run(1_000); x.act('a', { type: 'melon', S: 60, d: 0, ms: NaN }); expect(x.st.oils).toEqual([]); x.act('a', { type: 'melon', S: 60, d: 0, ms: x.T }); expect(x.st.oils).toHaveLength(1); x.run(MELON_MS + 500); expect(x.st.oils).toEqual([]);
  });
  it('양파: 앞선 사람만 울고, 막 운 사람은 얼마 동안 또 안 운다. NPC 의 우산은 뒤집힌다', () => {
    const x = new Table([seat('a'), seat('b'), seat('c')]).go().run(8_000); x.at('a', 140); x.at('b', 120); x.at('c', 90); x.act('b', { type: 'onion' }); expect(x.st.onions[0].to).toEqual(['a']); x.act('c', { type: 'onion' }); expect(x.st.onions[1].to).toEqual(['b']); x.act('a', { type: 'onion' }); expect(x.st.onions[2].to).toEqual([]); x.run(ONION_MS); x.at('a', 200); x.at('b', 180); x.at('c', 150); x.act('c', { type: 'onion' }); expect(x.st.onions.at(-1)!.to).toEqual([]);
    x.run(ONION_REST); x.at('a', 380); x.at('b', 360); x.at('c', 330); x.act('c', { type: 'onion' }); expect(x.st.onions.at(-1)!.to.sort()).toEqual(['a', 'b']); for (const s of [{ hinder: 'off' }, { items: 'off' }] as const) { const y = new Table([seat('a'), seat('b')], s).go().run(5_000); y.act('a', { type: 'onion' }); y.act('a', { type: 'melon', S: 1, d: 0, ms: y.T }); expect(y.st.onions).toEqual([]); expect(y.st.oils).toEqual([]); }
    const n = new Table([seat('a'), npc('N0')]).go().run(6_000); const b = unpackBot(n.st.bot.N0)!; b.k.sh = 5_000; n.st = { ...n.st, bot: { N0: packBot(b) } }; n.act('a', { type: 'onion' }); expect(n.st.onions[0].to).toEqual([]); expect(unpackBot(n.st.bot.N0)!.k.sh).toBe(0);
  });
  it('돌아가며: 판마다 다른 길이 나온다', () => { for (let sd = 1; sd < 8; sd++) { const x = new Table([npc('N0', 'hard'), npc('N1')], { track: 'mix', rounds: 3, laps: 2 }, sd * 97); const ways: string[] = []; let r = 0; while (x.st.phase !== 'final') { if (x.st.round !== r) { r = x.st.round; ways.push(x.st.way); } x.run(500); } expect(ways).toHaveLength(3); expect(ways[0]).not.toBe(ways[1]); expect(ways[1]).not.toBe(ways[2]); for (const w of ways) expect(TRACKS.some((q) => q.id === w)).toBe(true); } });
  it('NPC 도 아이템을 고루 쓴다', () => { const seen = new Set<string>(); for (let sd = 1; sd < 7; sd++) { const x = new Table(Array.from({ length: 4 }, (_, i) => npc(`N${i}`, i % 2 ? 'hard' : 'normal')), { track: 'mix' }, sd * 31).go(); while (x.st.phase === 'race') { x.run(500); for (const o of x.st.oils) seen.add(o.k ? 'melon' : 'oil'); if (x.st.onions.length) seen.add('onion'); if (x.st.zap) seen.add('zap'); for (const v of Object.values(x.st.bot)) { const k = unpackBot(v)!.k; if (k.sh > 0) seen.add('umbrella'); if (k.fly > 0) seen.add('kite'); if (k.bo > 0 && k.bk === 1) seen.add('chili'); } } } expect([...seen].sort()).toEqual(['chili', 'kite', 'melon', 'oil', 'onion', 'umbrella', 'zap']); });
  it.each(Object.entries(SPEEDS).map(([id, x]) => [x.label, id, x.rate] as [string, Speed, number]))('빠르기 「%s」: 도는 크기는 그대로고 걸리는 시간만 바뀐다', (_l, speed, rate) => {
    const lap = (r: number) => { const k = newKart(t, -5, 0); let ms = 0; let far = 0; while (k.S < t.len) { stepKart(t, k, steady(k), 1, true, undefined, r); ms += DT; far = Math.max(far, Math.abs(k.d)); } return { ms, far }; }; const a = lap(1); const b = lap(rate); expect(b.ms * rate).toBeGreaterThan(a.ms * 0.97); expect(b.ms * rate).toBeLessThan(a.ms * 1.03); expect(Math.abs(b.far - a.far)).toBeLessThan(0.4);
    const x = new Table([npc('N0', 'hard'), npc('N1'), npc('N2', 'easy')], { speed, laps: 2 }, 5).go(); while (x.st.phase === 'race') x.run(500); const y = new Table([npc('N0', 'hard'), npc('N1'), npc('N2', 'easy')], { laps: 2 }, 5).go(); while (y.st.phase === 'race') y.run(500); const best = (z: Table) => Math.min(...Object.values(z.st.goal)); expect(best(x) * rate).toBeGreaterThan(best(y) * 0.88); expect(best(x) * rate).toBeLessThan(best(y) * 1.12); expect(Object.keys(x.st.goal)).toHaveLength(3);
  });
  it('느긋하게 다섯 바퀴를 손 놓고 돌아도 시간이 모자라지 않고, 모르는 빠르기는 보통', () => {
    const long = trackOf('snow'); const k = newKart(long, -5, 0); let ms = 0; while (k.S < long.len * 5) { stepKart(long, k, { steer: 0, slide: false }, 1, true, undefined, SPEEDS.slow.rate); ms += DT; } const x = new Table([seat('a')], { speed: 'slow', laps: 5, track: 'snow' }); expect(ms).toBeLessThan(x.st.endAt - x.st.goAt);
    expect(wash({ ...x.st, s: { ...x.st.s, speed: undefined } }).s.speed).toBe('normal'); expect(new Table([seat('a')], { speed: '총알' as Speed }).st.s.speed).toBe('normal');
  });
  it('자리 소식은 심판이 모아서 쓰고, 끝난 뒤에 늦게 온 것은 조용히 버린다', () => {
    const x = new Table([seat('a')]).go().run(1_000); expect(kart.lazy!({ type: 'at', p: '' })).toBe(true); expect(kart.lazy!({ type: 'goal', ms: 1 })).toBe(false); x.st = { ...x.st, phase: 'result', phaseAt: x.now }; expect(x.act('a', { type: 'at', p: '1.2.3' })).toBeNull(); expect(x.act('구경', { type: 'at', p: '1.2.3' })).toBeNull();
  });
  it('여덟이 달려도 방에 적는 것이 작다', () => { const x = new Table(Array.from({ length: 8 }, (_, i) => npc(`-OxAbCdEfGhIjKlMnOp${i}`, 'hard')), {}, 2).go(); let most = 0; while (x.st.phase === 'race') { x.run(500); most = Math.max(most, JSON.stringify(kart.publicView(x.st)).length); } expect(most).toBeLessThan(3_000); });
  it('바구니 자리는 길 안에 있고, 보내는 자리는 짧다', () => { for (const b of BOX_AT) expect(Math.abs(b)).toBeLessThan(t.half); const k = newKart(t, 1_400, -9); k.v = 27; expect(packLive(400_000, { t: 239_999, p: liveOf(t, k) }, LIVE_UNITS).length).toBeLessThan(40); expect(unpackBot('1.2_3')).toBeNull(); expect(onLap(t, -5)).toBeCloseTo(t.len - 5, 5); });
});

describe('폰 하나로 혼자', () => {
  it('한 명과 NPC 가 끝까지 달린다', () => {
    const me = { id: 'L0', name: '나', face: '🐻', bg: '', color: '', isNpc: false }; let s = startLocal('kart', [me, { ...me, id: 'L1', isNpc: true, npcLevel: 'easy' }], { track: 'market', laps: 2 }, 5); const ph = () => (s.full as unknown as KartState).phase; const k = newKart(t, -5, 0); let ms = 0;
    for (let i = 0; i < 3_000 && ph() !== 'final'; i++) { s = advance(s, 250); const st = s.full as unknown as KartState; if (st.phase !== 'race' || st.goal.L0 !== undefined) continue; const T = s.clock - st.goAt; while (ms + DT <= T) { stepKart(t, k, steady(k)); ms += DT; } const r = act(s, 'L0', { type: 'at', p: packLive(raceNo(st), { t: ms, p: liveOf(t, k) }, LIVE_UNITS) }); if (!('error' in r)) s = r; if (k.S >= goalOf(st)) { const q = act(s, 'L0', { type: 'goal', ms: Math.round(ms) }); if ('error' in q) throw new Error(q.error); s = q; } }
    expect(ph()).toBe('final'); expect((s.full as unknown as KartState).order[0]).toBe('L0');
  });
});

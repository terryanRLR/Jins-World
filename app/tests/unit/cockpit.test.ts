import { describe, expect, it } from 'vitest';
import { COCKPIT_DEFAULTS, DOZE, FIRST_MS, GALE, GALE_GIFT, HORNS, LAG, LEGS, REST, STATS, cockpit, fameOf, goalsOf, heaveGap, knobsFor, limitOf, ownerOf, packDeck, praiseOf, readDeck, starsOf, stepOf, type CockpitAction, type CockpitSettings, type CockpitState } from '../../src/engine/cockpit';
import { GEAR, fits, jamo, keeps, orderText, unlike } from '../../src/engine/cockpit/gear';
import { HAPS, SEAS, SEA_LIST, SHIFT_AT, TIERS, plotOf, type Hap } from '../../src/engine/cockpit/sea';
import { hasSound } from '../../src/sound/shipSound';
import { fitDeck } from '../../src/ui/cockpit/fit';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const folks = (n: number) => Array.from({ length: n }, (_, i) => seat(`p${i}`)); const npcs = (n: number, l: NpcLevel = 'normal') => Array.from({ length: n }, (_, i) => seat(`N${i}`, { isNpc: true, npcLevel: l }));
const wash = (s: unknown): CockpitState => cockpit.normalize(JSON.parse(JSON.stringify(s)));
/** 배 한 척: 시계와 자리를 마음대로 */
class Boat {
  now = 1_000_000; st: CockpitState; constructor(public seats: SeatInfo[], set: Partial<CockpitSettings> = {}, seed = 5, seen?: Record<string, number[]>) { this.st = wash(cockpit.init(set, { now: this.now, seats, seen }, seed)); }
  get T() { return this.now - this.st.goAt; } ctx() { return { now: this.now, seats: this.seats }; }
  tick() { const n = cockpit.tick(this.st, this.ctx()); if (n) this.st = wash(n); return !!n; }
  go(ms: number) { for (let q = 0; q < ms; q += 500) { this.now += 500; this.tick(); } return this; }
  sail() { while (this.st.phase === 'ready') this.go(500); return this; }
  do(id: string, a: CockpitAction) { const r = cockpit.apply(this.st, id, a, this.ctx()); if (isError(r)) throw new Error(r.error); this.st = wash(r); return this; }
  /** 이 사람이 받은 명령을 단추 주인이 누른다 */
  solve(id: string) { const o = this.st.ords[id]; const w = ownerOf(this.st, o.c); this.do(w, { type: 'do', c: o.c, v: o.v, ms: this.T }); return w; }
  put(x: Partial<CockpitState>) { this.st = wash({ ...this.st, ...x }); return this; }
}
const calm = { plot: [] };

describe('단추와 외칠 말', () => {
  it('이름은 짧고, 서로 비슷하게 안 들린다', () => {
    expect(GEAR.length).toBeGreaterThanOrEqual(56); expect(new Set(GEAR.map((g) => g.id)).size).toBe(GEAR.length); expect(new Set(GEAR.map((g) => g.name)).size).toBe(GEAR.length);
    for (const [i, a] of GEAR.entries()) { expect(jamo(a.name).length, a.name).toBeGreaterThan(1); expect(a.name.replace(/\s/g, '').length, a.name).toBeLessThanOrEqual(5); expect(hasSound(a.snd), `${a.name} 소리`).toBe(true); for (const b of GEAR.slice(0, i)) expect(unlike(a.name, b.name), `${a.name} · ${b.name}`).toBeGreaterThanOrEqual(0.5); }
  });
  it('자모로 잰다: 신발과 깃발은 비슷하고, 북과 수탉은 다르다', () => { expect(unlike('신발', '깃발')).toBeLessThan(0.4); expect(unlike('같다', '같다')).toBe(0); expect(unlike('큰북', '수탉')).toBeGreaterThan(0.6); });
  it('한 단추에서 고르는 말끼리도 헷갈리지 않는다', () => { for (const g of GEAR) if (g.k === 'flip' || g.k === 'pick') for (const [i, a] of g.opts!.entries()) for (const b of g.opts!.slice(0, i)) expect(unlike(a, b), `${g.name}: ${a} · ${b}`).toBeGreaterThan(0.35); });
  it('외칠 말에는 단추 이름이 그대로 들어가고, 한숨에 외칠 만큼 짧다. 말은 모두 다르다', () => {
    const all: string[] = []; for (const [c, g] of GEAR.entries()) for (let v = 0; v < 10; v++) if (fits(c, v) && !(g.k === 'beat' && (v < 2 || v > 5))) { const t = orderText(c, v); all.push(t); expect(t.startsWith(g.name), t).toBe(true); expect(t.endsWith('!'), t).toBe(true); expect(t.replace(/\s/g, '').length, t).toBeLessThanOrEqual(11); } expect(new Set(all).size).toBe(all.length); expect(all.length).toBeGreaterThan(130);
  });
  it('이상한 값은 안 받는다', () => { for (const c of [-1, 99, 1.5]) expect(fits(c, 1)).toBe(false); const flip = GEAR.findIndex((g) => g.k === 'flip'); expect([0, 1, 2, -1].map((v) => fits(flip, v))).toEqual([true, true, false, false]); });
});

describe('뱃길과 사건', () => {
  it('바다마다 제 사건이 맨 먼저 나고, 같은 사건이 잇달아 안 나고, 겹치지 않는다', () => {
    for (const k of SEA_LIST) for (let leg = 0; leg < 3; leg++) for (const time of [60, 80, 110]) for (let seed = 1; seed < 30; seed++) {
      const l = plotOf(k, leg, time * 1000, 4, 4, seed); expect(l.length).toBeGreaterThan(0); expect(l[0].k).toBe(SEAS[k].sign); l.forEach((x, i) => { if (!i) return; expect(x.k).not.toBe(l[i - 1].k); expect(x.at - l[i - 1].at, `${k} ${leg} ${time} ${seed}`).toBeGreaterThan(5_000); });
    }
    expect(plotOf('soup', 2, 80_000, 4, 4, 9)).toEqual(plotOf('soup', 2, 80_000, 4, 4, 9)); expect(new Set(Array.from({ length: 20 }, (_, i) => plotOf('whale', 2, 80_000, 4, 4, i + 1).map((x) => x.k).join())).size).toBeGreaterThan(6);
  });
  it('혼자면 다 같이 하는 일은 없다', () => { for (const k of SEA_LIST) for (let s = 1; s < 40; s++) for (const x of plotOf(k, 2, 110_000, 1, 1, s)) expect(['heave', 'move']).not.toContain(x.k); });
  it('지난번에 안 간 바다부터 간다', () => { for (let s = 1; s < 12; s++) { const a = new Boat(folks(2), {}, s).st; expect(a.tour.length).toBe(LEGS); a.tour.forEach((k, i) => expect(TIERS[i]).toContain(k)); const b = new Boat(folks(2), {}, s + 50, { cockpit: a.tour.map((k) => SEA_LIST.indexOf(k)) }).st; b.tour.forEach((k, i) => expect(k).not.toBe(a.tour[i])); } });
});

describe('단추 나누기', () => {
  it('1 ~ 8명, 모든 빠르기: 같은 단추가 두 폰에 없고, 개수가 맞고, 다음 항해에는 되도록 다른 단추', () => {
    for (const pace of ['easy', 'normal', 'busy'] as const) for (let n = 1; n <= 8; n++) { const b = new Boat(folks(n), { pace, time: 60 }, n * 31); let was: number[] = []; for (let leg = 0; leg < 3; leg++) { const hands = b.st.participants.map((x) => readDeck(b.st.decks[x])); const all = hands.flat().map((k) => k.c); expect(new Set(all).size).toBe(all.length); for (const h of hands) { expect(h.length).toBe(knobsFor(n, leg, pace)); for (const k of h) expect(keeps(GEAR[k.c]) ? fits(k.c, k.v) : k.v === 0).toBe(true); if (n > 1) expect(new Set(h.map((k) => GEAR[k.c].k)).size).toBeGreaterThanOrEqual(Math.min(3, h.length)); } if (n <= 4) expect(all.filter((c) => was.includes(c)).length).toBe(0); was = all; b.sail().put({ ...calm }).go(76_000); expect(b.st.phase).not.toBe('play'); while (b.st.phase === 'result') b.go(500); } expect(b.st.phase).toBe('final'); }
  });
  it('한 항해에 나온 이름끼리는 더 뚜렷이 다르다', () => { let near = 0; let all = 0; for (let s = 1; s < 20; s++) { const st = new Boat(folks(4), {}, s * 13).st; const l = st.participants.flatMap((x) => readDeck(st.decks[x]).map((k) => GEAR[k.c].name)); l.forEach((a, i) => l.slice(0, i).forEach((b) => { all++; if (unlike(a, b) < 0.56) near++; })); } expect(near).toBe(0); expect(all).toBeGreaterThan(1_000); });
});

describe('명령', () => {
  it('한 사람에 하나씩 나오고, 거의 남의 폰에 있고, 지금 값과 다르고, 같은 단추를 둘이 안 받는다', () => {
    let own = 0; let all = 0; for (let s = 1; s <= 12; s++) { const b = new Boat(folks(4), {}, s * 7).sail().put(calm); for (let i = 0; i < 60; i++) { b.go(500); const l = Object.entries(b.st.ords); expect(new Set(l.map(([, o]) => o.c)).size).toBe(l.length); const load: Record<string, number> = {}; for (const [x, o] of l) { const w = ownerOf(b.st, o.c); load[w] = (load[w] ?? 0) + 1; const k = readDeck(b.st.decks[w]).find((q) => q.c === o.c)!; if (keeps(GEAR[o.c])) expect(k.v).not.toBe(o.v); expect(fits(o.c, o.v)).toBe(true); if (o.at === b.T) { all++; if (w === x) own++; } } for (const v of Object.values(load)) expect(v).toBeLessThanOrEqual(3); for (const x of b.st.participants) if (b.st.ords[x] && i % 6 === 5) b.solve(x); } }
    expect(all).toBeGreaterThan(300); expect(own / all).toBeLessThan(0.2); expect(own).toBeGreaterThan(5);
  });
  it('남이 누르면 해낸 것: 거리가 늘고, 외친 사람과 누른 사람을 같이 센다. 이어서 할수록 멀리', () => {
    const b = new Boat(folks(3)).sail().put(calm).go(2_500); const o = b.st.ords.p0; expect(o).toBeTruthy(); const w = b.solve('p0'); expect(b.st.dist).toBe(stepOf(0)); expect(b.st.run).toBe(1); expect(b.st.ords.p0).toBeUndefined(); expect(b.st.did[w][STATS.indexOf('hand')]).toBe(1); if (w !== 'p0') expect(b.st.did.p0[STATS.indexOf('shout')]).toBe(1); expect(b.st.fx.at(-1)).toMatchObject({ k: 'ok', s: w, o: 'p0', c: o.c });
    b.go(REST + 500); expect(b.st.ords.p0).toBeTruthy(); b.solve('p0'); expect(b.st.dist).toBe(stepOf(0) + stepOf(1)); expect(stepOf(99)).toBe(20);
  });
  it('열 번 이으면 신바람', () => { const b = new Boat(folks(2)).sail().put(calm); let n = 0; while (n < GALE) { b.go(500); for (const x of ['p0', 'p1']) if (b.st.ords[x] && n < GALE) { b.solve(x); n++; } } expect(b.st.dist).toBe(Array.from({ length: GALE }, (_, i) => stepOf(i)).reduce((a, x) => a + x) + GALE_GIFT); expect(b.st.fx.some((f) => f.k === 'gale')).toBe(true); });
  it('제때 누른 것이 조금 늦게 와도 인정하고, 그 뒤에는 놓친 것', () => {
    const b = new Boat(folks(2)).sail().put(calm).go(2_000); const o = b.st.ords.p0; b.now = b.st.goAt + o.by + LAG - 50; b.tick(); expect(b.st.ords.p0?.at).toBe(o.at); b.solve('p0'); expect(b.st.ok).toBe(1);
    const c = new Boat(folks(2)).sail().put(calm).go(2_000); const q = c.st.ords.p0; c.now = c.st.goAt + q.by + LAG + 100; c.tick(); expect(c.st.ords.p0?.at).not.toBe(q.at); expect(c.st.miss).toBeGreaterThan(0); expect(c.st.run).toBe(0); const was = c.st.ok; c.do(ownerOf(c.st, q.c), { type: 'do', c: q.c, v: q.v, ms: q.by }); expect(c.st.ok).toBe(was);
  });
  it('엉뚱한 단추나 틀린 값은 해낸 것이 아니다 (값은 바뀐다)', () => { const b = new Boat(folks(2)).sail().put(calm).go(2_000); const busy = Object.values(b.st.ords).map((o) => o.c); for (const x of b.st.participants) for (const k of readDeck(b.st.decks[x])) { if (busy.includes(k.c)) continue; const v = keeps(GEAR[k.c]) ? (k.v + 1) % GEAR[k.c].opts!.length : 1; b.do(x, { type: 'do', c: k.c, v, ms: b.T }); if (keeps(GEAR[k.c])) expect(readDeck(b.st.decks[x]).find((q) => q.c === k.c)!.v).toBe(v); } expect(b.st.ok).toBe(0); expect(b.st.dist).toBe(0); b.do('p0', { type: 'do', c: 500, v: 1, ms: 1 }).do('zz', { type: 'do', c: 0, v: 1, ms: 1 }); expect(isError(cockpit.apply(b.st, 'p0', { type: 'x' } as never, b.ctx()))).toBe(true); });
  it('시간은 사람이 많을수록, 느긋할수록 길다', () => { expect(limitOf(0, 8, 0, 'normal')).toBeGreaterThan(limitOf(0, 4, 0, 'normal')); expect(limitOf(0, 4, 0, 'easy')).toBeGreaterThan(limitOf(0, 4, 0, 'normal')); expect(limitOf(0, 4, 2, 'busy')).toBeGreaterThan(7_000); });
  it('나팔: 한 항해에 세 번, 모두에게 보인다', () => { const b = new Boat(folks(2)).sail().put(calm).go(2_000); b.do('p0', { type: 'call' }); expect(b.st.ords.p0.sh).toBe(b.T); expect(b.st.horns.p0).toBe(HORNS - 1); b.do('p0', { type: 'call' }); expect(b.st.horns.p0).toBe(HORNS - 1); for (let i = 0; i < 6; i++) { b.solve('p0'); b.go(REST + 500).do('p0', { type: 'call' }); } expect(b.st.horns.p0).toBe(0); expect(b.st.ords.p0.sh).toBeUndefined(); });
});

describe('자리를 비운 사람 · 바뀐 심판', () => {
  it('폰을 덮으면 4초 만에 NPC 가 그 단추를 맡고, 돌아오면 돌려준다', () => {
    const b = new Boat(folks(2)).sail().put(calm).go(2_000); b.seats = [seat('p0'), seat('p1', { awayMs: 5_000 })]; b.go(500); expect(b.st.auto).toEqual({ p1: true }); expect(b.st.log.some((x) => x.kind === 'proxy')).toBe(true); const ok = b.st.ok; b.go(32_000); expect(b.st.ok).toBeGreaterThan(ok); b.seats = folks(2); b.go(500); expect(b.st.auto.p1).toBeUndefined();
  });
  it('방을 아예 나가도 배는 간다', () => { const b = new Boat(folks(3)).sail().put(calm).go(2_000); b.seats = [seat('p0'), seat('p1')]; b.go(1_000); expect(b.st.auto.p2).toBe(true); const n = b.st.ok; b.go(10_000); expect(b.st.ok).toBeGreaterThan(n); });
  it('연결은 됐는데 제 단추를 잇달아 놓치면 NPC 가 거들고, 아무 단추나 누르면 다시 제 차례', () => {
    const b = new Boat(folks(2)).sail().put(calm); for (let i = 0; i < 200 && !b.st.auto.p1; i++) { b.go(500); for (const x of ['p0', 'p1']) { const o = b.st.ords[x]; if (o && ownerOf(b.st, o.c) === 'p0') b.solve(x); } if (b.st.phase !== 'play') break; } expect(b.st.auto.p1).toBe(true); expect(b.st.doze.p1).toBeGreaterThanOrEqual(DOZE); expect(b.st.auto.p0).toBeUndefined();
    const k = readDeck(b.st.decks.p1).find((q) => !Object.values(b.st.ords).some((o) => o.c === q.c))!; b.do('p1', { type: 'do', c: k.c, v: keeps(GEAR[k.c]) ? (k.v + 1) % GEAR[k.c].opts!.length : 1, ms: b.T }); b.go(500); expect(b.st.auto.p1).toBeUndefined();
  });
  it('심판이 바뀌느라 10초 비어도 줄줄이 놓치지 않는다: 시계를 돌려 준다', () => { const b = new Boat(folks(4)).sail().put(calm).go(3_000); const n = Object.keys(b.st.ords).length; expect(n).toBe(4); const goal = b.st.goAt; b.now += 25_000; b.tick(); expect(b.st.miss).toBe(0); expect(b.st.goAt).toBeGreaterThan(goal); expect(Object.values(b.st.ords).every((o) => o.by > b.T - LAG)).toBe(true); expect(Math.min(...Object.values(b.st.ords).map((o) => o.by - b.T))).toBeGreaterThan(1_000); });
  it('늦게 온 사람은 다음 항해부터 탄다', () => { const b = new Boat(folks(2), { time: 60 }).sail().put(calm); b.seats = folks(3); b.go(5_000); expect(b.st.participants).toEqual(['p0', 'p1']); expect(cockpit.apply(b.st, 'p2', { type: 'do', c: 0, v: 1, ms: 1 }, b.ctx())).toBe(b.st); while (b.st.round < 2) b.go(500); expect(b.st.participants.length).toBe(3); });
  it('아무도 없으면 기다렸다가 앉으면 떠난다', () => { const b = new Boat([]); expect(b.st.phase).toBe('wait'); b.go(1_000); expect(b.st.phase).toBe('wait'); b.seats = folks(1); b.go(500); expect(b.st.phase).toBe('ready'); expect(b.st.goAt - b.now).toBe(FIRST_MS); });
});

describe('벌어지는 일', () => {
  const at = (k: Hap, n = 4, seed = 5, seats?: SeatInfo[]) => { const b = new Boat(seats ?? folks(n), {}, seed).sail(); b.put({ plot: [{ k, at: 3_000 }] }); while (!b.st.ev) b.go(500); return b; };
  it('영차: 모두가 가까운 때에 눌러야 하고, 그동안 명령의 시간은 멈춘다', () => {
    const b = at('heave'); const left = Object.fromEntries(Object.entries(b.st.ords).map(([x, o]) => [x, o.by - b.T])); const t0 = b.T; b.go(2_000); b.do('p0', { type: 'heave', ms: b.T }).do('p1', { type: 'heave', ms: b.T + 100 }).do('p2', { type: 'heave', ms: b.T + 200 }); expect(b.st.ev).toBeTruthy(); const d = b.st.dist; b.now += 300; b.do('p3', { type: 'heave', ms: b.T }); expect(b.st.ev).toBeNull(); expect(b.st.dist).toBe(d + HAPS.heave.gift + 24); for (const [x, o] of Object.entries(b.st.ords)) expect(Math.abs(o.by - b.T - left[x])).toBeLessThan(2_600 - (b.T - t0) + 5); expect(b.st.did.p0[STATS.indexOf('heave')]).toBe(1);
    const c = at('heave'); c.go(1_500); c.do('p0', { type: 'heave', ms: c.T }); c.now += heaveGap(4, 'normal') + 400; for (const x of ['p1', 'p2', 'p3']) c.do(x, { type: 'heave', ms: c.T }); expect(c.st.ev).toBeTruthy(); c.do('p0', { type: 'heave', ms: c.T + 50 }); expect(c.st.ev).toBeNull();
    const e = at('heave'); const was = e.st.dist; e.go(HAPS.heave.ms + LAG + 500); expect(e.st.ev).toBeNull(); expect(e.st.fx.some((f) => f.k === 'fail' && f.h === 'heave')).toBe(true); expect(e.st.dist).toBe(was); expect(e.st.miss).toBe(0);
  });
  it('쉿: 엉뚱한 단추를 누르면 용이 깨고, 맞는 것만 누르면 멀리 간다. 방금 해낸 것을 또 누른 것은 봐준다', () => {
    const b = at('hush'); b.go(2_000); const o = b.st.ords.p0; const w = b.solve('p0'); expect(b.st.ev?.k).toBe('hush'); if (!keeps(GEAR[o.c])) b.do(w, { type: 'do', c: o.c, v: o.v, ms: b.T }); expect(b.st.ev?.k).toBe('hush'); const d = b.st.dist; for (let i = 0; i < 30 && b.st.ev; i++) { b.go(500); for (const x of b.st.participants) if (b.st.ords[x]) b.solve(x); } expect(b.st.fx.some((f) => f.k === 'win' && f.h === 'hush')).toBe(true); expect(b.st.dist).toBeGreaterThan(d + HAPS.hush.gift);
    const c = at('hush'); c.go(2_000); const x = c.st.participants.find((q) => readDeck(c.st.decks[q]).some((k) => !Object.values(c.st.ords).some((z) => z.c === k.c)))!; const k = readDeck(c.st.decks[x]).find((q) => !Object.values(c.st.ords).some((z) => z.c === q.c))!; c.do(x, { type: 'do', c: k.c, v: keeps(GEAR[k.c]) ? (k.v + 1) % GEAR[k.c].opts!.length : 1, ms: c.T }); expect(c.st.ev).toBeNull(); expect(c.st.run).toBe(0); expect(c.st.fx.at(-1)).toMatchObject({ k: 'wake', s: x });
  });
  it.each(['hole', 'bird'] as Hap[])('%s: 걸린 폰이 모두 풀어야 끝난다. 못 풀면 신바람만 끊긴다', (k) => { const b = at(k, 5); expect(b.st.ev!.who.length).toBe(2); const [x, y] = b.st.ev!.who; const n = b.st.evNo; b.do(x, { type: 'fix', n }).do(x, { type: 'fix', n }).do(y, { type: 'fix', n: n + 1 }); expect(b.st.ev).toBeTruthy(); const d = b.st.dist; b.do(y, { type: 'fix', n }); expect(b.st.ev).toBeNull(); expect(b.st.dist).toBe(d + HAPS[k].gift); expect(b.st.did[x][STATS.indexOf('fix')]).toBe(1); const c = at(k, 5); const was = c.st.dist; for (let i = 0; i < 40 && c.st.ev; i++) c.go(500); expect(c.st.fx.some((f) => f.k === 'fail')).toBe(true); expect(c.st.dist).toBe(was); });
  it('기우뚱: 제 폰 안에서 자리만 섞인다', () => { const b = at('swap'); const set = (x: string) => readDeck(b.st.decks[x]).map((k) => `${k.c}:${k.v}`).sort().join(); const was = b.st.participants.map((x) => [set(x), b.st.decks[x]]); b.go(SHIFT_AT + 500); b.st.participants.forEach((x, i) => { expect(set(x)).toBe(was[i][0]); expect(b.st.decks[x]).not.toBe(was[i][1]); }); b.go(3_000); expect(b.st.ev).toBeNull(); });
  it('도깨비: 단추 하나씩이 폰을 바꾸고, 걸려 있던 명령은 새 주인이 풀 수 있다', () => { for (let s = 1; s < 8; s++) { const b = at('move', 3, s); const own = (c: number) => ownerOf(b.st, c); const all = b.st.participants.flatMap((x) => readDeck(b.st.decks[x]).map((k) => [k.c, x] as const)); b.go(SHIFT_AT + 500); const moved = all.filter(([c, x]) => own(c) !== x); expect(moved.length).toBe(2); expect(b.st.participants.map((x) => readDeck(b.st.decks[x]).length)).toEqual([4, 4, 4]); for (const x of b.st.participants) if (b.st.ords[x]) { const n = b.st.ok; b.solve(x); expect(b.st.ok).toBe(n + 1); } } });
  it('NPC 만 걸려도 스스로 푼다', () => { const b = at('hole', 0, 5, npcs(3)); b.go(8_000); expect(b.st.fx.some((f) => f.k === 'win')).toBe(true); });
});

describe('NPC 와 별', () => {
  const run = (n: number, l: NpcLevel, seed: number, set = {}) => { const b = new Boat(npcs(n, l), set, seed); for (let i = 0; i < 900 && b.st.phase !== 'final'; i++) b.go(500); expect(b.st.phase).toBe('final'); return b.st; };
  it('NPC 만으로도 끝까지 가고, 잘하는 NPC 가 더 멀리 간다', () => { const far = (l: NpcLevel) => [1, 2, 3].reduce((s, x) => s + run(4, l, x * 11).legs.reduce((a, d) => a + d.dist, 0), 0); const [e, n, h] = [far('easy'), far('normal'), far('hard')]; expect(e).toBeLessThan(n); expect(n).toBeLessThan(h); }, 20_000);
  it('별의 거리는 사람 수 · 시간 · NPC 수를 따른다', () => { for (let leg = 0; leg < 3; leg++) for (let n = 1; n <= 8; n++) { const g = goalsOf(leg, n, COCKPIT_DEFAULTS); expect(g[0]).toBeLessThan(g[1]); expect(g[1]).toBeLessThan(g[2]); if (n > 1) expect(g[2]).toBeGreaterThan(goalsOf(leg, n - 1, COCKPIT_DEFAULTS)[2]); expect(goalsOf(leg, n, { ...COCKPIT_DEFAULTS, time: 60 })[2]).toBeLessThan(g[2]); expect(goalsOf(leg, n, COCKPIT_DEFAULTS, n)[2]).toBeGreaterThan(g[2]); expect(starsOf(g[2], g)).toBe(3); expect(starsOf(g[0] - 1, g)).toBe(0); } });
  it('칭찬은 사람마다 하나, 저마다 다르게', () => { const did = { a: [9, 1, 2, 0, 1], b: [2, 9, 1, 0, 1], c: [3, 3, 2, 4, 1], d: [0, 0, 0, 0, 0] }; const p = praiseOf(did, ['a', 'b', 'c', 'd']); expect(p.a.stat).toBe('hand'); expect(p.b.stat).toBe('shout'); expect(p.c.stat).toBe('fix'); expect(p.d.n).toBe(0); expect(new Set([0, 2, 5, 7, 9].map((s) => fameOf(s, 9))).size).toBe(5); });
  it('방에 적었다 읽어도 같고, 숨길 것은 안 보인다', () => { const b = new Boat([...folks(2), ...npcs(2)]).sail().go(20_000); expect(wash(b.st)).toEqual(b.st); const v = cockpit.publicView(b.st) as Record<string, unknown>; for (const k of ['rng', 'used', 'past', 'rec']) expect(v[k]).toBeUndefined(); expect(cockpit.privateView(b.st, 'p0')).toBeNull(); expect(cockpit.normalize({}).phase).toBe('wait'); expect(cockpit.normalize({ s: { pace: 'zz', time: 7 } }).s).toEqual(COCKPIT_DEFAULTS); expect(packDeck(readDeck('3:1,9:0'))).toBe('3:1,9:0'); });
});

describe('화면 자리', () => {
  it('작은 폰부터 태블릿까지, 세워도 눕혀도 단추가 화면 안에 겹치지 않고 손가락만 하다', () => {
    for (const [w, h] of [[304, 470], [344, 500], [374, 590], [398, 780], [650, 300], [790, 340], [900, 390], [740, 900], [1000, 640]]) for (let n = 3; n <= 8; n++) for (const head of [{ w: 0, h: 0 }, ...(w > h ? [{ w: 260, h: 42 }] : [])]) {
      const f = fitDeck(w, h, n, head); expect(f.cells.length).toBe(n); const tag = `${w}x${h} ${n}`; const all = [f.card, ...f.cells]; for (const r of all) { expect(r.x, tag).toBeGreaterThanOrEqual(0); expect(r.y, tag).toBeGreaterThanOrEqual(0); expect(r.x + r.w, tag).toBeLessThanOrEqual(w + 0.5); expect(r.y + r.h, tag).toBeLessThanOrEqual(h + 0.5); } all.forEach((a, i) => all.slice(0, i).forEach((b) => expect(a.x >= b.x + b.w - 0.5 || b.x >= a.x + a.w - 0.5 || a.y >= b.y + b.h - 0.5 || b.y >= a.y + a.h - 0.5, tag).toBe(true))); if (n <= 6) for (const r of f.cells) { expect(r.w, tag).toBeGreaterThanOrEqual(110); expect(r.h, tag).toBeGreaterThanOrEqual(64); } if (head.h) for (const r of f.cells) expect(r.y).toBeGreaterThanOrEqual(head.h);
    }
  });
});

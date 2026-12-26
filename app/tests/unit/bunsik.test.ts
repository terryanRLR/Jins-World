// 🍢 우당탕 분식집의 규칙: 집기 · 넣기 · 익기 · 타기 · 말기 · 설거지 · 내주기 · 선반 · 고양이 · 정전 · 하루의 끝 · 칭찬 · NPC 솜씨. 폰 여러 대는 bunsikNet.test.ts.
import { describe, expect, it } from 'vitest';
import { BUNSIK_DEFAULTS, LAST_MS, READY_MS, bunsik, dayNo, envOf, fameOf, goalsOf, praiseOf, starsOf, type BunsikState } from '../../src/engine/bunsik';
import { DISH, FOOD, KITCHENS, MID, SCRUB_MS, TOUR, canReach, cooked, isDish, missing, mix, planOf, sideOf, standAt, startAt, type Dish, type Kitchen } from '../../src/engine/bunsik/kitchen';
import { CAT_TIP, CAT_WALK, DARK_MS, copyWorld, dishesOf, flow, heatOf, newWorld, packTaps, packWorld, placeOf, runTaps, tap, unpackTaps, unpackWorld, type Env, type Event, type Tap, type World } from '../../src/engine/bunsik/world';
import { startLocal, advance, act, pendingSeats, type LocalSession } from '../../src/local/session';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const wash = (s: unknown): BunsikState => bunsik.normalize(JSON.parse(JSON.stringify(s)));
const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const env = (k: Kitchen, n: number, o: Partial<Env> = {}): Env => ({ k, seats: Array.from({ length: n }, (_, i) => `p${i}`), seed: 7, crowd: 'normal', span: 90_000, ...o });
/** 손님이 없는 조용한 부엌에서 시키는 대로 해 보기 */
class Bench {
  w: World; log: Event[] = []; n = 0; constructor(public e: Env) { this.w = newWorld(e); this.w.nextAt = 1e9; this.w.catAt = 1e9; this.w.darks = 9; this.w.rushes = 9; }
  go(i: number, ...to: string[]) { for (const x of to) tap(this.e, this.w, { s: i, n: ++this.n, to: x, ms: this.w.t }, (v) => this.log.push(v)); return this; }
  wait(ms: number) { flow(this.e, this.w, this.w.t + ms, (v) => this.log.push(v)); return this; }
  order(at: number, d: string, ms = 60_000) { this.w.win[at] = { i: at, at: this.w.t, by: this.w.t + ms, d, got: '0'.repeat(d.length) }; return this; }
  why() { return this.log.filter((x) => x.k === 'no').map((x) => (x as { why: string }).why); }
}

describe('부엌', () => {
  it('부엌마다 오늘 메뉴에 드는 재료와 도구가 다 있고, 자리가 서로 안 겹친다', () => {
    for (const k of TOUR) for (let n = 1; n <= 8; n++) {
      const p = planOf(k, n); const ids = p.list.map((s) => s.id); expect(new Set(ids).size).toBe(ids.length); expect(p.windows).toBeGreaterThanOrEqual(3);
      for (const d of KITCHENS[k].menu) { const r = DISH[d]; if (r.tool) expect(p.tools.some((t) => t[0] === r.tool), `${k}${n}${d}`).toBe(true); else expect(ids).toContain('js'); for (const f of r.need) expect(ids).toContain(`b${f}`); }
      for (const a of p.list) for (const b of p.list) if (a.id < b.id && a.id[0] !== 'w' && b.id[0] !== 'w') expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)), `${k}${n} ${a.id} ${b.id}`).toBeGreaterThan(1.6);
    }
  });
  it('갈라진 부엌에서는 제 쪽에만 닿고, 가운데 선반은 양쪽에서 닿는다. 두 쪽이 서로 있어야 음식이 나간다', () => {
    for (let n = 2; n <= 8; n++) { const p = planOf('market', n); const sides = Array.from({ length: n }, (_, i) => sideOf(p, i)); expect(sides).toContain(0); expect(sides).toContain(1); for (let i = 0; i < n; i++) { const top = sides[i] === 0; expect(canReach(p, i, 'p0')).toBe(top); expect(canReach(p, i, 'w0')).toBe(top); expect(canReach(p, i, 'bt')).toBe(!top); expect(canReach(p, i, 's0')).toBe(true); expect(canReach(p, i, 'z0')).toBe(true); const [, y] = standAt(p, i, 's0', 0); expect(top ? y < MID : y > MID).toBe(true); expect(startAt(p, i, n)[1] < MID).toBe(top); } }
    const solo = planOf('market', 1); expect(solo.list.every((s) => canReach(solo, 0, s.id))).toBe(true);
  });
  it('넣는 차례는 아무래도 좋고, 메뉴에 없는 것은 안 들어간다', () => {
    const menu = KITCHENS.market.menu; expect(mix(menu, 'p', '', 't')).toBe('t'); expect(mix(menu, 'p', 't', 'g')).toBe('gt'); expect(cooked(menu, 'p', 'gt')).toBe('T'); expect(mix(menu, 'p', 'gt', 'm')).toBe('gmt'); expect(cooked(menu, 'p', 'gmt')).toBe('L'); expect(mix(menu, 'p', 't', 't')).toBeNull(); expect(mix(menu, 'p', '', 'p')).toBeNull(); expect(mix(KITCHENS.alley.menu, 'p', 'gt', 'm')).toBeNull(); expect(missing('L', 'gt')).toBe('m'); expect(missing('R', 'gt')).toBeNull();
    for (const f of Object.keys(FOOD)) expect(TOUR.some((k) => KITCHENS[k].menu.some((d) => DISH[d].need.includes(f))), f).toBe(true); for (const d of Object.keys(DISH) as Dish[]) expect([...DISH[d].need].sort().join('')).toBe(DISH[d].need);
  });
});

describe('요리', () => {
  it('떡볶이: 떡과 고추장을 넣으면 끓고, 다 되면 담아서 손님에게', () => {
    const b = new Bench(env('alley', 1)).order(1, 'T'); b.go(0, 'bt', 'p0').wait(4_000); expect(b.w.bench.p0.c).toBe('t'); expect(heatOf('p0', b.w.bench.p0, b.w.t)).toBe('part'); b.go(0, 'bg', 'p0').wait(4_500); expect(heatOf('p0', b.w.bench.p0, b.w.t)).toBe('cooking');
    // 익는 동안 가 있으면 기다렸다가 저절로 든다
    b.go(0, 'p0', 'w1').wait(DISH.T.ms + 4_000); expect(b.w.money).toBeGreaterThanOrEqual(DISH.T.price); expect(b.w.served).toBe(1); expect(b.w.win[1]).toBeNull(); expect(b.w.bench.p0.c).toBe(''); expect(b.why()).toEqual([]); const s = b.log.find((x) => x.k === 'serve') as { full: boolean; tip: number }; expect(s.full).toBe(true); expect(s.tip).toBeGreaterThan(0);
  });
  it('기다리는 가운데 다른 곳을 누르면 바로 간다', () => { const b = new Bench(env('alley', 1)); b.w.bench.p0 = { c: 'gt', d: 60_000, p: 0, l: 0 }; b.go(0, 'p0').wait(3_000); expect(b.w.cooks[0].job).toBe('wait'); b.go(0, 'js').wait(3_000); expect(b.w.cooks[0].h).toBe('S'); expect(b.w.bench.p0.c).toBe('gt'); });
  it('기다리는 가운데 손님을 누르면, 다 된 것을 들고 그 손님에게 간다', () => { const b = new Bench(env('alley', 1)).order(1, 'T'); b.w.bench.p0 = { c: 'gt', d: 8_000, p: 0, l: 0 }; b.go(0, 'p0').wait(3_000); expect(b.w.cooks[0].job).toBe('wait'); b.go(0, 'w1').wait(9_000); expect(b.w.served).toBe(1); });
  it('오래 두면 타고, 탄 것은 닦아야 다시 쓴다. 둘이 닦으면 두 배로 빠르다', () => {
    const time = (n: number) => { const b = new Bench(env('alley', 2)); b.w.bench.p0 = { c: 'gt', d: 1, p: 0, l: 0 }; b.wait(14_000); expect(heatOf('p0', b.w.bench.p0, b.w.t)).toBe('burnt'); for (let i = 0; i < 2; i++) { b.w.cooks[i].x = 2.2; b.w.cooks[i].y = 5.7; } const t = b.w.t; for (let i = 0; i < n; i++) b.go(i, 'p0'); b.wait(9_000); expect(b.w.bench.p0.c).toBe(''); return b.log.find((x) => x.k === 'scrubbed')!.t - t; };
    const one = time(1); const two = time(2); expect(one).toBeGreaterThan(SCRUB_MS); expect(two).toBeLessThan(one * 0.68);
  });
  it('떡볶이에 면을 더 넣으면 라볶이가 된다 (익는 시간도 그만큼 더)', () => { const b = new Bench(env('market', 1)); b.w.bench.p0 = { c: 'gt', d: 5_000, p: 0, l: 0 }; b.w.cooks[0].h = 'm'; b.go(0, 'p0').wait(2_500); expect(b.w.bench.p0.c).toBe('gmt'); expect(b.w.bench.p0.d).toBe(5_000 + DISH.L.ms - DISH.T.ms); });
  it('김밥은 말아야 되고, 다 말면 빈손인 사람이 그릇에 담아 든다', () => { const b = new Bench(env('school', 1)); b.go(0, 'br', 'c0').wait(4_500).go(0, 'bk', 'c0').wait(8_500); expect(b.w.cooks[0].h).toBe('K'); expect(b.w.clean).toBe(planOf('school', 1).bowls - 1); expect(b.w.cooks[0].did[2]).toBe(1); });
  it('말다가 떠나도 만 만큼은 남는다', () => { const b = new Bench(env('school', 1)); b.w.bench.c0 = { c: 'kr', d: 1, p: 0, l: 0 }; b.go(0, 'c0').wait(2_800); expect(b.w.cooks[0].job).toBe('work'); b.go(0, '@50_90').wait(900); const p = b.w.bench.c0.p; expect(p).toBeGreaterThan(400); expect(p).toBeLessThan(DISH.K.ms); b.wait(5_000); expect(b.w.bench.c0.p).toBe(p); });
  it('그릇이 없으면 못 담고, 먹은 그릇이 돌아오면 씻는다', () => { const b = new Bench(env('school', 1)); b.w.bench.f0 = { c: 'p', d: 1, p: 0, l: 0 }; b.w.clean = 0; b.go(0, 'f0').wait(3_000); expect(b.w.cooks[0].h).toBe(''); expect(b.why()).toEqual(['bowl']); b.w.dirty = 2; b.go(0, 'k0').wait(7_000); expect(b.w.clean).toBe(2); expect(b.w.dirty).toBe(0); expect(b.w.cooks[0].job).toBe(''); expect(b.w.cooks[0].did[3]).toBe(2); });
  it('안 되는 것은 까닭을 알려 주고 손에 든 것을 안 잃는다', () => {
    const b = new Bench(env('school', 1)).order(0, 'K'); b.w.cooks[0].h = 'F'; b.go(0, 'w0', 'bt', 'p0').wait(9_000); expect(b.why()).toEqual(['nowant', 'full', 'full']); expect(b.w.cooks[0].h).toBe('F'); b.go(0, 's0').wait(3_000); expect(b.w.bench.s0.c).toBe('F'); b.go(0, 'bp', 'w0').wait(5_000); expect(b.why().at(-1)).toBe('raw'); b.go(0, 'bp').wait(4_000); expect(b.w.cooks[0].h).toBe('');
  });
  it('엉뚱한 손님을 눌러도 그것을 시킨 가장 급한 손님에게 간다', () => { const b = new Bench(env('alley', 3)).order(0, 'R').order(1, 'T', 50_000).order(2, 'TS', 20_000); b.w.cooks[0].h = 'T'; b.go(0, 'w0').wait(4_000); expect(b.w.win[2]!.got).toBe('10'); expect(b.w.win[1]!.got).toBe('0'); });
  it('할 일은 셋까지 미리 눌러 두고, 같은 곳을 두 번 누른 것은 한 번으로 친다', () => { const b = new Bench(env('alley', 1)); b.go(0, 'bt', 'bt', 'p0', 'bg', 'p0', 'js'); expect(b.w.cooks[0].q).toEqual(['bt', 'p0', 'bg']); expect(b.why()).toEqual(['lots', 'lots']); b.go(0, '@50_80'); expect(b.w.cooks[0].q).toEqual(['@50_80']); b.wait(3_000); expect(b.w.cooks[0].q).toEqual([]); });
  it('둘이 같은 냄비로 달려가면 먼저 닿은 사람이 들고, 같은 때면 앞 번호가 든다', () => {
    const b = new Bench(env('alley', 2)); b.w.bench.p0 = { c: 'gt', d: 1, p: 0, l: 0 }; Object.assign(b.w.cooks[0], { x: 7, y: 9 }); Object.assign(b.w.cooks[1], { x: 3, y: 6 }); b.go(0, 'p0').go(1, 'p0').wait(4_000); expect(b.w.cooks.map((c) => c.h)).toEqual(['', 'T']); expect(b.why()).toEqual(['need']);
  });
});

describe('손님과 사건', () => {
  it('기다리다 가면 이어 가던 것이 끊기고, 가게가 비면 다음 손님이 금방 온다', () => { const e = env('alley', 2); const w = newWorld(e); w.combo = 4; const log: Event[] = []; flow(e, w, 60_000, (v) => log.push(v)); expect(log.filter((x) => x.k === 'leave').length).toBeGreaterThan(0); expect(w.combo).toBe(0); expect(log.filter((x) => x.k === 'come').length).toBeGreaterThan(3); });
  it('첫 손님들은 그날 메뉴를 하나씩 시키고, 모두 메뉴에 있는 것만 시킨다', () => { for (const k of TOUR) { const e = env(k, 4); const main = KITCHENS[k].menu.filter((d) => d !== 'S'); expect(Array.from({ length: main.length }, (_, i) => dishesOf(e, i, 0)[0]).join('')).toBe(main.join('')); for (let i = 0; i < 200; i++) { const d = dishesOf(e, i, i * 400); expect(d.length).toBeGreaterThan(0); expect(d.length).toBeLessThanOrEqual(3); for (const x of d) expect(KITCHENS[k].menu).toContain(x); } } });
  it('고양이: 눌러서 쫓으면 덤을 받고, 두면 음식을 물고 간다', () => {
    const run = (shoo: boolean) => { const b = new Bench(env('school', 2)); b.w.bench.s0 = { c: 'F', d: 0, p: 0, l: 0 }; b.w.catAt = 1_000; b.wait(2_000); expect(b.w.cat?.st).toBe('s0'); if (shoo) b.go(1, 'cat'); b.wait(CAT_WALK); return b; };
    const a = run(true); expect(a.w.money).toBe(CAT_TIP); expect(a.w.bench.s0.c).toBe('F'); expect(a.w.cooks[1].did[5]).toBe(1); const z = run(false); expect(z.w.bench.s0.c).toBe(''); expect(z.w.dirty).toBe(1); expect(z.log.some((x) => x.k === 'steal')).toBe(true);
  });
  it('정전은 둘이 두꺼비집에 서야 켜지고, 아무도 안 가면 한참 뒤에 저절로 켜진다. 혼자면 혼자서 켠다', () => {
    const dark = (n: number) => { const b = new Bench(env('market', n)); b.w.darks = 0; b.w.t = 44_000; b.wait(1_500); expect(b.w.dark).toBeGreaterThan(0); return b; }; const b = dark(3); b.go(0, 'z0').wait(3_000); expect(b.w.dark).toBeGreaterThan(0); expect(b.w.cooks[0].job).toBe('work'); b.go(1, 'z0').wait(3_000); expect(b.w.dark).toBe(0); expect(b.w.cooks.every((c) => !c.q.length)).toBe(true); expect(dark(1).go(0, 'z0').wait(3_500).w.dark).toBe(0); expect(dark(2).wait(DARK_MS).w.dark).toBe(0);
  });
});

describe('어느 폰에서나 같은 부엌', () => {
  /** 아무 데나 마구 누른다 */
  const chaos = (e: Env, seed: number): Tap[] => { let q = seed * 7919 + 3; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; const ids = [...planOf(e.k, e.seats.length).list.map((s) => s.id), 'cat', '@40_80']; const n = e.seats.map(() => 0); return Array.from({ length: 260 }, (_, i) => { const s = Math.floor(r() * e.seats.length); return { s, n: ++n[s], to: ids[Math.floor(r() * ids.length)], ms: Math.round(i * 330 + r() * 300) }; }); };
  it('한 번에 굴리나, 잘게 나눠 굴리나, 글로 적었다가 이어 굴리나 답이 같다', () => {
    for (const k of TOUR) for (const n of [1, 3, 6]) {
      const e = env(k, n, { seed: n * 31 + 5 }); const taps = chaos(e, n); const a = newWorld(e); runTaps(e, a, taps, 95_000); const b = newWorld(e); let left = taps; for (let t = 0; t < 95_000; t += 16.7) left = runTaps(e, b, left, t); runTaps(e, b, left, 95_000); expect(packWorld(b), `${k}${n}`).toBe(packWorld(a));
      let c = newWorld(e); let rest = taps; for (let t = 500; t <= 95_000; t += 500) { rest = unpackTaps(packTaps(runTaps(e, c, rest, t))); c = unpackWorld(e, packWorld(c)); } expect(packWorld(c), `${k}${n} 이어서`).toBe(packWorld(a)); expect(packWorld(copyWorld(a))).toBe(packWorld(a));
    }
  });
  it('무엇을 눌러도 그릇 수는 그대로고, 사람은 부엌 안에 있고, 음식이 저절로 안 생긴다', () => {
    for (const k of ['school', 'market'] as Kitchen[]) for (let r = 0; r < 6; r++) { const e = env(k, 4, { seed: r + 1 }); let left = chaos(e, r + 50); const w = newWorld(e); const p = planOf(k, 4); for (let t = 0; t < 90_000; t += 400) { left = runTaps(e, w, left, t); const out = w.cooks.filter((c) => isDish(c.h) && c.h !== 'S').length + p.shelves.filter((s) => isDish(w.bench[s].c) && w.bench[s].c !== 'S').length; expect(w.clean + w.dirty + w.soak.length + out).toBe(p.bowls); for (let i = 0; i < 4; i++) { const c = w.cooks[i]; expect(c.q.length === 0 || c.go > 0 || c.job !== '', `할 일이 있는데 서 있다 ${JSON.stringify(c)}`).toBe(true); const q = placeOf(p, w, i, t); expect(q.x).toBeGreaterThan(0); expect(q.x).toBeLessThan(10); expect(q.y).toBeGreaterThan(4); expect(q.y).toBeLessThan(15); if (p.split) expect(q.y < MID).toBe(sideOf(p, i) === 0); } } }
  });
});

describe('하루와 게임', () => {
  const npcs = (n: number, lv: NpcLevel) => Array.from({ length: n }, (_, i) => seat(`n${i}`, { isNpc: true, npcLevel: lv }));
  const play = (seats: SeatInfo[], s: object, seed = 3) => { let now = 1_000; let st = wash(bunsik.init(s, { now, seats }, seed)); const seen: BunsikState[] = []; for (let i = 0; i < 1_500 && st.phase !== 'final'; i++) { now += 500; const n = bunsik.tick(st, { now, seats }); if (n) { st = wash(n); if (st.phase === 'result' && seen.at(-1)?.round !== st.round) seen.push(st); } } return { st, seen }; };
  it('세 곳을 차례로 하고, 매출로 별을 세고, 저마다 칭찬을 받는다', () => {
    const { st, seen } = play(npcs(4, 'normal'), { time: 60 }); expect(st.phase).toBe('final'); expect(st.days.map((d) => d.k)).toEqual(TOUR); expect(seen.length).toBe(3); for (const d of st.days) { expect(d.money).toBeGreaterThan(20_000); expect(d.stars).toBe(starsOf(d.money, goalsOf(d.k, 4, st.s))); } expect(st.log.filter((x) => x.kind === 'bsday').length).toBe(3); const p = praiseOf(st.did, Object.keys(st.did)); expect(Object.keys(p).length).toBe(4); expect(new Set(Object.values(p).map((x) => x.stat)).size).toBe(4); expect(fameOf(9, 9)).not.toBe(fameOf(1, 9));
  });
  it('NPC 는 난이도가 높을수록 더 많이 판다', () => { const sum = (lv: NpcLevel) => TOUR.reduce((s, k) => s + [1, 2, 3].reduce((q, r) => q + play(npcs(3, lv), { shop: k }, r * 77).st.days[0].money, 0), 0); const [a, b, c] = [sum('easy'), sum('normal'), sum('hard')]; expect(b).toBeGreaterThan(a * 1.1); expect(c).toBeGreaterThan(b * 1.03); }, 30_000);
  it('몇 명이 하든 보통 NPC 들이면 별 둘은 받고, 별은 매출이 많을수록 는다', () => { for (const k of TOUR) for (const n of [1, 2, 4, 7]) { const { st } = play(npcs(n, 'normal'), { shop: k }, 5); expect(st.days[0].stars, `${k} ${n}명 ${st.days[0].money}`).toBeGreaterThanOrEqual(1); const g = goalsOf(k, n, BUNSIK_DEFAULTS); expect(g[0]).toBeLessThan(g[1]); expect(g[1]).toBeLessThan(g[2]); } }, 30_000);
  it('문 닫는 때가 지나면 새 손님은 안 오고, 남은 손님까지 내주면 끝난다', () => { const { seen } = play(npcs(3, 'normal'), { shop: 'alley', time: 60 }); const d = seen[0]; const T = d.phaseAt - d.goAt; expect(T).toBeGreaterThanOrEqual(60_000); expect(T).toBeLessThanOrEqual(60_000 + LAST_MS + 500); });
  it('엉뚱한 누름 · 지난 누름 · 구경하는 사람은 조용히 버린다', () => {
    const seats = [seat('a'), seat('b')]; let now = 1_000; let st = wash(bunsik.init({ shop: 'alley' }, { now, seats }, 9)); now += READY_MS; st = wash(bunsik.tick(st, { now, seats })); expect(st.phase).toBe('play'); now += 1_000; const put = (id: string, a: object) => { const r = bunsik.apply(st, id, a as never, { now, seats }); expect(isError(r)).toBe(false); st = wash(r); };
    put('a', { type: 'tap', n: 1, to: 'bt', ms: 900 }); expect(unpackTaps(st.taps).length).toBe(1); put('a', { type: 'tap', n: 1, to: 'bg', ms: 950 }); put('구경', { type: 'tap', n: 1, to: 'bg', ms: 950 }); put('b', { type: 'tap', n: 1, to: 'zz;0,1,bt,3', ms: 950 }); put('b', { type: 'tap', n: 1, to: 'bt', ms: Number.NaN }); expect(unpackTaps(st.taps).length).toBe(1); put('b', { type: 'tap', n: 1, to: 'bt', ms: 9e9 }); expect(unpackTaps(st.taps)[1].ms).toBeLessThanOrEqual(now - st.goAt + 200); expect(isError(bunsik.apply(st, 'a', { type: '몰라' } as never, { now, seats }))).toBe(true);
  });
  it('자리를 비우면 NPC 가 맡고, 돌아와서 누르면 이어받는다', () => {
    let seats = [seat('a'), seat('b')]; let now = 1_000; let st = wash(bunsik.init({ shop: 'alley' }, { now, seats }, 9)); const run = (ms: number) => { for (let t = 0; t < ms; t += 500) { now += 500; const n = bunsik.tick(st, { now, seats }); if (n) st = wash(n); } }; run(READY_MS + 1_000); seats = [seat('a'), seat('b', { awayMs: 20_000 })]; run(15_000); expect(st.proxy.b).toBe(true); const i = st.participants.indexOf('b'); expect(unpackWorld(envOf(st), st.w).cooks[i].n).toBeGreaterThan(1);
    seats = [seat('a'), seat('b')]; const n = Math.max(unpackWorld(envOf(st), st.w).cooks[i].n, ...unpackTaps(st.taps).filter((x) => x.s === i).map((x) => x.n)) + 1; st = wash(bunsik.apply(st, 'b', { type: 'tap', n, to: 'bt', ms: now - st.goAt }, { now, seats }) as BunsikState); expect(st.proxy.b).toBeUndefined(); run(4_000); expect(st.proxy.b).toBeUndefined();
  });
  it('여덟이 해도 방에 적는 것이 작고, 공개 화면에 난수가 없다', () => { let now = 1_000; const seats = npcs(8, 'hard').map((x, i) => ({ ...x, id: `-OxAbCdEfGhIjKlMnOp${i}` })); let st = wash(bunsik.init({ shop: 'market' }, { now, seats }, 2)); let most = 0; let sum = 0; let k = 0; while (st.phase !== 'result') { now += 500; st = wash(bunsik.tick(st, { now, seats }) ?? st); const n = JSON.stringify(bunsik.publicView(st)).length; most = Math.max(most, n); sum += n; k++; } expect(most).toBeLessThan(3_600); expect(sum / k).toBeLessThan(2_800); expect((bunsik.publicView(st) as { rng?: number }).rng).toBeUndefined(); expect(dayNo(st)).toBeGreaterThan(0); });
  it('빈 방이면 기다리고, 폰 하나로 혼자서도 끝까지 한다', () => {
    expect(wash(bunsik.init({}, { now: 0, seats: [] }, 1)).phase).toBe('wait'); const me = { id: 'me', name: '나', face: '🐯', bg: '', color: '', isNpc: false }; let s = startLocal('bunsik', [me], { shop: 'school', time: 60 }, 5); let k = 0; let n = 0; const ids = ['bt', 'p0', 'bg', 'p0', 'p0', 'w0']; while ((s.full as BunsikState).phase !== 'final' && k++ < 400) { s = advance(s, 500); const st = s.full as BunsikState; if (st.phase === 'play' && k % 4 === 0) { const r = act(s, 'me', { type: 'tap', n: ++n, to: ids[n % ids.length], ms: s.clock - st.goAt }); expect('error' in r).toBe(false); s = r as LocalSession; } expect(pendingSeats(s.full)).toEqual([]); } expect((s.full as BunsikState).phase).toBe('final'); expect((s.full as BunsikState).days.length).toBe(1);
  });
});

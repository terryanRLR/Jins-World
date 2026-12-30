// 🌱 콩알총 대소동의 규칙: 들판 셈이 어디서나 같은가 · 적었다 읽어도 이어지나 · 무기 · 먹깨비 · 쓰러지고 일어나기 · 선물 · 카드 · 물결의 끝 · NPC 솜씨. 폰 여러 대는 kongNet.test.ts.
import { describe, expect, it } from 'vitest';
import { GAME_ABOUT } from '../../src/data/gameAbout';
import { KONG_DEFAULTS, PICK_EACH, PICK_MS, choose, fameOf, fledOf, kong, offerOf, picking, praiseOf, fieldOf, routeOf, sackAt, sacksOf, starsOf, type KongState } from '../../src/engine/kong';
import { ARMS, BAG, BOMBER, CARDS, DRAGON, FIELD, FIELDS, FLOORS, FOES, GRIND, GUARD, HELPS, INFO, KING, LAYER, LID, MOLE, SHIELD, THUNDER, TWISTS, MAX_ARMS, MAX_HELPS, MAX_LV, NEW_GEAR, ROUTES, SHOTS, SPAN, WAVES, cardText, dealNos, dealOf, floorsOf, isArm, isBoss, lvOf, modsOf, ownedOf, raise, rocksOf, waveOf, type Arm, type Card, type Gear } from '../../src/engine/kong/data';
import { batchAt, loggedKey, packBatch, packKeys, unpackBatch } from '../../src/engine/kong/sync';
import { HELP_T, SAFE, SELF_T, STATS, TEAM_T, beat, copyWorld, newWorld, packWorld, planOf, unpackWorld, type Env, type Event, type Plan, type World } from '../../src/engine/kong/world';
import { act, advance, pendingSeats, startLocal, type LocalSession } from '../../src/local/session';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const npcs = (n: number, l: NpcLevel): SeatInfo[] => Array.from({ length: n }, (_, i) => seat(`n${i}`, { isNpc: true, npcLevel: l }));
const wash = (s: unknown): KongState => kong.normalize(JSON.parse(JSON.stringify(s)));
const up = (l: [Card, number][], g: Gear = NEW_GEAR): Gear => { for (const [c, n] of l) for (let i = 0; i < n; i++) g = raise(g, c); return g; };
const env = (n: number, o: Partial<Env> = {}): Env => ({ seed: 11, stage: 1, wave: 0, field: 'bean', gear: Array(n).fill(NEW_GEAR), level: Array(n).fill('normal'), taste: 'normal', spare: 1, ...o });
const AUTO = '*'.charCodeAt(0); const STILL = '.'.charCodeAt(0);
const same = (a: World, b: World) => { expect(packWorld(a)).toBe(packWorld(b)); };
/** 먹깨비 하나를 세워 둔다 */
const put = (w: World, k: number, x: number, y: number, hp = 1_000): number => { const i = w.ne++; w.eid[i] = w.ids++; w.ek[i] = k; w.ex[i] = w.eox[i] = x; w.ey[i] = w.eoy[i] = y; w.eh[i] = hp; w.eg[i] = 0; w.es[i] = 0; w.ea[i] = 0; w.ed[i] = 0; w.ekx[i] = 0; w.eky[i] = 0; w.em[i] = 0; w.ez[i] = 0; return i; };
/** 새 먹깨비가 안 오는 빈 들판 */
const quiet = (n: number, o: Partial<Env> = {}, more: Partial<Plan> = {}) => { const p = { ...planOf(env(n, o)), cap: 0, rocks: [], end: 1e6, boss: -1, ...more }; const w = newWorld(p); w.mobs = 99; w.bag = 1; return { p, w }; };

describe('들판 셈', () => {
  it('같은 글자를 넣으면 똑같고, 적었다 읽어도 · 베껴도 똑같이 이어진다', () => {
    const strong = up([['pea', 4], ['fan', 5], ['bomb', 3], ['tofu', 5], ['oil', 3]]); const other = up([['whip', 5], ['boom', 5], ['zap', 5], ['stink', 5]]); const third = up([['puff', 5], ['mine', 5], ['dragon', 5], ['beam', 5]]);
    for (const [wave, seed] of [[2, 1], [2, 2], [3, 3], [4, 4], [5, 5], [5, 6], [6, 7], [7, 8], [7, 9], [7, 10]]) {
      const p = planOf(env(4, { wave, seed, field: FIELDS[seed % 6], stage: wave + 1, gear: [strong, other, third, NEW_GEAR], level: ['easy', 'normal', 'hard', 'normal'] })); const keys = [AUTO, AUTO, AUTO, 'c'.charCodeAt(0)]; const a = newWorld(p); let b = newWorld(p); let c = newWorld(p);
      while (!a.over && a.t < 640) { beat(p, a, keys); beat(p, b, keys); beat(p, c, keys); if (a.t % 10 === 0) { const raw = packWorld(b); b = unpackWorld(4, raw)!; expect(packWorld(b)).toBe(raw); } if (a.t % 70 === 0) c = copyWorld(c); if (a.t % 30 === 0) { same(a, b); same(a, c); } } expect(a.kills).toBeGreaterThan(60); same(a, b); same(a, c);
    }
  });
  it('망가진 글은 null, 자리는 늘 들판 안의 정수', () => {
    expect(unpackWorld(2, '')).toBeNull(); expect(unpackWorld(2, 'a|b')).toBeNull(); const p = planOf(env(2, { wave: 4 })); const w = newWorld(p); expect(unpackWorld(3, packWorld(w))).toBeNull();
    for (let i = 0; i < 800; i++) beat(p, w, [AUTO, 0 + 48]); for (let i = 0; i < w.ne; i++) { expect(Number.isInteger(w.ex[i]) && w.ex[i] >= 0 && w.ex[i] <= SPAN).toBe(true); expect(Number.isInteger(w.ey[i]) && w.ey[i] >= 0 && w.ey[i] <= SPAN).toBe(true); } expect(w.px[1]).toBeGreaterThan(SPAN - 1_500);
  });
  it('바위는 가운데를 비우고 서로 떨어져 있다', () => { for (let s = 1; s < 40; s++) { const l = rocksOf(s * 71, s % 8); expect(l.length).toBeGreaterThan(6); for (const o of l) { expect(Math.max(Math.abs(o.x - SPAN / 2), Math.abs(o.y - SPAN / 2))).toBeGreaterThanOrEqual(4_000); expect(o.x).toBeLessThan(FIELD * 1_000); } } });
  it('여덟이 마지막 물결을 해도 한 박자 셈이 가볍다', () => { const p = planOf(env(8, { wave: 7, gear: Array(8).fill(up([['pea', 2], ['bomb', 2], ['tofu', 2]])) })); const w = newWorld(p); let most = 0; const t0 = performance.now(); while (!w.over && w.t < 700) { beat(p, w, Array(8).fill(AUTO)); most = Math.max(most, w.ne); } const ms = (performance.now() - t0) / w.t; expect(most).toBeGreaterThan(250); expect(ms).toBeLessThan(4); console.log(`먹깨비 ${most}마리, 한 박자 ${ms.toFixed(2)}ms`); });
});

describe('무기', () => {
  it.each(ARMS.map((a) => [a]))('%s: 다섯 단계까지 점점 세진다', (a: Arm) => {
    // 둘레에 튼튼한 먹깨비를 세워 두고 같은 시간 동안 얼마나 아프게 하나
    const power = (lv: number) => { const g = '0'.repeat(CARDS.length); const { p, w } = quiet(1, { gear: [up([[a, lv]], g)] }); const c = SPAN / 2; for (let i = 0; i < 40; i++) put(w, 2, c + Math.round(Math.cos(i * 2.4) * (1_300 + i * 90)), c + Math.round(Math.sin(i * 2.4) * (1_300 + i * 90)), 40_000); let hp = 0; for (let t = 0; t < 360; t++) { w.safe[0] = w.t + 9; beat(p, w, [STILL]); } for (let i = 0; i < w.ne; i++) hp += 40_000 - w.eh[i]; return hp; };
    const l = [1, 2, 3, 4, 5].map(power); expect(l[0]).toBeGreaterThan(50); for (let i = 1; i < 5; i++) expect(l[i], `${a} ${i + 1}단계 ${l}`).toBeGreaterThan(l[i - 1] * 0.98); expect(l[4]).toBeGreaterThan(l[0] * 2.2);
  });
  it('도움 물건은 다 좋아지기만 한다', () => { for (const h of HELPS) { let was = modsOf(NEW_GEAR); for (let lv = 1; lv <= MAX_LV; lv++) { const m = modsOf(up([[h, lv]])); const v = (x: typeof m) => x.dmg + x.walk + x.area + x.hearts + x.reach - x.fast; expect(v(m)).toBeGreaterThan(v(was)); was = m; } } expect(modsOf(up([['oil', 5]])).fast).toBeCloseTo(0.56); });
  it('표에 빠진 글이 없다', () => { for (const c of CARDS) { expect(INFO[c].name && INFO[c].best && INFO[c].text).toBeTruthy(); expect(INFO[c].ups.length).toBe(4); for (let lv = 0; lv < MAX_LV; lv++) expect(cardText(c, lv).length).toBeGreaterThan(2); } expect(Object.keys(SHOTS).length).toBe(ARMS.length); expect(GAME_ABOUT.kong.play).toContain('저절로'); });
});

describe('먹깨비와 사람', () => {
  it('닿으면 하트가 줄고, 잠깐은 안 맞는다. 다 줄면 쓰러지고 혼자서도 언젠가 일어난다', () => {
    const { p, w } = quiet(2, { gear: ['0'.repeat(CARDS.length), '0'.repeat(CARDS.length)] }); w.px[1] = 3_000; w.py[1] = 3_000; const ev: Event[] = []; put(w, 2, w.px[0] + 300, w.py[0], 9_000); let t = 0; while (w.hp[0] === 5 && t++ < 40) beat(p, w, [STILL, STILL], (e) => ev.push(e)); expect(w.hp[0]).toBe(4); expect(ev.some((e) => e.k === 'ouch' && e.p === 0)).toBe(true); for (let i = 0; i < SAFE - 2; i++) beat(p, w, [STILL, STILL]); expect(w.hp[0]).toBe(4);
    while (!w.down[0] && t++ < 2_000) beat(p, w, [STILL, STILL], (e) => ev.push(e)); expect(w.down[0]).toBeGreaterThan(0); w.ne = 0; const [x] = [w.px[0]]; for (let i = 0; i < 30; i++) beat(p, w, ['0'.charCodeAt(0), STILL]); expect(w.px[0]).toBe(x); for (let i = 0; i < SELF_T; i++) beat(p, w, [STILL, STILL]); expect(w.down[0]).toBe(0); expect(w.hp[0]).toBe(2); expect(w.over).toBe(0);
  });
  it('식구가 옆에 서 있으면 일으킨다', () => { const { p, w } = quiet(2); w.hp[0] = 0; w.down[0] = 1; w.px[1] = w.px[0] + 900; w.py[1] = w.py[0]; for (let i = 0; i < HELP_T + 1; i++) beat(p, w, [STILL, STILL]); expect(w.down[0]).toBe(0); expect(w.hp[0]).toBe(3); expect(w.did[1 * STATS.length + STATS.indexOf('help')]).toBe(1); });
  it('다 쓰러지면 남은 만큼 다 같이 일어나고, 없으면 끝난다', () => { const { p, w } = quiet(2, { spare: 1 }); const fall = () => { for (let i = 0; i < 2; i++) { w.hp[i] = 0; w.down[i] = w.t || 1; } }; fall(); for (let i = 0; i < TEAM_T + 2; i++) beat(p, w, [STILL, STILL]); expect(w.spare).toBe(0); expect([...w.down]).toEqual([0, 0]); expect(w.over).toBe(0); fall(); for (let i = 0; i < TEAM_T + 2; i++) beat(p, w, [STILL, STILL]); expect(w.over).toBe(2); });
  it('소식이 안 오는 사람은 유령이라 안 맞지만 총은 쏜다', () => { const { p, w } = quiet(1); put(w, 0, w.px[0] + 350, w.py[0], 5_000); for (let i = 0; i < 80; i++) beat(p, w, ['-'.charCodeAt(0)]); expect(w.hp[0]).toBe(5); expect(w.eh[0]).toBeLessThan(5_000); });
  it('겹깨비는 터지면 셋이 나오고, 보따리깨비는 선물을 떨군다', () => { const { p, w } = quiet(1); put(w, LAYER, w.px[0] + 2_000, w.py[0], 1); for (let i = 0; i < 40 && w.kills < 1; i++) beat(p, w, [STILL]); expect(w.kills).toBe(1); expect([...w.ek.slice(0, w.ne)]).toEqual([1, 1, 1]); w.ne = 0; put(w, BAG, w.px[0] + 2_500, w.py[0], 1); w.ea[0] = 9_999; for (let i = 0; i < 40 && !w.ni; i++) beat(p, w, [STILL]); expect(w.ni).toBe(1); });
  it('선물 넷: 하트 · 뻥 · 자석 · 얼음', () => {
    const got = (k: number) => { const { p, w } = quiet(1); w.hp[0] = 2; w.ni = 1; w.ik[0] = k; w.ix[0] = w.px[0]; w.iy[0] = w.py[0]; w.it[0] = 999; w.nn = 1; w.nx[0] = 2_000; w.ny[0] = 2_000; w.nv[0] = 5; put(w, 0, w.px[0] + 5_000, w.py[0], 20); beat(p, w, [STILL]); return w; };
    expect(got(0).hp[0]).toBe(4); expect(got(1).ne).toBe(0); const m = got(2); expect(m.nn).toBe(0); expect(m.did[STATS.indexOf('bean')]).toBe(5); const i = got(3); const x = i.ex[0]; const q = quiet(1); for (let k = 0; k < 6; k++) beat(q.p, i, [STILL]); expect(Math.abs(i.ex[0] - x)).toBeLessThan(700); expect(i.freeze).toBeGreaterThan(50);
  });
  it('대장이 쓰러지면 물결이 끝나고, 안 쓰러져도 언젠가는 끝난다', () => { for (const wave of [2, 5, 7]) for (const seed of [1, 2, 3, 4]) { const p = planOf(env(1, { wave, stage: 3, seed })); expect(isBoss(p.boss)).toBe(true); const w = newWorld(p); let seen = 0; while (!w.over && w.t < 4_000) { w.safe[0] = w.t + 9; beat(p, w, [STILL]); if (w.t === 200) { expect([...w.ek.slice(0, w.ne)].some(isBoss)).toBe(true); seen = 1; } if (w.t === 400) for (let i = 0; i < w.ne; i++) if (isBoss(w.ek[i])) w.eh[i] = 1; } expect(seen).toBe(1); expect(w.over).toBe(1); } expect([LID, KING, GRIND, THUNDER, DRAGON].every(isBoss)).toBe(true); expect([SHIELD, BOMBER, MOLE, BAG].some(isBoss)).toBe(false); expect(FOES.length).toBe(16); });
});

describe('할 때마다 다른 싸움', () => {
  it('같은 씨앗이면 늘 같고, 씨앗이 다르면 대장 · 들판 · 먹깨비 · 무기 · 별난 일이 달라진다', () => {
    const l = Array.from({ length: 80 }, (_, i) => dealOf(i * 131 + 7)); expect(dealOf(138)).toEqual(l[1]); expect(new Set(l.map((d) => d.chiefs.join())).size).toBe(8); expect(new Set(l.flatMap((d) => d.fields)).size).toBe(6); expect(new Set(l.map((d) => d.odd.slice(0, 3).join())).size).toBeGreaterThan(30); expect(new Set(l.flatMap((d) => d.arms)).size).toBe(ARMS.length);
    for (const d of l) { expect(new Set(d.fields).size).toBe(3); expect(d.arms[0]).toBe('pea'); expect(new Set(d.arms).size).toBe(9); expect(new Set(d.twists).size).toBe(5); }
    for (let s = 1; s < 60; s++) WAVES.forEach((b, i) => { const w = waveOf(s, i); expect(w.secs).toBe(b.secs); expect(isBoss(w.boss)).toBe(b.boss >= 0); expect(w.mix.length).toBe(FOES.length); expect(w.mix.slice(LID, DRAGON + 1).every((v) => !v)).toBe(true); expect(w.mobs.length).toBe(b.mobs.length); for (const m of w.mobs) { expect(m.at).toBeGreaterThan(0.1); expect(m.at).toBeLessThan(0.9); } if (w.boss >= 0 || i === 0) expect(w.twist).toBe(''); else expect(TWISTS[w.twist as 'gold']).toBeTruthy(); expect(w.line.length).toBeGreaterThan(4); });
  });
  it('지난 게임의 들판과 대장은 쉬었다가 나오고, 고를 수 있는 무기만 새로 나온다', () => {
    const seats = [seat('a'), seat('b')]; const one = wash(kong.init({}, { now: 0, seats }, 3)); const two = wash(kong.init({}, { now: 0, seats, seen: kong.seen!(one) }, 4)); const both = dealNos(one.seed).filter((x) => dealNos(two.seed).includes(x)); expect(both.length).toBeLessThanOrEqual(2); expect(dealOf(two.seed).chiefs.filter((k) => dealOf(one.seed).chiefs.includes(k)).length).toBeLessThan(2);
    const open = dealOf(one.seed).arms; for (let r = 1; r < 40; r++) for (const c of offerOf({ ...one, round: r }, 'a', r % 3)) if (isArm(c)) expect(open).toContain(c); expect([1, 3, 5].map((round) => fieldOf({ ...one, round }))).toEqual(dealOf(one.seed).fields);
  });
  it('방패깨비는 한 번에 조금씩 덜 아프고, 폭탄깨비는 터지면서 옆 먹깨비를 날린다', () => { const g = up([['pea', 1]], '0'.repeat(CARDS.length)); const hit = (k: number) => { const { p, w } = quiet(1, { gear: [g] }); put(w, k, w.px[0] + 2_000, w.py[0], 5_000); for (let i = 0; i < 60; i++) { w.safe[0] = w.t + 9; beat(p, w, [STILL]); } return 5_000 - w.eh[0]; }; const a = hit(0); const b = hit(SHIELD); expect(a / b).toBeCloseTo(SHOTS.pea[0].dmg / (SHOTS.pea[0].dmg - GUARD), 0); const { p, w } = quiet(1, { gear: [g] }); const c = w.px[0] + 3_000; put(w, BOMBER, c, w.py[0], 1); for (let i = 0; i < 5; i++) put(w, 0, c + 900, w.py[0] - 800 + i * 400, 10); let n = 0; while (w.kills < 1 && n++ < 60) beat(p, w, [STILL]); expect(w.kills).toBeGreaterThan(3); });
  it('두더지깨비는 땅속에서는 안 맞고 안 물고, 코앞에서 나온 뒤에야 맞는다', () => { const { p, w } = quiet(1); put(w, MOLE, w.px[0] + 7_000, w.py[0], 60); let up0 = 0; for (let i = 0; i < 160 && w.ne; i++) { const es = w.es[0]; const hp = w.eh[0]; beat(p, w, [STILL]); if (w.ne && es === 0 && w.es[0] === 0) expect(w.eh[0]).toBe(hp); if (w.ne && w.es[0] === 2) up0 = 1; } expect(up0 || w.kills).toBeTruthy(); expect(w.kills).toBe(1); });
  it('바닥: 얼음판과 구름에서는 빨라지고, 얕은 물에서는 먹깨비가 더 느려진다', () => { for (const f of ['snow', 'beach', 'cloud'] as const) { for (let s = 1; s < 20; s++) { const l = floorsOf(s, 2, f); expect(l.length).toBeGreaterThan(5); expect(floorsOf(s, 2, f)).toEqual(l); } const walk = (on: boolean) => { const { p, w } = quiet(1, { field: f }); p.floors = on ? [{ x: w.px[0], y: w.py[0], r: 9_000 }] : []; const x = w.px[0]; for (let i = 0; i < 20; i++) beat(p, w, [48]); return w.px[0] - x; }; expect(walk(true) / walk(false)).toBeCloseTo(FLOORS[f]!.me, 1); } const run = (wet: boolean) => { const { p, w } = quiet(1, { field: 'beach', gear: ['0'.repeat(CARDS.length)] }); p.wet = wet ? new Uint8Array(FIELD * FIELD).fill(1) : new Uint8Array(FIELD * FIELD); put(w, 0, w.px[0] + 9_000, w.py[0], 99); const x = w.ex[0]; for (let i = 0; i < 40; i++) beat(p, w, [STILL]); return x - w.ex[0]; }; expect(run(true)).toBeLessThan(run(false) * 0.65); });
  it('콩 용은 스스로 먹깨비를 찾아다니고, 광선은 한 줄을 다 꿰뚫는다', () => { const only = (c: Card, lv: number) => up([[c, lv]], '0'.repeat(CARDS.length)); const a = quiet(1, { gear: [only('dragon', 1)] }); for (const [x, y] of [[4_000, 0], [4_000, 4_000], [0, 4_500]]) put(a.w, 2, a.w.px[0] + x, a.w.py[0] + y, 9_000); for (let i = 0; i < 70; i++) { a.w.safe[0] = a.w.t + 9; beat(a.p, a.w, [STILL]); } expect([0, 1, 2].filter((i) => a.w.eh[i] < 9_000).length).toBeGreaterThan(1); const b = quiet(1, { gear: [only('beam', 1)] }); for (let i = 0; i < 6; i++) put(b.w, 2, b.w.px[0] + 2_000 + i * 1_300, b.w.py[0], 9_000); let n = 0; const ev: Event[] = []; while (!ev.some((e) => e.k === 'beam') && n++ < 60) beat(b.p, b.w, [STILL], (e) => ev.push(e)); expect([0, 1, 2, 3, 4].every((i) => b.w.eh[i] < 9_000)).toBe(true); });
  it('별난 일: 황금 물결은 콩이 두 배, 보따리 잔치는 넷, 별똥별은 떨어진다', () => {
    const find = (t: string) => { let s = 1; while (waveOf(s, 3).twist !== t) s++; return s; }; const run = (t: string) => { const p = planOf(env(2, { seed: find(t), wave: 3, stage: 4, gear: Array(2).fill(up([['pea', 4], ['bomb', 4], ['salt', 3]])) })); const w = newWorld(p); const ev: Event[] = []; while (!w.over && w.t < 760) { w.safe.fill(w.t + 9); beat(p, w, [AUTO, AUTO], (e) => ev.push(e)); } return { w, ev, p }; };
    const g = run('gift'); expect(g.w.bag).toBe(4); expect(run('star').ev.filter((e) => e.k === 'star').length).toBeGreaterThan(8); const gold = run('gold'); const kills = gold.ev.filter((e) => e.k === 'kill' && e.f === 0).length; expect(kills).toBeGreaterThan(20); expect([...gold.w.nv.slice(0, gold.w.nn)].every((v) => v % 2 === 0 || v > 8)).toBe(true); expect(run('swarm').p.hp).toBeLessThan(run('beat').p.hp); expect(run('beat').p.walk[0]).toBeGreaterThan(run('gift').p.walk[0]);
  });
  it('새 대장 셋이 저마다 제 버릇을 부리고, 끝까지 정해진 만큼만 뱉는다', () => { for (const k of [GRIND, THUNDER, DRAGON]) { const { p, w } = quiet(3, {}, { boss: k, end: 1e6 }); const i = put(w, k, w.px[0] + 5_000, w.py[0], 1e6); w.bossId = w.eid[i]; const seen = new Set<number>(); let seeds = 0; let marks = 0; for (let t = 0; t < 700; t++) { w.safe.fill(w.t + 9); beat(p, w, [STILL, STILL, STILL]); seen.add(w.es[0]); seeds = Math.max(seeds, w.ns); marks = Math.max(marks, w.nz); } expect(seen.size, `${k}`).toBeGreaterThan(1); if (k !== THUNDER) expect(seeds).toBeGreaterThan(5); if (k !== GRIND) expect(marks).toBeGreaterThan(2); expect(seeds).toBeLessThan(140); } });
});

describe('글자 묶음', () => {
  it('적었다 읽어도 같고, 이상한 것은 버린다', () => { const b = { t: 1_234, x: 43_999, y: 12, d: '0av..5' }; expect(unpackBatch(packBatch(b))).toEqual(b); for (const x of ['', 'a_b', '1_2_3_zz', '1_2_3_0 0', '1_zzzzz_3_00', `1_2_3_${'0'.repeat(201)}`]) expect(unpackBatch(x), x).toBeNull(); expect(batchAt([b], 1_234)).toBeNull(); expect(batchAt([b], 1_235)).toEqual(b); expect(batchAt([b], 1_240)).toEqual(b); expect(batchAt([b], 1_241)).toBeNull(); });
  it('굳은 글자에서 그 박자의 것을 찾는다', () => { expect(packKeys('*****')).toBe('*'); expect(packKeys('*0*')).toBe('*0*'); expect(loggedKey('*', 60, 100, 77)).toBe(AUTO); expect(String.fromCharCode(loggedKey('abcd', 4, 100, 98))).toBe('b'); expect(String.fromCharCode(loggedKey('abcd', 4, 100, 100))).toBe('d'); });
});

describe('카드', () => {
  const st = (gear: Gear, round = 3): KongState => ({ ...wash(kong.init({}, { now: 0, seats: [seat('a')] }, 5)), round, gear: { a: gear }, deal: 2 });
  it('세 장이 서로 다르고, 다 키운 것 · 자리가 찬 것은 안 나온다', () => { for (let r = 2; r < 60; r++) { const l = offerOf(st(NEW_GEAR, r), 'a', r % 3); expect(new Set(l).size).toBe(3); } const full = up([['pea', 4], ['fan', 2], ['bomb', 1], ['zap', 1], ['salt', 5], ['oil', 1], ['shoe', 1]]); for (let r = 2; r < 60; r++) for (const c of offerOf(st(full, r), 'a', 0)) { expect(lvOf(full, c)).toBeGreaterThan(0); expect(lvOf(full, c)).toBeLessThan(MAX_LV); } expect(offerOf(st('5'.repeat(CARDS.length)), 'a', 0)).toEqual([]); });
  it('첫 카드는 새 무기 셋', () => { const s = wash(kong.init({}, { now: 0, seats: [seat('a'), seat('b')] }, 9)); for (const x of ['a', 'b']) { const l = picking(s, x); expect(l.length).toBe(3); expect(l.every((c) => isArm(c) && c !== 'pea')).toBe(true); } });
  it('고르면 자라고, 엉뚱한 카드와 두 번 고르기는 버린다. 다 고르면 준비로 넘어간다', () => {
    const seats = [seat('a'), seat('n', { isNpc: true, npcLevel: 'normal' })]; let now = 1_000; let s = wash(kong.init({}, { now, seats }, 9)); const [c] = picking(s, 'a'); const no = CARDS.find((x) => !picking(s, 'a').includes(x))!; const go = (a: object) => { const r = kong.apply(s, 'a', a as never, { now, seats }); expect(isError(r)).toBe(false); s = wash(r); }; go({ type: 'pick', n: 0, c: no }); expect(s.took.a).toBeUndefined(); go({ type: 'pick', n: 0, c }); expect(lvOf(s.gear.a, c)).toBe(1); go({ type: 'pick', n: 0, c }); go({ type: 'pick', n: 1, c }); expect(lvOf(s.gear.a, c)).toBe(1);
    for (let i = 0; i < 12 && s.phase === 'pick'; i++) { now += 500; s = wash(kong.tick(s, { now, seats }) ?? s); } expect(s.phase).toBe('ready'); expect(ownedOf(s.gear.n).length).toBe(2); expect(isError(kong.apply(s, 'a', { type: '몰라' } as never, { now, seats }))).toBe(true);
  });
  it('안 고르고 있으면 시간이 되어 대신 골라 준다', () => { const seats = [seat('a')]; let now = 0; let s = wash(kong.init({}, { now, seats }, 9)); while (s.phase === 'pick' && now < 60_000) { now += 500; s = wash(kong.tick(s, { now, seats }) ?? s); } expect(now).toBeLessThanOrEqual(PICK_MS + PICK_EACH + 1_000); expect(ownedOf(s.gear.a).length).toBe(2); });
  it('NPC 는 받은 카드에서 고른다', () => { const l: Card[] = ['heart', 'fan', 'pea']; for (const lv of ['easy', 'normal', 'hard'] as const) for (const k of [0.1, 0.5, 0.9]) expect(l).toContain(choose(NEW_GEAR, l, lv, k)); expect(choose(NEW_GEAR, l, 'hard', 0.9)).toBe('fan'); });
  it('콩주머니는 점점 커지고 사람 수만큼 커진다', () => { for (let k = 1; k < 20; k++) { expect(sackAt(k + 1, 3) - sackAt(k, 3)).toBeGreaterThan(sackAt(k, 3) - sackAt(k - 1, 3)); expect(sackAt(k, 8)).toBeGreaterThan(sackAt(k, 1)); expect(sacksOf(sackAt(k, 4), 4)).toBe(k); expect(sacksOf(sackAt(k, 4) - 1, 4)).toBe(k - 1); } });
});

describe('한 게임', () => {
  const play = (seats: SeatInfo[], s: object, seed = 3) => { let now = 1_000; let st = wash(kong.init(s, { now, seats }, seed)); let pub = 0; let k = 0; let most = 0; for (let i = 0; i < 3_000 && st.phase !== 'final'; i++) { now += 500; const n = kong.tick(st, { now, seats }); if (n) { st = wash(n); const b = JSON.stringify(kong.publicView(st)).length; pub += b; k++; most = Math.max(most, b); } } return { st, avg: pub / k, most }; };
  it('NPC 넷이 순한맛을 끝까지: 끝까지 막고, 저마다 칭찬 하나', () => {
    const { st } = play(npcs(4, 'normal'), { taste: 'mild', len: 'short' }); expect(st.phase).toBe('final'); expect(st.past.length).toBe(ROUTES.short.length); const fled = fledOf(st); expect(starsOf(st)).toBe(fled ? 2 : 3); expect(st.log.filter((x) => x.kind === (fled ? 'kghold' : 'kgend') && x.n === starsOf(st)).length).toBe(1); expect(st.past.reduce((a, x) => a + x.kills, 0)).toBeGreaterThan(1_500);
    const pr = praiseOf(st.did, st.participants); expect(new Set(Object.values(pr).map((x) => x.stat)).size).toBe(4); for (const x of st.participants) { const own = ownedOf(st.gear[x]); expect(own.filter((o) => isArm(o.c)).length).toBeLessThanOrEqual(MAX_ARMS); expect(own.filter((o) => !isArm(o.c)).length).toBeLessThanOrEqual(MAX_HELPS); } expect(fameOf(3)).not.toBe(fameOf(0));
  }, 30_000);
  it('마지막 대왕을 놓치면 별 둘, 앞의 대장은 놓쳐도 별 셋. 칭호는 둘 다 센다', () => {
    const all = ROUTES.normal; const past = (fled: number[], lose = false) => all.map((wave, i) => ({ wave, win: !(lose && i === all.length - 1), kills: 1, beans: 1, secs: 1, ...(fled.includes(i) ? { fled: true } : {}) })); const s = KONG_DEFAULTS;
    expect(starsOf({ s, past: past([]) })).toBe(3); expect(starsOf({ s, past: past([2, 4]) })).toBe(3); expect(starsOf({ s, past: past([5]) })).toBe(2); expect(starsOf({ s, past: past([], true) })).toBe(2); expect(fledOf({ s, past: past([2]).slice(0, 3) })).toBe(false);
    for (const n of Object.values(ROUTES)) expect(WAVES[n[n.length - 1]].boss).toBe(KING);
    // 마지막 물결을 끝내 본다: 대왕이 살아 있을 때와 쓰러졌을 때
    for (const dead of [false, true]) {
      const seats = npcs(2, 'normal'); let now = 1_000; let st = wash(kong.init({ taste: 'mild' }, { now, seats }, 5)); for (let i = 0; i < 100 && st.phase !== 'play'; i++) { now += 500; const n = kong.tick(st, { now, seats }); if (n) st = wash(n); }
      const p = planOf({ seed: st.seed, stage: 6, wave: 7, field: 'bean', gear: st.participants.map((x) => st.gear[x]), level: ['normal', 'normal'], taste: 'mild', spare: 2 }); const w = newWorld(p); w.t = p.end + 40 * 20 - 10; w.mobs = 99; w.bossId = 9_999; w.bossAt = dead ? w.t - 65 : 0;
      st = wash({ ...st, round: 6, past: past([2]).slice(0, 5), w: packWorld(w), t: w.t, snap: w.t, goAt: now - w.t * 50 }); for (let i = 0; i < 40 && st.phase === 'play'; i++) { now += 500; const n = kong.tick(st, { now, seats }); if (n) st = wash(n); }
      expect(st.phase).toBe('result'); expect(st.past[5].win).toBe(true); expect(fledOf(st)).toBe(!dead); expect(starsOf(st)).toBe(dead ? 3 : 2); const e = st.log[st.log.length - 1]; expect([e.kind, e.n]).toEqual(dead ? ['kgend', 3] : ['kghold', 2]);
    }
  });
  it('매운맛이 더 어렵고, 잘하는 NPC 가 더 버틴다', () => { const score = (l: NpcLevel, taste: string) => [1, 2, 3, 4].reduce((a, s) => a + play(npcs(3, l), { taste, len: 'short' }, s * 77).st.past.filter((x) => x.win).length, 0); const a = score('normal', 'mild'); const b = score('normal', 'hot'); expect(a).toBeGreaterThan(b); expect(score('hard', 'hot')).toBeGreaterThan(score('easy', 'hot')); }, 60_000);
  it('여덟이 해도 방에 적는 것이 작고, 공개 화면에 난수가 없다', () => { const { st, avg, most } = play(npcs(8, 'hard').map((x, i) => ({ ...x, id: `-OxAbCdEfGhIjKlMnOp${i}` })), {}, 2); console.log('여덟', avg.toFixed(0), most); expect(avg).toBeLessThan(2_600); expect(most).toBeLessThan(14_000); expect((kong.publicView(st) as { rng?: number }).rng).toBeUndefined(); }, 60_000);
  it('자리를 비우면 NPC 가 맡고, 물결 사이에 들어온 사람은 식구들만큼 키워 받는다', () => {
    let seats = [seat('a'), seat('b')]; let now = 1_000; let st = wash(kong.init({ taste: 'mild' }, { now, seats }, 9)); const run = (f: () => boolean) => { for (let i = 0; i < 900 && !f(); i++) { now += 500; const n = kong.tick(st, { now, seats }); if (n) st = wash(n); } }; run(() => st.phase === 'play'); seats = [seat('a', { awayMs: 20_000 }), seat('b', { awayMs: 20_000 })]; run(() => st.t > 100); expect(st.proxy).toEqual({ a: true, b: true }); expect(st.keys.a.endsWith('*')).toBe(true); seats = [...seats, seat('c')]; run(() => st.round === 2 || st.phase === 'result'); expect(st.participants).toEqual(expect.arrayContaining(['a', 'b', 'c'])); const sum = (g: string) => [...g].reduce((a, v) => a + Number(v), 0); expect(sum(st.gear.c)).toBe(Math.min(sum(st.gear.a), sum(st.gear.b)));
  });
  it('폰 하나로 혼자서도 되고, 빈 방에서는 기다린다', () => {
    expect(wash(kong.init({}, { now: 0, seats: [] }, 1)).phase).toBe('wait'); const me = { id: 'me', name: '나', face: '🐯', bg: '', color: '', isNpc: false }; let s = startLocal('kong', [me], { len: 'short' }, 5); const at = () => s.full as KongState; expect(at().spare).toBe(2); let t = 0; for (let i = 0; i < 900 && at().phase !== 'final'; i++) { s = advance(s, 500); expect(pendingSeats(s.full)).toEqual([]); if (at().phase === 'play') { if (at().t === 0) t = 0; const r = act(s, 'me', { type: 'k', b: packBatch({ t, x: 22_000, y: 22_000, d: '.'.repeat(10) }) }); expect('error' in r).toBe(false); s = r as LocalSession; t += 10; } } expect(at().phase).toBe('final'); expect(at().past.length).toBeGreaterThan(0);
  }, 30_000);
  it('설정이 이상하면 기본값으로', () => { const s = wash(kong.init({ taste: '짠맛', len: 3 } as never, { now: 0, seats: [seat('a')] }, 1)); expect(s.s).toEqual(KONG_DEFAULTS); expect(routeOf(s.s)).toEqual(ROUTES.normal); });
});

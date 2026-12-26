// 🏺 김장독을 지켜라의 규칙: 길과 자리 · 세우기 · 키우기 · 되팔기 · 쏘기 · 버무리기 · 꿀밤 · 솜씨 · 독 들고 달아나기 · 두목 · 별과 칭찬 · NPC 솜씨. 폰 여러 대는 kimjangNet.test.ts.
import { describe, expect, it } from 'vitest';
import { GOALS, READY_MS, envOf, fameOf, kimjang, praiseOf, starsOf, type KimjangState } from '../../src/engine/kimjang';
import { cover, nextUp } from '../../src/engine/kimjang/bot';
import { ARM, ARMS, H, HOME, LENS, THIEF, TOUR, U, W, YARDS, comers, hidden, roadsOf, sellOf, spotOn, wavesOf, type Kind, type Len, type Yard } from '../../src/engine/kimjang/yard';
import { JARS, POKE_GAP, PURSE, SKILLS, SKILL_GAP, STEP, TAP, copyWorld, flow, hpOf, newWorld, packTaps, packWorld, paceOf, pokeOf, runTaps, skillOf, tap, unpackTaps, unpackWorld, type Env, type Event, type Foe, type Skill, type Tap, type World } from '../../src/engine/kimjang/world';
import { startLocal, advance, act, pendingSeats, type LocalSession } from '../../src/local/session';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const wash = (s: unknown): KimjangState => kimjang.normalize(JSON.parse(JSON.stringify(s)));
const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const env = (k: Yard, n: number, o: Partial<Env> = {}): Env => ({ k, seats: Array.from({ length: n }, (_, i) => `p${i}`), turn: 0, mob: 'normal', len: 'normal', ...o });
/** 떼가 안 오는 조용한 마당에서 시키는 대로 해 보기 */
class Yardy {
  w: World; log: Event[] = []; n = 0; constructor(public e: Env, money = 5_000) { this.w = newWorld(e); this.w.nextAt = 1e9; this.w.money = money; }
  tap(s: number, k: number, a: number, b = 0) { tap(this.e, this.w, { s, n: ++this.n, k, a, b, ms: this.w.t * STEP }, (v) => this.log.push(v)); return this; }
  wait(ms: number) { flow(this.e, this.w, this.w.t * STEP + ms, (v) => this.log.push(v)); return this; }
  foe(k: Kind, d: number, o: Partial<Foe> = {}) { const f: Foe = { id: this.w.id++, k, r: k === 'k' ? YARDS[this.e.k].roads.length : 0, d, hp: hpOf(this.e, k, 0), v: 0, hot: 0, cold: 0, ice: 0, deep: false, jar: 0, back: false, ...o }; this.w.foes.push(f); return f; }
  has(k: string) { return this.log.filter((x) => x.k === k); }
  /** 이 솜씨를 가진 사람 */
  who(s: Skill) { return this.e.seats.findIndex((_, i) => skillOf(this.e, i) === s); }
  at(f: Foe): [number, number] { const [x, y] = spotOn(roadsOf(this.e.k)[f.r], f.d); return [Math.round(x * 10), Math.round(y * 10)]; }
}

describe('마당', () => {
  it('길은 모두 장독대에서 끝나고, 무기 자리는 길을 안 막고 서로 안 겹친다', () => {
    for (const k of TOUR) {
      const roads = roadsOf(k); for (const r of roads) { const [x, y] = spotOn(r, r.len); expect([x, y]).toEqual(HOME); expect(r.len).toBeGreaterThan(8 * U); }
      YARDS[k].spots.forEach(([x, y], i) => {
        expect(x, `${k}${i}`).toBeGreaterThan(0.6); expect(x).toBeLessThan(W - 0.6); expect(y).toBeGreaterThan(0.6); expect(y).toBeLessThan(H - 0.6);
        for (const r of roads) if (!r.air) for (let d = 0; d <= r.len; d += 100) { const [a, b] = spotOn(r, d); expect(Math.max(Math.abs(a - x), Math.abs(b - y)), `${k}${i}`).toBeGreaterThan(1.1); }
        YARDS[k].spots.forEach(([a, b], j) => { if (j !== i) expect(Math.max(Math.abs(a - x), Math.abs(b - y)), `${k} ${i}/${j}`).toBeGreaterThan(1.45); });
        // 쓸모없는 자리가 없다: 가장 짧은 무기로도 길이 조금은 닿는다
        expect(cover(k, i, ARM.g.range[0]).walk, `${k}${i}`).toBeGreaterThan(0.8);
      });
    }
  });
  it('떼마다 누군가 오고, 맨 끝 떼에는 두목이 있고, 한 떼가 다 나온 다음에 다음 떼가 온다', () => {
    for (const k of TOUR) for (const len of Object.keys(LENS) as Len[]) { const n = wavesOf(k, len).length; for (let i = 0; i < n; i++) { const l = comers(k, len, i); expect(l.length).toBeGreaterThan(3); expect(l.some((x) => THIEF[x[1]].boss)).toBe(i === n - 1); expect(l[l.length - 1][0]).toBeLessThan(180); for (const [, kind, r] of l) { expect(roadsOf(k)[r]).toBeTruthy(); expect(roadsOf(k)[r].air).toBe(kind === 'k'); } expect(nextUp(env(k, 2, { len }), i).reduce((s, x) => s + x.n, 0)).toBe(l.length); } }
  });
  it('고갯마루에는 땅굴이 있고, 그 안에서는 안 보인다', () => { for (const r of roadsOf('hill').filter((x) => !x.air)) { expect(r.dig.length).toBe(1); const [a, b] = r.dig[0]; expect(b - a).toBe(2_800); expect(hidden(r, (a + b) / 2)).toBe(true); expect(hidden(r, a - 100)).toBe(false); } });
});

describe('무기', () => {
  it('세우고 키우고 되판다. 배춧잎은 한 주머니에서 나간다', () => {
    const b = new Yardy(env('yard', 2), 400); b.tap(0, TAP.build, 4, 0); expect(b.w.money).toBe(350); expect(b.w.towers[4]).toMatchObject({ k: 'g', lv: 1, by: 0 }); b.tap(1, TAP.up, 4, 2); expect(b.w.towers[4]!.lv).toBe(2); expect(b.w.money).toBe(400 - ARM.g.cost[0] - ARM.g.cost[1]); b.tap(0, TAP.sell, 4, 2); expect(b.w.towers[4]).toBeNull(); expect(b.w.money).toBe(300 + sellOf('g', 2)); expect(sellOf('g', 2)).toBeLessThan(100);
  });
  it('모자라면 못 세우고, 배춧잎은 절대 모자란 수가 안 된다', () => { const b = new Yardy(env('yard', 1), 60); b.tap(0, TAP.build, 0, 1); expect(b.w.towers[0]).toBeNull(); expect(b.has('no').map((x) => (x as { why: string }).why)).toEqual(['poor']); b.tap(0, TAP.build, 0, 0).tap(0, TAP.up, 0, 2); expect(b.w.money).toBe(10); expect(b.w.towers[0]!.lv).toBe(1); });
  it('둘이 같은 자리에 세우면 먼저 누른 사람 것이고, 배춧잎은 한 번만 나간다', () => { const e = env('yard', 2); const w = newWorld(e); const l: Tap[] = [{ s: 1, n: 1, k: TAP.build, a: 3, b: 1, ms: 520 }, { s: 0, n: 1, k: TAP.build, a: 3, b: 0, ms: 540 }]; runTaps(e, w, [...l].reverse(), 1_000); expect(w.towers[3]).toMatchObject({ k: 'c', by: 1 }); expect(w.money).toBe(PURSE - ARM.c.cost[0]); const z = newWorld(e); runTaps(e, z, l.map((x) => ({ ...x, ms: 520 })), 1_000); expect(z.towers[3]).toMatchObject({ k: 'g', by: 0 }); });
  it('둘이 같이 키우기를 눌러도 한 단계만 오르고 한 번만 낸다. 되팔기도 한 번만 받는다', () => { const b = new Yardy(env('yard', 2), 1_000); b.tap(0, TAP.build, 4, 2).tap(0, TAP.up, 4, 2).tap(1, TAP.up, 4, 2); expect(b.w.towers[4]!.lv).toBe(2); expect(b.w.money).toBe(1_000 - ARM.w.cost[0] - ARM.w.cost[1]); const m = b.w.money; b.tap(0, TAP.sell, 4, 2).tap(1, TAP.sell, 4, 2); expect(b.w.money).toBe(m + sellOf('w', 2)); });
  it('둘이 마지막 배춧잎을 같이 쓰면 먼저 누른 것만 된다', () => { const e = env('yard', 2); const w = newWorld(e); w.money = 90; runTaps(e, w, [{ s: 0, n: 1, k: TAP.build, a: 1, b: 1, ms: 300 }, { s: 1, n: 1, k: TAP.build, a: 2, b: 0, ms: 250 }], 500); expect(w.towers[2]).toBeTruthy(); expect(w.towers[1]).toBeNull(); expect(w.money).toBe(40); });
  it('고추총은 까치를 맞히고 배추 대포는 못 맞힌다. 배추는 여럿을 한 번에 맞힌다', () => {
    const hit = (arm: number, kind: Kind) => { const b = new Yardy(env('yard', 1)); b.tap(0, TAP.build, 4, arm); const road = roadsOf('yard')[kind === 'k' ? 1 : 0]; let d = 0; while (d < road.len) { const [x, y] = spotOn(road, d); const [a, c] = YARDS.yard.spots[4]; if ((x - a) ** 2 + (y - c) ** 2 < 4) break; d += 100; } const l = [0, 150, 300].map((q) => b.foe(kind, d + q, { hp: 900 })); b.wait(3_500); return l.filter((f) => f.hp < 900).length; };
    expect(hit(0, 'k')).toBeGreaterThan(0); expect(hit(1, 'k')).toBe(0); expect(hit(1, 'r')).toBe(3); expect(hit(3, 'k')).toBeGreaterThan(0);
  });
  it('동치미를 맞으면 느려지고, 3단계면 더 느려진다', () => { const e = env('yard', 1); const b = new Yardy(e); const f = b.foe('r', 3_000); const a = paceOf(e, f, 5); f.cold = 99; const c = paceOf(e, f, 5); f.deep = true; const d = paceOf(e, f, 5); expect(c).toBeLessThan(a * 0.65); expect(d).toBeLessThan(c * 0.8); f.ice = 99; expect(paceOf(e, f, 5)).toBe(0); });
  it('매운 도둑은 배추에, 차가운 도둑은 무에 반 배 더 아프다', () => {
    const hurt = (arm: number, o: Partial<Foe>) => { const b = new Yardy(env('yard', 1)); b.tap(0, TAP.build, 4, arm); const f = b.foe('r', 4_000, { hp: 9_000, ...o }); b.wait(2_600); const n = b.has('hit').length; expect(n).toBeGreaterThan(0); return (9_000 - f.hp) / n; };
    expect(hurt(1, { hot: 1e6 })).toBe(Math.floor(ARM.c.dmg[0] * 1.5)); expect(hurt(1, {})).toBe(ARM.c.dmg[0]); expect(hurt(3, { cold: 1e6 })).toBe(Math.floor(ARM.m.dmg[0] * 1.5)); expect(hurt(3, {})).toBe(ARM.m.dmg[0]);
  });
  it('냄비 두더지에게는 고추총이 잘 안 통한다', () => { const b = new Yardy(env('yard', 1)); b.tap(0, TAP.build, 4, 0); const f = b.foe('t', 4_000, { hp: 9_000 }); b.wait(2_000); const n = b.has('hit').length; expect((9_000 - f.hp) / n).toBe(ARM.g.dmg[0] - THIEF.t.hard); });
  it('비싼 단계일수록 세지고, 모든 표가 채워져 있다', () => { for (const k of ARMS) { const d = ARM[k]; for (let i = 1; i < 3; i++) { expect(d.dmg[i]).toBeGreaterThan(d.dmg[i - 1]); expect(d.range[i]).toBeGreaterThan(d.range[i - 1]); expect(d.gap[i]).toBeLessThanOrEqual(d.gap[i - 1]); } } });
});

describe('도둑', () => {
  it('장독대에 닿으면 독을 들고 온 길로 돌아가고, 나가면 잃는다', () => { const b = new Yardy(env('yard', 1)); const f = b.foe('r', roadsOf('yard')[0].len - 300); b.wait(500); expect(f.back).toBe(true); expect(f.jar).toBe(1); expect(b.w.jars).toBe(JARS - 1); expect(b.has('grab').length).toBe(1); b.wait(60_000); expect(b.w.foes.length).toBe(0); expect(b.w.lost).toBe(1); expect(b.w.jars).toBe(JARS - 1); });
  it('들고 가는 도둑을 잡으면 독이 돌아온다', () => { const b = new Yardy(env('yard', 1)); const f = b.foe('b', 9_000, { back: true, jar: 2, hp: 5 }); b.w.jars = 8; b.tap(0, TAP.poke, f.id); expect(b.w.jars).toBe(10); expect(b.w.hands[0].did.slice(0, 2)).toEqual([1, 2]); });
  it('꿀밤은 갑옷과 상관없이 아프고, 너무 빨리는 못 준다. 땅굴 속은 못 때린다', () => {
    const b = new Yardy(env('hill', 1)); const f = b.foe('t', 1_000, { hp: 900 }); b.tap(0, TAP.poke, f.id).tap(0, TAP.poke, f.id); expect(900 - f.hp).toBe(pokeOf(-1)); b.wait(POKE_GAP * STEP); b.tap(0, TAP.poke, f.id); expect(900 - f.hp).toBe(2 * pokeOf(-1)); const r = roadsOf('hill')[0]; const g = b.foe('r', (r.dig[0][0] + r.dig[0][1]) / 2); const hp = g.hp; b.wait(1_000); b.tap(0, TAP.poke, g.id); expect(g.hp).toBe(hp);
  });
  it('두목: 너구리는 생쥐를 부르고, 멧돼지는 달리고, 도깨비는 무기를 재운다. 재운 무기는 눌러서 깨운다', () => {
    const a = new Yardy(env('yard', 1)); a.foe('R', 5_000); a.wait(7_000); expect(a.w.foes.filter((f) => f.k === 'm').length).toBeGreaterThanOrEqual(2); const e = env('garden', 1); const c = new Yardy(e); const f = c.foe('B', 100); const l = Array.from({ length: 80 }, (_, t) => paceOf(e, f, t)); expect(Math.max(...l)).toBeGreaterThan(Math.min(...l) * 2);
    const d = new Yardy(env('hill', 1)); for (let i = 3; i < 7; i++) d.tap(0, TAP.build, i, 3); d.foe('D', 5_000, { hp: 1e6 }); d.wait(6_500); const at = d.w.towers.findIndex((x) => x && x.stun > d.w.t); expect(at).toBeGreaterThanOrEqual(0); d.tap(0, TAP.fix, at); expect(d.w.towers[at]!.stun).toBe(0); expect(d.w.hands[0].did[6]).toBe(1);
  });
  it('까치는 길을 안 따라오고 곧장 온다', () => { for (const k of TOUR) { const [walk, air] = [roadsOf(k)[0], roadsOf(k)[YARDS[k].roads.length]]; expect(air.air).toBe(true); expect(air.len).toBeLessThan(walk.len * 0.75); } });
});

describe('솜씨', () => {
  it('넷이면 저마다 다르고, 마당이 바뀌면 바뀐다', () => { const e = env('yard', 4); expect(new Set(e.seats.map((_, i) => skillOf(e, i))).size).toBe(4); expect(skillOf({ ...e, turn: 1 }, 0)).not.toBe(skillOf(e, 0)); });
  const go = (s: Skill, f0: (b: Yardy) => Foe) => { const b = new Yardy(env('yard', 4)); b.w.t = 200; const f = f0(b); const i = b.who(s); b.tap(i, TAP.skill, ...b.at(f)); return { b, f, i }; };
  it('고춧가루는 때리고, 얼음은 얼리고, 바둑이는 뒤로 쫓는다', () => { const p = go('pepper', (b) => b.foe('b', 5_000)); expect(p.f.hp).toBeLessThan(hpOf(p.b.e, 'b', 0)); const c = go('ice', (b) => b.foe('b', 5_000)); c.b.wait(1_000); expect(c.f.d).toBe(5_000); const d = go('dog', (b) => b.foe('b', 5_000)); expect(d.f.d).toBeLessThan(2_500); });
  it('바둑이가 쫓으면 들고 가던 독을 놓는다', () => { const { b, f, i } = go('dog', (x) => { x.w.jars = 8; return x.foe('b', 9_000, { back: true, jar: 2 }); }); expect(f.jar).toBe(0); expect(b.w.jars).toBe(10); expect(b.w.hands[i].did[1]).toBe(2); });
  it('꽹과리를 치면 둘레 무기가 두 배로 빨라진다', () => { const shots = (drum: boolean) => { const b = new Yardy(env('yard', 4)); b.w.t = 200; b.tap(0, TAP.build, 4, 0); b.foe('r', 4_000, { hp: 1e6, ice: 1e6 }); if (drum) b.tap(b.who('drum'), TAP.skill, 34, 39); b.wait(3_000); return b.has('fire').length; }; expect(shots(true)).toBeGreaterThan(shots(false) * 1.5); });
  it('다시 쓰려면 기다려야 한다', () => { const { b, i, f } = go('pepper', (x) => x.foe('b', 5_000, { hp: 1e6 })); const hp = f.hp; b.wait(1_000).tap(i, TAP.skill, ...b.at(f)); expect(f.hp).toBe(hp); expect(b.has('no').length).toBe(1); b.wait(SKILL_GAP * STEP); f.back = false; b.foe('r', 5_000); b.tap(i, TAP.skill, ...b.at(b.w.foes.at(-1)!)); expect(b.has('skill').length).toBe(2); });
});

describe('어느 폰에서나 같은 마당', () => {
  /** 아무 데나 마구 누른다 */
  const chaos = (e: Env, seed: number): Tap[] => { let q = seed * 7919 + 3; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; const n = e.seats.map(() => 0); const R = (m: number) => Math.floor(r() * m); return Array.from({ length: 420 }, (_, i) => { const s = R(e.seats.length); const k = R(6); const ms = Math.round(i * 330 + r() * 300); const [a, b] = k === 3 ? [1 + R(90), 0] : k === 4 ? [R(100), R(130)] : [R(YARDS[e.k].spots.length), k === 0 ? R(4) : 1 + R(3)]; return { s, n: ++n[s], k, a, b, ms }; }); };
  it('한 번에 굴리나, 잘게 나눠 굴리나, 글로 적었다가 이어 굴리나 답이 같다', () => {
    for (const k of TOUR) for (const n of [1, 3, 8]) {
      const e = env(k, n, { turn: n }); const taps = chaos(e, n); const a = newWorld(e); runTaps(e, a, taps, 140_000); expect(a.caught, `${k}${n}`).toBeGreaterThan(0); const b = newWorld(e); let left = taps; for (let t = 0; t < 140_000; t += 16.7) left = runTaps(e, b, left, t); runTaps(e, b, left, 140_000); expect(packWorld(b), `${k}${n}`).toBe(packWorld(a));
      let c = newWorld(e); let rest = taps; for (let t = 500; t <= 140_000; t += 500) { rest = unpackTaps(packTaps(runTaps(e, c, rest, t))); c = unpackWorld(e, packWorld(c)); } expect(packWorld(c), `${k}${n} 이어서`).toBe(packWorld(a)); expect(packWorld(copyWorld(a))).toBe(packWorld(a));
    }
  });
  it('무엇을 눌러도 독은 늘 열 개고, 배춧잎은 모자란 수가 안 되고, 모두 정수다', () => { for (const k of TOUR) for (let r = 0; r < 4; r++) { const e = env(k, 4, { turn: r }); let left = chaos(e, r + 50); const w = newWorld(e); for (let t = 0; t < 150_000; t += 300) { left = runTaps(e, w, left, t); expect(w.jars + w.lost + w.foes.reduce((s, f) => s + f.jar, 0)).toBe(JARS); expect(w.money).toBeGreaterThanOrEqual(0); expect(Number.isInteger(w.money)).toBe(true); for (const f of w.foes) { expect(Number.isInteger(f.d) && Number.isInteger(f.hp)).toBe(true); expect(f.hp).toBeGreaterThan(0); } expect(new Set(w.foes.map((f) => f.id)).size).toBe(w.foes.length); } } });
  it('방에 적은 글이 깨져 있어도 안 터진다', () => { const e = env('yard', 2); for (const x of ['', '[]', '{', '[1,2,3,4,5]', 'null']) expect(unpackWorld(e, x).jars).toBe(JARS); });
});

describe('마당과 게임', () => {
  const npcs = (n: number, lv: NpcLevel) => Array.from({ length: n }, (_, i) => seat(`n${i}`, { isNpc: true, npcLevel: lv }));
  const play = (seats: SeatInfo[], s: object, seed = 3) => { let now = 1_000; let st = wash(kimjang.init(s, { now, seats }, seed)); let most = 0; for (let i = 0; i < 2_600 && st.phase !== 'final'; i++) { now += 500; const n = kimjang.tick(st, { now, seats }); if (n) { st = wash(n); most = Math.max(most, JSON.stringify(kimjang.publicView(st)).length); } } return { st, most, now }; };
  it('세 곳을 차례로 하고, 남은 독으로 별을 세고, 저마다 칭찬을 받는다', () => { const { st } = play(npcs(4, 'normal'), { len: 'short' }); expect(st.phase).toBe('final'); expect(st.bouts.map((d) => d.k)).toEqual(TOUR); for (const d of st.bouts) { expect(d.jars + d.lost).toBe(JARS); expect(d.stars).toBe(starsOf(d.jars)); } expect(st.log.filter((x) => x.kind === 'kjday').length).toBe(3); const p = praiseOf(st.did, Object.keys(st.did)); expect(Object.keys(p).length).toBe(4); expect(new Set(Object.values(p).map((x) => x.stat)).size).toBe(4); expect(fameOf(9, 9)).not.toBe(fameOf(1, 9)); }, 30_000);
  it('여덟이 해도 칭찬이 하나씩 있다', () => { const did = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`a${i}`, SKILLS.map(() => i).concat([1, 0, 0])])); const p = praiseOf(did, Object.keys(did)); expect(Object.keys(p).length).toBe(8); });
  it('NPC 는 난이도가 높을수록 더 잘 지킨다', () => { const sum = (lv: NpcLevel) => [1, 2, 3].reduce((q, r) => q + play(npcs(3, lv), {}, r * 77).st.bouts.reduce((s, d) => s + d.jars, 0), 0); const [a, b, c] = [sum('easy'), sum('normal'), sum('hard')]; expect(b).toBeGreaterThan(a * 1.1); expect(c).toBeGreaterThan(b); }, 60_000);
  it('몇 명이 하든 보통 NPC 들이면 뒷마당은 별 셋, 도둑이 우르르 오면 더 어렵다', () => { for (const n of [1, 3, 8]) expect(play(npcs(n, 'normal'), { yard: 'yard' }, 5).st.bouts[0].stars, `${n}명`).toBe(3); const j = (mob: string) => [1, 2, 3].reduce((s, r) => s + play(npcs(3, 'easy'), { yard: 'garden', mob }, r).st.bouts[0].jars, 0); const [a, b, c] = [j('easy'), j('normal'), j('hard')]; expect(a).toBeGreaterThan(b); expect(b).toBeGreaterThan(c); }, 60_000);
  it('아무도 아무것도 안 하면 다 가져가고 별이 없다. 그래도 다음 마당으로 간다', () => { const { st } = play([seat('a')], { len: 'short' }); expect(st.phase).toBe('final'); expect(st.bouts.length).toBe(3); for (const d of st.bouts) expect(d.stars).toBe(0); expect(GOALS[0]).toBe(1); });
  it('사람이 있으면 NPC 는 배춧잎을 다 쓰지 않는다', () => { const seats = [seat('a'), ...npcs(3, 'hard')]; let now = 1_000; let st = wash(kimjang.init({ yard: 'yard' }, { now, seats }, 9)); for (let i = 0; i < 40; i++) { now += 500; const n = kimjang.tick(st, { now, seats }); if (n) st = wash(n); if (st.phase === 'play') expect(unpackWorld(envOf(st), st.w).money).toBeGreaterThanOrEqual(50); } });
  it('엉뚱한 누름 · 지난 누름 · 구경하는 사람은 조용히 버린다', () => {
    const seats = [seat('a'), seat('b')]; let now = 1_000; let st = wash(kimjang.init({ yard: 'yard' }, { now, seats }, 9)); now += READY_MS; st = wash(kimjang.tick(st, { now, seats })); expect(st.phase).toBe('play'); now += 1_000; const put = (id: string, a: object) => { const r = kimjang.apply(st, id, { type: 'tap', k: 0, a: 1, b: 0, ms: 900, n: 1, ...a } as never, { now, seats }); expect(isError(r)).toBe(false); st = wash(r); };
    put('a', {}); expect(unpackTaps(st.taps).length).toBe(1); put('a', { a: 2 }); put('구경', {}); put('b', { a: '1;2' }); put('b', { ms: Number.NaN }); put('b', { k: 9 }); put('b', { a: 1.5 }); put('b', { b: 1e9 }); expect(unpackTaps(st.taps).length).toBe(1); put('b', { ms: 9e9 }); expect(unpackTaps(st.taps)[1].ms).toBeLessThanOrEqual(now - st.goAt + 200); expect(isError(kimjang.apply(st, 'a', { type: '몰라' } as never, { now, seats }))).toBe(true);
    // 없는 자리 · 없는 무기 · 없는 도둑
    const e = env('yard', 1); const w = newWorld(e); const was = packWorld(w); for (const [k, a, b] of [[0, 99, 0], [0, 1, 9], [0, -3, 0], [1, 3, 2], [2, 3, 1], [3, 77, 0], [5, 2, 0]]) tap(e, w, { s: 0, n: 0, k, a, b, ms: 0 }); expect(packWorld(w)).toBe(was);
  });
  it('자리를 비우면 NPC 가 맡고, 돌아와서 누르면 이어받는다', () => {
    let seats = [seat('a'), seat('b')]; let now = 1_000; let st = wash(kimjang.init({ yard: 'yard' }, { now, seats }, 9)); const run = (ms: number) => { for (let t = 0; t < ms; t += 500) { now += 500; const n = kimjang.tick(st, { now, seats }); if (n) st = wash(n); } }; run(READY_MS + 1_000); seats = [seat('a'), seat('b', { awayMs: 20_000 })]; run(20_000); expect(st.proxy.b).toBe(true); const i = st.participants.indexOf('b'); const top = () => Math.max(unpackWorld(envOf(st), st.w).hands[i].n, ...unpackTaps(st.taps).filter((x) => x.s === i).map((x) => x.n)); expect(top()).toBeGreaterThan(1);
    seats = [seat('a'), seat('b')]; st = wash(kimjang.apply(st, 'b', { type: 'tap', n: top() + 1, k: 0, a: 0, b: 0, ms: now - st.goAt }, { now, seats }) as KimjangState); expect(st.proxy.b).toBeUndefined(); run(4_000); expect(st.proxy.b).toBeUndefined();
  });
  it('여덟이 해도 방에 적는 것이 작고, 공개 화면에 난수가 없다', () => { const { st, most } = play(npcs(8, 'easy').map((x, i) => ({ ...x, id: `-OxAbCdEfGhIjKlMnOp${i}` })), { mob: 'hard' }, 2); expect(most).toBeLessThan(4_200); expect((kimjang.publicView(st) as { rng?: number }).rng).toBeUndefined(); }, 30_000);
  it('빈 방이면 기다리고, 폰 하나로 혼자서도 끝까지 한다', () => {
    expect(wash(kimjang.init({}, { now: 0, seats: [] }, 1)).phase).toBe('wait'); const me = { id: 'me', name: '나', face: '🐯', bg: '', color: '', isNpc: false }; let s = startLocal('kimjang', [me], { yard: 'yard', len: 'short' }, 5); let k = 0; let n = 0;
    while ((s.full as KimjangState).phase !== 'final' && k++ < 700) { s = advance(s, 500); const st = s.full as KimjangState; if (st.phase === 'play') { const w = unpackWorld(envOf(st), st.w); const f = [...w.foes].sort((a, b) => b.d - a.d)[0]; const free = [4, 5, 8, 9, 3, 7].find((i) => !w.towers[i]); const a = w.money >= 50 && free !== undefined ? [0, free, n % 2] : f ? [3, f.id, 0] : null; if (a) { const r = act(s, 'me', { type: 'tap', n: ++n, k: a[0], a: a[1], b: a[2], ms: s.clock - st.goAt }); expect('error' in r).toBe(false); s = r as LocalSession; } } expect(pendingSeats(s.full)).toEqual([]); }
    expect((s.full as KimjangState).phase).toBe('final'); expect((s.full as KimjangState).bouts[0].jars).toBeGreaterThan(0);
  });
});

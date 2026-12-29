// 화면 단계 (0.90.0): 느린 폰은 스스로 내려가고, 단계마다 3D 가 정말로 가벼워지는지
import { beforeEach, describe, expect, it } from 'vitest';
import { Gauge, SPECS, guessLv, loadLv, lookOf, saveLv, startLv, type Lv } from '../../src/ui/gfx';
import { ARM_IDS as RING_ARMS } from '../../src/engine/ring/arms';
import { ARM_IDS as TANK_ARMS } from '../../src/engine/tank/arms';
import { WAYS } from '../../src/engine/tank/land';
import { tank } from '../../src/engine/tank';
import { TankRun } from '../../src/engine/tank/run';
import { LOOKS, inkOf, kitOf, landMesh, shellOf } from '../../src/ui/tank/models';
import { BODY, GEAR } from '../../src/ui/ring/models';
import { DRAGON } from '../../src/ui/ring/dream';
import { Scene } from '../../src/ui/tank/scene';
import type { Batch, Painter } from '../../src/ui/tank/gl';

const box = new Map<string, string>();
beforeEach(() => { box.clear(); (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) }; });
const base = { sound: true, vibrate: true };
const run = (G: Gauge, ms: (lv: Lv) => number, sec: number) => { for (let t = 0; t < sec * 1000;) { const d = ms(G.lv); G.frame(d); t += d; } };

describe('그림 단계 고르기', () => {
  it('아무것도 안 골랐으면 알아서, 예전의 「연출 가볍게」는 「가볍게」로 이어진다', () => {
    expect(lookOf({ ...base })).toBe('auto'); expect(lookOf({ ...base, fx: 'full' })).toBe('auto'); expect(lookOf({ ...base, fx: 'light' })).toBe('light'); expect(lookOf({ ...base, fx: 'light', look: 'full' })).toBe('full');
  });
  it('고른 단계는 느려도 그대로다', () => { const G = new Gauge('full'); run(G, () => 70, 20); expect(G.lv).toBe(3); });
  it('짐작: 기억이 작거나 두뇌가 적은 기기는 아래에서 시작한다', () => { expect(guessLv(8, 8)).toBe(3); expect(guessLv(8, undefined)).toBe(3); expect(guessLv(4, 4)).toBe(2); expect(guessLv(8, 2)).toBe(1); });
  it('맞춘 단계를 다음 판까지 적어 두고, 며칠 지나면 한 칸 위를 다시 해 본다', () => {
    saveLv(1, 1_000); expect(loadLv(2_000)).toBe(1); expect(loadLv(1_000 + 4 * 86_400_000)).toBe(2); expect(new Gauge('auto').look).toBe('auto'); saveLv(1); expect(startLv('auto')).toBe(1);
  });
});
describe('알아서 내려가기', () => {
  it('빠른 폰은 화려한 그대로', () => { saveLv(3); const G = new Gauge('auto'); run(G, () => 16.7, 20); expect(G.lv).toBe(3); expect(G.q).toBe(1); });
  it('느린 폰은 편해지는 단계까지 내려가서 멈춘다', () => { saveLv(3); const G = new Gauge('auto'); run(G, (lv) => [15, 20, 31, 40][lv], 20); expect(G.lv).toBe(1); expect(loadLv()).toBe(1); });
  it('아주 느린 폰은 몇 초 만에 맨 아래로, 그래도 느리면 그림도 작게', () => { saveLv(3); const G = new Gauge('auto'); run(G, (lv) => [50, 70, 90, 110][lv], 5); expect(G.lv).toBe(0); run(G, () => 50, 8); expect(G.q).toBeCloseTo(0.7); });
  it('폰이 스스로 1초 30장에 묶은 것이면 가볍게 해도 그대로니 도로 예쁘게', () => { saveLv(3); const G = new Gauge('auto'); run(G, () => 33.3, 12); expect(G.lv).toBe(3); });
  it('잠깐 멈칫한 것으로는 안 바뀐다', () => { saveLv(3); const G = new Gauge('auto'); let i = 0; run(G, () => (++i % 60 === 0 ? 90 : 16.7), 20); expect(G.lv).toBe(3); });
});
describe('단계마다 가벼워진다', () => {
  const down = (n: number[]) => { for (const x of n) expect(x).toBeGreaterThan(0); for (let i = 1; i < 4; i++) expect(n[i]).toBeGreaterThan(n[i - 1]); };
  const each = (f: (lv: Lv) => number) => ([0, 1, 2, 3] as Lv[]).map(f);
  it('링 선수의 몸과 용', () => { down(each((l) => BODY(SPECS[l].fine).length)); down(each((l) => DRAGON(SPECS[l].gear).length)); });
  it('무기 열여섯 가지는 어느 단계에서도 비지 않는다', () => { for (const a of RING_ARMS) for (const l of [0, 1, 2, 3] as Lv[]) { const g = GEAR[a]; if (!g) continue; const d = g(SPECS[l].gear); expect(d.length).toBeGreaterThan(0); expect(d.length % 27).toBe(0); expect(d.every(Number.isFinite)).toBe(true); expect(inkOf(d).length).toBe(d.length); } });
  it('탱크 다섯 대', () => { for (const a of TANK_ARMS) { down(each((l) => { const k = kitOf(a, SPECS[l].fine); return k.hull.length + k.turret.length + k.gun.length; })); expect(shellOf(a, true).length).toBeGreaterThan(0); } });
});

// 그림판 흉내: 올린 덩어리만 적어 둔다
interface Up extends Batch { d: Float32Array }
const paper = () => { const up: Up[] = []; const p = new Proxy({}, { get: (_t, k) => (k === 'mesh' ? (d: Float32Array, old?: Up) => { const b = (old ?? {}) as Up; b.d = d.slice(); b.n = d.length / 9; b.ink = 0; up.push(b); return b; } : () => undefined), set: () => true }) as Painter; return { p, up }; };
describe('땅은 도막 내어 다시 빚는다', () => {
  for (const w of WAYS) it(`${w.name}: 파인 곳 둘레만 새로 빚어도 통째로 빚은 것과 같다`, () => {
    const seats = [0, 1, 2, 3].map((i) => ({ id: `n${i}`, isNpc: true, role: 'player' as const, awayMs: 0, brb: false })); const st = tank.normalize(JSON.parse(JSON.stringify(tank.init({ ...tank.defaultSettings, way: w.id } as never, { now: 1, seats } as never, 5)))) as never;
    const R = new TankRun('x', st, { act() {}, send() {}, fast: () => true }, 0); const { p, up } = paper(); const sc = new Scene(p, R, SPECS[3]); const inner = sc as unknown as { dig(): void; land: { b: Up }[] }; inner.dig(); const all = inner.land.length; const n = R.land.n;
    const same = () => { const cut = (d: Float32Array) => { const l: string[] = []; for (let i = 0; i < d.length; i += 27) l.push(d.subarray(i, i + 27).join()); return l.sort(); }; const whole = cut(landMesh(R.land, R.base, LOOKS[R.st.way] ?? LOOKS.sand).slice()); expect(inner.land.flatMap((q) => cut(q.b.d)).sort()).toEqual(whole); }; same();
    for (const [x, y] of [[7, 7], [8, 15], [n - 1, 0], [16, 16], [15, 23], [3, 20]]) { const i = y * n + x; R.land.g[i] = Math.max(0, R.land.g[i] - 3); R.land.b[i] = 0; up.length = 0; inner.dig(); expect(up.length).toBeGreaterThan(0); expect(up.length).toBeLessThanOrEqual(4); expect(up.length).toBeLessThan(all); }
    same();
  });
});

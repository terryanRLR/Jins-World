// 쿵쾅 탱크의 NPC. 심판만 굴린다: 앞으로 0.9초 동안 갈 길을 미리 적어 보내서(Trail) 어느 폰에서나 같은 때 같은 자리에 있다.
// 하는 일: 겨눌 사람을 고르고 · 쏘기 좋은 자리와 숨기 좋은 자리를 오가고 · 각도와 힘을 머릿속으로 쏴 보고 · 난이도만큼 빗나가게 쏜다.
import type { NpcLevel } from '../types';
import { ARMS, type ArmId, roundOf } from './arms';
import { HOP_LEN, hop, inWater, nearFree, newDrive, standZ, stepDrive, type Drive } from './drive';
import { WET, cellOf, clear, dice, flowTo, topAt, wallCells, type Land } from './land';
import { MUZZLE, PIT_MIN, at, norm, pelletsOf, put, sweep, take, wrap, type Air, type Shot } from './shell';

export const AHEAD = 900; export const STEP = 100; export const TRAIL_STEP = 200; const KEEP = 3_200;
/** NPC 의 속마음 (방에는 심판의 숨은 칸에만 적는다) */
export interface Mind extends Drive { t: number; /** 가려는 칸 · 다시 생각할 때 · 겨눈 사람 */ goal: number; think: number; foe: string; /** 다음에 쏠 수 있는 때 · 특기 */ fire: number; sp: number; no: number; /** 정해 둔 한 발 */ aim: { yaw: number; pit: number; pow: number; k: number } | null; rush: number; big: number; pot: number; rng: number }
export const newMind = (x: number, y: number, a: number, t: number, seed: number, no = 0): Mind => ({ ...newDrive(x, y, a), t, goal: -1, think: 0, foe: '', fire: t + 1_600 + (seed % 900), sp: t + 6_000 + (seed % 5_000), no, aim: null, rush: 0, big: 0, pot: 0, rng: seed >>> 0 });
/** bad 빗나가는 각도(라디안) · 힘(%) · wait 쏠 때까지 뜸 들이기 · turn 포탑 도는 빠르기 · dare 특기를 쓰는 마음 */
export const SKILL: Record<NpcLevel, { yaw: number; pow: number; wait: [number, number]; turn: number; go: number; dare: number; eye: number }> = {
  easy: { yaw: 0.12, pow: 13, wait: [1_800, 3_600], turn: 1.5, go: 0.72, dare: 0.25, eye: 13 },
  normal: { yaw: 0.06, pow: 7, wait: [800, 2_000], turn: 2.3, go: 0.88, dare: 0.6, eye: 18 },
  hard: { yaw: 0.022, pow: 2.6, wait: [150, 750], turn: 3.4, go: 1, dare: 1, eye: 24 },
};

// ── 길 ── 때마다의 자리. 200ms 마다 한 점, 점 하나에 아홉 글자
export interface Pose { x: number; y: number; z: number; a: number; yaw: number; pit: number; air: number }
const TL = 9;
export const packPose = (d: Drive): string => put(d.x * 30, 2) + put(d.y * 30, 2) + put(norm(d.a) * 200, 2) + put(norm(d.yaw) * 200, 2) + (d.air > 0 ? 'z' : put((d.pit + 0.3) * 22, 1));
export const packTrail = (t0: number, list: string): string => `${Math.round(t0 / TRAIL_STEP).toString(36)}.${list}`;
export interface Trail { t0: number; s: string }
export const openTrail = (v: string | undefined): Trail | null => { const i = v?.indexOf('.') ?? -1; return v && i > 0 ? { t0: parseInt(v.slice(0, i), 36) * TRAIL_STEP, s: v.slice(i + 1) } : null; };
const one = (s: string, k: number) => { const i = k * TL; const p = take(s, i + 8, 1); return [take(s, i, 2) / 30, take(s, i + 2, 2) / 30, take(s, i + 4, 2) / 200, take(s, i + 6, 2) / 200, p === 35 ? 0.3 : p / 22 - 0.3, p === 35 ? 1 : 0]; };
export function poseAt(tr: Trail, t: number): Omit<Pose, 'z'> {
  const n = tr.s.length / TL; const q = Math.max(0, Math.min(n - 1, (t - tr.t0) / TRAIL_STEP)); const i = Math.min(n - 1, Math.floor(q)); const a = one(tr.s, i); if (i >= n - 1) return { x: a[0], y: a[1], a: a[2], yaw: a[3], pit: a[4], air: a[5] };
  const b = one(tr.s, i + 1); const k = q - i; const far = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 5; if (far) return { x: a[0], y: a[1], a: a[2], yaw: a[3], pit: a[4], air: 0 }; return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, a: a[2] + wrap(b[2] - a[2]) * k, yaw: a[3] + wrap(b[3] - a[3]) * k, pit: a[4] + (b[4] - a[4]) * k, air: a[5] || b[5] ? 1 : 0 };
}
/** 길에서 from 부터만 남긴다 */
export function cutTrail(v: string, from: number): string { const t = openTrail(v); if (!t) return v; const k = Math.max(0, Math.min(t.s.length / TL - 2, Math.floor((from - t.t0) / TRAIL_STEP))); return packTrail(t.t0 + k * TRAIL_STEP, t.s.slice(k * TL)); }

export interface Foe { id: string; x: number; y: number; vx: number; vy: number; hp: number; safe: boolean; /** 벌써 겨누고 있는 NPC 수 */ eyes: number }
export interface Scene { w: Land; arm: ArmId; level: NpcLevel; foes: Foe[]; /** 부딪히지 않게 비킬 탱크들 · 그 가운데 우리 편 */ pals: { x: number; y: number }[]; mates: { x: number; y: number }[]; loot: { id: number; k: string; x: number; y: number }[]; hp: number; air: Air; seed: number; /** 이때부터 쏠 수 있다 */ open: number }
export interface Deeds { shots: Shot[]; walls: number[][]; took: { id: number; t: number }[]; pots: number[] }

/** 각도 몇 개로 머릿속에서 쏴 보고 (x, y) 에 가장 가까이 떨어지는 각도와 힘을 찾는다. 못 닿으면 null */
export function solve(w: Land, arm: ArmId, k: number, x: number, y: number, z: number, tx: number, ty: number, tz: number, air: Air, pits = [0.1, 0.24, 0.42, 0.7, 0.95]): { yaw: number; pit: number; pow: number; off: number } | null {
  let best: { yaw: number; pit: number; pow: number; off: number } | null = null; const D = Math.sqrt((tx - x) ** 2 + (ty - y) ** 2); const v1 = roundOf(arm, k); let yaw = Math.atan2(ty - y, tx - x);
  for (const pit of pits) {
    // 바람이 없다고 치고 힘을 어림한 뒤, 떨어진 자리를 보고 두 번 고친다
    let pow = 50; let turn = 0; const c = Math.cos(pit); const drop = z + MUZZLE - tz - 0.5; const q = D * Math.tan(pit) + drop; if (q <= 0.05) continue; const V = Math.sqrt((air.g * D * D) / (2 * c * c * q)); const top = v1.v * Math.sqrt(air.g / 13); pow = ((V / top - 0.38) / 0.62) * 100; if (pow > 118) continue;
    for (let i = 0; i < 3; i++) { pow = Math.max(0, Math.min(100, pow)); const s: Shot = { by: '', no: 0, k, arm, t: 0, x, y, z: z + MUZZLE, yaw: yaw + turn, pit, pow }; const p = pelletsOf(s, air); const mid = p[(p.length - 1) >> 1]; const h = sweep(w, mid, 0, 6); if (!h) break; const dx = h.x - tx; const dy = h.y - ty; const off = Math.sqrt(dx * dx + dy * dy + (h.z - tz) ** 2 * 0.3); if (!best || off < best.off - 0.15) best = { yaw: yaw + turn, pit, pow, off }; if (off < 0.5) break;
      const cx = Math.cos(yaw); const sx = Math.sin(yaw); const along = dx * cx + dy * sx; const side = -dx * sx + dy * cx; pow -= (along / Math.max(4, D)) * 52; turn -= Math.atan2(side, Math.max(3, D)); }
    if (best && best.off < 0.9) break;
  } return best;
}

const rnd3 = (v: number) => Math.round(v * 1000) / 1000;
/** T 까지 생각하고 움직인다. 지나온 점들을 돌려준다 (TRAIL_STEP 마다) */
export function runBot(m0: Mind, sc: Scene, until: number, deeds: Deeds, flow: { goal: number; map: Int16Array } | null = null): { m: Mind; points: string } {
  const m: Mind = { ...m0, aim: m0.aim && { ...m0.aim } }; const d = dice(m.rng); const sk = SKILL[sc.level]; const arm = ARMS[sc.arm]; const w = sc.w; let points = ''; let map = flow;
  while (m.t + STEP <= until) {
    m.t += STEP; const here = cellOf(w, m.x, m.y); const z = standZ(w, m.x, m.y); const foe = sc.foes.find((f) => f.id === m.foe);
    if (m.t >= m.think || m.goal < 0 || !foe) {
      m.think = m.t + d.int(1_100, 2_600);
      // 겨눌 사람: 가깝고, 남들이 덜 겨누는 사람
      let best = 1e9; m.foe = ''; for (const f of sc.foes) { const q = Math.sqrt((f.x - m.x) ** 2 + (f.y - m.y) ** 2) + f.eyes * 7 + (f.safe ? 9 : 0) + (clear(w, m.x, m.y, z + 1.2, f.x, f.y, standZ(w, f.x, f.y) + 0.8) ? -3 : 0) + d.num() * 4; if (q < best) { best = q; m.foe = f.id; } }
      const f = sc.foes.find((x) => x.id === m.foe); const reach = flowTo(w, here); const like = sc.arm === 'owl' ? 17 : sc.arm === 'hog' || sc.arm === 'frog' ? 8 : 11; let top = -1e9; let to = here; const box = sc.loot.find((l) => (l.k !== 'heal' || sc.hp < arm.hp * 0.7) && (l.x - m.x) ** 2 + (l.y - m.y) ** 2 < 100 && d.chance(l.k === 'heal' ? 0.9 : 0.55));
      if (box) to = cellOf(w, box.x, box.y); else for (let i = 0; i < 16; i++) {
        const a = d.num() * Math.PI * 2; const r = 1.5 + d.num() * 8; const x = m.x + Math.cos(a) * r; const y = m.y + Math.sin(a) * r; if (x < 1.5 || y < 1.5 || x > w.n - 1.5 || y > w.n - 1.5) continue; const c = cellOf(w, x, y); if (reach[c] < 0 || w.b[c]) continue; let v = d.num() * 2.5;
        if (f) { const D = Math.sqrt((f.x - x) ** 2 + (f.y - y) ** 2); v -= Math.abs(D - like) * 0.55; const seen = clear(w, x, y, w.g[c] / 2 + 1, f.x, f.y, standZ(w, f.x, f.y) + 0.8); const hide = sc.hp < arm.hp * 0.4 || m.fire - m.t > 700; v += seen === hide ? -1.6 : 1.4; }
        for (const p of sc.pals) if ((p.x - x) ** 2 + (p.y - y) ** 2 < 12) v -= 2; for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (w.g[cellOf(w, x + p, y + q)] <= WET) v -= 1.2; if (v > top) { top = v; to = c; }
      }
      m.goal = to; map = null;
    }
    // 가려는 칸 쪽으로 한 칸씩
    if (!map || map.goal !== m.goal) map = { goal: m.goal, map: flowTo(w, m.goal) }; let go = { x: 0, y: 0 }; const n = w.n; const hx = here % n; const hy = (here - hx) / n; const D0 = map.map[here];
    if (inWater(w, m.x, m.y)) { const c = nearFree(w, m.x, m.y); if (c) go = { x: c.x - m.x, y: c.y - m.y }; }
    else if (D0 > 0) { let bx = 0; let by = 0; let low = D0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { if (!p && !q) continue; const j = (hy + q) * n + hx + p; const v = map.map[j]; if (v < 0 || v >= low + (p && q ? 0 : 0.5)) continue; if (p && q && (map.map[hy * n + hx + p] < 0 || map.map[(hy + q) * n + hx] < 0)) continue; low = v; bx = hx + p + 0.5; by = hy + q + 0.5; } if (bx) go = { x: bx - m.x, y: by - m.y }; else m.think = Math.min(m.think, m.t + 200); }
    const L = Math.sqrt(go.x * go.x + go.y * go.y); if (L > 1e-3) go = { x: (go.x / L) * sk.go, y: (go.y / L) * sk.go }; stepDrive(w, m, sc.arm, go, STEP / 2, sc.pals); stepDrive(w, m, sc.arm, go, STEP / 2, sc.pals); if (m.air <= 0 && !inWater(w, m.x, m.y)) for (const l of sc.loot) if ((l.x - m.x) ** 2 + (l.y - m.y) ** 2 < 1.3 && !deeds.took.some((x) => x.id === l.id)) { deeds.took.push({ id: l.id, t: m.t }); if (l.k === 'wind') m.rush = m.t + 9_000; if (l.k === 'big') m.big = 3; }
    // 겨누기: 쏠 때가 다가오면 한 발을 정해 두고 포탑을 돌린다
    if (foe && m.t >= sc.open && m.air <= 0) {
      const far = Math.sqrt((foe.x - m.x) ** 2 + (foe.y - m.y) ** 2);
      if (!m.aim && m.t >= m.fire - 500 && far < sk.eye + (sc.arm === 'owl' ? 6 : 0) && !foe.safe) {
        const sp = m.t >= m.sp && d.chance(sk.dare * 0.35); const kind = arm.special.kind; let k = m.big > 0 ? 2 : 0; if (sp && kind === 'shot') k = 1;
        const lead = far / 15; const tx = foe.x + foe.vx * lead * (sc.level === 'easy' ? 0 : 0.7); const ty = foe.y + foe.vy * lead * (sc.level === 'easy' ? 0 : 0.7); const s = solve(w, sc.arm, k, m.x, m.y, z, tx, ty, standZ(w, tx, ty), sc.air);
        const g = () => d.num() + d.num() + d.num() - 1.5; const near = Math.max(0.45, Math.min(1.25, far / 12));
        if (s && s.off < 2.6 && !sc.mates.some((p) => (p.x - tx) ** 2 + (p.y - ty) ** 2 < 5)) { m.aim = { yaw: s.yaw + g() * sk.yaw * 1.3, pit: s.pit, pow: Math.max(0, Math.min(100, s.pow + g() * sk.pow * 1.5 * near)), k }; if (k === 1) m.sp = m.t + arm.special.rest * (sc.level === 'hard' ? 1 : 1.5); }
        else { m.fire = m.t + 900; m.think = Math.min(m.think, m.t + 300); }
        if (sp && kind === 'wall' && far > 4) { const cells = wallCells(w, m.x, m.y, Math.atan2(foe.y - m.y, foe.x - m.x)); if (cells.length > 2) { deeds.walls.push(cells); m.sp = m.t + arm.special.rest * 1.5; m.fire = Math.max(m.fire, m.t + 1_200); m.aim = null; } }
        if (sp && kind === 'pot' && sc.hp < arm.hp * 0.8) { m.pot = m.t + 3_000; deeds.pots.push(m.pot); m.sp = m.t + arm.special.rest * 1.4; }
        if (sp && kind === 'hop' && (sc.hp < arm.hp * 0.6 || d.chance(0.4))) { const a = Math.atan2(foe.y - m.y, foe.x - m.x) + (d.chance(0.5) ? 1.5 : -1.5); const ex = m.x + Math.cos(a) * HOP_LEN; const ey = m.y + Math.sin(a) * HOP_LEN; if (ex > 2 && ey > 2 && ex < w.n - 2 && ey < w.n - 2 && w.g[cellOf(w, ex, ey)] > WET && w.b[cellOf(w, ex, ey)] === 0) { hop(m, a); m.sp = m.t + arm.special.rest * 1.5; m.aim = null; m.think = 0; } }
      }
    }
    const to = m.aim ?? (foe ? { yaw: Math.atan2(foe.y - m.y, foe.x - m.x), pit: 0.22 } : { yaw: m.a, pit: 0.22 }); const dy = wrap(to.yaw - m.yaw); const turn = sk.turn * (STEP / 1000) * (sc.arm === 'pot' ? 0.75 : 1); m.yaw = wrap(m.yaw + Math.sign(dy) * Math.min(Math.abs(dy), turn)); m.pit += Math.max(-0.12, Math.min(0.12, Math.max(PIT_MIN, to.pit) - m.pit));
    if (m.aim && m.t >= m.fire && Math.abs(wrap(m.aim.yaw - m.yaw)) < 0.03 && Math.abs(m.aim.pit - m.pit) < 0.05 && m.t >= sc.open && m.air <= 0) {
      deeds.shots.push({ by: '', no: m.no++, k: m.aim.k, arm: sc.arm, t: m.t, x: m.x, y: m.y, z: standZ(w, m.x, m.y) + MUZZLE, yaw: norm(m.aim.yaw), pit: m.aim.pit, pow: m.aim.pow });
      if (m.aim.k === 2) m.big--; m.aim = null; m.fire = m.t + arm.reload * (m.t < m.rush ? 0.5 : 1) + d.int(...sk.wait);
    } else if (m.aim && m.t > m.fire + 2_200) { m.aim = null; m.fire = m.t + 300; }
    if (m.t % TRAIL_STEP === 0) points += packPose(m);
  }
  const s = dice(m.rng); m.rng = Math.floor(s.num() * 4294967295) ^ (m.t & 0xffff); m.rng >>>= 0; for (const k of ['x', 'y', 'a', 'yaw', 'pit', 'vx', 'vy', 'hx', 'hy'] as const) m[k] = rnd3(m[k]); if (m.aim) for (const k of ['yaw', 'pit', 'pow'] as const) m.aim[k] = rnd3(m.aim[k]); return { m, points };
}
/** 앞의 길에 새 점을 잇고, 너무 오래된 것은 버린다 */
export function growTrail(old: string | undefined, points: string, end: number): string {
  const o = openTrail(old); const add = points.length / TL; const t1 = Math.floor(end / TRAIL_STEP) * TRAIL_STEP - (add - 1) * TRAIL_STEP; let s = points; let t0 = t1; if (o && o.t0 + (o.s.length / TL) * TRAIL_STEP === t1) { s = o.s + points; t0 = o.t0; } const over = Math.max(0, s.length / TL - Math.round(KEEP / TRAIL_STEP) - Math.round(AHEAD / TRAIL_STEP)); return packTrail(t0 + over * TRAIL_STEP, s.slice(over * TL));
}
export { at, topAt };

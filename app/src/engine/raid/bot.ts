// 대장과 싸우는 식구 NPC. 심판만 굴린다: 길을 0.9초 앞까지 적어 두는 것과 모는 셈은 쿵쾅 탱크의 NPC(tank/bot.ts)와 같고, 생각만 다르다.
// 하는 일: 바닥의 표시를 보고 피하기 · 쓰러진 식구 일으키기 · 상자 줍기 · 빛나는 갑옷과 태엽 쏘기.
import type { NpcLevel } from '../types';
import { ARMS, roundOf, type ArmId } from '../tank/arms';
import { SKILL, STEP, TRAIL_STEP, packPose, type Deeds, type Mind } from '../tank/bot';
import { inWater, nearFree, nudge, standZ, stepDrive } from '../tank/drive';
import { WET, cellOf, dice, flowTo, topAt, wallCells, type Land } from '../tank/land';
import { MUZZLE, PIT_MAX, PIT_MIN, SOFT, norm, wrap, type Air } from '../tank/shell';
import { hitTime, type Zone } from './acts';

/** 맞힐 곳까지 (멀리 D · 위로 H) 빠르기 v 로 쏠 각도. 낮은 길과 높은 길. 못 닿으면 빈 것 */
export function lob(D: number, H: number, v: number, g: number): number[] { const q = v ** 4 - g * (g * D * D + 2 * H * v * v); if (q < 0 || D < 0.1) return []; const r = Math.sqrt(q); return [Math.atan2(v * v - r, g * D), Math.atan2(v * v + r, g * D)]; }
/** 그 길이 벽에 안 걸리나 */
export function pathClear(w: Land, x: number, y: number, z: number, yaw: number, pit: number, v: number, g: number, D: number): boolean { const c = Math.cos(yaw); const s = Math.sin(yaw); const vx = Math.cos(pit) * v; const vz = Math.sin(pit) * v; for (let q = 0.6; q < D - 0.8; q += 0.4) { const t = q / vx; if (topAt(w, x + c * q, y + s * q) > z + vz * t - 0.5 * g * t * t) return false; } return true; }
/** 각도와 힘을 고른다. 힘은 0 ~ 100 */
export function aimAt(w: Land, arm: ArmId, k: number, x: number, y: number, z: number, tx: number, ty: number, tz: number, g: number): { yaw: number; pit: number; pow: number } | null {
  const D = Math.hypot(tx - x, ty - y); const H = tz - z; const yaw = Math.atan2(ty - y, tx - x); const top = roundOf(arm, k).v * Math.sqrt(g / 13); let far: { yaw: number; pit: number; pow: number } | null = null;
  for (const pow of [72, 88, 100, 55]) { const v = top * (SOFT + (1 - SOFT) * (pow / 100)); for (const pit of lob(D, H, v, g)) { if (pit > PIT_MAX || pit < PIT_MIN) continue; if (pathClear(w, x, y, z, yaw, pit, v, g, D)) return { yaw, pit, pow }; far ??= { yaw, pit, pow }; } } return far;
}

export interface Yard {
  w: Land; arm: ArmId; level: NpcLevel; hp: number; air: Air; seed: number;
  /** 대장이 그때 서 있을 곳과 반지름 */ boss: (t: number) => { x: number; y: number }; bossR: number;
  /** 쏠 곳 (그때의 자리). 태엽이 있으면 그것부터 */ marks: (t: number) => { x: number; y: number; z: number }[];
  zones: Zone[]; pals: { x: number; y: number }[]; /** 쓰러진 식구 (내가 가장 가까울 때만) */ fallen: { x: number; y: number }[]; loot: { id: number; k: string; x: number; y: number }[]; gift: { x: number; y: number } | null;
  /** 이때부터 쏜다 · 마지막 한 방이면 안 쏜다 */ open: number; quiet: boolean;
}
/** 표시를 알아보는 눈 */
const EYE: Record<NpcLevel, number> = { easy: 0.45, normal: 0.72, hard: 0.93 };
const seesIt = (z: Zone, seed: number, lv: NpcLevel): boolean => { let h = Math.imul(seed ^ 0x9e37, 2654435761) >>> 0; for (const c of z.id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return (h % 1_000) / 1_000 < EYE[lv]; };
const rnd3 = (v: number) => Math.round(v * 1000) / 1000;

export function raidBot(m0: Mind, sc: Yard, until: number, deeds: Deeds & { gift?: number }): { m: Mind; points: string } {
  const m: Mind = { ...m0, aim: m0.aim && { ...m0.aim } }; const d = dice(m.rng); const sk = SKILL[sc.level]; const arm = ARMS[sc.arm]; const w = sc.w; let points = ''; let map: { goal: number; map: Int16Array } | null = null; const mine = sc.zones.filter((z) => seesIt(z, sc.seed + m0.no * 0, sc.level)); const pulls = sc.zones.filter((z) => z.k === 'pull');
  /** 거기 서 있으면 곧 맞나 */
  const risk = (x: number, y: number, from: number, to: number): number => { let n = 0; for (const z of mine) if (z.w0 <= m.t && hitTime(z, x, y, from, to, w)) n += z.n; return n; };
  while (m.t + STEP <= until) {
    m.t += STEP; const here = cellOf(w, m.x, m.y); const n = w.n; const boss = sc.boss(m.t); const bad = m.air <= 0 && m.t % 200 === 0 ? risk(m.x, m.y, m.t, m.t + 1_500) : 0;
    if (m.t >= m.think || m.goal < 0 || (bad > 0 && m.foe !== 'run')) {
      m.think = m.t + d.int(900, 2_200); m.foe = ''; const reach = flowTo(w, here); let to = here; let top = -1e9; const like = sc.arm === 'owl' ? 14 : sc.arm === 'hog' || sc.arm === 'frog' ? 9 : 11.5; const pal = sc.fallen[0]; const box = sc.loot.find((l) => (l.k !== 'heal' || sc.hp < arm.hp * 0.7) && (l.x - m.x) ** 2 + (l.y - m.y) ** 2 < 110 && d.chance(l.k === 'heal' ? 0.9 : 0.45));
      if (bad > 0) { m.foe = 'run'; m.think = m.t + 700; }
      const want = bad > 0 ? null : pal ?? (sc.gift && d.chance(0.5) ? sc.gift : null) ?? box ?? null;
      if (want && !risk(want.x, want.y, m.t, m.t + 1_200)) { to = cellOf(w, want.x, want.y); m.think = m.t + 1_200; }
      else for (let i = 0; i < (bad > 0 ? 22 : 14); i++) {
        const a = d.num() * Math.PI * 2; const r = bad > 0 ? 1 + (i / 22) * 6 : 1.5 + d.num() * 7; const x = m.x + Math.cos(a) * r; const y = m.y + Math.sin(a) * r; if (x < 1.5 || y < 1.5 || x > n - 1.5 || y > n - 1.5) continue; const c = cellOf(w, x, y); if (reach[c] < 0 || w.b[c]) continue; const cx = (c % n) + 0.5; const cy = Math.floor(c / n) + 0.5; const D = Math.hypot(cx - boss.x, cy - boss.y); if (D < sc.bossR + 1.4) continue;
        let v = d.num() * 2 - Math.abs(D - like) * 0.4 - risk(cx, cy, m.t + (bad > 0 ? 200 : 500), m.t + 1_900) * 0.6 - (bad > 0 ? r * 0.7 : 0); for (const p of sc.pals) if ((p.x - cx) ** 2 + (p.y - cy) ** 2 < 6) v -= 1.6; for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (w.g[cellOf(w, cx + p, cy + q)] <= WET) v -= 1.2; if (v > top) { top = v; to = c; }
      } m.goal = to; map = null;
    }
    if (!map || map.goal !== m.goal) map = { goal: m.goal, map: flowTo(w, m.goal) }; let go = { x: 0, y: 0 }; const hx = here % n; const hy = (here - hx) / n; const D0 = map.map[here];
    if (inWater(w, m.x, m.y)) { const c = nearFree(w, m.x, m.y); if (c) go = { x: c.x - m.x, y: c.y - m.y }; }
    else if (D0 > 0) { let bx = 0; let by = 0; let low = D0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { if (!p && !q) continue; const j = (hy + q) * n + hx + p; const v = map.map[j]; if (v < 0 || v >= low + (p && q ? 0 : 0.5)) continue; if (p && q && (map.map[hy * n + hx + p] < 0 || map.map[(hy + q) * n + hx] < 0)) continue; low = v; bx = hx + p + 0.5; by = hy + q + 0.5; } if (bx) go = { x: bx - m.x, y: by - m.y }; else m.think = Math.min(m.think, m.t + 200); }
    const L = Math.hypot(go.x, go.y); const fast = m.foe === 'run' ? Math.max(0.94, sk.go) : sk.go; if (L > 1e-3) go = { x: (go.x / L) * fast, y: (go.y / L) * fast }; stepDrive(w, m, sc.arm, go, STEP / 2, sc.pals); stepDrive(w, m, sc.arm, go, STEP / 2, sc.pals);
    keepOut(w, m, boss, sc.bossR, STEP); for (const z of pulls) if (m.t >= z.t && m.t < z.e) drag(w, m, z, STEP);
    if (m.air <= 0 && !inWater(w, m.x, m.y)) { for (const l of sc.loot) if ((l.x - m.x) ** 2 + (l.y - m.y) ** 2 < 1.3 && !deeds.took.some((x) => x.id === l.id)) { deeds.took.push({ id: l.id, t: m.t }); if (l.k === 'wind') m.rush = m.t + 9_000; if (l.k === 'big') m.big = 3; } if (sc.gift && !deeds.gift && (sc.gift.x - m.x) ** 2 + (sc.gift.y - m.y) ** 2 < 1.7) deeds.gift = m.t; }
    // 쏘기
    const z = standZ(w, m.x, m.y) + MUZZLE; let look = { yaw: Math.atan2(boss.y - m.y, boss.x - m.x), pit: 0.3 };
    if (!sc.quiet && m.t >= sc.open && m.air <= 0 && !m.aim && m.t >= m.fire - 500) {
      const sp = m.t >= m.sp && d.chance(sk.dare * 0.35); const kind = arm.special.kind; let k = m.big > 0 ? 2 : 0; if (sp && kind === 'shot') k = 1; const list = sc.marks(m.t + 1_100).map((q) => ({ q, v: Math.hypot(q.x - m.x, q.y - m.y) + d.num() * 5 + (Math.hypot(q.x - m.x, q.y - m.y) > Math.hypot(boss.x - m.x, boss.y - m.y) + 0.8 ? 6 : 0) })).sort((a, b) => a.v - b.v); const g = () => d.num() + d.num() + d.num() - 1.5;
      const q = list[0]?.q; const s = q && aimAt(w, sc.arm, k, m.x, m.y, z, q.x, q.y, q.z, sc.air.g);
      if (s) { m.aim = { yaw: s.yaw + g() * sk.yaw * 1.4, pit: Math.max(PIT_MIN, Math.min(PIT_MAX, s.pit + g() * sk.yaw * 0.9)), pow: Math.max(0, Math.min(100, s.pow + g() * sk.pow * 1.2)), k }; if (k === 1) m.sp = m.t + arm.special.rest * (sc.level === 'hard' ? 1 : 1.5); } else m.fire = m.t + 800;
      if (sp && kind === 'pot' && bad > 0) { m.pot = m.t + 3_000; deeds.pots.push(m.pot); m.sp = m.t + arm.special.rest * 1.4; }
      if (sp && kind === 'wall') { const cells = wallCells(w, m.x, m.y, look.yaw); if (cells.length > 2) { deeds.walls.push(cells); m.sp = m.t + arm.special.rest * 1.6; } }
    }
    if (m.aim) look = m.aim; const dy = wrap(look.yaw - m.yaw); m.yaw = wrap(m.yaw + Math.sign(dy) * Math.min(Math.abs(dy), sk.turn * (STEP / 1000) * 1.3)); m.pit += Math.max(-0.14, Math.min(0.14, Math.max(PIT_MIN, look.pit) - m.pit));
    if (sc.quiet) m.aim = null;
    if (m.aim && m.t >= m.fire && Math.abs(wrap(m.aim.yaw - m.yaw)) < 0.03 && Math.abs(m.aim.pit - m.pit) < 0.05 && m.t >= sc.open && m.air <= 0) {
      // 겨눈 뒤에 움직였으니 쏘는 자리에서 다시 고른 각도로 (빗나가는 만큼은 그대로 둔다)
      deeds.shots.push({ by: '', no: m.no++, k: m.aim.k, arm: sc.arm, t: m.t, x: m.x, y: m.y, z, yaw: norm(m.aim.yaw), pit: m.aim.pit, pow: m.aim.pow }); if (m.aim.k === 2) m.big--; m.aim = null; m.fire = m.t + arm.reload * (m.t < m.rush ? 0.5 : 1) + d.int(...sk.wait);
    } else if (m.aim && m.t > m.fire + 1_600) { m.aim = null; m.fire = m.t + 200; }
    if (m.t % TRAIL_STEP === 0) points += packPose(m);
  }
  const s = dice(m.rng); m.rng = Math.floor(s.num() * 4294967295) ^ (m.t & 0xffff); m.rng >>>= 0; for (const k of ['x', 'y', 'a', 'yaw', 'pit', 'vx', 'vy', 'hx', 'hy'] as const) m[k] = rnd3(m[k]); if (m.aim) for (const k of ['yaw', 'pit', 'pow'] as const) m.aim[k] = rnd3(m.aim[k]); return { m, points };
}
/** 대장의 몸 밖으로 밀어 낸다 */
export function keepOut(w: Land, t: { x: number; y: number }, boss: { x: number; y: number }, r: number, ms: number): void { const dx = t.x - boss.x; const dy = t.y - boss.y; const D = Math.hypot(dx, dy); if (D >= r + 0.5) return; const f = Math.min(r + 0.5 - D, (ms / 1000) * 9); const q = D || 1; nudge(w, t, ((D ? dx : 1) / q) * f, (dy / q) * f); }
/** 소용돌이가 끌어당긴다 */
export function drag(w: Land, t: { x: number; y: number }, z: Zone, ms: number): void { const dx = z.x - t.x; const dy = z.y - t.y; const D = Math.hypot(dx, dy); if (D > z.r || D < 2) return; const f = (ms / 1000) * z.v; nudge(w, t, (dx / D) * f, (dy / D) * f); }

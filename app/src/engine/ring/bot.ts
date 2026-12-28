// 으라차차 링의 NPC. 심판만 굴린다: 앞으로 0.85초 동안 할 일을 미리 정해서 길(Track)과 동작(Act)으로 적어 보낸다. 그래서 NPC 의 주먹은 누구 폰에서나 같은 때에 나가고, 맞았는지는 맞는 사람의 폰이 본다.
// NPC 가 아는 사람의 자리는 조금 옛것이다. 그래서 노리는 사람의 폰에서는 휘두르기 전에 살짝 따라붙는다 (chase, ring/run.ts). 난이도가 낮을수록 덜 따라붙는다.
import type { NpcLevel } from '../types';
import { dice } from '../tank/land';
import { wrap } from '../tank/shell';
import { ARMS, away, chargeMs, lenOf, moveOf, type ArmId, type Move } from './arms';
import { DOWN, FREE, HANG, HELD, STUN, begin, canAct, dive, frozen, guarding, leap, newBody, stepBody, type Body, type Happen } from './body';
import { S_AIR, S_CHARGE, S_DIVE, S_DOWN, S_FREE, S_GLIDE, S_GUARD, S_HANG, S_HELD, S_ICE, S_STUN, type Act, type Pose } from './line';
import { chanceOf, edgeOf, holeOn, inside, type Ring } from './rings';

export const AHEAD = 850; export const STEP = 50;
/** NPC 의 속마음 (방에는 심판의 숨은 칸에만 적는다) */
export interface Mind extends Body { t: number; foe: string; think: number; /** 다음에 칠 수 있는 때 · 재주 */ fire: number; sp: number; /** 옆으로 도는 쪽 · 모으기를 끝낼 때 */ side: number; cu: number; /** 마지막으로 나를 맞힌 것 */ hit: string; rng: number }
export const newMind = (x: number, y: number, a: number, t: number, seed: number, z = 0): Mind => ({ ...newBody(x, y, a, z), t, foe: '', think: 0, fire: t + 700 + (seed % 700), sp: t + 3_500 + (seed % 4_000), side: seed % 3 - 1, cu: 0, hit: '', rng: seed >>> 0 });
/** wait 치고 나서 쉬는 때 · link 이어 치는 마음 · hard 모아 치는 마음 · trick 재주를 쓰는 마음 · go 걷는 몫 · chase 따라붙는 거리 · back 돌아오는 솜씨 · dodge 피하는 마음 */
export const SKILL: Record<NpcLevel, { wait: [number, number]; link: number; hard: number; trick: number; go: number; chase: number; back: number; dodge: number; /** 바닥에 미리 보이는 것을 알아차리는 몫 */ see: number }> = {
  easy: { wait: [1_100, 2_300], link: 0.3, hard: 0.12, trick: 0.25, go: 0.62, chase: 0.25, back: 0.45, dodge: 0, see: 0.4 },
  normal: { wait: [500, 1_200], link: 0.72, hard: 0.3, trick: 0.6, go: 0.86, chase: 0.8, back: 0.85, dodge: 0.18, see: 0.68 },
  hard: { wait: [140, 480], link: 0.95, hard: 0.5, trick: 0.95, go: 1, chase: 1.3, back: 1, dodge: 0.5, see: 0.92 },
};
export const LEVELS: NpcLevel[] = ['easy', 'normal', 'hard'];
export interface Foe { id: string; x: number; y: number; z: number; hp: number; safe: boolean; /** 멈칫하고 있나 */ weak: boolean; /** 벌써 노리는 수 */ eyes: number; /** 곧 나를 칠 것 같나 */ near: boolean }
export interface Scene { g: Ring; arm: ArmId; level: NpcLevel; foes: Foe[]; pals: { x: number; y: number }[]; food: { x: number; y: number }[]; hp: number; /** 이때부터 칠 수 있다 */ open: number; /** 곧 터질 자리 */ hot?: { x: number; y: number; r: number; t: number }[]; /** 곧 좁아질 링 (신전) */ soon?: Ring }
/** 손을 떠나는 것 · 자리에 터지는 것이 어디까지 가나 */
const rangeOf = (x: Move): number => { const z = x.zone; if (z) return z.way === 'line' ? (z.from ?? 1) + (z.gap ?? 1) * (z.n - 1) + z.r * 0.4 : z.far ? z.far : z.r * 0.8; const q = x.shot; return q ? (q.fan ? 2.3 : Math.min(5, (q.v * q.ms) / 1000 + 0.3)) : x.reach; };

export function codeOf(b: Body, arm: ArmId, T: number): number { return b.st === STUN ? (frozen(b, T) ? S_ICE : S_STUN) : b.st === DOWN ? S_DOWN : b.st === HANG ? S_HANG : b.st === HELD ? S_HELD : b.k === 'c' ? S_CHARGE : b.k === 'd' ? S_DIVE : guarding(b, arm, T) ? S_GUARD : b.air ? (T < b.glide && b.vz < 0 ? S_GLIDE : S_AIR) : S_FREE; }
export const poseOf = (b: Body, arm: ArmId, T: number): Pose => ({ x: b.x, y: b.y, z: b.z, a: b.a, s: codeOf(b, arm, T), safe: T < b.safe });

/** 한 걸음(50ms) 생각하고 움직인다. 새로 시작한 동작이 있으면 돌려준다 */
export function stepBot(m: Mind, sc: Scene): { acts: Act[]; fell: boolean } {
  const d = dice(m.rng); const sk = SKILL[sc.level]; const A = ARMS[sc.arm]; const T = m.t; const acts: Act[] = []; let go = { x: 0, y: 0 }; const shooter = !!moveOf(sc.arm, '1')!.shot; const note = (k: string, a: number, c0 = 0) => { const z = moveOf(sc.arm, k)?.zone; const f = sc.foes.find((o) => o.id === m.foe); const c = z?.far && f ? Math.max(0, Math.min(1, (Math.sqrt((f.x - m.x) ** 2 + (f.y - m.y) ** 2) + (d.num() - 0.5) * (sc.level === 'easy' ? 2.4 : sc.level === 'normal' ? 1.2 : 0.5)) / z.far)) : c0; start(k, a, c); }; const start = (k: string, a: number, c: number) => { begin(m, sc.arm, k, T, a, c); acts.push({ k, t: T, x: m.x, y: m.y, a, c, m: 0 }); };
  let foe = sc.foes.find((f) => f.id === m.foe);
  if (T >= m.think || !foe) {
    m.think = T + d.int(500, 1_200); let best = 1e9; m.foe = ''; for (const f of sc.foes) { const q = Math.sqrt((f.x - m.x) ** 2 + (f.y - m.y) ** 2) + f.eyes * 1.6 + (f.safe ? 2.5 : 0) + f.hp * 0.012 + (f.z < -1 ? 9 : 0) + d.num() * 1.8; if (q < best) { best = q; m.foe = f.id; } } foe = sc.foes.find((f) => f.id === m.foe); if (d.chance(0.4)) m.side = d.int(-1, 1);
  }
  const to = (x: number, y: number, k = 1) => { let dx = x - m.x; let dy = y - m.y; if (holeOn(sc.g, m.x, m.y, x, y)) { const p = Math.sqrt(m.x * m.x + m.y * m.y) || 1; const s = m.x * y - m.y * x >= 0 ? 1 : -1; const out = p < sc.g.r0 + 1.1 ? 0.7 : 0; dx = (-m.y / p) * s + (m.x / p) * out; dy = (m.x / p) * s + (m.y / p) * out; } const L = Math.sqrt(dx * dx + dy * dy); if (L > 0.05) go = { x: (dx / L) * k, y: (dy / L) * k }; };
  const here = edgeOf(m.air ? sc.g : sc.soon ?? sc.g, m.x, m.y);
  if (m.air && (here.d < 0 || m.z < 0)) {
    // 링 밖: 돌아온다
    const home = { x: m.x + here.nx * (here.d - 1), y: m.y + here.ny * (here.d - 1) }; to(home.x, home.y, sk.back); if (m.st === FREE && m.vz < -1.5 && d.chance(sk.back * 0.5)) { if (sc.arm === 'umb' && T >= m.sp) { note('s', m.a); m.sp = T + A.trick.rest; } else leap(m, T); }
  } else if (m.st === FREE && foe) {
    const dx = foe.x - m.x; const dy = foe.y - m.y; const D = Math.sqrt(dx * dx + dy * dy); const dir = Math.atan2(dy, dx); const one = moveOf(sc.arm, '1')!; const full = moveOf(sc.arm, 'f'); const can = T >= m.sp; const like = shooter ? 3.4 : can && A.keep && sc.level !== 'easy' ? A.keep : Math.max(0.9, one.reach - 0.35);
    // 상대의 안쪽에 서서 바깥으로 민다
    const e = edgeOf(sc.g, foe.x, foe.y); const push = shooter || like > 2.6 ? 0 : Math.max(0, 1 - e.d / 3); const px = foe.x - (dx / (D || 1)) * like * (1 - push) - e.nx * like * push; const py = foe.y - (dy / (D || 1)) * like * (1 - push) - e.ny * like * push; const food = sc.food.find((f) => sc.hp < 60 && (f.x - m.x) ** 2 + (f.y - m.y) ** 2 < 30);
    if (food) to(food.x, food.y, sk.go); else if (shooter && D < 2.2) to(m.x - dx, m.y - dy, sk.go); else if ((px - m.x) ** 2 + (py - m.y) ** 2 > 0.12) to(px, py, sk.go); if (m.side && D < 4 && !food) { go.x += (-dy / (D || 1)) * m.side * 0.35; go.y += (dx / (D || 1)) * m.side * 0.35; }
    if (T < m.fire) { const w = D < like + 0.6 ? 0.45 : 1; go.x *= w; go.y *= w; }
    for (const p of sc.pals) { const ax = m.x - p.x; const ay = m.y - p.y; const q = ax * ax + ay * ay; if (q < 1.4 && q > 1e-4) { go.x += (ax / q) * 0.25; go.y += (ay / q) * 0.25; } }
    // 곧 터질 자리에서는 비켜선다 (알아차렸으면)
    for (const q of sc.hot ?? []) { const ax = m.x - q.x; const ay = m.y - q.y; const w = Math.sqrt(ax * ax + ay * ay); if (w < q.r + 0.55 && T > q.t - 1_250 && chanceOf(Math.round(q.t) ^ Math.round(q.x * 32), Math.round(m.sp) % 97) < sk.see) { const k = w > 0.05 ? 1 / w : 0; go = { x: k ? ax * k : 1, y: ay * k }; } }
    if (here.d < 1 && !m.air) { const out = go.x * here.nx + go.y * here.ny; if (out > 0) { const q = Math.min(1, (1 - here.d) * 1.3); go.x -= here.nx * out * q; go.y -= here.ny * out * q; } if (here.d < 0.6) { go.x -= here.nx * 0.45; go.y -= here.ny * 0.45; } }
    const aim = dir + (d.num() - 0.5) * (sc.level === 'easy' ? 0.7 : sc.level === 'normal' ? 0.28 : 0.1); const ready = T >= sc.open && T >= m.fire && foe.z > -0.6; const rest = (len: number) => { m.fire = T + len + d.int(...sk.wait); };
    if (m.air) { if (foe.z < 0.5 && D < 1.35 && m.z > 0.7 && T >= sc.open && d.chance(0.3 + sk.hard * 0.4) && !foe.safe && dive(m, T)) rest(600); }
    else if (m.k === 'c') { m.a = aim; go = { x: go.x * 0.4, y: go.y * 0.4 }; if (T >= m.cu) { const c = Math.min(1, (T - m.kt) / chargeMs(sc.arm)); if (full && c >= 1 && can) { note('f', aim, c); m.sp = T + A.trick.rest * 1.2; rest(lenOf(full)); } else { note('h', aim, c); rest(lenOf(moveOf(sc.arm, 'h')!)); } } }
    else if (m.k && '12'.includes(m.k) && canAct(m, sc.arm, T)) { const n = m.k === '1' ? '2' : '3'; if (D < (shooter ? 5 : one.reach + 0.7) && d.chance(sk.link * 0.6)) { note(n, aim); rest(lenOf(moveOf(sc.arm, n)!)); } }
    else if (!m.k && foe.near && d.chance(sk.dodge * 0.25)) { if (sc.arm === 'pan' && T >= m.sp) { note('s', aim); m.sp = T + A.trick.rest; } else leap(m, T); }
    else if (!m.k && ready && !foe.safe) {
      const s = moveOf(sc.arm, 's')!; const h = moveOf(sc.arm, 'h')!; const hr = away(h) ? rangeOf(h) : h.reach + (h.wild ? 1.6 : (h.step ?? 0) > 5 ? 1.4 : h.step ? 0.8 : 0.2); const lob = (h.shot?.g ?? 0) > 10; const land = (r: number) => inside(sc.g, m.x + Math.cos(aim) * r, m.y + Math.sin(aim) * r); const crowd = sc.foes.filter((f) => (f.x - m.x) ** 2 + (f.y - m.y) ** 2 < 4.4).length;
      const far = away(s) ? rangeOf(s) : s.wild ? 5.2 : s.ghost ? 3.9 : sc.arm === 'umb' ? 1.3 : s.guard ? 0 : s.reach * 0.92; const good = s.guard ? foe.weak === false && D < 1.7 && d.chance(0.25) : D < far && (sc.arm === 'bang' ? crowd > 1 || D < 1.4 : sc.arm === 'umb' ? d.chance(0.3) : s.wild ? D > 1.6 && land(Math.min(6, D + 2.6)) : s.ghost ? D > 1.3 && land(3.4) : !s.pull || D > 2 || !!s.zone);
      if (full && can && (full.zone && full.zone.way !== 'line' && !full.zone.far ? D < full.zone.r : full.reach ? D < full.reach + 1.2 : D < rangeOf(full)) && d.chance(sk.hard * (foe.weak ? 0.9 : crowd > 1 ? 0.75 : 0.5))) { begin(m, sc.arm, 'c', T, aim); m.cu = T + chargeMs(sc.arm) + 40; }
      else if (T >= m.sp && good && d.chance(sk.trick * 0.4)) { note('s', aim); m.sp = T + A.trick.rest * (sc.level === 'hard' ? 1.05 : 1.5); rest(lenOf(s)); }
      else if (D < hr && (!lob || D > 2.6) && (!h.wild || land(D + 1.6)) && d.chance(sk.hard * (foe.weak || foe.hp < 40 || e.d < 1.4 ? 0.7 : 0.22))) { begin(m, sc.arm, 'c', T, aim); m.cu = T + d.int(150, sc.level === 'easy' ? 700 : 520); }
      else if (D < (shooter ? 4.9 : one.reach + 0.15)) { note('1', aim); rest(lenOf(one)); }
      else if (!shooter && D > 1.5 && D < 3.2 && inside(sc.g, foe.x, foe.y) && !holeOn(sc.g, m.x, m.y, foe.x, foe.y) && d.chance(0.02 + sk.hard * 0.05)) leap(m, T);
    }
    if (!m.k && !m.air && D < 3.5 && !food) { const t = wrap(dir - m.a); m.a = wrap(m.a + Math.sign(t) * Math.min(Math.abs(t), 0.45)); }
  }
  let fell = false; const was = m.k; const on = (h: Happen) => { if (h === 'fell') fell = true; }; stepBody(m, sc.g, sc.arm, go, T + STEP / 2, STEP / 2, true, on); if (!fell) stepBody(m, sc.g, sc.arm, go, T + STEP, STEP / 2, true, on); m.t = T + STEP;
  // 저절로 이어진 동작 (빙글빙글 · 엉덩방아)
  if (m.k && m.k !== was && !'cd'.includes(m.k) && !acts.some((a) => a.k === m.k)) acts.push({ k: m.k, t: Math.round(m.kt), x: m.x, y: m.y, a: m.a, c: 0, m: 0 });
  m.rng = Math.floor(d.num() * 4294967295) >>> 0; return { acts, fell };
}

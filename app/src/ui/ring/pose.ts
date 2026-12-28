// 으라차차 링에서 사람이 취하는 몸짓: 무엇을 한 지 얼마나 됐나 → 손 · 발 · 무기 · 몸이 기운 만큼. 그림만 정하고, 맞고 안 맞고는 engine/ring 이 안다.
import { moveOf, type ArmId } from '../../engine/ring/arms';
import { S_AIR, S_CHARGE, S_DIVE, S_DOWN, S_GLIDE, S_GUARD, S_HANG, S_HELD, S_STUN } from '../../engine/ring/line';
import type { Seen } from '../../engine/ring/run';
import type { V3 } from '../tank/gl';

export interface Pose { /** 몸: 제자리 돌기 · 앞뒤로 눕기(뒤로 +) · 옆으로 · 위로 · 납작 */ spin: number; lean: number; roll: number; up: number; flat: number; /** 손 둘 (오른손은 −y) */ R: V3; L: V3; /** 무기: 옆으로 · 위로 */ gw: number; gp: number; /** 우산을 폈나 */ open: boolean; /** 발 둘의 앞뒤 · 위 */ fr: [number, number]; fl: [number, number]; /** 얼굴이 도는 만큼 */ tw: number }
const ease = (t: number) => { const q = Math.max(0, Math.min(1, t)); return q * q * (3 - 2 * q); }; const mix = (a: number, b: number, t: number) => a + (b - a) * ease(t);
type Kind = 'right' | 'left' | 'chop' | 'poke' | 'jab' | 'jabL' | 'both' | 'upper' | 'spin' | 'toss' | 'lift' | 'tackle' | 'shield' | 'float' | 'none';
const KIND: Record<ArmId, Record<string, Kind>> = {
  bang: { 1: 'right', 2: 'left', 3: 'chop', h: 'chop', s: 'spin', t: 'spin', u: 'spin', v: 'spin' }, hand: { 1: 'right', 2: 'left', 3: 'chop', h: 'poke', s: 'poke' }, spring: { 1: 'jab', 2: 'jabL', 3: 'both', h: 'upper', s: 'jab' }, pan: { 1: 'right', 2: 'left', 3: 'chop', h: 'right', s: 'none' },
  fan: { 1: 'right', 2: 'left', 3: 'right', h: 'chop', s: 'left' }, gyul: { 1: 'toss', 2: 'toss', 3: 'toss', h: 'toss', s: 'spin' }, ssireum: { 1: 'jab', 2: 'jabL', 3: 'both', h: 'tackle', s: 'lift' }, umb: { 1: 'poke', 2: 'poke', 3: 'right', h: 'shield', s: 'float' },
};
export function poseOf(s: Seen, T: number, t: number, bob: number): Pose {
  const run = Math.min(1, s.v / 3.4); const sw = Math.sin(bob); const p: Pose = { spin: 0, lean: -0.1 * run, roll: 0, up: Math.abs(Math.cos(bob)) * 0.06 * run + Math.sin(t / 420) * 0.012, flat: 1, R: [0.24 - 0.18 * sw * run, -0.4, 0.74], L: [0.24 + 0.18 * sw * run, 0.4, 0.74], gw: 0.1, gp: 0.95 + 0.1 * sw * run, open: false, fr: [0.24 * sw * run, Math.max(0, sw) * 0.14 * run], fl: [-0.24 * sw * run, Math.max(0, -sw) * 0.14 * run], tw: 0 };
  if (s.arm === 'spring' || s.arm === 'ssireum') { p.gp = 0.1; p.R = [0.34 - 0.12 * sw * run, -0.32, 0.84]; p.L = [0.34 + 0.12 * sw * run, 0.32, 0.84]; } if (s.arm === 'gyul') { p.gp = 0.2; p.L = [0.26, 0.42, 0.72]; }
  if (s.s === S_DOWN) return { ...p, lean: 1.45, up: 0.3, R: [0, -0.62, 0.95], L: [0, 0.62, 0.95], gp: 0.2, gw: -0.9, fr: [0.1, 0.05], fl: [-0.05, 0], tw: 0.35 };
  if (s.s === S_HELD) return { ...p, lean: 1.5, up: 0.15, R: [0.1 + 0.1 * Math.sin(t / 50), -0.6, 0.9], L: [0.1 - 0.1 * Math.sin(t / 50), 0.6, 0.9], fr: [0.16 * Math.sin(t / 60), 0.05], fl: [-0.16 * Math.sin(t / 60), 0.05], gp: 0.3, tw: 0.2 };
  if (s.s === S_HANG) return { ...p, lean: 0.12 * Math.sin(t / 130), up: 0.05, R: [0.42, -0.24, 1.18], L: [0.42, 0.24, 1.18], gp: -1.2, fr: [0.16 * Math.sin(t / 90), 0.02], fl: [-0.16 * Math.sin(t / 90), 0.02] };
  if (s.s === S_STUN) { const f = Math.sin(t / 45); if (s.fly || s.z > 0.25) return { ...p, lean: 0.75 + Math.sin(t / 130) * 0.5, roll: Math.sin(t / 95) * 0.6, up: 0.1, R: [0.1 + 0.2 * f, -0.58, 0.95 + 0.2 * f], L: [0.1 - 0.2 * f, 0.58, 0.95 - 0.2 * f], gp: 0.6 + f * 0.7, gw: -0.8, fr: [0.24 * f, 0.1], fl: [-0.24 * f, 0.1], tw: Math.sin(t / 95) * 0.7 }; return { ...p, lean: 0.36, R: [0.02, -0.55, 0.8], L: [0.02, 0.55, 0.8], gp: 0.4, gw: -0.7, flat: 0.94, tw: Math.sin(t / 40) * 0.12 }; }
  if (s.s === S_DIVE || s.k === 'd') return { ...p, lean: 0.5, up: 0, R: [0.1, -0.5, 1.15], L: [0.1, 0.5, 1.15], gp: 1.7, fr: [0.4, 0.14], fl: [0.4, 0.14] }; if (s.k === 'a') { const q = Math.min(1, Math.max(0, (T - s.kt) / 330)); return { ...p, lean: 0.32, up: -0.12 * (1 - q), flat: 0.76 + 0.24 * ease(q), R: [0.2, -0.5, 0.9], L: [0.2, 0.5, 0.9], gp: 1.5, fr: [0.34, 0], fl: [0.34, 0] }; }
  if (s.s === S_GUARD) return { ...p, lean: 0.08, flat: 0.95, R: [0.5, -0.04, 0.8], L: [0.42, 0.3, 0.8], gw: 0, gp: 1.35, fr: [-0.14, 0], fl: [0.14, 0] };
  if (s.s === S_GLIDE) return { ...p, R: [0.12, -0.14, 1.5], L: [0.12, 0.16, 1.4], gp: 1.52, open: true, fr: [0.08 * Math.sin(t / 160), 0.05], fl: [-0.08 * Math.sin(t / 160), 0.08], roll: Math.sin(t / 300) * 0.08 };
  const m = s.k ? moveOf(s.arm, s.k) : null; const q = T - s.kt;
  if (s.s === S_CHARGE || s.k === 'c') { const c = s.c; const j = Math.sin(t / 22) * 0.03 * c; const k = KIND[s.arm].h; if (k === 'chop') return { ...p, lean: 0.14 + 0.1 * c, R: [-0.05, -0.2, 1.35 + j], L: [-0.02, 0.18, 1.3], gp: 2 + 0.4 * c + j, gw: 0, fr: [0.18, 0], fl: [-0.16, 0] }; if (k === 'right') return { ...p, spin: -0.3 - 0.4 * c, R: [-0.05, -0.5, 0.95 + j], L: [0, -0.3, 0.95], gp: 0.35, gw: -1.5 - 0.5 * c, fr: [0.18, 0], fl: [-0.16, 0] }; return { ...p, lean: 0.1, spin: -0.25, R: [-0.2 - 0.12 * c, -0.36, 0.86 + j], L: [0.36, 0.26, 0.86], gp: 0.1, gw: 0, fr: [0.2, 0], fl: [-0.2, 0] }; }
  if (m && q >= 0 && q < m.wind + m.live + m.rest) {
    const w = m.wind ? q / m.wind : 1; const h = (q - m.wind) / m.live; const r = (q - m.wind - m.live) / Math.max(1, m.rest); const big = s.k === 'h' || s.k === '3' ? 1 : 0.75; const on = (a: number, b: number, back: number) => (w < 1 ? mix(0, 1, w * 1.3) * a : h < 1 ? mix(a, b, h * 1.15) : mix(b, back, r)); const kind = KIND[s.arm][s.k] ?? 'none'; const o = { ...p, up: 0, fr: [0.2, 0] as [number, number], fl: [-0.2, 0] as [number, number] };
    const sweep = (a: number, b: number) => { const g = on(a, b, b * 0.3); return { ...o, spin: g * 0.32, lean: h > 0 && r < 0.3 ? -0.12 : 0.04, R: [0.46 * Math.cos(g * 0.6), -0.14 + 0.46 * Math.sin(g * 0.6), 0.84] as V3, L: [0.26, 0.34, 0.82] as V3, gw: g * 0.75, gp: 0.12 }; };
    switch (kind) {
      case 'right': return sweep(-2 * big, 1.7 * big); case 'left': return sweep(1.9 * big, -1.8 * big);
      case 'chop': { const g = w < 1 ? mix(0.95, 2.35, w * 1.25) : h < 1 ? mix(2.35, -0.42, h * 1.4) : mix(-0.42, 0.9, Math.max(0, r - 0.35) * 1.6); return { ...o, lean: w < 1 ? 0.2 * w : -0.24 * (1 - Math.max(0, r)), R: [0.32 + 0.14 * Math.cos(g), -0.1, 0.95 + 0.34 * Math.sin(g)], L: [0.3 + 0.12 * Math.cos(g), 0.1, 0.9 + 0.32 * Math.sin(g)], gw: 0, gp: g, flat: h > 0.5 && r < 0.25 ? 0.93 : 1 }; }
      case 'poke': { const far = s.k === 's' ? 1.05 : 0.78; const x = w < 1 ? mix(0.2, -0.2, w) : h < 1 ? mix(-0.2, far, h * 1.8) : mix(far, 0.2, r * (s.k === 's' ? 2.4 : 1)); return { ...o, lean: -0.16 * Math.max(0, x), R: [x, -0.16, 0.86], L: [Math.max(0.1, x - 0.3), 0.18, 0.8], gw: 0.06, gp: 0.05, open: false }; }
      case 'jab': case 'jabL': case 'both': { const x = w < 1 ? mix(0.3, 0.02, w) : h < 1 ? mix(0.02, 0.92, h * 1.9) : mix(0.92, 0.32, r * 1.2); const y = kind === 'jabL' ? 1 : -1; const go: V3 = [x, 0.14 * y, 0.9]; const st: V3 = [0.26, -0.3 * y, 0.86]; return { ...o, spin: -y * 0.4 * (x - 0.3) * (kind === 'both' ? 0 : -1), lean: -0.14 * x, R: kind === 'both' ? [x, -0.2, 0.86] : y < 0 ? go : st, L: kind === 'both' ? [x, 0.2, 0.86] : y > 0 ? go : st, gw: 0, gp: 0 }; }
      case 'upper': { const g = w < 1 ? mix(0, -1, w) : h < 1 ? mix(-1, 1.45, h * 1.4) : mix(1.45, 0.2, r); return { ...o, flat: w < 1 ? 1 - 0.14 * w : 1.06, up: h > 0 && r < 0.4 ? 0.12 : 0, R: [0.5 * Math.cos(g * 0.8), -0.12, 0.9 + 0.55 * Math.sin(g)], L: [0.2, 0.34, 0.84], gw: 0, gp: g }; }
      case 'spin': { const a = (T / 95) % (Math.PI * 2); return { ...o, spin: s.arm === 'gyul' && w < 0.4 ? 0 : a, lean: 0, R: [0.4, -0.3, 0.85], L: [0.36, -0.05, 0.85], gw: 0.1, gp: 0.05, tw: 0 }; }
      case 'toss': { const g = w < 1 ? mix(0.4, 2.3, w) : h < 1 ? mix(2.3, -0.3, h * 1.8) : mix(-0.3, 0.2, r); return { ...o, spin: w < 1 ? -0.3 * w : 0.2, lean: w < 1 ? 0.12 : -0.14, R: [0.1 + 0.46 * Math.cos(g), -0.3, 0.92 + 0.42 * Math.sin(g)], L: p.L, gp: 0.2, gw: 0 }; }
      case 'tackle': return { ...o, spin: 0.5, lean: w < 1 ? 0.12 : -0.42 * (1 - Math.max(0, r)), flat: 0.94, R: [0.28, -0.24, 0.72], L: [0.2, 0.34, 0.66], fr: [0.3 * Math.sin(t / 45), 0.05], fl: [-0.3 * Math.sin(t / 45), 0.05] };
      case 'lift': { const g = w < 1 ? 0 : h < 1 ? mix(0, 0.5, h) : r < 0.75 ? mix(0.5, 1.5, r * 3) : mix(1.5, 0.1, (r - 0.75) * 4.5); return { ...o, lean: g > 1 ? 0.12 : -0.1, R: [0.52 * Math.cos(g), -0.26, 0.86 + 0.62 * Math.sin(g)], L: [0.52 * Math.cos(g), 0.26, 0.86 + 0.62 * Math.sin(g)], gp: g, gw: 0 }; }
      case 'shield': { const x = w < 1 ? mix(0.2, -0.05, w) : h < 1 ? mix(-0.05, 0.62, h * 1.8) : mix(0.62, 0.24, r); return { ...o, lean: -0.1, R: [x, -0.08, 0.86], L: [Math.max(0.1, x - 0.2), 0.2, 0.8], gw: 0, gp: 0.02, open: w >= 0.7 && r < 0.75 }; }
      case 'float': return { ...o, R: [0.12, -0.12, 1.45], L: [0.12, 0.16, 1.35], gp: 1.52, open: w > 0.4, flat: 1.08 };
      default: return o;
    }
  }
  if (s.s === S_AIR || s.z > 0.12) return { ...p, lean: 0.06, up: 0, R: [0.12, -0.5, 1.02], L: [0.12, 0.5, 1.02], gp: 1.2, fr: [0.18, 0.12], fl: [-0.14, 0.02] };
  return p;
}

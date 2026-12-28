// 으라차차 링의 링 다섯. 모두 하늘에 떠 있고 바닥 높이는 0 이다. 가운데가 (0, 0).
export type RingId = 'sand' | 'rope' | 'ice' | 'disc' | 'donut';
export interface RingKind { id: RingId; name: string; emoji: string; text: string }
export const RINGS: RingKind[] = [
  { id: 'sand', name: '모래 씨름판', emoji: '🏖️', text: '둥글고 평평한 기본 링' },
  { id: 'rope', name: '고무줄 링', emoji: '🥅', text: '줄에 닿으면 튕겨요. 아주 세게 맞으면 넘어가요' },
  { id: 'ice', name: '꽁꽁 빙판', emoji: '🧊', text: '미끄러워서 멈추기 어려워요' },
  { id: 'disc', name: '빙글 레코드', emoji: '💿', text: '바닥이 이쪽저쪽으로 돌아요' },
  { id: 'donut', name: '왕도넛', emoji: '🍩', text: '가운데에도 구멍이 있어요' },
];
export const ringKind = (id: string): RingKind => RINGS.find((r) => r.id === id) ?? RINGS[0];
export interface Ring { id: RingId; /** 바깥 크기 · 가운데 구멍 */ R: number; r0: number; /** 고무줄이 없는 귀퉁이 */ gap: number }
export function ringOf(id: string, players: number): Ring {
  const n = Math.max(2, Math.min(8, players)); const k = ringKind(id).id; if (k === 'rope') return { id: k, R: 3.9 + 0.36 * n, r0: 0, gap: 1.5 }; if (k === 'donut') return { id: k, R: 4.9 + 0.42 * n, r0: 1.45 + 0.07 * n, gap: 0 };
  return { id: k, R: (k === 'ice' ? 4.6 : k === 'disc' ? 4.5 : 4.3) + 0.42 * n, r0: 0, gap: 0 };
}
/** 가장 가까운 끝까지 얼마나 남았나 (밖이면 −) 와 그 끝이 있는 쪽 */
export function edgeOf(g: Ring, x: number, y: number): { d: number; nx: number; ny: number } {
  if (g.id === 'rope') { const dx = g.R - Math.abs(x); const dy = g.R - Math.abs(y); return dx < dy ? { d: dx, nx: Math.sign(x) || 1, ny: 0 } : { d: dy, nx: 0, ny: Math.sign(y) || 1 }; }
  const p = Math.sqrt(x * x + y * y); const ux = p > 1e-6 ? x / p : 1; const uy = p > 1e-6 ? y / p : 0; const out = g.R - p; if (g.r0 && p - g.r0 < out) return { d: p - g.r0, nx: -ux, ny: -uy }; return { d: out, nx: ux, ny: uy };
}
export const inside = (g: Ring, x: number, y: number): boolean => edgeOf(g, x, y).d > 0;
/** 바닥이 도는 빠르기 (라디안 / 초) 와 지금까지 돈 각도 (그림용) */
const TURN = 26_000; const SPIN = 0.5;
export const spinOf = (g: Ring, T: number): number => (g.id === 'disc' && T > 0 ? SPIN * Math.sin((T / TURN) * Math.PI * 2) : 0);
export const turned = (g: Ring, T: number): number => (g.id === 'disc' && T > 0 ? ((SPIN * TURN) / 1000 / (Math.PI * 2)) * (1 - Math.cos((T / TURN) * Math.PI * 2)) : 0);
/** 나오는 자리 i / n */
export function spotOf(g: Ring, i: number, n: number, turn = 0): { x: number; y: number } { const a = ((i + 0.5) / Math.max(1, n)) * Math.PI * 2 + turn; const r = g.r0 ? (g.R + g.r0) / 2 : g.R * 0.62; return { x: Math.round(Math.cos(a) * r * 100) / 100, y: Math.round(Math.sin(a) * r * 100) / 100 }; }
/** a 에서 b 로 곧장 가면 가운데 구멍에 빠지나 */
export function holeOn(g: Ring, ax: number, ay: number, bx: number, by: number): boolean { if (!g.r0) return false; const dx = bx - ax; const dy = by - ay; const L = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)); const x = ax + dx * t; const y = ay + dy * t; return x * x + y * y < (g.r0 + 0.35) ** 2; }

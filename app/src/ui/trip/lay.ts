// 온 가족 말판 여행: 칸이 지도 어디에 놓이나. 고장마다 가로 RW 세로 RH 인 그림 한 장이 옆으로 이어진다.
import type { Board, Spot } from '../../engine/trip/map';

export const RW = 980; export const RH = 720;
export interface Pt { x: number; y: number }
const base = (r: number, u: number, goal: boolean): Pt => (goal ? { x: r * RW + 80 + u * 640, y: RH * 0.56 - 95 * Math.sin(u * Math.PI * 0.9) } : { x: r * RW + 70 + u * (RW - 70), y: RH * 0.56 + 138 * Math.sin(u * Math.PI * 2) * (r % 2 ? 1 : -1) });
/** 칸마다의 자리 (지도 전체의 좌표) */
export function layOf(b: Board): Pt[] {
  const last = b.lands.length - 1;
  return b.spots.map((s: Spot) => {
    const p = base(s.r, s.u, s.r === last); if (!s.b) return p;
    // 갈래 길: 빠른 길은 위로 조금, 구경 길은 아래로 크게 돈다
    const lane = b.spots.filter((x) => x.r === s.r && x.b === s.b); const at = (lane.indexOf(s) + 1) / (lane.length + 1); const up = s.r % 2 ? 1 : -1; const k = Math.sin(at * Math.PI);
    return { x: p.x, y: p.y + (s.b === 1 ? 74 * k * up : -128 * k * up) };
  });
}
const made = new WeakMap<Board, Pt[]>();
export const ptsOf = (b: Board): Pt[] => { let p = made.get(b); if (!p) { p = layOf(b); made.set(b, p); } return p; };

// 🖍️ 그림 맞히기: 선을 캔버스에 그린다. 판은 0 ~ 1000 칸 네모이고, 화면 가운데에 가장 크게 놓는다.
import { COLORS, WIDTHS, type Line } from '../../engine/mini/ink';

type G = CanvasRenderingContext2D;
export interface Box { x: number; y: number; s: number }
export const boxOf = (w: number, h: number): Box => { const s = Math.max(1, Math.min(w, h)); return { x: (w - s) / 2, y: (h - s) / 2, s }; };

/** 도화지 */
export function paper(g: G, b: Box) {
  g.fillStyle = '#fffdf7'; g.beginPath(); g.roundRect?.(b.x, b.y, b.s, b.s, 14); if (!g.roundRect) g.rect(b.x, b.y, b.s, b.s); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.05)'; g.lineWidth = 1; g.beginPath(); for (let i = 1; i < 10; i++) { const v = (b.s * i) / 10; g.moveTo(b.x + v, b.y + 6); g.lineTo(b.x + v, b.y + b.s - 6); g.moveTo(b.x + 6, b.y + v); g.lineTo(b.x + b.s - 6, b.y + v); } g.stroke();
}
/** 점 upto 개까지 그린다. 점 사이는 둥글게 잇는다. mono 면 모두 까맣게 (돌발 규칙 「연필 하나로」) */
export function drawLines(g: G, b: Box, lines: Line[], upto = Infinity, mono = false): [number, number] | null {
  let left = upto; let tip: [number, number] | null = null; const k = b.s / 1000; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const l of lines) {
    if (left <= 0) break; const n = Math.min(l.pts.length, Math.ceil(left)); left -= l.pts.length; if (!n) continue;
    const at = (i: number): [number, number] => [b.x + l.pts[i][0] * k, b.y + l.pts[i][1] * k];
    g.strokeStyle = mono ? COLORS[0] : COLORS[l.c] ?? COLORS[0]; g.lineWidth = (WIDTHS[l.w] ?? WIDTHS[0]) * k; g.beginPath(); const a = at(0); g.moveTo(a[0], a[1]); tip = a;
    if (n === 1) g.lineTo(a[0] + 0.01, a[1]);
    for (let i = 1; i < n; i++) { const c = at(i); if (i < n - 1) { const d = at(i + 1); const sharp = l.pts.length < 12; if (sharp) g.lineTo(c[0], c[1]); else g.quadraticCurveTo(c[0], c[1], (c[0] + d[0]) / 2, (c[1] + d[1]) / 2); } else g.lineTo(c[0], c[1]); tip = c; }
    g.stroke();
  }
  return tip;
}

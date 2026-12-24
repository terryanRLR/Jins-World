// 카트 화면의 눈: 바닥 위의 점을 화면으로 옮긴다. 라이브러리 없이 캔버스 2D 로 입체처럼 그린다.
// 고개를 숙이는 대신 지평선 높이만 정해서, 기둥은 늘 곧게 서고 셈이 가볍다.
export type G = CanvasRenderingContext2D;
export interface Eye { x: number; y: number; z: number; cos: number; sin: number; f: number; cx: number; hy: number; w: number; h: number }
export type P3 = [number, number, number];
/** 이보다 가까운 것은 자른다 (m) */
export const NEAR = 0.5;

/** 내 카트(x, y)를 뒤에서 본다. 카트가 화면 높이의 low 쯤에 오도록 눈높이를 맞춘다 */
export function makeEye(x: number, y: number, dir: number, w: number, h: number, back = 6.9): Eye {
  const tall = h > w; const f = Math.min(w * 1.02, h * 1.2); const sky = tall ? 0.31 : 0.33; const low = tall ? 0.64 : 0.8;
  const cos = Math.cos(dir); const sin = Math.sin(dir); return { x: x - cos * back, y: y - sin * back, z: Math.min(4.6, Math.max(1.9, ((low - sky) * h * back) / f)), cos, sin, f, cx: w / 2, hy: h * sky, w, h };
}
/** 눈에서 앞으로의 거리 */
export const depthOf = (e: Eye, x: number, y: number): number => (x - e.x) * e.cos + (y - e.y) * e.sin;
export const sideOf = (e: Eye, x: number, y: number): number => (x - e.x) * e.sin - (y - e.y) * e.cos;
export const sxOf = (e: Eye, side: number, depth: number): number => e.cx + (e.f * side) / depth;
export const syOf = (e: Eye, z: number, depth: number): number => e.hy + (e.f * (e.z - z)) / depth;

/** 면 하나를 칠한다. 눈 뒤로 넘어간 곳은 잘라 낸다 */
export function face(g: G, e: Eye, pts: P3[], color: string | null, line?: string, lw = 1): void {
  const d = pts.map((p) => depthOf(e, p[0], p[1])); if (d.every((v) => v < NEAR)) return; const out: [number, number][] = [];
  const put = (s: number, z: number, q: number) => out.push([sxOf(e, s, q), syOf(e, z, q)]);
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length; const a = pts[i]; const b = pts[j]; const sa = sideOf(e, a[0], a[1]); if (d[i] >= NEAR) put(sa, a[2], d[i]);
    if (d[i] >= NEAR !== d[j] >= NEAR) { const t = (NEAR - d[i]) / (d[j] - d[i]); const sb = sideOf(e, b[0], b[1]); put(sa + (sb - sa) * t, a[2] + (b[2] - a[2]) * t, NEAR); }
  }
  if (out.length < 2) return; g.beginPath(); out.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (color) { g.fillStyle = color; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); }
}

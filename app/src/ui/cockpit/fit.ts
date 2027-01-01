// 조종실의 자리: 배 · 명령 쪽지 · 단추들을 화면 어디에 얼마나 크게 놓을까 (그림도 네트워크도 모른다)
export interface Rect { x: number; y: number; w: number; h: number }
export interface Fit { wide: boolean; scene: Rect; card: Rect; panel: Rect; cells: Rect[]; /** 눕힌 화면에서 왼쪽 줄의 폭 */ side: number }
/** 단추 n 개를 화면 어디에 얼마나 크게 놓을까. 칸이 가장 덜 찌그러지는 줄 수를 고른다 */
export function fitDeck(w: number, h: number, n: number, head: { w: number; h: number } = { w: 0, h: 0 }): Fit {
  const wide = w > h; const pad = 7; let scene: Rect; let card: Rect; let panel: Rect; let side = 0;
  if (wide) { side = Math.round(Math.max(210, Math.min(w * 0.43, 520))); const ch = Math.round(Math.max(70, Math.min(124, h * 0.27))); scene = { x: 0, y: 0, w: side, h: h - ch - pad }; card = { x: pad, y: h - ch - pad, w: side - pad * 2, h: ch }; const top = head.w > 0 ? head.h + 5 : pad; panel = { x: side, y: top, w: w - side - pad, h: h - top - pad }; }
  else { const sh = Math.round(Math.max(96, Math.min(270, h * 0.31))); const ch = Math.round(Math.max(68, Math.min(118, h * 0.145))); scene = { x: 0, y: 0, w, h: sh }; card = { x: pad, y: sh, w: w - pad * 2, h: ch }; panel = { x: pad, y: sh + ch + pad + 3, w: w - pad * 2, h: h - sh - ch - pad * 2 - 3 }; }
  const m = Math.max(1, n); let best = { cols: 1, s: -1 }; for (let cols = 1; cols <= 4; cols++) { const rows = Math.ceil(m / cols); const cw = (panel.w - pad * (cols - 1)) / cols; const ch = (panel.h - pad * (rows - 1)) / rows; const s = Math.min(cw / 150, ch / 92) - (cols * rows - m) * 0.03; if (s > best.s) best = { cols, s }; }
  const { cols } = best; const rows = Math.ceil(m / cols); const ch = Math.min(w > 600 && h > 600 ? 230 : 170, (panel.h - pad * (rows - 1)) / rows); const y0 = panel.y + Math.max(0, (panel.h - ch * rows - pad * (rows - 1)) / 2);
  // 마지막 줄이 모자라면 그 줄은 넓게 편다
  const cells = Array.from({ length: n }, (_, i): Rect => { const r = Math.floor(i / cols); const k = r === rows - 1 ? n - r * cols : cols; const cw = (panel.w - pad * (k - 1)) / k; return { x: panel.x + (i - r * cols) * (cw + pad), y: y0 + r * (ch + pad), w: cw, h: ch }; });
  return { wide, scene, card, panel, cells, side };
}
/** 단추 칸 안에서 누르는 곳 (칸마다 아래쪽 절반) */
export const padOf = (r: Rect): Rect => { const m = Math.min(8, r.w * 0.05); const top = r.h * (r.h < 74 ? 0.42 : 0.4); return { x: r.x + m, y: r.y + top, w: r.w - m * 2, h: r.h - top - m }; };

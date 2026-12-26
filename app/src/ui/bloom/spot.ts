// 꽃밭을 화면 어디에 얼마나 크게 놓을까. 넓은 화면에서는 방 위쪽 단추(나가기 · 설정 …)가 오른쪽 위 구석에 떠 있어서, 그 밑에 꽃밭이 깔리지 않게 비킨다.
export interface Spot { s: number; x0: number; y0: number }
/** head: 오른쪽 위 구석에서 단추가 덮는 폭과 높이 (없으면 0) */
export function spot(w: number, h: number, cols: number, rows: number, head: { w: number; h: number }): Spot {
  const wide = w > h; const covered = wide && head.w > 0 && head.h > 0;
  const fit = (left: number, right: number, top: number, foot: number, lean: number): Spot => { const s = Math.floor(Math.min((w - left - right) / cols, (h - top - foot) / rows) * 2) / 2; return { s, x0: Math.round(left + (w - left - right - s * cols) / 2), y0: Math.round(top + Math.max(0, (h - top - foot - s * rows) * lean)) }; };
  if (!wide) return fit(7, 7, 46, 158, 0.35);
  const side = Math.min(190, w * 0.2) + 7; if (!covered) return fit(side, side, 8, 8, 0.5);
  // 단추 왼쪽에 통째로 놓거나, 단추 아래에 놓거나. 꽃밭이 더 커지는 쪽으로
  const beside = fit(Math.min(150, side), head.w + 10, 8, 8, 0.5); const below = fit(side, side, head.h + 10, 8, 0.5); return beside.s >= below.s ? beside : below;
}

// 자리의 화면 위치 (던지기 · 리액션 · 입장 효과 · 불 끄기가 쓴다).
// 옆으로 넘기는 줄(.seat-strip) 안에서 안 보이는 사람은 줄 끝에 있는 것으로 친다: 효과가 화면 밖에서 나지 않게.
export function seatBox(seat: string, inner?: string): { left: number; top: number; width: number; height: number } | null {
  const el = document.getElementById(`seat-${seat}`);
  if (!el) return null;
  const b = ((inner && el.querySelector(inner)) || el).getBoundingClientRect();
  const row = el.closest('.seat-strip')?.getBoundingClientRect();
  if (!row || !row.width) return b;
  const left = Math.min(Math.max(b.left, row.left), Math.max(row.left, row.right - b.width));
  return { left, top: b.top, width: b.width, height: b.height };
}

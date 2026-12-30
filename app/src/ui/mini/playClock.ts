// 놀이 시계: 폰에서 혼자 도는 미니게임(운석 · 블록 · 스톱워치 …)이 performance.now() · setTimeout 대신 쓴다.
// 쉬는 시간(engine/pause.ts)이면 서고, 다시 시작하면 멈췄던 곳부터 간다. 새 미니게임도 꼭 이것을 쓴다.
// 돌발 규칙 「1.5배 빠르게」면 시계가 그만큼 빨리 간다 (setPace).
/** 진짜 시각 mark 에 놀이 시각이 base 였고, 그때부터 rate 배로 간다 */
let base = 0; let mark = 0; let rate = 1;
let stopAt: number | null = null;
/** 멈출 때의 게임 시계. 다시 시작할 때 그동안 흐른 만큼만 더해서 심판 시계와 어긋나지 않게 한다 */
let stopGame = 0;
/** 시계는 뒤로 안 간다 */
let floor = -Infinity;

const play = (t: number) => base + (t - mark) * rate;
/** 지금 놀이 시각 (ms) */
export const playNow = (): number => stopAt ?? Math.max(floor, play(performance.now()));
/** requestAnimationFrame 이 준 시각을 놀이 시각으로 */
export const toPlay = (t: number): number => stopAt ?? Math.max(floor, play(t));
export const isStopped = (): boolean => stopAt !== null;
/** 누른 일(e.timeStamp)이 생기고 지난 ms. 화면이 버벅여 늦게 받은 만큼을 빼려고 쓴다. 다른 시계로 적는 브라우저면 0 */
export const sinceTouch = (stamp: number | undefined): number => { const d = stamp ? performance.now() - stamp : 0; return d > 0 && d < 400 ? d : 0; };

/** 놀이 시계의 빠르기를 바꾼다. 지금 시각은 그대로, 여기서부터 k 배로 간다 */
export function setPace(k: number): void {
  if (k === rate) return;
  if (stopAt === null) { const t = performance.now(); base = play(t); mark = t; }
  rate = k;
}
export const pace = (): number => rate;

/** 놀이 시계를 세우거나 다시 간다. game 은 그 순간의 게임 시계 (세울 때는 서기 바로 전 값) */
export function stopPlay(on: boolean, game: number): void {
  if (on === isStopped()) return;
  if (on) { stopAt = playNow(); stopGame = game; return; }
  floor = stopAt!; base = stopAt! + (game - stopGame) * rate; mark = performance.now(); stopAt = null;
}

export interface Later { id: ReturnType<typeof setTimeout> | 0 }
/** 놀이 시계로 ms 뒤에 한 번. 쉬는 동안은 기다린다 */
export function playLater(fn: () => void, ms: number): Later {
  const at = playNow() + Math.max(0, ms); const h: Later = { id: 0 };
  const go = () => {
    const left = at - playNow();
    if (isStopped()) h.id = setTimeout(go, 100); else if (left > 4) h.id = setTimeout(go, left / rate); else { h.id = 0; fn(); }
  };
  h.id = setTimeout(go, Math.max(0, ms) / rate);
  return h;
}
export const stopLater = (h: Later | null | undefined): void => { if (h?.id) clearTimeout(h.id); };

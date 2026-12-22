// 화면 모드: 세로(폰) · 가로(컴퓨터 · 태블릿 · 폰 가로). 설정 「화면」은 자동 · 세로 · 가로.
// 가로면 <html> 에 wide 를 붙이고, 게임 화면은 왼쪽(테이블) · 오른쪽(내 조작 · 손패) 두 칸이 된다 (styles.css).
// 키가 낮은 가로(폰을 눕힌 것)는 short 도 붙여서 조금 작게 그린다.
import { loadSettings, type Layout } from '../profile/store';

export const LAYOUT_LABEL: Record<Layout, string> = { auto: '🔄 자동', tall: '📱 세로', wide: '🖥 가로' };
export const LAYOUTS: Layout[] = ['auto', 'tall', 'wide'];

/** 자동일 때 가로로 볼 만큼 넓은지: 옆으로 긴 화면이면서 폭 700 이상 */
export const WIDE_MIN = 700;
export const SHORT_MAX = 520;

export function isWide(layout: Layout, w: number, h: number): boolean {
  if (layout === 'wide') return true;
  if (layout === 'tall') return false;
  return w >= WIDE_MIN && w > h;
}

export function isShort(w: number, h: number): boolean {
  return h < SHORT_MAX && w > h;
}

/** 가로 · 세로가 바뀌면 window 에 나는 신호 */
export const LAYOUT_EVENT = 'jw-layout';

let current: Layout = 'auto';
let listening = false;

function paint() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const wide = isWide(current, w, h);
  const el = document.documentElement;
  const was = el.classList.contains('wide');
  el.classList.toggle('wide', wide);
  el.classList.toggle('short', wide && isShort(w, h));
  if (was !== wide) window.dispatchEvent(new Event(LAYOUT_EVENT));
}

/** 설정이 바뀌면 다시 부른다. 처음 한 번은 main.tsx 에서 */
export function applyLayout(layout: Layout = loadSettings().layout ?? 'auto') {
  current = layout;
  if (typeof window === 'undefined') return;
  paint();
  if (!listening) {
    listening = true;
    window.addEventListener('resize', paint);
    window.addEventListener('orientationchange', paint);
  }
}

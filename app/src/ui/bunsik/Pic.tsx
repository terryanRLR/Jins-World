// 재료 · 음식 그림 하나를 글 옆에 놓는 작은 칸 (오늘의 메뉴 · 손에 든 것)
import { useLayoutEffect, useRef } from 'preact/hooks';
import { paintThing } from './food';

export function Pic(props: { h: string; size?: number; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null); const size = props.size ?? 34;
  useLayoutEffect(() => { const c = ref.current; const g = c?.getContext?.('2d'); if (!c || !g) return; const k = Math.min(window.devicePixelRatio || 1, 2) * size; c.width = k; c.height = k; g.setTransform(k / 1.06, 0, 0, k / 1.06, k / 2, k / 2); paintThing(g, props.h); }, [props.h, size]);
  return <canvas ref={ref} class="bs-pic" style={{ width: `${size}px`, height: `${size}px` }} role={props.label ? 'img' : undefined} aria-label={props.label} aria-hidden={props.label ? undefined : 'true'} />;
}

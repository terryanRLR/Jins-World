// 카드 · 먹깨비 그림 하나를 글 옆에 놓는 작은 칸
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Card } from '../../engine/kong/data';
import { cardArt, foe, type G } from './art';

function Box(props: { size: number; of: string; paint: (g: G, k: number) => void; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null); const { size } = props;
  useLayoutEffect(() => { const c = ref.current; const g = c?.getContext?.('2d'); if (!c || !g) return; const k = Math.min(window.devicePixelRatio || 1, 2) * size; c.width = k; c.height = k; g.setTransform(1, 0, 0, 1, k / 2, k / 2); props.paint(g, k); }, [props.of, size]);
  return <canvas ref={ref} class="kg-pic" style={{ width: `${size}px`, height: `${size}px` }} role={props.label ? 'img' : undefined} aria-label={props.label} aria-hidden={props.label ? undefined : 'true'} />;
}
export const CardPic = (p: { c: Card; size?: number; label?: string }) => <Box size={p.size ?? 34} of={p.c} label={p.label} paint={(g, k) => { g.scale(k / 1.04, k / 1.04); cardArt(g, p.c); }} />;
export const FoePic = (p: { k: number; size?: number }) => <Box size={p.size ?? 44} of={`f${p.k}`} paint={(g, k) => { const R = [0.4, 0.31, 0.64, 0.43, 0.4, 0.5, 0.44, 1.25, 1.35, 1.65][p.k]; foe(g, p.k, (k * 0.36) / R, 0, k * 0.04, 1, 0, false, false, false); }} />;

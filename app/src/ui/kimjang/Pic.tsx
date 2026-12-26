// 단추와 글 사이에 넣는 작은 그림 (무기 · 도둑 · 배춧잎 · 장독)
import { useEffect, useRef } from 'preact/hooks';
import type { Arm, Kind } from '../../engine/kimjang/yard';
import { jar, paintArm, paintLeaf, paintThief } from './art';

export function Pic(p: { of: 'arm' | 'thief' | 'leaf' | 'jar'; id?: string; lv?: number; size?: number; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null); const size = p.size ?? 28;
  useEffect(() => { const c = ref.current; const g = c?.getContext?.('2d'); if (!c || !g) return; const k = Math.min(window.devicePixelRatio || 1, 2); c.width = size * k; c.height = size * k; g.setTransform(size * k, 0, 0, size * k, (size * k) / 2, (size * k) / 2); if (p.of === 'arm') paintArm(g, p.id as Arm, p.lv); else if (p.of === 'thief') paintThief(g, p.id as Kind); else if (p.of === 'leaf') paintLeaf(g); else { g.setTransform(1, 0, 0, 1, 0, 0); jar(g, (size * k) / 1.0, (size * k) / 2, (size * k) / 2); } }, [p.of, p.id, p.lv, size]);
  return <canvas ref={ref} class="kj-pic" style={{ width: `${size}px`, height: `${size}px` }} {...(p.label ? { role: 'img', 'aria-label': p.label } : { 'aria-hidden': true })} />;
}

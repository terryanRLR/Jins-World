// 🖍️ 도화지 둘 (이어 그리기): InkPad 는 이 폰에서만 그리다가 다 되면 한꺼번에 내고, InkView 는 받은 그림을 손으로 긋는 것처럼 틀어 준다.
// 선의 모양은 engine/mini/ink.ts, 붓질은 mini/drawArt.ts 를 그림 맞히기와 같이 쓴다.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { COLORS, COLOR_NAMES, LINES_MAX, LINE_MAX, inkPoints, inkSize, lineText, thin, type Line, type P } from '../engine/mini/ink';
import { buzz } from '../sound/sfx';
import * as S from '../sound/miniSound';
import { boxOf, drawLines, paper, type Box } from './mini/drawArt';
import { isStopped } from './mini/playClock';
import { Stage, fit, type Pointer } from './mini/Stage';

/** 그리던 것: 새로고침하거나 쉬는 시간이 와도 이어 그린다 */
const KEEP = 'jw-ink';
const drafts = new Map<string, string[]>();
export function draftOf(key: string): string[] {
  const m = drafts.get(key); if (m) return m;
  try { const v = JSON.parse(sessionStorage.getItem(KEEP) ?? 'null') as { key?: string; ink?: string[] } | null; if (v?.key === key && Array.isArray(v.ink)) return v.ink; } catch { /* 없어도 된다 */ } return [];
}
function keep(key: string, ink: string[]) { drafts.clear(); drafts.set(key, ink); try { sessionStorage.setItem(KEEP, JSON.stringify({ key, ink })); } catch { /* 없어도 된다 */ } }

export function InkPad(props: { id: string; max: number; label: string; onDone: (ink: string[]) => void }) {
  const { id, max } = props; const ink = useRef<string[]>(draftOf(id)); const lines = useRef<Line[]>(inkPoints(ink.current)); const pen = useRef<P[] | null>(null); const box = useRef<Box>({ x: 0, y: 0, s: 1 });
  const [tool, setTool] = useState({ c: 0, w: 0 }); const toolRef = useRef(tool); toolRef.current = tool; const [used, setUsed] = useState(inkSize(ink.current)); const dry = used >= max - 60 || ink.current.length >= LINES_MAX;
  const save = () => { keep(id, ink.current); setUsed(inkSize(ink.current)); };
  const lift = () => {
    const l = lines.current[lines.current.length - 1]; if (!pen.current || !l) return; pen.current = null; if (l.pts.length === 1) l.pts.push([Math.min(999, l.pts[0][0] + 3), l.pts[0][1]]);
    let t = lineText({ ...l, pts: thin(l.pts) }); const room = Math.min(LINE_MAX, max - inkSize(ink.current)); if (t.length > room) t = t.slice(0, 2 + Math.floor((room - 2) / 4) * 4);
    if (t.length < 6) { lines.current.pop(); return; } ink.current = [...ink.current, t]; save();
  };
  const point = (q: Pointer) => {
    if (isStopped()) { lift(); return; } const b = box.current; const v: P = [Math.max(0, Math.min(999, ((q.x - b.x) / b.s) * 1000)), Math.max(0, Math.min(999, ((q.y - b.y) / b.s) * 1000))];
    if (q.type === 'down') { if (pen.current) return; if (inkSize(ink.current) >= max - 60 || ink.current.length >= LINES_MAX) { S.near(); return; } const pts = [v]; pen.current = pts; lines.current.push({ ...toolRef.current, pts }); return; }
    if (!pen.current) return; if (q.type === 'up') { lift(); return; } const z = pen.current[pen.current.length - 1]; if (Math.hypot(v[0] - z[0], v[1] - z[1]) < 7) return; pen.current.push(v); if (pen.current.length > 900) lift();
  };
  const cut = (n: number) => { lift(); if (!ink.current.length) return; ink.current = ink.current.slice(0, n); lines.current = lines.current.slice(0, n); save(); S.flick(); buzz(10); };
  const draw = (g: CanvasRenderingContext2D, w: number, h: number) => { const b = boxOf(w, h); box.current = b; paper(g, b); g.save(); g.beginPath(); g.rect(b.x, b.y, b.s, b.s); g.clip(); drawLines(g, b, lines.current); g.restore(); };
  return (
    <>
      <Stage label={props.label} class="draw" step={() => {}} draw={draw} onPointer={point} />
      <div class="rl-tools">
        <div class="dw-colors" role="group" aria-label="색 고르기">{COLORS.map((c, i) => <button key={c} class={`dw-color${tool.c === i ? ' on' : ''}`} style={{ background: c }} aria-label={COLOR_NAMES[i]} aria-pressed={tool.c === i} onPointerDown={(e) => { e.preventDefault(); setTool((v) => ({ ...v, c: i })); S.pickUp(); }} />)}</div>
        <div class="rl-acts">
          <button class="btn" aria-label={tool.w ? '얇게' : '굵게'} aria-pressed={tool.w === 1} onPointerDown={(e) => { e.preventDefault(); setTool((v) => ({ ...v, w: v.w ? 0 : 1 })); S.pickUp(); }}><i class={`dw-dot w${tool.w}`} style={{ background: COLORS[tool.c] }} /></button>
          <button class="btn" aria-label="되돌리기" disabled={!used} onClick={() => cut(ink.current.length - 1)}>↩</button>
          <button class="btn" aria-label="모두 지우기" disabled={!used} onClick={() => cut(0)}>🗑</button>
          <button class="btn primary big" disabled={!used} onClick={() => { lift(); props.onDone(ink.current); }}>✅ 다 그렸어요</button>
        </div>
        <i class={`dw-ink${dry ? ' low' : ''}`} role="img" aria-label={`남은 잉크 ${Math.max(0, Math.round((1 - used / max) * 100))}퍼센트`}><i style={{ transform: `scaleX(${Math.max(0, 1 - used / max)})` }} /></i>
      </div>
    </>
  );
}

const COUNT = (l: Line[]) => l.reduce((n, x) => n + x.pts.length, 0);
/** 그림 보기. ms 를 주면 그 시간에 걸쳐 그어진다 */
export function InkView(props: { ink: string[]; label: string; ms?: number }) {
  const lines = useMemo(() => inkPoints(props.ink), [props.ink.join('|')]); const total = COUNT(lines); const flow = useRef(0); const seen = useRef(lines); if (seen.current !== lines) { seen.current = lines; flow.current = 0; }
  const ms = props.ms ?? 0;
  return <Stage label={props.label} class="draw" step={(dt) => { flow.current = ms ? Math.min(total, flow.current + (total * dt) / ms) : total; }} draw={(g, w, h) => {
    const b = boxOf(w, h); paper(g, b); g.save(); g.beginPath(); g.rect(b.x, b.y, b.s, b.s); g.clip(); const tip = drawLines(g, b, lines, flow.current); g.restore();
    if (tip && flow.current < total - 0.5) { g.font = `${Math.max(18, b.s * 0.07)}px system-ui, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#000'; g.fillText('🖍️', tip[0], tip[1]); }
  }} />;
}
/** 작은 그림 한 장 (안 움직인다) */
export function InkThumb(props: { ink: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = ref.current; const g = c?.getContext?.('2d'); if (!c || !g) return; const { w, h, k } = fit(c); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); const b = boxOf(w, h); paper(g, b); drawLines(g, b, inkPoints(props.ink)); }, [props.ink.join('|')]);
  return <canvas ref={ref} class="rl-thumb" aria-hidden="true" />;
}

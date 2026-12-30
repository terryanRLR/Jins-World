// 미니게임 그림판 둘:
//   Stage  게임 전체를 캔버스에 그린다 (운석 · 시루떡 …). step 은 그림이 없어도(시험) 늘 돈다
//   useFx  버튼으로 하는 게임 위에 겹치는 얇은 캔버스 (맞힘 불똥 · 콤보 글자). 만질 수 없다
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { fullFx } from '../Moments';
import { lookOf } from '../gfx';
import { Particles } from './particles';
import { playNow } from './playClock';

type G = CanvasRenderingContext2D;
/** 돌발 규칙 「좌우 반대」: 손가락의 가로 자리와 ← → 키를 뒤집는다 (ui/mini/twist.tsx 가 판마다 켜고 끈다) */
let mirror = false;
export const setMirror = (on: boolean) => { mirror = on; };
export const mirrored = () => mirror;
const SWAP: Record<string, string> = { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' };
export const keyOf = (key: string) => (mirror ? SWAP[key] ?? key : key);
export interface Pointer { x: number; y: number; type: 'down' | 'move' | 'up'; touch: boolean; /** 손가락마다 다른 번호 (두 손가락으로 하는 게임) */ id?: number; /** 손가락이 닿은 시각 (e.timeStamp). 화면이 버벅여도 정확하다 */ at?: number }

const slow = () => (navigator.hardwareConcurrency ?? 8) <= 4;
const dpr = () => Math.min(window.devicePixelRatio || 1, lookOf() === 'tiny' ? 1 : slow() ? 1.5 : 2);

/** 캔버스를 보이는 크기에 맞춘다. 바뀌었으면 true */
export function fit(c: HTMLCanvasElement, most?: number): { w: number; h: number; k: number } {
  const b = c.getBoundingClientRect(); const k = most ? Math.min(window.devicePixelRatio || 1, most) : dpr(); const W = Math.round(b.width * k); const H = Math.round(b.height * k);
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  return { w: b.width, h: b.height, k };
}

export function Stage(props: {
  label: string;
  class?: string;
  /** 매 장면: 셈 (dt = 지난 ms, 많아야 100) */
  step: (dt: number) => void;
  draw: (g: G, w: number, h: number) => void;
  /** 판 안 좌표 (화면 px) */
  onPointer?: (p: Pointer, w: number, h: number) => void;
  children?: ComponentChildren;
  /** 「좌우 반대」를 이 화면이 스스로 한다 (당겨서 쏘는 게임) */
  own?: boolean;
  /** 3D 게임: 위에 얹는 그림의 촘촘함과 1초에 많아야 몇 장 (ui/gfx.ts) */
  spec?: () => { over: number; fps: number };
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const now = useRef(props);
  now.current = props;
  useEffect(() => {
    let id = 0; let last = playNow(); let drew = 0;
    const loop = (at: number) => {
      const spec = now.current.spec?.(); if (spec?.fps && at - drew < 1000 / spec.fps - 6) { id = requestAnimationFrame(loop); return; } drew = at;
      const t = playNow(); const dt = Math.min(100, Math.max(0, t - last)); last = t;
      now.current.step(dt);
      const c = ref.current; const g = c?.getContext?.('2d');
      if (c && g) { const { w, h, k } = fit(c, spec?.over); if (w > 0 && h > 0) { g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); g.save(); now.current.draw(g, w, h); g.restore(); } }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
  const on = (type: Pointer['type']) => (e: PointerEvent) => {
    const c = ref.current; const f = now.current.onPointer;
    if (!c || !f) return;
    if (type === 'down') { e.preventDefault(); try { c.setPointerCapture?.(e.pointerId); } catch { /* 없어도 된다 */ } }
    const b = c.getBoundingClientRect();
    const x = e.clientX - b.left;
    f({ x: mirror && !now.current.own ? b.width - x : x, y: e.clientY - b.top, type, touch: e.pointerType !== 'mouse', id: e.pointerId, at: e.timeStamp }, b.width, b.height);
  };
  return (
    <div class={`mst ${props.class ?? ''}`}>
      <canvas ref={ref} role="img" aria-label={props.label} onPointerDown={on('down') as never} onPointerMove={on('move') as never} onPointerUp={on('up') as never} onPointerCancel={on('up') as never} />
      {props.children}
    </div>
  );
}

export interface Fx {
  /** 이 요소 가운데에서 톡 */
  ok(at: Element | null | undefined, combo?: number, colors?: string[]): void;
  bad(at: Element | null | undefined): void;
  say(at: Element | null | undefined, text: string, color?: string, size?: number): void;
  layer: ComponentChildren;
}

const GOOD = ['#ffe066', '#8ce99a', '#74c0fc', '#ffffff'];

export function useFx(): Fx {
  const ref = useRef<HTMLCanvasElement>(null);
  const ps = useMemo(() => new Particles(fullFx()), []);
  const raf = useRef(0);
  const run = () => {
    if (raf.current) return;
    let last = playNow();
    const loop = () => {
      const t = playNow(); ps.step(Math.min(60, t - last)); last = t;
      const c = ref.current; const g = c?.getContext?.('2d');
      if (!c || !g) { ps.clear(); raf.current = 0; return; }
      const { w, h, k } = fit(c); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); ps.draw(g);
      raf.current = ps.size > 0 ? requestAnimationFrame(loop) : 0;
    };
    raf.current = requestAnimationFrame(loop);
  };
  useEffect(() => () => { cancelAnimationFrame(raf.current); raf.current = 0; ps.clear(); }, []);
  const at = (e: Element | null | undefined) => {
    const c = ref.current?.getBoundingClientRect(); if (!c || !e) return null;
    const b = e.getBoundingClientRect(); return { x: b.left - c.left + b.width / 2, y: b.top - c.top + b.height / 2, r: Math.min(b.width, b.height) / 2 };
  };
  return {
    ok(e, combo = 0, colors = GOOD) {
      const p = at(e); if (!p) return;
      ps.burst(p.x, p.y, colors, 10 + Math.min(14, combo * 2), 190 + combo * 14, { size: 5, ms: 480, gravity: 260 });
      ps.ring(p.x, p.y, colors[0], p.r * 1.1, 340);
      if (combo >= 3) ps.text(p.x, p.y - p.r * 0.4, `${combo}연속!`, combo >= 10 ? '#ff922b' : '#ffe066', Math.min(40, 22 + combo));
      run();
    },
    bad(e) { const p = at(e); if (!p) return; ps.burst(p.x, p.y, ['#ff8787', '#868e96'], 10, 150, { size: 7, shard: true, ms: 420, gravity: 500 }); run(); },
    say(e, text, color = '#ffe066', size = 28) { const p = at(e); if (!p) return; ps.text(p.x, p.y, text, color, size); run(); },
    layer: <canvas ref={ref} class="mfx" aria-hidden="true" />,
  };
}

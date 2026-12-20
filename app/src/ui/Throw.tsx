// 던지기 화면 (설계안 5-4): 길게 누르면 메뉴 → 날아가는 그림 → 맞은 자리에 2초 자국
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import type { FxMsg } from '../net/room';
import {
  FLY_MS, LONG_PRESS_MS, MARK_MS, THROWABLES, throwableOf, type Throwable,
} from '../engine/throwing';
import { buzz, play, type Sfx } from '../sound/sfx';

interface ThrowCtx {
  /** 이 자리를 길게 누르면 던지기 메뉴를 연다 (내 자리 · NPC 없음 · 던지기 금지면 false) */
  canTarget: (seat: string) => boolean;
  open: (seat: string) => void;
}

const Ctx = createContext<ThrowCtx | null>(null);

export function ThrowProvider(props: ThrowCtx & { children: ComponentChildren }) {
  const { children, ...value } = props;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Seat 에 붙이는 길게 누르기 */
export function useLongPress(seat: string) {
  const ctx = useContext(Ctx);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  if (!ctx || !ctx.canTarget(seat)) return {};
  const cancel = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  return {
    onPointerDown: () => {
      cancel();
      timer.current = setTimeout(() => { timer.current = null; buzz(20); ctx.open(seat); }, LONG_PRESS_MS);
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: Event) => e.preventDefault(),
  };
}

/** 던질 것 고르기 */
export function ThrowMenu(props: { name: string; waitMs: number; onPick: (t: Throwable) => void; onClose: () => void }) {
  return (
    <div class="modal-backdrop" onClick={props.onClose}>
      <div class="modal throw-menu" onClick={(e) => e.stopPropagation()}>
        <b>{props.name}에게 던지기</b>
        <div class="throw-items">
          {THROWABLES.map((t) => (
            <button key={t.emoji} class="throw-item" disabled={props.waitMs > 0} onClick={() => props.onPick(t)} aria-label={t.name}>
              <span>{t.emoji}</span><small>{t.name}</small>
            </button>
          ))}
        </div>
        {props.waitMs > 0 && <p class="hint">{Math.ceil(props.waitMs / 1000)}초 뒤에 또 던질 수 있어요</p>}
      </div>
    </div>
  );
}

interface Flyer { id: string; emoji: string; x: number; y: number; dx: number; dy: number }
interface Mark { id: string; stain: string; kind: string; x: number; y: number }

const HIT_SOUND: Record<string, Sfx> = { tomato: 'splat', water: 'splash', hammer: 'boing', heart: 'react', flower: 'react' };

function center(seat: string): { x: number; y: number } | null {
  const el = document.getElementById(`seat-${seat}`)?.querySelector('.avatar') ?? document.getElementById(`seat-${seat}`);
  const b = el?.getBoundingClientRect();
  return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null;
}

/**
 * fx 중 던지기(to 가 있음)를 그린다. 맞으면 onHit (소리 · NPC 리액션은 부르는 쪽이 정한다).
 */
export function ThrowLayer(props: { fx: (FxMsg & { id: string })[]; mySeat: string | null; together: boolean; onHit: (m: FxMsg) => void }) {
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const [marks, setMarks] = useState<Mark[]>([]);
  const seen = useRef(new Set<string>());
  useEffect(() => {
    for (const f of props.fx) {
      if (!f.to || seen.current.has(f.id)) continue;
      seen.current.add(f.id);
      const t = throwableOf(f.emoji);
      const to = center(f.to);
      if (!t || !to) continue;
      const from = center(f.seat) ?? { x: window.innerWidth / 2, y: window.innerHeight - 60 };
      const target = f.to;
      setFlyers((p) => [...p, { id: f.id, emoji: t.emoji, x: from.x, y: from.y, dx: to.x - from.x, dy: to.y - from.y }]);
      setTimeout(() => {
        setFlyers((p) => p.filter((x) => x.id !== f.id));
        const now = center(target) ?? to;
        setMarks((p) => [...p, { id: f.id, stain: t.stain, kind: t.mark, x: now.x, y: now.y }]);
        const seatEl = document.getElementById(`seat-${target}`);
        seatEl?.classList.add(`hit-${t.mark}`);
        if (props.together || target === props.mySeat) play(HIT_SOUND[t.mark] ?? 'react');
        if (target === props.mySeat) buzz(t.mark === 'heart' || t.mark === 'flower' ? 20 : [40, 30, 40]);
        props.onHit(f);
        setTimeout(() => {
          setMarks((p) => p.filter((x) => x.id !== f.id));
          seatEl?.classList.remove(`hit-${t.mark}`);
        }, MARK_MS);
      }, FLY_MS);
    }
  }, [props.fx]);
  return (
    <div class="fx-layer" aria-hidden="true">
      {flyers.map((f) => (
        <span key={f.id} class="flyer" style={{ left: `${f.x}px`, top: `${f.y}px`, '--dx': `${f.dx}px`, '--dy': `${f.dy}px`, animationDuration: `${FLY_MS}ms` }}>
          {f.emoji}
        </span>
      ))}
      {marks.map((m) => (
        <span key={m.id} class={`stain stain-${m.kind}`} style={{ left: `${m.x}px`, top: `${m.y}px`, animationDuration: `${MARK_MS}ms` }}>
          {m.stain}
        </span>
      ))}
    </div>
  );
}

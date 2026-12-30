// 연승 불꽃 화면 (설계안 7-5): 아바타 위 🔥, 연승이 끊기면 🧯
import { iga } from '../engine/josa';
import { seatBox } from './seatSpot';
import { createContext } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { onValue, ref } from 'firebase/database';
import { getDb } from '../net/firebase';
import { type FireOut, fireLevel, fixFire } from '../engine/streak';
import { play } from '../sound/sfx';

export const StreakCtx = createContext<Record<string, number>>({});

/** 방의 연승 · 마지막으로 불이 꺼진 일을 본다 (보안 규칙 게시 전에는 조용히 빈 값) */
export function useStreak(code: string, enabled: boolean): { streak: Record<string, number>; fire: FireOut | null } {
  const [streak, setStreak] = useState<Record<string, number>>({});
  const [fire, setFire] = useState<FireOut | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const db = getDb();
    const offs = [
      onValue(ref(db, `rooms/${code}/record/streak`), (s) => setStreak(s.val() ?? {}), () => {}),
      onValue(ref(db, `rooms/${code}/record/fire`), (s) => setFire(fixFire(s.val())), () => {}),
    ];
    return () => offs.forEach((o) => o());
  }, [code, enabled]);
  return { streak, fire };
}

/** 아바타 위 불꽃 (Seat 이 부른다) */
export function SeatFire(props: { seat: string }) {
  const n = useContext(StreakCtx)[props.seat] ?? 0;
  const lv = fireLevel(n);
  if (lv === 0) return null;
  return <span class={`seat-fire lv${lv}`} aria-label={`${n}연승`}>🔥<b>{n}</b></span>;
}

/** 불이 꺼지면 그 자리에 🧯 + 알림. 처음 받은 값(들어오기 전 일)은 건너뛴다 */
export function FireOutLayer(props: { fire: FireOut | null; names: Record<string, string>; onText: (t: string) => void }) {
  const last = useRef<number | null>(null);
  const [show, setShow] = useState<{ x: number; y: number; id: number } | null>(null);
  useEffect(() => {
    const f = props.fire;
    if (last.current === null) { last.current = f?.at ?? 0; return; }
    if (!f || f.at <= last.current) return;
    last.current = f.at;
    const b = seatBox(f.out);
    if (b) {
      setShow({ x: b.left + b.width / 2, y: b.top + b.height / 2, id: f.at });
      setTimeout(() => setShow((s) => (s?.id === f.at ? null : s)), 2200);
    }
    const who = f.by.map((s) => props.names[s] ?? '나간 사람').join(', ');
    const out = props.names[f.out] ?? '나간 사람';
    props.onText(who ? `🧯 ${iga(who)} ${out}의 ${f.n}연승 불을 껐어요!` : `🧯 ${out}의 ${f.n}연승이 끝났어요`);
    play('splash');
  }, [props.fire?.at]);
  if (!show) return null;
  return (
    <div class="fx-layer" aria-hidden="true">
      <span class="fire-out" style={{ left: `${show.x}px`, top: `${show.y}px` }}>🧯💨</span>
    </div>
  );
}

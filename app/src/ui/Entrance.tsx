// 입장 효과 (설계안 5-2): 누가 방에 들어오면 그 사람이 고른 효과로 등장
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Player } from '../net/room';
import { normalizeDeco } from '../profile/deco';
import { play } from '../sound/sfx';

export const ENTRANCE_MS = 2_200;

interface Show { id: string; kind: string; face: string; name: string; x: number; y: number }

function spot(seat: string): { x: number; y: number } {
  const b = document.getElementById(`seat-${seat}`)?.getBoundingClientRect();
  return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight * 0.35 };
}

/** 처음 그릴 때 있던 사람은 건너뛰고, 그 뒤에 새로 생긴 사람 자리만 */
export function EntranceLayer(props: { players: Record<string, Player>; names: Record<string, string>; mySeat: string | null; sound: boolean }) {
  const known = useRef<Set<string> | null>(null);
  const [shows, setShows] = useState<Show[]>([]);
  useEffect(() => {
    const seats = Object.keys(props.players);
    // 내 자리가 보이는 첫 목록을 「원래 있던 사람」으로 본다 (방에 들어오자마자 모두가 등장하지 않게)
    if (!known.current) {
      if (!props.mySeat || !props.players[props.mySeat]) return;
      known.current = new Set(seats);
      return;
    }
    for (const seat of seats) {
      if (known.current.has(seat)) continue;
      known.current.add(seat);
      const p = props.players[seat];
      if (p.isNpc || seat === props.mySeat) continue;
      const kind = normalizeDeco(p.deco).entrance;
      if (kind === 'none') continue;
      // 자리가 그려진 뒤에 위치를 잰다
      setTimeout(() => {
        const { x, y } = spot(seat);
        const id = `${seat}:${Date.now()}`;
        setShows((s) => [...s, { id, kind, face: p.avatar?.face ?? '🙂', name: props.names[seat] ?? p.name, x, y }]);
        if (props.sound) play('join');
        setTimeout(() => setShows((s) => s.filter((v) => v.id !== id)), ENTRANCE_MS);
      }, 120);
    }
    for (const seat of [...known.current]) if (!props.players[seat]) known.current.delete(seat);
  }, [props.players]);
  return (
    <div class="fx-layer" aria-hidden="true">
      {shows.map((s) => (
        <div key={s.id} class={`entrance entrance-${s.kind}`} style={{ left: `${s.x}px`, top: `${s.y}px`, animationDuration: `${ENTRANCE_MS}ms` }}>
          {s.kind === 'zzan' && <span class="e-main">✨ 짠! ✨</span>}
          {s.kind === 'fireworks' && (
            <>
              {['🎆', '🎇', '🎉', '✨', '🎆', '🎊'].map((e, i) => <span key={i} class={`e-spark e-spark-${i}`}>{e}</span>)}
            </>
          )}
          {s.kind === 'door' && <span class="e-door"><span class="e-face">{s.face}</span><span class="e-panel">🚪</span></span>}
          {s.kind === 'parachute' && <span class="e-chute">🪂<span class="e-face">{s.face}</span></span>}
          <span class="e-name">{s.name} 등장!</span>
        </div>
      ))}
    </div>
  );
}

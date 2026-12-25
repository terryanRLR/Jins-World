// 등장 효과 (설계안 5-2): 누가 방에 들어오면 그 사람이 고른 장면으로 나타난다. 프로필 화면의 무대도 같은 장면을 쓴다.
// 그림은 faceArt.ts 의 물건들, 움직임은 styles.css 의 「등장 효과」 (.en-*). 연출을 「가볍게」 하면 이름표만 나온다.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Player } from '../net/room';
import { normalizeDeco } from '../profile/deco';
import type { Avatar as AvatarT } from '../profile/store';
import { play } from '../sound/sfx';
import { Avatar } from './Avatar';
import { fullFx } from './Moments';
import { accUri, propUri } from './faces';
import { seatBox } from './seatSpot';

export const ENTRANCE_MS = 2_600;

const Prop = (p: { id: string; c?: string }) => <img class={`en-${p.c ?? p.id}`} src={propUri(p.id)} alt="" draggable={false} />;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** 사방으로 튀는 별 */
const Sparks = (p: { n: number; id?: string; late?: number }) => (
  <>{range(p.n).map((i) => <img key={i} class="en-spark" src={propUri(p.id ?? (i % 2 ? 'spark' : 'star'))} alt="" style={{ '--r': `${(360 / p.n) * i + 12}deg`, '--far': `${i % 2 ? 104 : 82}px`, animationDelay: `${(p.late ?? 0) + (i % 3) * 40}ms` }} />)}</>
);
const FIREWORK_COLORS = ['#ff5a6e', '#ffcf3f', '#5fd8ff', '#8ce99a', '#c78bff'];

/** 장면 하나. 가운데(0,0)에 캐릭터가 선다 */
export function EntranceScene(props: { kind: string; avatar: AvatarT; color: string; name: string }) {
  const { kind, color, name } = props;
  const full = fullFx();
  const who = kind === 'royal' && full ? { ...props.avatar, acc: '' } : props.avatar;
  const me = <span class="en-me"><Avatar avatar={who} size={84} ring={color} /></span>;
  return (
    <div class={`en en--${full ? kind : 'light'}`} style={{ '--c': color, animationDuration: `${ENTRANCE_MS}ms` }}>
      {full && kind === 'zzan' && <><i class="en-rays" /><Prop id="burst" />{me}<Sparks n={10} /></>}
      {full && kind === 'fireworks' && <>
        {range(5).map((b) => <span key={b} class={`en-boom en-boom-${b}`}><i class="en-trail" />{range(12).map((i) => <i key={i} class="en-dot" style={{ '--r': `${i * 30 + b * 9}deg`, background: FIREWORK_COLORS[(i + b) % 5] }} />)}</span>)}
        {me}
      </>}
      {full && kind === 'door' && <><i class="en-glow" /><span class="en-door"><Prop id="frame" /><Prop id="leaf" c="leaf l" /><Prop id="leaf" c="leaf r" /></span>{me}<Sparks n={6} id="spark" late={800} /></>}
      {full && kind === 'parachute' && <><span class="en-fall"><Prop id="chute" />{me}</span><Prop id="puff" c="dust l" /><Prop id="puff" c="dust r" /></>}
      {full && kind === 'rocket' && <><span class="en-ship"><Prop id="flame" /><Prop id="rocket" /><span class="en-pilot"><Avatar avatar={{ ...props.avatar, acc: '' }} size={34} /></span></span>{range(5).map((i) => <img key={i} class={`en-smoke en-smoke-${i}`} src={propUri('puff')} alt="" />)}{me}</>}
      {full && kind === 'cart' && <><i class="en-lines" /><span class="en-ride">{me}<Prop id="cart" /></span><Prop id="puff" c="dust l" /></>}
      {full && kind === 'royal' && <><i class="en-carpet" /><i class="en-beam" />{me}<img class="en-crown" src={accUri('👑')} alt="" /><Sparks n={8} id="spark" late={1000} /></>}
      {!full && me}
      <span class="en-name"><b>{name}</b> 등장!</span>
    </div>
  );
}

interface Show { id: string; kind: string; avatar: AvatarT; color: string; name: string; x: number; y: number }

function spot(seat: string): { x: number; y: number } {
  const b = seatBox(seat, '.seat-avatar');
  const x = b ? b.left + b.width / 2 : window.innerWidth / 2; const y = b ? b.top + b.height / 2 : window.innerHeight * 0.35;
  // 장면이 화면 밖으로 잘리지 않게
  return { x: Math.min(Math.max(x, 100), Math.max(100, window.innerWidth - 100)), y: Math.min(Math.max(y, 110), Math.max(110, window.innerHeight - 120)) };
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
        setShows((s) => [...s, { id, kind, avatar: p.avatar ?? { face: '🙂', bg: '#e0e0e0', acc: '' }, color: p.color ?? '#ffe066', name: props.names[seat] ?? p.name, x, y }]);
        if (props.sound) play('join');
        setTimeout(() => setShows((s) => s.filter((v) => v.id !== id)), ENTRANCE_MS);
      }, 120);
    }
    for (const seat of [...known.current]) if (!props.players[seat]) known.current.delete(seat);
  }, [props.players]);
  return (
    <div class="fx-layer" aria-hidden="true">
      {shows.map((s) => (
        <div key={s.id} class={`entrance entrance-${s.kind}`} style={{ left: `${s.x}px`, top: `${s.y}px` }}>
          <EntranceScene kind={s.kind} avatar={s.avatar} color={s.color} name={s.name} />
        </div>
      ))}
    </div>
  );
}

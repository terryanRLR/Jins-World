import type { ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
import type { Player } from '../net/room';
import { Avatar } from './Avatar';
import { Bubble } from './Social';
import { SeatTitle } from './Achievements';
import { useLongPress } from './Throw';
import { SeatFire } from './Streak';
import { WinCtx } from './WinShow';
import type { ChatMsg } from '../net/room';

/** 테이블 위 한 자리: 아바타 · 이름 · 상태 표시 · 말풍선 */
export function Seat(props: {
  id: string;
  player: Player;
  name: string;
  me?: boolean;
  host?: boolean;
  away?: boolean;
  active?: boolean;
  bubble?: ChatMsg;
  size?: number;
  /** 꽉 찬 판: pod = 상대 칸 (작게), bar = 내 줄 (가로로 한 줄) */
  variant?: 'pod' | 'bar';
  /** 덧붙일 class (폴드 같은 표시) */
  extra?: string;
  children?: ComponentChildren;
}) {
  const { id, player, name, me, host, away, active, bubble, variant } = props;
  const size = props.size ?? (variant === 'bar' ? 30 : variant === 'pod' ? 36 : 56);
  const press = useLongPress(id);
  // 이긴 자리는 결과 동안 금색으로 (도둑잡기의 도둑은 보라)
  const { win, live } = useContext(WinCtx);
  const star = !!win && win.kind !== 'none' && win.stars.includes(id);
  const won = star ? ` won${win!.kind === 'caught' ? ' caught' : ''}${live ? ' won-live' : ''}` : '';
  const badge = player.brb ? '🚽' : away ? '💤' : player.isNpc ? '🤖' : undefined;
  return (
    <div class={`seat${me ? ' me' : ''}${active ? ' active' : ''}${variant ? ` ${variant}` : ''}${props.extra ? ` ${props.extra}` : ''}${won}`} id={`seat-${id}`}>
      <Bubble msg={bubble} deco={player.deco} color={player.color} />
      <div class="seat-avatar" {...press}>
        <SeatFire seat={id} />
        <Avatar avatar={player.avatar} size={size} dim={away || player.brb} ring={active ? '#ffe066' : player.color} badge={badge} />
      </div>
      <div class="seat-name" style={{ color: player.color }}>
        {host && <span title="방장">👑</span>}
        {name}
        {me && <span class="me-tag">나</span>}
      </div>
      {!player.isNpc && <SeatTitle id={player.title} />}
      {props.children}
    </div>
  );
}

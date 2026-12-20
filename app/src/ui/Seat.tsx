import type { ComponentChildren } from 'preact';
import type { Player } from '../net/room';
import { Avatar } from './Avatar';
import { Bubble } from './Social';
import { SeatTitle } from './Achievements';
import { useLongPress } from './Throw';
import { SeatFire } from './Streak';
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
  children?: ComponentChildren;
}) {
  const { id, player, name, me, host, away, active, bubble, size = 56 } = props;
  const press = useLongPress(id);
  const badge = player.brb ? '🚽' : away ? '💤' : player.isNpc ? '🤖' : undefined;
  return (
    <div class={`seat${me ? ' me' : ''}${active ? ' active' : ''}`} id={`seat-${id}`}>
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

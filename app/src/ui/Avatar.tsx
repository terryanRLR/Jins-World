import type { Avatar as AvatarT } from '../profile/store';

export function Avatar(props: {
  avatar: AvatarT;
  size?: number;
  dim?: boolean;
  ring?: string;
  badge?: string;
}) {
  const { avatar, size = 56, dim, ring, badge } = props;
  return (
    <span
      class={`avatar${dim ? ' dim' : ''}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        background: avatar.bg,
        fontSize: `${Math.round(size * 0.58)}px`,
        boxShadow: ring ? `0 0 0 3px ${ring}` : undefined,
      }}
    >
      <span class="face">{avatar.face}</span>
      {avatar.acc && <span class="acc" style={{ fontSize: `${Math.round(size * 0.36)}px` }}>{avatar.acc}</span>}
      {badge && <span class="badge">{badge}</span>}
    </span>
  );
}

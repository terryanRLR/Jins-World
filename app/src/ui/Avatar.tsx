import type { Avatar as AvatarT } from '../profile/store';
import { accShift, accUri, faceUri } from './faces';

/** 글 사이에 넣는 작은 얼굴 (글자 크기를 따라간다) */
export function Face(props: { face: string }) {
  const u = faceUri(props.face);
  return u ? <img class="face-in" src={u} alt="" draggable={false} /> : <>{props.face}</>;
}

/** 동그란 바탕 + 얼굴 + 소품. 크기는 width 만 바꾸면 안의 그림이 따라온다 */
export function Avatar(props: {
  avatar: AvatarT;
  size?: number;
  dim?: boolean;
  ring?: string;
  badge?: string;
}) {
  const { avatar, size = 56, dim, ring, badge } = props;
  const face = faceUri(avatar.face); const acc = avatar.acc ? accUri(avatar.acc) : '';
  return (
    <span
      class={`avatar${dim ? ' dim' : ''}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        backgroundColor: avatar.bg,
        fontSize: `${Math.round(size * 0.58)}px`,
        boxShadow: ring ? `0 0 0 3px ${ring}` : undefined,
      }}
    >
      {face ? <img class="face-img" src={face} alt="" draggable={false} /> : <span class="face">{avatar.face}</span>}
      {acc && <img class="acc-img" src={acc} alt="" draggable={false} style={{ top: `${-25 + accShift(avatar.face, avatar.acc)}%` }} />}
      {badge && <span class="badge">{badge}</span>}
    </span>
  );
}

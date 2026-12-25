// 게임 아이콘과 칭호 메달 그림. 그림은 gameIconArt.ts (Design 저장소에서 만든 것) 에 들어 있어서 인터넷이 없어도 나온다.
import type { AchDef } from '../engine/achievements';
import { GAME_ICON_ART, MEDAL_ART } from './gameIconArt';

const uris = new Map<string, string>();
const uri = (svg: string) => { let u = uris.get(svg); if (!u) { u = `data:image/svg+xml,${encodeURIComponent(svg)}`; uris.set(svg, u); } return u; };

/** 게임 그림. 아직 그림이 없는 게임이면 이모지로 */
export function GameIcon(props: { id: string; emoji: string }) {
  const art = GAME_ICON_ART[props.id];
  return art ? <img class="g-icon" src={uri(art)} alt="" draggable={false} /> : <>{props.emoji}</>;
}

const TIER_NAME = { 1: '동메달', 2: '은메달', 3: '금메달' } as const;
/** 칭호 메달. 아직 못 얻었으면 어두운 메달에 자물쇠 (테두리 색으로 등급은 보인다) */
export function Medal(props: { a: AchDef; got: boolean }) {
  return (
    <span class="medal" role="img" aria-label={`${TIER_NAME[props.a.tier]}${props.got ? '' : ', 아직 잠겨 있어요'}`}>
      <img src={uri(MEDAL_ART[props.got ? props.a.tier : -props.a.tier])} alt="" draggable={false} />
      {props.got && <i aria-hidden="true">{props.a.emoji}</i>}
    </span>
  );
}

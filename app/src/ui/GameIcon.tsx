// 게임 아이콘과 칭호 메달 그림. 그림은 gameIconArt.ts (Design 저장소에서 만든 것) 에 들어 있어서 인터넷이 없어도 나온다.
import { GAMES, GAME_LIST } from '../engine/registry';
import type { AchDef } from '../engine/achievements';
import { DICE_ICON_ART, GAME_ICON_ART, MEDAL_ART, MINI_ICON_ART } from './gameIconArt';
import { MORE_ICON_ART, MORE_MINI_ART } from './moreIconArt';

const GAME_ART: Record<string, string> = { ...MORE_ICON_ART, ...GAME_ICON_ART };
const MINI_ART: Record<string, string> = { ...MORE_MINI_ART, ...MINI_ICON_ART };

const uris = new Map<string, string>();
const uri = (svg: string) => { let u = uris.get(svg); if (!u) { u = `data:image/svg+xml,${encodeURIComponent(svg)}`; uris.set(svg, u); } return u; };

/** 게임 그림. 아직 그림이 없는 게임이면 이모지로 */
export function GameIcon(props: { id: string; emoji: string }) {
  const art = GAME_ART[props.id];
  return art ? <img class="g-icon" src={uri(art)} alt="" draggable={false} /> : <>{props.emoji}</>;
}

/** 미니게임 그림 (미니게임 38 + 섞기 셋). 큰 게임과 이름이 겹칠 수 있어서 따로 둔다 */
export function MiniIcon(props: { id: string; emoji: string }) {
  const art = MINI_ART[props.id];
  return art ? <img class="g-icon" src={uri(art)} alt="" draggable={false} /> : <>{props.emoji}</>;
}

/** 게임 안에서 또 고르는 칸들 (미니게임 · 주사위 마당 모드): 「🚩 청기 백기」 → 그 그림. 두 곳에 같은 열쇠(duel)가 있어서 그림째로 묶는다 */
const PICKS = ([['minigames', 'pick', MINI_ART], ['dice', 'mode', DICE_ICON_ART]] as const).flatMap(([game, key, arts]) =>
  (GAMES[game]?.settingsSchema?.find((d) => d.key === key)?.options ?? []).map((o) => ({ label: o.label, art: arts[String(o.value)] })).filter((x) => x.art));
const pickOf = (text: string) => PICKS.find((x) => text.startsWith(x.label));

/** 고르는 칸의 그림. 그림이 없는 칸이면 null */
export function pickIcon(label: string) {
  const p = pickOf(label);
  return p ? <img class="g-icon" src={uri(p.art)} alt="" draggable={false} /> : null;
}

/** 글 앞에 붙는 작은 게임 그림 (글자 크기를 따라간다) */
export function GameMark(props: { id: string; mini?: boolean }) {
  const art = (props.mini ? MINI_ART : GAME_ART)[props.id];
  return art ? <img class="g-mark" src={uri(art)} alt="" draggable={false} /> : null;
}

/** 「🃏 원카드 …」 · 「🚩 청기 백기 …」 · 「🐷 다 같이 욕심 주사위 …」 처럼 게임 이름으로 시작하는 글이면 이모지 대신 그림으로. 아니면 글 그대로 */
export function GameLabel(props: { text: string }) {
  const g = GAME_LIST.find((x) => props.text.startsWith(`${x.emoji} ${x.title}`));
  if (g) return <><GameMark id={g.id} />{props.text.slice(g.emoji.length + 1)}</>;
  const p = pickOf(props.text);
  return p ? <><img class="g-mark" src={uri(p.art)} alt="" draggable={false} />{props.text.slice(p.label.indexOf(' ') + 1)}</> : <>{props.text}</>;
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

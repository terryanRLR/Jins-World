// 공통 카드 그림 (확장안 3-1): 앞면 · 뒷면 · 고를 수 있음 · 고름. 카드게임 화면이 같이 쓴다.
// 카드 번호는 engine/cards.ts 와 같다 (52 흑백 조커, 53 컬러 조커).
import { BW_JOKER, COLOR_JOKER, RANK_LABEL, SUIT_LABEL, cardLabel, isJoker, isRed, rankOf, suitOf, type Card } from '../engine/cards';

export function PlayingCard(props: {
  card?: Card; back?: boolean; big?: boolean; can?: boolean; sel?: boolean;
  /** 덧붙일 class (도둑잡기 「방금 들어온 카드」 같은 표시) */
  extra?: string;
  onClick?: () => void; label?: string;
}) {
  const size = props.big ? ' big' : '';
  const extra = props.extra ? ` ${props.extra}` : '';
  if (props.back || props.card === undefined) {
    const cls = `card back${size}${extra}${props.can ? ' can' : ''}${props.sel ? ' sel' : ''}`;
    const label = props.label ?? '엎은 카드';
    if (!props.onClick) return <span class={cls} aria-label={label}>🂠</span>;
    return <button class={cls} aria-label={label} onClick={props.onClick}>🂠</button>;
  }
  const c = props.card;
  const cls = `card oc${size}${isRed(c) ? ' red' : ''}${c === COLOR_JOKER ? ' joker color' : c === BW_JOKER ? ' joker' : ''}${props.can === false ? ' dim' : ''}${props.can ? ' can' : ''}${props.sel ? ' sel' : ''}${extra}`;
  const name = cardLabel(c);
  const body = isJoker(c)
    ? <><b>🃏</b><small>{c === BW_JOKER ? '흑백' : '컬러'}</small></>
    : <><b>{RANK_LABEL[rankOf(c)]}</b><small>{SUIT_LABEL[suitOf(c)]}</small><i class="pip" aria-hidden="true">{SUIT_LABEL[suitOf(c)]}</i></>;
  if (!props.onClick) return <span class={cls} aria-label={props.label ?? name}>{body}</span>;
  return <button class={cls} aria-label={props.label ?? name} onClick={props.onClick}>{body}</button>;
}

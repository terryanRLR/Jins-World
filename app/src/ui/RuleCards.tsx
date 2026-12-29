// 룰 카드 화면 (설계안 7-2): 끝난 화면 밑에 꼴찌가 고를 카드 3장, 게임 중에는 붙은 카드 띠
import { iga } from '../engine/josa';
import { useEffect, useRef } from 'preact/hooks';
import { cardById, type CardOffer } from '../engine/ruleCards';
import { buzz, play } from '../sound/sfx';

export function RuleBadge(props: { id?: string }) {
  const c = cardById(props.id);
  if (!c) return null;
  return <div class="rule-badge" title={c.text}>🃏 룰 카드: {c.emoji} {c.title}</div>;
}

export function RuleCardPick(props: {
  offer?: CardOffer | null;
  names: Record<string, string>;
  mySeat: string;
  onPick: (id: string) => void;
}) {
  const o = props.offer;
  const mine = !!o && o.picker === props.mySeat;
  const wait = mine && !o.pick;
  const box = useRef<HTMLDivElement>(null);
  // 내가 고를 차례면 소리 · 떨림과 함께 이 칸이 보이게 굴린다 (사람이 많으면 순위에 밀려 아래에 있다)
  useEffect(() => {
    if (!wait) return;
    play('ding'); buzz([30, 50, 30]);
    // 폰은 1등부터 보고 나서 굴린다 (낮은 화면에서는 굴리면 1등이 가려진다)
    const id = window.setTimeout(() => box.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), document.documentElement.classList.contains('phone') ? 2200 : 0);
    return () => clearTimeout(id);
  }, [wait]);
  if (!o) return null;
  const who = props.names[o.picker] ?? '?';
  const picked = cardById(o.pick);
  return (
    <div class="rule-pick" ref={box}>
      <b>🃏 룰 카드</b>
      <div class="hint">
        {picked && mine ? '골랐어요! 다음 판을 시작하기 전까지는 다른 카드를 눌러 바꿀 수 있어요'
          : picked ? `${iga(who)} 골랐어요. 한 판 더 하면 붙어요 (게임을 바꾸면 공통 카드만)`
          : mine ? `꼴찌${o.roulette ? ' (룰렛 당첨)' : ''}! 다음 판 규칙을 하나 골라요`
            : `꼴찌${o.roulette ? ' (룰렛 당첨)' : ''} ${iga(who)} 다음 판 규칙을 고르는 중…`}
      </div>
      <div class="rule-cards">
        {o.offers.map((id) => {
          const c = cardById(id);
          if (!c) return null;
          const on = o.pick === id;
          return (
            <button key={id} class={`rule-card${on ? ' on' : ''}${o.pick && !on ? ' off' : ''}`} disabled={!mine} aria-pressed={on}
              onClick={() => { if (on) return; play('tap'); props.onPick(id); }}>
              <span class="rule-emoji">{c.emoji}</span>
              <b>{c.title}</b>
              <small>{c.text}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

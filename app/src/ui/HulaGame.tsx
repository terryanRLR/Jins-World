// 훌라 화면 (확장안 3-4)
// 내 손패는 privateView 로 받은 것만 보인다. 버린 더미 · 등록 묶음 · 남의 손패 장수는 공개.
import { useEffect, useState } from 'preact/hooks';
import type { HulaAction, HulaState } from '../engine/hula';
import { THANKS_MS, rulesOf } from '../engine/hula';
import { bestMelds, canAttach, handPoints, isMeld, usesOf, type UseCard } from '../engine/hulaMath';
import { type Card, cardLabel, isJoker } from '../engine/cards';
import type { ChatMsg, Player } from '../net/room';
import { Seat } from './Seat';
import { PlayingCard } from './Card';
import { Fan, oppGrid } from './Table';
import { buzz, play } from '../sound/sfx';

type View = Omit<HulaState, 'rng' | 'hands' | 'deck' | 'thanksNpc'> & {
  counts?: Record<string, number>;
  deckCount?: number;
  /** 판이 끝나면 공개 */
  hands?: Record<string, Card[]>;
};

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s;
  return [
    `${s.duo10 === 'on' ? '둘이면 10장, 아니면 ' : ''}7장씩 받아요${s.jokers === 'on' ? ' (조커 두 장 포함, 아무 카드 대신)' : ''}. 손패를 먼저 다 내면 이겨요.`,
    `차례마다 덱이나 버린 더미에서 한 장 가져와요.${s.takeMeld === 'on' ? ' 버린 카드는 그 카드로 바로 등록할 때만 가져와요.' : ''}`,
    `같은 숫자 3~4장, 같은 모양 이어진 3장 이상을 「등록」해요 (A 는 A-2-3 처럼 아래쪽${s.wrap === 'on' ? ', Q-K-A 도 돼요' : '만'}).`,
    ...(s.seven === 'on' ? ['7은 한 장만으로도 등록할 수 있어요.'] : []),
    `${s.attach === 'any' ? '처음부터' : '한 번 등록한 뒤에는'} 이미 등록된 묶음(남의 것도)에 카드를 붙일 수 있어요.`,
    '마지막에 한 장을 버리면 다음 사람 차례예요.',
    ...(s.thanks === 'on' ? [`🙏 땡큐: 남이 버린 카드로 바로 등록할 수 있으면 ${THANKS_MS / 1000}초 안에 가져가요. 차례가 나에게 와요.`] : []),
    `한 번도 등록 안 하고 한 차례에 다 내면 「🀄 훌라」! 배틀칩 ${s.hula2x === 'on' ? '2' : '1.5'}배.`,
    ...(s.firstMin ? [`처음 등록은 묶음 하나가 ${s.firstMin}점 이상이어야 해요.`] : []),
    ...(s.stop === 'on' ? ['✋ 스톱: 내 차례 처음에 외치면 모두 공개해서 점수가 가장 낮은 사람이 이겨요. 틀리면 2배로 내요.'] : []),
    '덱이 떨어지면 남은 점수가 가장 낮은 사람이 이겨요. 점수: A = 1, 숫자 그대로, J · Q · K = 10.',
    `진 사람은 남은 점수 1점당 🪙 ${s.perPoint}을 1등에게 내요. 제한시간 ${s.time}초 (넘기면 덱에서 가져오고 가장 높은 카드를 버려요).`,
  ];
}

const sortHand = (h: Card[]) => [...h].sort((a, b) => (isJoker(a) ? 99 : a % 13) - (isJoker(b) ? 99 : b % 13) || a - b);
const useLabel = (top: Card, u: UseCard) => (u.to !== undefined ? `${cardLabel(top)} 붙이기` : [top, ...u.cards].map(cardLabel).join(' '));

export function HulaGame(props: {
  state: View | null;
  priv: { round?: number; hand?: Card[] } | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: HulaAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false);
  const [sel, setSel] = useState<Card[]>([]);
  const myTurn = !!st && (st.phase === 'draw' || st.phase === 'meld') && st.turn === mySeat;
  useEffect(() => {
    if (myTurn && st?.phase === 'draw') { play('ding'); buzz([30, 50, 30]); }
    setSel([]);
  }, [myTurn, st?.phase, st?.turns, st?.round]);
  useEffect(() => {
    if (st?.phase === 'result' && st.how === 'hula') play('win');
  }, [st?.phase, st?.round]);

  if (!st || st.game !== 'hula') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const R = rulesOf(st.s);
  const iPlay = st.participants.includes(mySeat);
  const live = st.phase === 'draw' || st.phase === 'meld' || st.phase === 'thanks';
  const hand = sortHand(props.priv && props.priv.round === st.round && live ? props.priv.hand ?? [] : st.hands?.[mySeat] ?? []);
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const count = (x: string) => st.counts?.[x] ?? st.hands?.[x]?.length ?? 0;
  const left = Math.max(0, Math.ceil(((st.phase === 'thanks' ? st.thanksEnd : st.deadline) - now) / 1000));
  const top = st.discard[st.discard.length - 1];
  const reg = !!st.registered[mySeat];
  const attachOk = st.s.attach === 'any' || reg;
  const min = reg ? 0 : st.s.firstMin;

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = Object.keys(st.bank).filter((x) => players[x])
      .map((x) => ({ x, gain: st.bank[x].n - st.bank[x].debt - (st.startNet[x] ?? st.bank[x].n) }))
      .sort((a, b) => b.gain - a.gain);
    return (
      <div class="dice-game final">
        <h2>🏁 🀄 훌라 끝!</h2>
        <ol class="ranking">
          {rows.map(({ x, gain }, i) => (
            <li key={x} class={x === mySeat ? 'mine' : ''}>
              <span>{['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`} {names[x]}</span>
              <span class={gain < 0 ? 'minus' : 'plus'}>{gain >= 0 ? '+' : ''}{gain}</span>
              <small>🪙 {st.bank[x].n}{st.bank[x].debt > 0 ? <b class="minus"> (빚 {st.bank[x].debt})</b> : ''}</small>
            </li>
          ))}
        </ol>
        {props.isHost ? (
          <div class="actions">
            <button class="btn primary big" onClick={props.onAgain}>🔁 한 판 더</button>
            <button class="btn ghost" onClick={props.onLobby}>대기실로</button>
          </div>
        ) : <p class="hint">방장이 다음 판을 고르고 있어요</p>}
      </div>
    );
  }

  const send = (a: HulaAction) => {
    play('tap');
    buzz(30);
    props.onAction(a);
    setSel([]);
  };
  const tap = (c: Card) => {
    if (!myTurn || st.phase !== 'meld') return;
    play('tap');
    setSel(sel.includes(c) ? sel.filter((x) => x !== c) : [...sel, c]);
  };
  const canMeld = sel.length > 0 && isMeld(sel, R) && handPoints(sel) >= min;
  const attachTo = (id: number) => {
    const m = st.melds.find((x) => x.id === id);
    if (!m || !myTurn || st.phase !== 'meld' || sel.length === 0 || !attachOk || !canAttach(m, sel, R)) return;
    send({ type: 'attach', cards: sel, to: id });
  };
  const hint = () => {
    play('tap');
    const best = bestMelds(hand, R, min)[0];
    if (best) { setSel(best); return; }
    if (attachOk) {
      const one = hand.find((c) => st.melds.some((m) => canAttach(m, [c], R)));
      if (one !== undefined) { setSel([one]); return; }
    }
    setSel([]);
  };

  // 버린 카드를 쓰는 법 (내 차례 · 땡큐)
  const takeUses = top !== undefined ? usesOf(top, hand, attachOk ? st.melds : [], R, attachOk, min).slice(0, 3) : [];
  const thanksUses = st.phase === 'thanks' && st.lastDiscard && st.lastDiscard.seat !== mySeat && iPlay && !st.thanksPassed.includes(mySeat)
    ? usesOf(st.lastDiscard.card, hand, attachOk ? st.melds : [], R, attachOk, min).slice(0, 2) : [];

  // ── 가운데: 덱 · 버린 더미 ──
  const center = st.phase === 'wait'
    ? <div class="target-box"><div class="cup">🀄</div><div>두 명 이상 모이면 시작해요 (다섯 명까지)</div></div>
    : (
      <div class="oc-center">
        <div class="oc-deck"><PlayingCard back big /><small>덱 {st.deckCount ?? 0}장</small></div>
        <div class="oc-pile g-pile">
          {top !== undefined ? <PlayingCard card={top} big /> : <span class="hint">버린 카드 없음</span>}
          <small class="hint">{st.lastDiscard ? `${names[st.lastDiscard.seat] ?? '?'} 버림` : '버린 더미'}</small>
        </div>
        <div class="oc-dir">{st.phase === 'thanks' ? '🙏' : '↻'}</div>
      </div>
    );

  // ── 등록된 묶음 ──
  const meldBox = st.melds.length > 0 && (
    <div class="hl-melds">
      {st.melds.map((m) => {
        const can = myTurn && st.phase === 'meld' && sel.length > 0 && attachOk && canAttach(m, sel, R);
        return (
          <button key={m.id} class={`hl-meld${can ? ' can' : ''}`} onClick={() => attachTo(m.id)} disabled={!can}
            aria-label={`${names[m.owner] ?? '?'}의 묶음 ${m.cards.map(cardLabel).join(' ')}${can ? ', 붙이기' : ''}`}>
            <small>{names[m.owner] ?? '?'}</small>
            <span class="cards small-cards">{m.cards.map((c) => <PlayingCard key={c} card={c} />)}</span>
          </button>
        );
      })}
    </div>
  );

  // ── 내 조작 ──
  let controls = null;
  if (myTurn && st.phase === 'draw') {
    controls = (
      <div class="oc-controls">
        <div class="hint">한 장 가져와요{st.s.takeMeld === 'on' ? ' (버린 카드는 바로 등록할 때만)' : ''}</div>
        <button class="btn primary big" onClick={() => send({ type: 'draw' })}>🂠 덱에서 한 장</button>
        {st.s.takeMeld === 'on'
          ? takeUses.map((u, i) => (
            <button key={i} class="btn big" onClick={() => send({ type: 'take', cards: u.cards, to: u.to })}>♻️ 버린 카드로 등록: {useLabel(top!, u)}</button>
          ))
          : top !== undefined && <button class="btn big" onClick={() => send({ type: 'take' })}>♻️ 버린 {cardLabel(top)} 가져오기</button>}
        {st.s.stop === 'on' && (
          <button class="btn ghost" onClick={() => send({ type: 'stop' })}>✋ 스톱! (내 점수 {handPoints(hand)})</button>
        )}
      </div>
    );
  } else if (myTurn && st.phase === 'meld') {
    controls = (
      <div class="oc-controls">
        <div class="hint">
          {sel.length === 0 ? '카드를 골라 등록하거나 묶음에 붙이고, 마지막에 한 장 버려요'
            : canMeld ? '등록할 수 있어요' : attachOk && st.melds.some((m) => canAttach(m, sel, R)) ? '노랗게 빛나는 묶음을 누르면 붙여요'
              : sel.length === 1 ? '이 카드를 버릴까요?' : !reg && min && isMeld(sel, R) ? `처음 등록은 ${min}점 이상이에요` : '아직 묶음이 아니에요'}
        </div>
        <div class="bj-buttons">
          <button class="btn primary big" disabled={!canMeld} onClick={() => send({ type: 'meld', cards: sel })}>📥 등록</button>
          <button class="btn big" disabled={sel.length !== 1} onClick={() => send({ type: 'discard', card: sel[0] })}>🗑 버리기</button>
        </div>
        <button class="btn ghost" onClick={hint}>💡 묶음 찾아 주기</button>
      </div>
    );
  } else if (thanksUses.length > 0) {
    controls = (
      <div class="oc-controls">
        {thanksUses.map((u, i) => (
          <button key={i} class="btn huge lc-call" onClick={() => { buzz(50); send({ type: 'thanks', cards: u.cards, to: u.to }); }}>🙏 땡큐! {useLabel(st.lastDiscard!.card, u)}</button>
        ))}
        <button class="btn ghost" onClick={() => send({ type: 'pass' })}>넘기기</button>
      </div>
    );
  } else if (live && iPlay) {
    controls = <div class="hint">{st.phase === 'thanks' ? '땡큐! 를 기다리는 중…' : `${names[st.turn] ?? '?'} 차례예요…`}</div>;
  } else if (live || (st.phase === 'wait' && !iPlay)) {
    controls = <div class="hint">다음 판부터 같이 해요</div>;
  }

  let resultLine = null;
  if (st.phase === 'result' && st.winners.length > 0) {
    const w = st.winners[0];
    const how = st.how === 'hula' ? '🀄 훌라!' : st.how === 'stop' ? (st.stopBy === w ? '✋ 스톱 성공' : `✋ ${names[st.stopBy] ?? '?'} 스톱 실패`)
      : st.how === 'deck' ? '덱이 떨어져서 점수가 가장 낮은 사람' : '다 냈다!';
    resultLine = <div class="result-line">🏆 {names[w] ?? '?'} {how} +{st.payout[w] ?? 0}</div>;
  }

  // ── 자리 하나 (상대 칸 · 내 줄 같이 씀) ──
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const inRound = st.participants.includes(seat);
    const win = st.phase === 'result' && st.winners.includes(seat);
    const shown = st.phase === 'result' ? sortHand(st.hands?.[seat] ?? []) : [];
    return (
      <Seat key={seat} variant={variant} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat}
        away={props.away[seat]} bubble={props.bubbles[seat]} active={(st.phase === 'draw' || st.phase === 'meld') && st.turn === seat}>
        <div class="dice">
          {!inRound ? <span class="hint">다음 판</span>
            : st.phase === 'result'
              ? <span class="cards small-cards">{shown.map((c) => <PlayingCard key={c} card={c} />)}{shown.length === 0 && '🎉'}</span>
              : <span class={`oc-count${count(seat) <= 2 ? ' one' : ''}`}><i class="mini-backs" aria-hidden="true" />×{count(seat)}</span>}
          {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        </div>
        {inRound && st.registered[seat] && st.phase !== 'result' && <div class="said">📥 등록함</div>}
        {st.phase === 'result' && inRound && <div class="said">{st.pts[seat] ?? 0}점</div>}
        <div class="score">
          🪙 {st.bank[seat] ? st.bank[seat].n : '—'}
          {st.phase === 'result' && st.payout[seat] !== undefined && (
            <b class={(st.payout[seat] ?? 0) >= 0 ? 'plus' : 'minus'}> {(st.payout[seat] ?? 0) > 0 ? '+' : ''}{st.payout[seat]}</b>
          )}
        </div>
        {win && <div class="crown">🏆</div>}
      </Seat>
    );
  };
  const opps = seated.filter(([seat]) => seat !== mySeat);
  const meSeated = seated.find(([seat]) => seat === mySeat);

  return (
    <div class="dice-game hula fit-game">
      <div class="round-head g-head">
        <b>{st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 · ` : ''}🀄 훌라</b>
        <span class="head-right">
          {live && <span class={`timer${left <= 3 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <div {...oppGrid(opps.length)}>
        {opps.map(([seat, p]) => seatView(seat, p, 'pod'))}
      </div>
      <div class="g-mid">
        {center}
        {meldBox}
        {resultLine}
      </div>
      <div class="g-me">
        {meSeated && seatView(meSeated[0], meSeated[1], 'bar')}
        {iPlay && hand.length > 0 && live && (
          <div class="my-cup oc-hand">
            <Fan>
              {hand.map((c) => (
                <PlayingCard key={c} card={c} big sel={sel.includes(c)} onClick={myTurn && st.phase === 'meld' ? () => tap(c) : undefined} />
              ))}
            </Fan>
          </div>
        )}
      </div>
      <div class="g-ctrl">
        {iPlay && hand.length > 0 && live && <div class="hint">내 손패 {hand.length}장 · {handPoints(hand)}점</div>}
        {controls}
      </div>
      {help && (
        <div class="modal-backdrop" onClick={() => setHelp(false)}>
          <div class="modal">
            <b>🀄 훌라</b>
            <ul class="rule-text">{rulesText(st).map((t, i) => <li key={i}>{t}</li>)}</ul>
            <button class="btn primary" onClick={() => setHelp(false)}>알겠어</button>
          </div>
        </div>
      )}
    </div>
  );
}

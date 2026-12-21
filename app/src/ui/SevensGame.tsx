// 세븐 (7 늘어놓기) 화면
// 판(모양마다 A~K 한 줄)은 모두에게 보인다. 내 손패는 privateView 로 받은 것만.
import { useEffect, useState } from 'preact/hooks';
import type { SevensAction, SevensState } from '../engine/sevens';
import { active, passLeft } from '../engine/sevens';
import { canPlay } from '../engine/sevensMath';
import { type Card, RANK_LABEL, SUIT_LABEL, cardOf, cardLabel } from '../engine/cards';
import type { ChatMsg, Player } from '../net/room';
import { Seat } from './Seat';
import { PlayingCard } from './Card';
import { Fan, oppGrid } from './Table';
import { buzz, play } from '../sound/sfx';

type View = Omit<SevensState, 'rng' | 'hands'> & {
  counts?: Record<string, number>;
  hands?: Record<string, Card[]>;
};

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s;
  return [
    '카드를 모두 나누고, 7 네 장은 판에 놓아요. ◆7 을 가졌던 사람부터 시작해요.',
    '모양마다 7부터 위(8, 9 … K)나 아래(6, 5 … A)로 바로 이어지는 카드 한 장을 내요.',
    `낼 카드가 없으면 패스. 낼 수 있어도 일부러 패스할 수 있어요 (남을 막기!). 패스는 ${s.passes === 0 ? '끝없이 할 수 있어요' : `${s.passes}번까지, 그다음에도 못 내면 빠지고 손패를 판에 놓아요`}.`,
    '빠진 사람 카드는 판의 제자리에 놓였다가 줄이 닿으면 이어져요.',
    '손패를 먼저 다 낸 사람부터 1등, 2등 … 빠진 사람은 꼴찌 (늦게 빠진 사람이 위).',
    `나보다 순위가 위인 사람마다 🪙 ${s.perRank}을 내요. 제한시간 ${s.time}초 (넘기면 낼 수 있는 카드를 대신 내요).`,
  ];
}

export function SevensGame(props: {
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
  onAction: (a: SevensAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false);
  const myTurn = !!st && st.phase === 'play' && st.turn === mySeat;
  useEffect(() => {
    if (myTurn) { play('ding'); buzz([30, 50, 30]); }
  }, [myTurn, st?.plays, st?.last?.at]);

  if (!st || st.game !== 'sevens') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const iPlay = st.participants.includes(mySeat);
  const live = st.phase === 'play';
  const hand = props.priv && props.priv.round === st.round && live ? props.priv.hand ?? [] : st.hands?.[mySeat] ?? [];
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const count = (x: string) => st.counts?.[x] ?? st.hands?.[x]?.length ?? 0;
  const left = Math.max(0, Math.ceil((st.deadline - now) / 1000));
  const can = hand.filter((c) => canPlay(c, st.board));
  const passes = passLeft(st, mySeat);

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = Object.keys(st.bank).filter((x) => players[x])
      .map((x) => ({ x, gain: st.bank[x].n - st.bank[x].debt - (st.startNet[x] ?? st.bank[x].n) }))
      .sort((a, b) => b.gain - a.gain);
    return (
      <div class="dice-game final">
        <h2>🏁 7️⃣ 세븐 끝!</h2>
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

  const send = (a: SevensAction) => {
    play('tap');
    buzz(30);
    props.onAction(a);
  };

  // ── 판: 모양마다 A ~ K ──
  const board = st.phase === 'wait'
    ? <div class="target-box"><div class="cup">7️⃣</div><div>두 명 이상 모이면 시작해요</div></div>
    : (
      <div class="sv-board" role="grid" aria-label="세븐 판">
        {[0, 1, 2, 3].map((s) => (
          <div key={s} class={`sv-row${s === 1 || s === 2 ? ' red' : ''}`} role="row">
            <b class="sv-suit">{SUIT_LABEL[s]}</b>
            {RANK_LABEL.map((r, k) => {
              const c = cardOf(s, k);
              const on = st.board.includes(c);
              const next = !on && canPlay(c, st.board);
              const just = st.last?.card === c;
              return <span key={k} role="gridcell" class={`sv-slot${on ? ' on' : ''}${next ? ' next' : ''}${just ? ' just' : ''}`} aria-label={on ? cardLabel(c) : `${SUIT_LABEL[s]}${r} 빈칸`}>{on ? r : next ? '·' : ''}</span>;
            })}
          </div>
        ))}
      </div>
    );
  const lastLine = st.last && live
    ? <div class="lc-claim">{names[st.last.seat] ?? '?'}: {st.last.card === null ? '패스' : `${cardLabel(st.last.card)} 냈어요`}</div>
    : null;

  // ── 내 조작 ──
  let controls = null;
  if (myTurn) {
    const passOk = passes > 0 || can.length === 0;
    controls = (
      <div class="oc-controls">
        <div class="hint">{can.length > 0 ? '빛나는 카드를 누르면 내요' : '낼 카드가 없어요'}</div>
        <button class={`btn big${can.length === 0 ? ' primary' : ''}`} disabled={!passOk} onClick={() => send({ type: 'pass' })}>
          {passes <= 0 && can.length === 0 ? '🚧 패스 (빠져요)' : `✋ 패스 (${st.s.passes === 0 ? '끝없이' : `${passes}번 남음`})`}
        </button>
      </div>
    );
  } else if (live && iPlay && st.out.includes(mySeat)) {
    controls = <div class="hint">패스를 다 써서 빠졌어요. 구경해요 👀</div>;
  } else if (live && iPlay && st.done.includes(mySeat)) {
    controls = <div class="hint">🎉 다 냈어요! {st.done.indexOf(mySeat) + 1}등</div>;
  } else if (live && iPlay) {
    controls = <div class="hint">{names[st.turn] ?? '?'} 차례예요…</div>;
  } else if (live || (st.phase === 'wait' && !iPlay)) {
    controls = <div class="hint">다음 판부터 같이 해요</div>;
  }

  let resultLine = null;
  if (st.phase === 'result' && st.ranking.length > 0) {
    const w = st.ranking[0];
    resultLine = <div class="result-line">🏆 {names[w] ?? '?'} +{st.payout[w] ?? 0}</div>;
  }

  // ── 자리 하나 (상대 칸 · 내 줄 같이 씀) ──
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const inRound = st.participants.includes(seat);
    const rank = st.phase === 'result' ? st.ranking.indexOf(seat) + 1 : st.done.indexOf(seat) + 1;
    return (
      <Seat key={seat} variant={variant} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat}
        away={props.away[seat]} bubble={props.bubbles[seat]} active={live && st.turn === seat}>
        <div class="dice">
          {!inRound ? <span class="hint">다음 판</span>
            : st.out.includes(seat) ? <span class="hint">🚧 빠짐</span>
              : rank > 0 ? <span class="oc-count one">🎉 {rank}등</span>
                : <span class={`oc-count${count(seat) <= 2 ? ' one' : ''}`}><i class="mini-backs" aria-hidden="true" />×{count(seat)}</span>}
          {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        </div>
        {inRound && live && active(st).includes(seat) && st.s.passes !== 0 && (
          <div class="said">패스 {'✋'.repeat(st.passes[seat] ?? 0)}{'·'.repeat(Math.max(0, passLeft(st, seat)))}</div>
        )}
        <div class="score">
          🪙 {st.bank[seat] ? st.bank[seat].n : '—'}
          {st.phase === 'result' && st.payout[seat] !== undefined && (
            <b class={(st.payout[seat] ?? 0) >= 0 ? 'plus' : 'minus'}> {(st.payout[seat] ?? 0) > 0 ? '+' : ''}{st.payout[seat]}</b>
          )}
        </div>
        {st.phase === 'result' && st.ranking[0] === seat && <div class="crown">🏆</div>}
      </Seat>
    );
  };
  const opps = seated.filter(([seat]) => seat !== mySeat);
  const meSeated = seated.find(([seat]) => seat === mySeat);

  return (
    <div class="dice-game sevens fit-game">
      <div class="round-head g-head">
        <b>{st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 · ` : ''}7️⃣ 세븐</b>
        <span class="head-right">
          {live && <span class={`timer${left <= 3 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <div {...oppGrid(opps.length)}>
        {opps.map(([seat, p]) => seatView(seat, p, 'pod'))}
      </div>
      <div class="g-mid">
        {board}
        {lastLine}
        {resultLine}
      </div>
      <div class="g-me">
        {meSeated && seatView(meSeated[0], meSeated[1], 'bar')}
        {iPlay && hand.length > 0 && live && (
          <div class="my-cup oc-hand">
            <Fan>
              {hand.map((c) => {
                const ok = myTurn && can.includes(c);
                return <PlayingCard key={c} card={c} big can={ok ? true : undefined} onClick={ok ? () => send({ type: 'play', card: c }) : undefined} />;
              })}
            </Fan>
          </div>
        )}
      </div>
      <div class="g-ctrl">
        {controls}
      </div>
      {help && (
        <div class="modal-backdrop" onClick={() => setHelp(false)}>
          <div class="modal">
            <b>7️⃣ 세븐</b>
            <ul class="rule-text">{rulesText(st).map((t, i) => <li key={i}>{t}</li>)}</ul>
            <button class="btn primary" onClick={() => setHelp(false)}>알겠어</button>
          </div>
        </div>
      )}
    </div>
  );
}

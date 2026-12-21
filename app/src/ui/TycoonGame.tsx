// 대부호 화면
// 내 손패는 privateView 로만. 판 위 묶음 · 남은 장수 · 계급은 모두에게 보인다.
import { useEffect, useState } from 'preact/hooks';
import type { TycoonAction, TycoonState } from '../engine/tycoon';
import { TITLE_NAME, active, tablePlay } from '../engine/tycoon';
import { beats, playOf } from '../engine/tycoonMath';
import { type Card } from '../engine/cards';
import type { ChatMsg, Player } from '../net/room';
import { Seat } from './Seat';
import { PlayingCard } from './Card';
import { Fan, oppGrid } from './Table';
import { buzz, play } from '../sound/sfx';

type View = Omit<TycoonState, 'rng' | 'hands' | 'got'> & { counts?: Record<string, number> };

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s;
  return [
    `카드를 모두 나눠요. 세기: 3 < 4 < … < K < A < 2${s.joker === 'on' ? ' < 조커' : ''}.`,
    '처음 내는 사람은 같은 숫자 묶음(1~4장)을 아무거나 내요. 다음 사람은 같은 장수로 더 센 숫자를 내거나 패스해요.',
    '모두 패스하면 판을 치우고, 마지막에 낸 사람이 새로 내요.',
    s.joker === 'on' ? '🃏 조커는 한 장으로 내면 무엇보다 세고(그러면 바로 판이 끝나요), 묶음에서는 아무 숫자 대신 써요.' : '',
    s.revolution === 'on' ? '✊ 혁명: 4장 이상 한꺼번에 내면 세기가 뒤집혀요 (한 번 더 하면 돌아와요).' : '',
    s.eight === 'on' ? '✂️ 8 자르기: 8 이 든 묶음을 내면 판이 끊기고 낸 사람이 새로 내요.' : '',
    '먼저 다 낸 순서로 계급: 👑 대부호 · 💰 부호 · 🙂 평민 · 🥲 빈민 · 🧺 대빈민 (셋이면 대부호 · 평민 · 대빈민).',
    s.trade === 'on' ? '다음 판 시작에 대빈민은 가장 센 카드 2장을 대부호에게, 빈민은 1장을 부호에게 바쳐요. 받은 사람은 아무 카드나 같은 장수를 돌려줘요. 첫 판 다음부터는 대빈민이 먼저 내요.' : '',
    `배틀칩: 대부호 +${s.bet * 2} · 부호 +${s.bet} · 빈민 −${s.bet} · 대빈민 −${s.bet * 2}. 모자라면 가족 대출 500.`,
    `제한시간 ${s.time}초. 넘기면 판이 있으면 패스, 처음 낼 차례면 가장 약한 한 장.`,
  ].filter(Boolean);
}

export function TycoonGame(props: {
  state: View | null;
  priv: { round?: number; hand?: Card[]; got?: Card[] } | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: TycoonAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false);
  const [sel, setSel] = useState<Card[]>([]);
  const myTurn = !!st && st.phase === 'play' && st.turn === mySeat;
  useEffect(() => { if (myTurn) { play('ding'); buzz([30, 50, 30]); } }, [myTurn, st?.table?.cards.join()]);
  useEffect(() => { setSel([]); }, [st?.round, st?.phase, st?.turn, st?.table?.cards.join()]);
  useEffect(() => { if (st?.phase === 'result') play(st.out[0] === mySeat ? 'win' : 'lose'); }, [st?.phase, st?.round]);

  if (!st || st.game !== 'tycoon') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const iPlay = st.participants.includes(mySeat);
  const live = st.phase === 'play' || st.phase === 'trade';
  const priv = props.priv && props.priv.round === st.round && live ? props.priv : null;
  const hand = priv?.hand ?? [];
  const got = priv?.got ?? [];
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const left = Math.max(0, Math.ceil((st.deadline - now) / 1000));
  const send = (a: TycoonAction) => { play('tap'); buzz(30); props.onAction(a); };
  const toggle = (c: Card) => { play('tap'); setSel(sel.includes(c) ? sel.filter((x) => x !== c) : [...sel, c]); };

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = Object.keys(st.bank).filter((x) => players[x])
      .map((x) => ({ x, gain: st.bank[x].n - st.bank[x].debt - (st.startNet[x] ?? st.bank[x].n) }))
      .sort((a, b) => b.gain - a.gain);
    return (
      <div class="dice-game final">
        <h2>🏁 👑 대부호 끝!</h2>
        <ol class="ranking">
          {rows.map(({ x, gain }, i) => (
            <li key={x} class={x === mySeat ? 'mine' : ''}>
              <span>{['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`} {names[x]} {st.titles[x] ? <small>{TITLE_NAME[st.titles[x]]}</small> : null}</span>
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

  // ── 가운데: 판 위 묶음 ──
  const t = tablePlay(st);
  const center = st.phase === 'wait'
    ? <div class="target-box"><div class="cup">👑</div><div>세 명 이상 모이면 시작해요 (여덟 명까지)</div></div>
    : (
      <div class={`target-box df-table${st.rev ? ' rev' : ''}`}>
        {st.rev && <b class="df-rev">✊ 혁명 중! 약한 숫자가 세요</b>}
        {st.table
          ? <><span class="cards">{st.table.cards.map((c) => <PlayingCard key={c} card={c} big />)}</span><small>{names[st.table.by] ?? '?'} · {st.table.cards.length}장</small></>
          : st.phase === 'trade' ? <span class="hint">🤝 카드 바치는 중…</span> : <span class="hint">판이 비었어요. 아무 묶음이나 내요</span>}
      </div>
    );

  // ── 조작 ──
  let controls = null;
  const owe = st.owe[mySeat] ?? 0;
  if (st.phase === 'trade' && iPlay) {
    controls = owe > 0 ? (
      <div class="oc-controls">
        <div class="hint strong">🤝 {names[st.tradeTo[mySeat]] ?? '?'}에게서 {got.length}장을 받았어요. 돌려줄 카드 {owe}장을 골라요 ⏱ {left}</div>
        <button class="btn primary big" disabled={sel.length !== owe} onClick={() => send({ type: 'give', cards: sel })}>🤝 {sel.length}/{owe}장 돌려주기</button>
      </div>
    ) : <div class="hint">대부호 · 부호가 카드를 돌려주는 중… ⏱ {left}</div>;
  } else if (myTurn) {
    const p = playOf(sel);
    const okCount = !t || (p && p.count === t.count);
    const legal = !!p && okCount && (!t || beats(p, t, st.rev));
    controls = (
      <div class="oc-controls">
        <div class="hint strong">{t ? `${t.count}장, ${st.rev ? '더 약한' : '더 센'} 숫자를 내거나 패스 ⏱ ${left}` : `아무 묶음이나 내요 ⏱ ${left}`}</div>
        <div class={t ? 'bet-main' : 'bj-buttons one'}>
          {t && <button class="btn ghost big" onClick={() => send({ type: 'pass' })}>🙅 패스</button>}
          <button class="btn primary big" disabled={!legal} onClick={() => send({ type: 'play', cards: sel })}>🃏 {sel.length > 0 ? `${sel.length}장 내기` : '카드를 골라요'}</button>
        </div>
      </div>
    );
  } else if (st.phase === 'play' && iPlay && st.out.includes(mySeat)) {
    controls = <div class="hint">🎉 다 냈어요! ({st.out.indexOf(mySeat) + 1}등) 구경해요</div>;
  } else if (st.phase === 'play' && iPlay) {
    controls = <div class="hint">{names[st.turn] ?? '?'} 차례예요…</div>;
  } else if (live || (st.phase === 'wait' && !iPlay)) {
    controls = <div class="hint">다음 판부터 같이 해요</div>;
  }

  let resultLine = null;
  if (st.phase === 'result') {
    resultLine = <div class="result-line">{st.out.map((x, i) => `${i + 1}. ${names[x] ?? '?'} ${TITLE_NAME[st.titles[x]] ?? ''}`).join(' · ')}</div>;
  }

  // ── 자리 하나 (상대 칸 · 내 줄 같이 씀) ──
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const inRound = st.participants.includes(seat);
    const place = st.out.indexOf(seat);
    const title = st.titles[seat];
    return (
      <Seat key={seat} variant={variant} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat}
        away={props.away[seat]} bubble={props.bubbles[seat]} active={st.phase === 'play' && st.turn === seat}>
        <div class="dice">
          {!inRound ? <span class="hint">다음 판</span>
            : place >= 0 && st.phase === 'play' ? <b>🎉 {place + 1}등</b>
              : <span class={`oc-count${(st.counts?.[seat] ?? 0) <= 2 ? ' one' : ''}`}><i class="mini-backs" aria-hidden="true" />×{st.counts?.[seat] ?? 0}</span>}
          {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        </div>
        {inRound && title && <div class="hd-role">{TITLE_NAME[title]}</div>}
        {inRound && st.phase === 'play' && st.passed.includes(seat) && <div class="said">🙅 패스</div>}
        <div class="score">
          🪙 {st.bank[seat] ? st.bank[seat].n : '—'}
          {st.phase === 'result' && st.payout[seat] !== undefined && (
            <b class={(st.payout[seat] ?? 0) >= 0 ? 'plus' : 'minus'}> {(st.payout[seat] ?? 0) > 0 ? '+' : ''}{st.payout[seat]}</b>
          )}
        </div>
      </Seat>
    );
  };
  const opps = seated.filter(([seat]) => seat !== mySeat);
  const meSeated = seated.find(([seat]) => seat === mySeat);

  return (
    <div class="dice-game tycoon fit-game">
      <div class="round-head g-head">
        <b>{st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 · ` : ''}👑 대부호</b>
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
        {resultLine}
      </div>
      <div class="g-me">
        {meSeated && seatView(meSeated[0], meSeated[1], 'bar')}
        {iPlay && hand.length > 0 && live && (
          <div class="my-cup oc-hand">
            <Fan>
              {hand.map((c) => (
                <PlayingCard key={c} card={c} big sel={sel.includes(c)} extra={got.includes(c) ? 'fresh' : undefined}
                  onClick={myTurn || owe > 0 ? () => toggle(c) : undefined} />
              ))}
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
            <b>👑 대부호</b>
            <ul class="rule-text">{rulesText(st).map((x, i) => <li key={i}>{x}</li>)}</ul>
            <button class="btn primary" onClick={() => setHelp(false)}>알겠어</button>
          </div>
        </div>
      )}
    </div>
  );
}

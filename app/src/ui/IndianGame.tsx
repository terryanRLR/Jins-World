// 인디언 포커 화면
// 남의 카드는 privateView 의 others 로 받는다. 내 카드는 판이 끝날 때까지 안 보인다 (뒷면 + 🙈).
import { useEffect, useState } from 'preact/hooks';
import type { IndianAction, IndianBet, IndianState } from '../engine/indian';
import { PENALTY_X, alive, cardValue, raiseTo } from '../engine/indian';
import { type Card } from '../engine/cards';
import type { ChatMsg, Player } from '../net/room';
import { Seat } from './Seat';
import { PlayingCard } from './Card';
import { oppGrid } from './Table';
import { buzz, play } from '../sound/sfx';

type View = Omit<IndianState, 'rng' | 'cards'> & { cards?: Record<string, Card> };

export const INDIAN_BET_NAME: Record<IndianBet, string> = { check: '체크', call: '콜', raise: '레이즈', half: '하프', fold: '폴드' };

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s;
  return [
    `판마다 모두 기본 판돈 🪙 ${s.ante}을 내고 카드를 한 장씩 이마에 붙여요.`,
    '🙈 내 카드만 안 보이고, 남의 카드는 다 보여요. 남의 카드와 남이 거는 모습으로 내 카드를 짐작해요.',
    '한 바퀴 돌며 걸어요: 체크(안 걸고 넘기기) · 콜(맞추기) · 레이즈(두 배로 올리기) · 하프(판돈의 반만큼 올리기) · 폴드(포기).',
    `한 사람이 ${s.raises === 2 ? '두 번' : '한 번'}까지 올려요.${s.cap ? ` 거는 돈은 기본 판돈의 ${s.cap}배까지.` : ''} 판마다 먼저 말하는 사람이 한 자리씩 돌아요.`,
    s.deck === 'ten' ? '카드는 A~10 만 써요. A = 1 이 가장 낮고 10 이 가장 높아요.' : '카드는 52장. A 가 가장 높고, 2 가 가장 낮아요. 무늬는 상관없어요.',
    '끝까지 남은 사람 중 숫자가 가장 높은 사람이 판돈을 가져가요. 같으면 나눠요.',
    s.penalty === 'on' ? `가장 높은 카드(${s.deck === 'ten' ? '10' : 'A'})를 들고 폴드하면 기본 판돈 × ${PENALTY_X} 벌금을 이긴 사람에게 줘요.` : '',
    `제한시간 ${s.time}초. 넘기면 맞출 돈이 없으면 체크, 있으면 폴드.`,
    '폰 하나 모드는 없어요 (남의 카드만 보여야 해서). 온라인 방에서 해요.',
    '배틀칩은 가족 게임용 가짜 돈이에요. 모자라면 가족 대출 500!',
  ].filter(Boolean);
}

export function IndianGame(props: {
  state: View | null;
  priv: { round?: number; others?: Record<string, Card> } | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: IndianAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false);
  const myTurn = !!st && st.phase === 'bet' && st.turn === mySeat;
  useEffect(() => {
    if (myTurn) { play('ding'); buzz([30, 50, 30]); }
  }, [myTurn, st?.last?.at]);
  useEffect(() => {
    if (st?.phase === 'result') play(st.winners.includes(mySeat) ? 'win' : 'lose');
  }, [st?.phase, st?.round]);

  if (!st || st.game !== 'indian') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const iPlay = st.participants.includes(mySeat);
  const live = st.phase === 'bet';
  const seen = live && props.priv && props.priv.round === st.round ? props.priv.others ?? {} : st.cards ?? {};
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const left = Math.max(0, Math.ceil((st.deadline - now) / 1000));

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = Object.keys(st.bank).filter((x) => players[x])
      .map((x) => ({ x, gain: st.bank[x].n - st.bank[x].debt - (st.startNet[x] ?? st.bank[x].n) }))
      .sort((a, b) => b.gain - a.gain);
    return (
      <div class="dice-game final">
        <h2>🏁 🙈 인디언 포커 끝!</h2>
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

  const send = (a: IndianAction) => {
    play('tap');
    buzz(30);
    props.onAction(a);
  };

  const center = st.phase === 'wait'
    ? <div class="target-box"><div class="cup">🙈</div><div>두 명 이상 모이면 시작해요 (여덟 명까지)</div></div>
    : (
      <div class="sp-pot">
        <small>판돈</small>
        <b>🪙 {st.pot}</b>
        {live && <small>{st.curBet > 0 ? `이번 판 ${st.curBet}` : '아직 아무도 안 걸었어요'}</small>}
      </div>
    );
  const lastLine = st.last && live
    ? <div class="lc-claim">{names[st.last.seat] ?? '?'}: {INDIAN_BET_NAME[st.last.kind]}{st.last.amount > 0 ? ` 🪙 ${st.last.amount}` : ''}</div>
    : null;

  let controls = null;
  if (myTurn) {
    const toCall = st.curBet - (st.bets[mySeat] ?? 0);
    const canRaise = (st.raised[mySeat] ?? 0) < st.s.raises;
    const btn = (kind: IndianBet, label: string, cls = 'btn big') => (
      <button key={kind} class={cls} onClick={() => send({ type: 'bet', kind })}>{label}</button>
    );
    const up = (kind: 'raise' | 'half', label: string) => {
      const to = raiseTo(st, mySeat, kind);
      return to > st.curBet
        ? <button key={kind} class="btn" aria-label={`${label} 🪙 ${to - (st.bets[mySeat] ?? 0)}`} onClick={() => send({ type: 'bet', kind })}>
          <span>{label}</span><small>🪙 {to - (st.bets[mySeat] ?? 0)}</small>
        </button>
        : null;
    };
    const ups = canRaise ? [up('raise', st.curBet === 0 ? '🪙 베팅' : '⏫ 레이즈'), up('half', '💥 하프')].filter(Boolean) : [];
    controls = (
      <div class="oc-controls bet-pad">
        <div class="hint">🙈 내 카드는 안 보여요. 남의 카드를 보고 정해요</div>
        {ups.length > 0 && <div class="bet-ups" style={{ '--n': ups.length }}>{ups}</div>}
        <div class="bet-main">
          {btn('fold', '🏳️ 폴드', 'btn ghost big')}
          {toCall === 0 ? btn('check', '✋ 체크', 'btn primary big') : btn('call', `🤝 콜 🪙 ${toCall}`, 'btn primary big')}
        </div>
      </div>
    );
  } else if (live && iPlay && st.folded[mySeat]) {
    controls = <div class="hint">폴드했어요. 구경해요 👀</div>;
  } else if (live && iPlay) {
    controls = <div class="hint">{names[st.turn] ?? '?'} 차례예요…</div>;
  } else if (live || (st.phase === 'wait' && !iPlay)) {
    controls = <div class="hint">다음 판부터 같이 해요</div>;
  }

  let resultLine = null;
  if (st.phase === 'result' && st.winners.length > 0 && st.cards) {
    const w = st.winners;
    const c = st.cards[w[0]];
    const how = alive(st).length > 1 && c !== undefined ? `카드 ${cardValue(c, st.s.deck) === 14 ? 'A' : cardValue(c, st.s.deck)}` : '다 폴드해서';
    resultLine = (
      <div class="result-line">
        🏆 {w.map((x) => names[x] ?? '?').join(' · ')} {how} +{(st.payout[w[0]] ?? 0)}
        {st.fined.length > 0 && <div class="hint">💸 {st.fined.map((x) => names[x] ?? '?').join(' · ')} 벌금!</div>}
      </div>
    );
  }

  // ── 자리 하나 (상대 칸 · 내 줄 같이 씀) ──
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const inRound = st.participants.includes(seat);
    const win = st.phase === 'result' && st.winners.includes(seat);
    const card = seen[seat];
    const hidden = live && seat === mySeat;
    return (
      <Seat key={seat} variant={variant} extra={inRound && st.folded[seat] ? 'folded' : undefined} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat}
        away={props.away[seat]} bubble={props.bubbles[seat]} active={live && st.turn === seat}>
        <div class="dice">
          {!inRound ? <span class="hint">다음 판</span>
            : hidden || card === undefined
              ? <span class="in-forehead"><PlayingCard back big label={seat === mySeat ? '내 카드 (안 보여요)' : '카드'} />{seat === mySeat && <b>🙈 ?</b>}</span>
              : <span class="in-forehead"><PlayingCard card={card} big can={win ? true : undefined} /></span>}
          {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        </div>
        {inRound && seat === st.starter && live && <div class="hd-role">먼저</div>}
        {inRound && st.folded[seat] && <div class="said fold-tag">🏳️ 폴드</div>}
        {inRound && !st.folded[seat] && live && (st.bets[seat] ?? 0) > 0 && <div class="said bet-tag">🪙 {st.bets[seat]}</div>}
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
    <div class="dice-game indian fit-game">
      <div class="round-head g-head">
        <b>{st.round}/{st.s.rounds}판 · 🙈 인디언 포커</b>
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
        {lastLine}
        {resultLine}
      </div>
      <div class="g-me">
        {meSeated && seatView(meSeated[0], meSeated[1], 'bar')}
      </div>
      <div class="g-ctrl">
        {controls}
      </div>
      {help && (
        <div class="modal-backdrop" onClick={() => setHelp(false)}>
          <div class="modal">
            <b>🙈 인디언 포커</b>
            <ul class="rule-text">{rulesText(st).map((t, i) => <li key={i}>{t}</li>)}</ul>
            <button class="btn primary" onClick={() => setHelp(false)}>알겠어</button>
          </div>
        </div>
      )}
    </div>
  );
}

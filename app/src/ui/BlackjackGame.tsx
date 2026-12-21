// 블랙잭 화면 (설계안 1-3, 3-2)
// 모두 같은 딜러와 동시에 한다. 딜러 두 번째 카드는 딜러 차례까지 엎어 둔 채로 받는다 (publicView 가 가린다).
import { useEffect, useState } from 'preact/hooks';
import type { BjHand, BjPlayer, BlackjackAction, BlackjackState, Outcome } from '../engine/blackjack';
import { isNatural, moveOptions } from '../engine/blackjack';
import { BETS, MIN_BET, handValue, type Card } from '../engine/blackjackMath';
import type { ChatMsg, Player } from '../net/room';
import { Seat } from './Seat';
import { oppGrid } from './Table';
import { PlayingCard } from './Card';
import { buzz, play } from '../sound/sfx';

type View = Omit<BlackjackState, 'rng' | 'shoe' | 'rc'> & { cardsLeft?: number };

const OUTCOME: Record<Outcome, string> = {
  bj: '블랙잭! 🎉', win: '이김 🏆', push: '비김', lose: '짐', bust: '버스트 💥', surrender: '항복 🏳️',
};

function rulesText(st: View): string[] {
  const s = st.s;
  const lines = [
    '모두가 딜러 한 명과 동시에 대결해요. 카드 합이 21에 가까우면 이겨요. 21을 넘으면 버스트!',
    'A 는 1 또는 11, J · Q · K 는 10 이에요. 처음 두 장이 A 와 10 이면 블랙잭!',
    '먼저 배틀칩을 걸고(10초), 카드 2장을 받아요. 히트는 한 장 더, 스탠드는 멈춤이에요 (20초).',
    `딜러는 16 이하면 받고 17 이상이면 멈춰요${s.soft17 === 'hit' ? ' (A 가 들어간 17에서는 받아요)' : ''}.`,
    `이기면 건 만큼 받고, 비기면 돌려받아요. 블랙잭은 ${s.bjPay === '3:2' ? '1.5배' : s.bjPay === '6:5' ? '1.2배' : '1배'}를 받아요.`,
  ];
  if (s.double === 'on') lines.push('더블: 처음 두 장일 때 건 만큼 더 걸고 딱 한 장만 받아요.');
  if (s.split > 0) lines.push(`스플릿: 같은 숫자 두 장이면 두 손으로 나눠요 (${s.split}번까지). A 를 나누면 한 장씩만 받아요.`);
  if (s.surrender === 'on') lines.push('항복: 처음 두 장을 보고 포기하면 건 것의 반을 돌려받아요.');
  if (s.insurance === 'on') lines.push('보험: 딜러가 A 를 보이면 건 것의 반을 더 걸 수 있어요. 딜러가 블랙잭이면 2배로 받아요.');
  lines.push(`${s.decks}벌로 하고, 75% 쓰면 다시 섞어요. 배틀칩이 모자라면 가족 대출 500!`);
  return lines;
}

/** 블랙잭도 다른 카드게임과 같은 카드 그림을 쓴다. 신발(여러 벌)이라 번호는 52로 나눈 나머지 */
export function CardView(props: { card?: Card; back?: boolean; big?: boolean }) {
  return <PlayingCard card={props.card === undefined ? undefined : props.card % 52} back={props.back} big={props.big} />;
}

function totalLabel(cards: Card[], natural: boolean): string {
  if (cards.length === 0) return '';
  if (natural) return '21 블랙잭';
  const v = handValue(cards);
  if (v.total > 21) return `${v.total} 버스트`;
  return v.soft && v.total < 21 ? `${v.total - 10} / ${v.total}` : String(v.total);
}

function HandView(props: { hand: BjHand; big?: boolean; active?: boolean; showOutcome: boolean }) {
  const h = props.hand;
  return (
    <div class={`bj-hand${props.active ? ' active' : ''}${h.outcome ? ` ${h.outcome}` : ''}`}>
      <span class="cards">{h.cards.map((c, i) => <CardView key={i} card={c} big={props.big} />)}</span>
      <span class="bj-total">{totalLabel(h.cards, isNatural(h))}{h.doubled ? ' ×2' : ''}</span>
      {props.showOutcome && h.outcome && <span class="bj-out">{OUTCOME[h.outcome]}</span>}
    </div>
  );
}

export function BlackjackGame(props: {
  state: View | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: BlackjackAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false);
  const me: BjPlayer | undefined = st?.players[mySeat];
  const iPlay = !!st && st.participants.includes(mySeat);
  const myHand = me?.hands[me.active];
  const needBet = st?.phase === 'bet' && iPlay && (me?.bet ?? 0) === 0;
  const needIns = st?.phase === 'insurance' && iPlay && me?.insured === 0;
  const needPlay = st?.phase === 'play' && iPlay && !!myHand && !myHand.done;
  const myTurn = needBet || needIns || needPlay;

  // 내가 고를 때가 오면 소리 · 진동
  useEffect(() => {
    if (!myTurn) return;
    play('ding');
    buzz([30, 50, 30]);
  }, [myTurn, st?.phase, st?.round]);
  // 결과 소리
  useEffect(() => {
    if (st?.phase !== 'result' || !me) return;
    if (me.net > 0) play('win');
    else if (me.net < 0) play('lose');
  }, [st?.phase, st?.round]);

  if (!st || st.game !== 'blackjack') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const timed = st.s.rounds === 0;
  const left = Math.max(0, Math.ceil((st.deadline - now) / 1000));
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const have = st.bank[mySeat]?.n ?? 0;
  const showResult = st.phase === 'result';

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = Object.keys(st.bank)
      .filter((x) => players[x])
      .map((x) => ({ seat: x, gain: st.bank[x].n - st.bank[x].debt - (st.startNet[x] ?? st.bank[x].n), n: st.bank[x].n, debt: st.bank[x].debt }))
      .sort((a, b) => b.gain - a.gain);
    return (
      <div class="dice-game final">
        <h2>🏁 🂡 블랙잭 끝!</h2>
        <ol class="ranking">
          {rows.map((r, i) => (
            <li key={r.seat} class={r.seat === mySeat ? 'mine' : ''}>
              <span>{['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`} {names[r.seat]}</span>
              <span class={r.gain >= 0 ? 'plus' : 'minus'}>{r.gain >= 0 ? '+' : ''}{r.gain}</span>
              <small>🪙 {r.n}{r.debt > 0 ? <b class="minus"> (빚 {r.debt})</b> : ''}</small>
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

  // ── 딜러 ──
  const dealerCards = st.dealer;
  const hidden = !st.holeShown && dealerCards.length > 0;
  const dealerTotal = dealerCards.length === 0 ? '' : hidden ? `${handValue(dealerCards).total} + ?` : totalLabel(dealerCards, dealerCards.length === 2 && handValue(dealerCards).total === 21);

  // ── 내 조작 ──
  let controls = null;
  if (needBet) {
    const broke = have < MIN_BET;
    controls = (
      <div class="bj-bet">
        <div class="hint">얼마 걸까요? 지금 🪙 <b>{have}</b>{broke ? ' · 모자라서 가족 대출 500을 받아요' : ''}</div>
        <div class="bet-row">
          {BETS.map((b) => (
            <button key={b} class="btn bet-chip" disabled={!broke && b > have || (broke && b !== MIN_BET)}
              onClick={() => { play('tap'); props.onAction({ type: 'bet', amount: b }); }}>🪙 {b}</button>
          ))}
        </div>
      </div>
    );
  } else if (needIns && me) {
    const half = Math.floor(me.bet / 2);
    controls = (
      <div class="bj-bet">
        <div>딜러가 <b>A</b>를 보여요! 보험 들까요? (🪙 {half})</div>
        <div class="actions">
          <button class="btn big" onClick={() => { play('tap'); props.onAction({ type: 'insure', yes: false }); }}>아니요</button>
          <button class="btn big primary" disabled={have < half} onClick={() => { play('tap'); props.onAction({ type: 'insure', yes: true }); }}>보험 들기</button>
        </div>
      </div>
    );
  } else if (needPlay && me && myHand) {
    const o = moveOptions(st, mySeat, me, myHand);
    controls = (
      <div class="bj-mine">
        {me.hands.length > 1 && <div class="hint">손 {me.active + 1}/{me.hands.length}</div>}
        <div class="bj-buttons">
          <button class="btn big primary" onClick={() => { play('tap'); props.onAction({ type: 'hit' }); }}>👆 히트</button>
          <button class="btn big" onClick={() => { play('tap'); props.onAction({ type: 'stand' }); }}>✋ 스탠드</button>
          {st.s.double === 'on' && myHand.cards.length === 2 && (
            <button class="btn big" disabled={!o.canDouble} onClick={() => { play('tap'); buzz(30); props.onAction({ type: 'double' }); }}>💰 더블</button>
          )}
          {st.s.split > 0 && o.canSplit && (
            <button class="btn big" onClick={() => { play('tap'); props.onAction({ type: 'split' }); }}>✂️ 스플릿</button>
          )}
          {o.canSurrender && (
            <button class="btn big ghost" onClick={() => { play('tap'); props.onAction({ type: 'surrender' }); }}>🏳️ 항복</button>
          )}
        </div>
      </div>
    );
  } else if (iPlay && (st.phase === 'bet' || st.phase === 'insurance' || st.phase === 'play')) {
    controls = <div class="hint">다른 사람을 기다리는 중…</div>;
  } else if (st.phase === 'dealer') {
    controls = <div class="hint">딜러 차례예요 🤵</div>;
  } else if (!iPlay && st.phase !== 'result') {
    controls = <div class="hint">다음 판부터 같이 해요</div>;
  }

  let resultLine = null;
  if (showResult && me && iPlay) {
    resultLine = (
      <div class="result-line">
        {me.net > 0 ? `🏆 +${me.net} 🪙` : me.net < 0 ? `😭 ${me.net} 🪙` : '비겼어요 🤝'}
      </div>
    );
  }

  // ── 자리 하나 (상대 칸 · 내 줄 같이 씀) ──
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const ps = st.players[seat];
    const inRound = st.participants.includes(seat);
    const waiting = !!ps && ((st.phase === 'bet' && ps.bet === 0) || (st.phase === 'insurance' && ps.insured === 0)
      || (st.phase === 'play' && ps.hands.some((h) => !h.done)));
    return (
      <Seat key={seat} variant={variant} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat}
        away={props.away[seat]} bubble={props.bubbles[seat]} active={waiting}>
        <div class="bj-seat">
          {!inRound ? <span class="hint">다음 판</span>
            : ps?.hands.length && variant === 'pod' ? ps.hands.map((h, i) => (
              <HandView key={i} hand={h} active={st.phase === 'play' && ps.hands.length > 1 && i === ps.active && !h.done} showOutcome={showResult} />
            ))
              : ps?.hands.length ? null : ps?.bet ? <span>🪙 {ps.bet} 걸었음</span> : <span class="hint">거는 중…</span>}
          {ps?.proxy && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        </div>
        <div class="score">
          🪙 {st.bank[seat]?.n ?? '—'}{ps?.bet ? ` · 걸음 ${ps.hands.reduce((a, h) => a + h.bet, 0) || ps.bet}` : ''}
          {showResult && ps && ps.net !== 0 && <b class={ps.net > 0 ? 'plus' : 'minus'}> {ps.net > 0 ? '+' : ''}{ps.net}</b>}
        </div>
        {showResult && ps && ps.net > 0 && <div class="crown">🏆</div>}
      </Seat>
    );
  };
  const opps = seated.filter(([seat]) => seat !== mySeat);
  const meSeated = seated.find(([seat]) => seat === mySeat);

  return (
    <div class="dice-game bj-game fit-game">
      <div class="round-head g-head">
        <b>{timed ? `${st.round}판 · 15분` : `${st.round}/${st.s.rounds}판`} · 🂡 블랙잭</b>
        <span class="head-right">
          {(st.phase === 'bet' || st.phase === 'insurance' || st.phase === 'play') && <span class={`timer${left <= 5 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <div {...oppGrid(opps.length)}>
        {opps.map(([seat, p]) => seatView(seat, p, 'pod'))}
      </div>
      <div class="g-mid">
        <div class={`dealer${hidden ? '' : ' open'}`}>
          <div class="dealer-name">🤵 딜러 {dealerTotal && <b class="bj-total">{dealerTotal}</b>}</div>
          <span class="cards">
            {dealerCards.length === 0 ? <span class="hint">{st.phase === 'bet' ? '배틀칩을 걸면 카드를 나눠요' : ''}</span>
              : <>{dealerCards.map((c, i) => <CardView key={i} card={c} big />)}{hidden && <CardView back big />}</>}
          </span>
          {typeof st.cardsLeft === 'number' && <small class="hint">남은 카드 {st.cardsLeft}장</small>}
        </div>
        {resultLine}
      </div>
      <div class="g-me">
        {meSeated && seatView(meSeated[0], meSeated[1], 'bar')}
        {me && me.hands.length > 0 && (
          <div class="bj-mine-hands">
            {me.hands.map((h, i) => (
              <HandView key={i} hand={h} big active={st.phase === 'play' && me.hands.length > 1 && i === me.active && !h.done} showOutcome={showResult} />
            ))}
          </div>
        )}
      </div>
      <div class="g-ctrl">
        {controls}
      </div>
      {help && (
        <div class="modal-backdrop" onClick={() => setHelp(false)}>
          <div class="modal">
            <b>🂡 블랙잭</b>
            {rulesText(st).map((t, i) => <p key={i} class="rule-text">{t}</p>)}
            <button class="btn primary" onClick={() => setHelp(false)}>알겠어</button>
          </div>
        </div>
      )}
    </div>
  );
}

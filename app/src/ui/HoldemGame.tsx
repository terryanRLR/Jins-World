// 텍사스 홀덤 화면
// 내 카드 2장은 privateView 로 받은 것만 보인다. 가운데 카드 · 판돈 · 건 돈은 모두에게 보인다.
import { useEffect, useState } from 'preact/hooks';
import type { HoldemAction, HoldemBet, HoldemState } from '../engine/holdem';
import { STREET_NAME, alive, optsOf, raiseTo, smallBlind } from '../engine/holdem';
import { CAT_NAME, evalHand } from '../engine/pokerMath';
import { type Card } from '../engine/cards';
import type { ChatMsg, Player } from '../net/room';
import { Seat } from './Seat';
import { PlayingCard } from './Card';
import { oppGrid } from './Table';
import { buzz, play } from '../sound/sfx';

type View = Omit<HoldemState, 'rng' | 'hands' | 'deck'> & {
  deckCount?: number;
  /** 판이 끝나면 끝까지 남은 사람 카드 공개 */
  hands?: Record<string, Card[]>;
};

export const HOLDEM_BET_NAME: Record<HoldemBet, string> = { check: '체크', call: '콜', raise: '레이즈', half: '하프', pot: '팟', fold: '폴드' };

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s;
  return [
    `판마다 딜러 버튼(D)이 한 자리씩 돌아요. 버튼 다음 사람이 스몰 블라인드 🪙 ${smallBlind(s)}, 그다음 사람이 빅 블라인드 🪙 ${s.blind}을 먼저 내요 (둘이면 버튼이 스몰).`,
    '내 카드 2장을 받아요. 나만 봐요.',
    '가운데 카드가 3장(플랍) → 1장(턴) → 1장(리버) 펼쳐져요. 가운데 카드는 모두 같이 써요.',
    '카드 전에는 빅 블라인드 다음 사람부터, 그 뒤로는 버튼 다음 사람부터 말해요. 바퀴마다 돈을 걸어요.',
    '🪙 체크(안 걸고 넘기기) · 콜(맞추기) · 레이즈(두 배로 올리기, 아무도 안 걸었으면 빅 블라인드만큼 걸기) · 하프(판돈의 반만큼 올리기) · 팟(판돈만큼 올리기) · 폴드(포기).',
    `한 바퀴에 한 사람이 ${s.raises === 2 ? '두 번' : '한 번'}까지 올려요.${s.cap ? ` 한 바퀴에 거는 돈은 빅 블라인드의 ${s.cap}배까지.` : ''}`,
    '내 카드 2장 + 가운데 5장 중 가장 좋은 5장으로 겨뤄요: 스트레이트 플러시 > 포카드 > 풀하우스 > 플러시 > 스트레이트 > 트리플 > 투 페어 > 원 페어 > 하이카드.',
    s.backHigh === 'on' ? '스트레이트는 마운틴(10-J-Q-K-A) > 백스트레이트(A-2-3-4-5) > 나머지.' : '백스트레이트(A-2-3-4-5)는 가장 낮은 스트레이트.',
    s.suitTie === 'on' ? '족보가 같으면 무늬로 가려요: ♠ > ◆ > ♥ > ♣.' : '족보가 같으면 판돈을 나눠요.',
    '다 폴드하고 한 사람만 남으면 그 사람이 판돈을 가져가요.',
    `제한시간 ${s.time}초. 넘기면 맞출 돈이 없으면 체크, 있으면 폴드.`,
    '배틀칩은 가족 게임용 가짜 돈이라 올인이 없어요. 모자라면 가족 대출 500!',
  ];
}

export function HoldemGame(props: {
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
  onAction: (a: HoldemAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false);
  const myTurn = !!st && st.phase === 'bet' && st.turn === mySeat;
  useEffect(() => {
    if (myTurn) { play('ding'); buzz([30, 50, 30]); }
  }, [myTurn, st?.board.length, st?.last?.at]);
  useEffect(() => {
    if (st?.phase === 'result') play(st.winners.includes(mySeat) ? 'win' : 'lose');
  }, [st?.phase, st?.round]);

  if (!st || st.game !== 'holdem') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const iPlay = st.participants.includes(mySeat);
  const live = st.phase === 'bet';
  const hand = props.priv && props.priv.round === st.round && live ? props.priv.hand ?? [] : st.hands?.[mySeat] ?? [];
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const left = Math.max(0, Math.ceil((st.deadline - now) / 1000));
  const mine = hand.length > 0 ? evalHand([...hand, ...st.board], optsOf(st.s)) : null;
  const myBest = st.phase === 'result' ? st.shown[mySeat]?.best : undefined;

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = Object.keys(st.bank).filter((x) => players[x])
      .map((x) => ({ x, gain: st.bank[x].n - st.bank[x].debt - (st.startNet[x] ?? st.bank[x].n) }))
      .sort((a, b) => b.gain - a.gain);
    return (
      <div class="dice-game final">
        <h2>🏁 ♦️ 텍사스 홀덤 끝!</h2>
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

  const send = (a: HoldemAction) => {
    play('tap');
    buzz(30);
    props.onAction(a);
  };

  // ── 가운데: 판돈 · 가운데 카드 ──
  const winBest = st.phase === 'result' && st.winners[0] ? st.shown[st.winners[0]]?.best ?? [] : [];
  const center = st.phase === 'wait'
    ? <div class="target-box"><div class="cup">♦️</div><div>두 명 이상 모이면 시작해요 (여덟 명까지)</div></div>
    : (
      <div class="hd-center">
        <div class="sp-pot">
          <small>판돈{live ? ` · ${STREET_NAME[st.board.length] ?? ''}${st.curBet > 0 ? ` · 이번 바퀴 ${st.curBet}` : ''}` : ''}</small>
          <b>🪙 {st.pot}</b>
        </div>
        <div class="hd-board cards" aria-label="가운데 카드">
          {Array.from({ length: 5 }, (_, i) => {
            const c = st.board[i];
            return c === undefined
              ? <span key={`e${i}`} class="hd-slot" />
              : <PlayingCard key={c} card={c} big can={winBest.includes(c) || (live && !!mine && mine.cat > 0 && mine.best.includes(c)) ? true : undefined} />;
          })}
        </div>
      </div>
    );
  const lastLine = st.last && live
    ? <div class="lc-claim">{names[st.last.seat] ?? '?'}: {HOLDEM_BET_NAME[st.last.kind]}{st.last.amount > 0 ? ` 🪙 ${st.last.amount}` : ''}</div>
    : null;

  // ── 내 조작 ──
  let controls = null;
  if (myTurn) {
    const toCall = st.curBet - (st.bets[mySeat] ?? 0);
    const canRaise = (st.raised[mySeat] ?? 0) < st.s.raises;
    const btn = (kind: HoldemBet, label: string, cls = 'btn big') => (
      <button key={kind} class={cls} onClick={() => send({ type: 'bet', kind })}>{label}</button>
    );
    const up = (kind: 'raise' | 'half' | 'pot', label: string) => {
      const to = raiseTo(st, mySeat, kind);
      return to > st.curBet
        ? <button key={kind} class="btn" aria-label={`${label} 🪙 ${to - (st.bets[mySeat] ?? 0)}`} onClick={() => send({ type: 'bet', kind })}>
          <span>{label}</span><small>🪙 {to - (st.bets[mySeat] ?? 0)}</small>
        </button>
        : null;
    };
    const ups = canRaise
      ? [up('raise', st.curBet === 0 ? '🪙 베팅' : '⏫ 레이즈'), up('half', '💥 하프'), up('pot', '🔥 팟')].filter(Boolean)
      : [];
    controls = (
      <div class="oc-controls bet-pad">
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
  if (st.phase === 'result' && st.winners.length > 0) {
    const w = st.winners;
    const how = st.shown[w[0]] ? st.shown[w[0]].name : '다 폴드해서';
    resultLine = <div class="result-line">🏆 {w.map((x) => names[x] ?? '?').join(' · ')} {how} +{st.payout[w[0]] ?? 0}</div>;
  }

  const role = (x: string) => [x === st.button ? '🔘' : '', x === st.sb ? 'SB' : '', x === st.bb ? 'BB' : ''].filter(Boolean).join(' ');

  const roleTags = (x: string) => (
    <>
      {x === st.button && <span class="role d" title="딜러 버튼">D</span>}
      {x === st.sb && <span class="role">SB</span>}
      {x === st.bb && <span class="role">BB</span>}
    </>
  );
  // ── 자리 하나 (상대 칸 · 내 줄 같이 씀) ──
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const inRound = st.participants.includes(seat);
    const win = st.phase === 'result' && st.winners.includes(seat);
    const shownAll = st.phase === 'result' && seat !== mySeat ? st.hands?.[seat] : undefined;
    const folded = inRound && st.folded[seat];
    return (
      <Seat key={seat} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat}
        away={props.away[seat]} bubble={props.bubbles[seat]} active={live && st.turn === seat} variant={variant} extra={folded ? 'folded' : undefined}>
        <div class="dice">
          {!inRound ? <span class="hint">다음 판</span>
            : shownAll
              ? <span class="cards small-cards">{shownAll.map((c) => <PlayingCard key={c} card={c} can={st.shown[seat]?.best.includes(c) ? true : undefined} />)}</span>
              : seat !== mySeat && !folded && <i class="mini-backs two" aria-label="엎은 카드 2장" />}
          {inRound && roleTags(seat)}
          {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        </div>
        {folded && <div class="said fold-tag">🏳️ 폴드</div>}
        {inRound && !folded && live && (st.bets[seat] ?? 0) > 0 && <div class="said bet-tag">🪙 {st.bets[seat]}</div>}
        {st.phase === 'result' && st.shown[seat] && <div class="said">{st.shown[seat].name}</div>}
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
  const myCardsOn = iPlay && hand.length > 0 && (live || st.phase === 'result');
  const myFolded = iPlay && !alive(st).includes(mySeat);

  return (
    <div class="dice-game holdem fit-game">
      <div class="round-head g-head">
        <b>{st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 · ` : ''}♦️ 텍사스 홀덤</b>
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
        {myCardsOn && (
          <div class={`my-cup oc-hand pk-hand${myFolded ? ' folded' : ''}`}>
            <span class="cards">
              {hand.map((c) => <PlayingCard key={c} card={c} big can={myBest?.includes(c) || (live && !!mine && mine.cat > 0 && mine.best.includes(c)) ? true : undefined} />)}
            </span>
            <span class="pk-name">
              <small>{myFolded ? '폴드했어요' : '지금 내 패'}</small>
              <b class="hand-name">{mine ? mine.name : CAT_NAME[0]}</b>
            </span>
          </div>
        )}
      </div>
      <div class="g-ctrl">
        {controls}
      </div>
      {help && (
        <div class="modal-backdrop" onClick={() => setHelp(false)}>
          <div class="modal">
            <b>♦️ 텍사스 홀덤</b>
            <ul class="rule-text">{rulesText(st).map((t, i) => <li key={i}>{t}</li>)}</ul>
            <button class="btn primary" onClick={() => setHelp(false)}>알겠어</button>
          </div>
        </div>
      )}
    </div>
  );
}

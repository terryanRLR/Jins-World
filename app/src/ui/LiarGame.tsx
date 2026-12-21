// 거짓말 카드 화면 (확장안 3-2)
// 내 손패는 privateView 로 받은 것만 보인다. 남은 장수만 보이고, 더미 카드는 「거짓말!」로 뒤집힐 때만 보인다.
import { useEffect, useState } from 'preact/hooks';
import type { LiarAction, LiarState } from '../engine/liar';
import { RANK_NAME, REVEAL_MS, callersOf } from '../engine/liar';
import { MAX_PLAY, isTrue } from '../engine/liarMath';
import { type Card } from '../engine/cards';
import type { ChatMsg, Player } from '../net/room';
import { Seat } from './Seat';
import { PlayingCard } from './Card';
import { Fan, oppGrid } from './Table';
import { buzz, play } from '../sound/sfx';

type View = Omit<LiarState, 'rng' | 'hands' | 'pile' | 'pileBy' | 'callNpc'> & {
  counts?: Record<string, number>;
  pileCount?: number;
  /** 판이 끝나면 공개 */
  hands?: Record<string, Card[]>;
};

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s;
  return [
    `카드를 모두 나눠요${s.jokers === 'on' ? ' (조커 두 장 포함, 조커는 어떤 숫자로 내도 진짜)' : ''}. 손패를 먼저 다 내면 이겨요.`,
    '차례마다 말할 숫자가 정해져요: A → 2 → 3 … → K → 다시 A.',
    `그 숫자 카드를 1~${MAX_PLAY}장 엎어서 내요. 없으면 아무 카드나 내고 그 숫자라고 우겨요 🤫`,
    `카드를 낸 뒤 ${s.callTime}초 안에 ${s.callers === 'next' ? '다음 사람이' : '누구든'} 「🤥 거짓말!」을 외칠 수 있어요.`,
    '뒤집어서 거짓말이면 낸 사람이, 진짜면 외친 사람이 쌓인 카드를 모두 가져가요.',
    '마지막 카드를 냈을 때 아무도 안 외치거나, 외쳤는데 진짜면 1등!',
    `제한시간 ${s.time}초. 시간이 다 되면 진짜 카드가 있으면 그것을, 없으면 한 장을 대신 내요.`,
    `판이 끝나면 남은 카드 1장당 🪙 ${s.perCard}을 1등에게 내요. 모자라면 가족 대출 500!`,
  ];
}

export function LiarGame(props: {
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
  onAction: (a: LiarAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false);
  const [sel, setSel] = useState<Card[]>([]);
  const myTurn = !!st && st.phase === 'play' && st.turn === mySeat;
  const canCall = !!st && st.phase === 'call' && callersOf(st).includes(mySeat) && !st.passed.includes(mySeat);
  useEffect(() => {
    if (myTurn) { play('ding'); buzz([30, 50, 30]); }
    setSel([]);
  }, [myTurn, st?.plays, st?.round]);
  useEffect(() => {
    if (!st?.reveal?.at) return;
    play(st.reveal.taker === mySeat ? 'lose' : st.reveal.caller === mySeat && st.reveal.lie ? 'win' : 'tap');
    buzz(st.reveal.taker === mySeat ? [80, 40, 80] : 30);
  }, [st?.reveal?.at]);

  if (!st || st.game !== 'liar') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const iPlay = st.participants.includes(mySeat);
  const live = st.phase === 'play' || st.phase === 'call';
  const hand = props.priv && props.priv.round === st.round && live ? props.priv.hand ?? [] : st.hands?.[mySeat] ?? [];
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const count = (x: string) => st.counts?.[x] ?? st.hands?.[x]?.length ?? 0;
  const left = Math.max(0, Math.ceil(((st.phase === 'call' ? st.callEnd : st.deadline) - now) / 1000));
  const rv = st.reveal && now - st.reveal.at < REVEAL_MS + 1500 ? st.reveal : null;

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = Object.keys(st.bank).filter((x) => players[x])
      .map((x) => ({ x, gain: st.bank[x].n - st.bank[x].debt - (st.startNet[x] ?? st.bank[x].n) }))
      .sort((a, b) => b.gain - a.gain);
    return (
      <div class="dice-game final">
        <h2>🏁 🤥 거짓말 카드 끝!</h2>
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

  const tap = (c: Card) => {
    if (!myTurn) return;
    if (sel.includes(c)) { setSel(sel.filter((x) => x !== c)); return; }
    if (sel.length >= MAX_PLAY) { play('error'); return; }
    play('tap');
    setSel([...sel, c]);
  };
  const send = () => {
    if (sel.length === 0) return;
    play('tap');
    buzz(30);
    props.onAction({ type: 'play', cards: sel });
    setSel([]);
  };

  // ── 가운데: 말할 숫자 · 더미 · 방금 일 ──
  const shownRank = st.phase === 'call' && st.claim ? st.claim.rank : st.rank;
  const center = st.phase === 'wait'
    ? <div class="target-box"><div class="cup">🤥</div><div>두 명 이상 모이면 시작해요</div></div>
    : (
      <div class="lc-center">
        <div class="oc-deck"><PlayingCard back /><small>더미 {st.pileCount ?? 0}장</small></div>
        <div class="lc-rank">
          <small>{st.phase === 'call' ? '방금 말한 숫자' : '이번 숫자'}</small>
          <b>{RANK_NAME[shownRank]}</b>
        </div>
        <div class="lc-next"><small>다음</small><b>{RANK_NAME[(shownRank + 1) % 13]}</b></div>
      </div>
    );
  const claimLine = st.phase === 'call' && st.claim
    ? <div class="lc-claim">{names[st.claim.seat] ?? '?'}: 「{RANK_NAME[st.claim.rank]}」 {st.claim.n}장!{count(st.claim.seat) === 0 ? ' (마지막!)' : ''}</div>
    : null;
  const revealBox = rv ? (
    <div class={`lc-reveal${rv.lie ? ' lie' : ' truth'}`}>
      <div>{names[rv.caller] ?? '?'}: 🤥 거짓말!</div>
      <span class="cards">{rv.cards.map((c, i) => <PlayingCard key={i} card={c} can={isTrue(c, rv.rank)} />)}</span>
      <b>{rv.lie ? `들켰다! ${names[rv.taker] ?? '?'}이(가) ${rv.n}장 가져가요` : `진짜였다! ${names[rv.taker] ?? '?'}이(가) ${rv.n}장 가져가요`}</b>
    </div>
  ) : null;

  // ── 내 조작 ──
  let controls = null;
  if (myTurn) {
    controls = (
      <div class="oc-controls">
        <div class="hint">「{RANK_NAME[st.rank]}」라고 말하며 1~{MAX_PLAY}장을 골라 엎어 내요. 없으면 아무거나 내고 우겨요 🤫</div>
        <button class="btn primary big" disabled={sel.length === 0} onClick={send}>
          🂠 「{RANK_NAME[st.rank]}」 {sel.length > 0 ? `${sel.length}장` : ''} 내기
        </button>
      </div>
    );
  } else if (canCall) {
    controls = (
      <div class="oc-controls">
        <button class="btn huge lc-call" onClick={() => { play('tap'); buzz(50); props.onAction({ type: 'call' }); }}>🤥 거짓말!</button>
        <button class="btn ghost" onClick={() => { play('tap'); props.onAction({ type: 'pass' }); }}>믿어 줄게요 (넘어가기)</button>
      </div>
    );
  } else if (st.phase === 'call' && st.claim?.seat === mySeat) {
    controls = <div class="hint">다들 믿을까…? 😇</div>;
  } else if (live && iPlay) {
    controls = <div class="hint">{st.phase === 'call' ? '거짓말! 을 기다리는 중…' : `${names[st.turn] ?? '?'} 차례예요…`}</div>;
  } else if (live || (st.phase === 'wait' && !iPlay)) {
    controls = <div class="hint">다음 판부터 같이 해요</div>;
  }

  let resultLine = null;
  if (st.phase === 'result' && st.winners.length > 0) {
    const w = st.winners[0];
    resultLine = <div class="result-line">🏆 {names[w] ?? '?'} +{st.payout[w] ?? 0}</div>;
  }

  // ── 자리 하나 (상대 칸 · 내 줄 같이 씀) ──
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const inRound = st.participants.includes(seat);
    const win = st.phase === 'result' && st.winners.includes(seat);
    const shown = st.phase === 'result' ? st.hands?.[seat] ?? [] : [];
    return (
      <Seat key={seat} variant={variant} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat}
        away={props.away[seat]} bubble={props.bubbles[seat]} active={(st.phase === 'play' && st.turn === seat) || (st.phase === 'call' && st.claim?.seat === seat)}>
        <div class="dice">
          {!inRound ? <span class="hint">다음 판</span>
            : st.phase === 'result'
              ? <span class="cards small-cards">{shown.map((c, i) => <PlayingCard key={i} card={c} />)}{shown.length === 0 && '🎉'}</span>
              : <span class={`oc-count${count(seat) <= 2 ? ' one' : ''}`}><i class="mini-backs" aria-hidden="true" />×{count(seat)}</span>}
          {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        </div>
        {st.phase === 'call' && st.passed.includes(seat) && <div class="said">👍</div>}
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
    <div class="dice-game liar fit-game">
      <div class="round-head g-head">
        <b>{st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 · ` : ''}🤥 거짓말 카드</b>
        <span class="head-right">
          {live && <span class={`timer${left <= 3 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <div {...oppGrid(opps.length)}>
        {opps.map(([seat, p]) => seatView(seat, p, 'pod'))}
      </div>
      <div class="g-mid">
        {revealBox ?? center}
        {claimLine}
        {resultLine}
      </div>
      <div class="g-me">
        {meSeated && seatView(meSeated[0], meSeated[1], 'bar')}
        {iPlay && hand.length > 0 && live && (
          <div class="my-cup oc-hand">
            <Fan>
              {hand.map((c) => (
                <PlayingCard key={c} card={c} big sel={sel.includes(c)} can={myTurn && isTrue(c, st.rank) ? true : undefined}
                  onClick={myTurn ? () => tap(c) : undefined} />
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
            <b>🤥 거짓말 카드</b>
            <ul class="rule-text">{rulesText(st).map((t, i) => <li key={i}>{t}</li>)}</ul>
            <button class="btn primary" onClick={() => setHelp(false)}>알겠어</button>
          </div>
        </div>
      )}
    </div>
  );
}

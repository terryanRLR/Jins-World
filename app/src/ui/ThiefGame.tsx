// 도둑잡기 화면 (확장안 3-3)
// 내 손패는 privateView 로 받은 것만 보인다. 뽑을 때는 앞사람 카드가 뒷면으로 보이고,
// 짝 없이 방금 들어온 카드에는 작은 표시가 붙는다 (앉아서 하면 누구나 보는 것). 판이 끝나면 도둑 손이 공개된다.
import { useEffect, useState } from 'preact/hooks';
import type { ThiefAction, ThiefState } from '../engine/thief';
import { type Card } from '../engine/cards';
import type { ChatMsg, Player } from '../net/room';
import { Seat } from './Seat';
import { PlayingCard } from './Card';
import { Fan, oppGrid } from './Table';
import { buzz, play } from '../sound/sfx';

type View = Omit<ThiefState, 'rng' | 'hands' | 'tag'> & {
  counts?: Record<string, number>;
  /** 자리별 짝 없이 방금 들어온 카드 자리 (−1 이면 없음) */
  tags?: Record<string, number>;
  /** 판이 끝나면 공개 */
  hands?: Record<string, Card[]>;
};

const SHUFFLE_FX_MS = 700;

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s;
  const lines = [
    s.variant === 'queen'
      ? `52장에서 ♣Q${s.thieves === 2 ? ' · ♣K' : ''} 를 빼고 모두 나눠요. 짝 없이 남는 ${s.thieves === 2 ? 'Q · K' : 'Q'} 가 도둑 카드예요.`
      : `52장에 조커 ${s.thieves === 2 ? '두' : '한'} 장을 넣고 모두 나눠요. 조커가 도둑 카드예요.`,
    s.pair === 'color'
      ? '같은 숫자에 같은 색(♠♣ 끼리, ♥♦ 끼리)이면 짝이에요. 짝은 자동으로 버려요.'
      : '같은 숫자 두 장이면 짝이에요. 짝은 자동으로 버려요.',
    '내 차례가 오면 앞사람 카드 중 한 장을 뽑아요. 짝이 맞으면 버리고, 아니면 내 손 오른쪽 끝에 들어가요.',
    '짝 없이 들어온 카드에는 작은 표시가 붙어요. 🔀 섞기를 누르면 표시가 없어져요.',
    `손패를 먼저 다 털면 빠져요. 마지막에 도둑 카드를 든 사람이 도둑! 남은 사람마다 🪙 ${s.per}을 내요.`,
    `제한시간 ${s.time}초. 시간이 다 되면 아무 카드나 뽑아요.`,
  ];
  if (s.peek === 'on') lines.push('손가락 올리기: 한 번 누르면 손가락을 올리고, 한 번 더 누르면 뽑아요. 들고 있는 사람은 어느 카드에 손이 갔는지 봐요.');
  return lines;
}

function useRecent(at: number | undefined, ms: number): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!at) return;
    setOn(true);
    const t = setTimeout(() => setOn(false), ms);
    return () => clearTimeout(t);
  }, [at]);
  return on;
}

export function ThiefGame(props: {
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
  onAction: (a: ThiefAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false);
  const myTurn = !!st && st.phase === 'play' && st.turn === mySeat;
  const beingDrawn = !!st && st.phase === 'play' && st.from === mySeat;
  useEffect(() => {
    if (myTurn) { play('ding'); buzz([30, 50, 30]); }
  }, [myTurn, st?.draws, st?.round]);
  // 남이 내 카드를 뽑으면 살짝 떨림
  useEffect(() => {
    if (st?.lastFrom === mySeat && st.lastAt) buzz(20);
  }, [st?.lastAt]);
  const myShuffle = useRecent(st?.shuffledAt?.[mySeat], SHUFFLE_FX_MS);
  const fromShuffle = useRecent(st?.from ? st.shuffledAt?.[st.from] : 0, SHUFFLE_FX_MS);

  if (!st || st.game !== 'thief') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const iPlay = st.participants.includes(mySeat);
  const hand = props.priv && props.priv.round === st.round && st.phase === 'play' ? props.priv.hand ?? [] : st.hands?.[mySeat] ?? [];
  const left = Math.max(0, Math.ceil((st.deadline - now) / 1000));
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const count = (x: string) => st.counts?.[x] ?? st.hands?.[x]?.length ?? 0;
  const tagOf = (x: string) => st.tags?.[x] ?? -1;
  const peek = st.s.peek === 'on';

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = Object.keys(st.bank).filter((x) => players[x])
      .map((x) => ({ x, gain: st.bank[x].n - st.bank[x].debt - (st.startNet[x] ?? st.bank[x].n) }))
      .sort((a, b) => b.gain - a.gain);
    return (
      <div class="dice-game final">
        <h2>🏁 🦹 도둑잡기 끝!</h2>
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

  // ── 뽑기 ──
  const pick = (i: number) => {
    if (!myTurn) return;
    if (peek && st.aim !== i) {
      play('tap');
      props.onAction({ type: 'aim', i });
      return;
    }
    play('tap');
    buzz(30);
    props.onAction({ type: 'draw', i });
  };
  const targetN = count(st.from);
  const targetTag = tagOf(st.from);

  // ── 가운데: 버린 짝 · 방금 일 ──
  const lastLine = st.lastSeat && st.phase === 'play'
    ? st.lastPair.length > 0
      ? <>{names[st.lastSeat] ?? '?'}: <span class="cards small-cards">{st.lastPair.map((c, i) => <PlayingCard key={i} card={c} />)}</span> 짝!</>
      : <>{names[st.lastSeat] ?? '?'}: 짝 없음 🤔</>
    : null;
  const center = st.phase === 'wait'
    ? <div class="target-box"><div class="cup">🦹</div><div>두 명 이상 모이면 시작해요</div></div>
    : (
      <div class="th-center">
        <div class="th-discard"><span class="cards">{st.discards.slice(-2).map((c, i) => <PlayingCard key={`${st.discards.length}-${i}`} card={c} />)}</span><small>버린 짝 {st.discards.length / 2}쌍</small></div>
        {st.phase === 'play' && (
          <div class="th-flow"><b>{names[st.turn] ?? '?'}</b> 👉 <b>{names[st.from] ?? '?'}</b>의 카드</div>
        )}
      </div>
    );

  // ── 내 차례: 가운데에 뽑을 카드 줄 ──
  const pickRow = (
    <div class="th-pick">
      <div class="hint"><b>{names[st.from] ?? '?'}</b>의 카드 {targetN}장 중 하나를 {peek ? '골라요 (한 번 더 누르면 뽑기)' : '눌러서 뽑아요'}</div>
      <div class={`th-row${fromShuffle ? ' shuffling' : ''}`}>
        <Fan>
          {Array.from({ length: targetN }, (_, i) => (
            <PlayingCard key={i} back big can sel={st.aim === i} extra={i === targetTag ? 'fresh' : undefined}
              label={`${i + 1}번째 카드${i === targetTag ? ' (방금 짝 없이 들어온 카드)' : ''}`} onClick={() => pick(i)} />
          ))}
        </Fan>
      </div>
    </div>
  );

  // ── 내 조작 ──
  let controls = null;
  if (st.phase === 'play' && myTurn) {
    controls = peek && st.aim >= 0 && st.aim < targetN
      ? <button class="btn primary big" onClick={() => pick(st.aim)}>이 카드 뽑기 ✋</button>
      : <div class="hint">👆 가운데 카드를 눌러요</div>;
  } else if (st.phase === 'play' && iPlay && hand.length === 0) {
    controls = <div class="hint">다 털었어요! 🎉 구경하며 응원해요</div>;
  } else if (st.phase === 'play' && beingDrawn) {
    controls = <div class="hint th-drawn">{names[st.turn] ?? '?'}이(가) 내 카드를 뽑는 중…{peek && st.aim >= 0 ? ' 👆 손가락이 올라갔어요!' : ''}</div>;
  } else if (st.phase === 'play' && iPlay) {
    controls = <div class="hint">{names[st.turn] ?? '?'}이(가) {names[st.from] ?? '?'}의 카드를 뽑는 중…</div>;
  } else if (st.phase === 'play' || (st.phase === 'wait' && !iPlay)) {
    controls = <div class="hint">다음 판부터 같이 해요</div>;
  }

  // ── 결과 줄 ──
  let resultLine = null;
  if (st.phase === 'result') {
    resultLine = (
      <div class="result-line">
        {st.thieves.length > 0 ? `🦹 도둑: ${st.thieves.map((x) => names[x] ?? '?').join(', ')}` : '도둑이 없어요'}
        {st.out[0] ? ` · 🥇 ${names[st.out[0]] ?? '?'}` : ''}
      </div>
    );
  }

  // ── 자리 하나 (상대 칸 · 내 줄 같이 씀) ──
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const inRound = st.participants.includes(seat);
    const place = st.out.indexOf(seat);
    const isThief = st.phase === 'result' && st.thieves.includes(seat);
    const n = count(seat);
    const shown = isThief ? st.hands?.[seat] ?? [] : [];
    return (
      <Seat key={seat} variant={variant} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat}
        away={props.away[seat]} bubble={props.bubbles[seat]} active={st.phase === 'play' && st.turn === seat}>
        <div class="dice">
          {!inRound ? <span class="hint">다음 판</span>
            : place >= 0 ? <span class="hint">🎉 {place + 1}등</span>
              : isThief ? <span class="cards small-cards">🦹 {shown.map((c, i) => <PlayingCard key={i} card={c} />)}</span>
                : <span class={`oc-count${st.phase === 'play' && st.from === seat ? ' one' : ''}`}><i class="mini-backs" aria-hidden="true" />×{n}</span>}
          {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        </div>
        <div class="score">
          🪙 {st.bank[seat] ? st.bank[seat].n : '—'}
          {st.phase === 'result' && st.payout[seat] !== undefined && st.payout[seat] !== 0 && (
            <b class={(st.payout[seat] ?? 0) >= 0 ? 'plus' : 'minus'}> {(st.payout[seat] ?? 0) > 0 ? '+' : ''}{st.payout[seat]}</b>
          )}
        </div>
        {isThief && <div class="crown">🦹</div>}
      </Seat>
    );
  };
  const opps = seated.filter(([seat]) => seat !== mySeat);
  const meSeated = seated.find(([seat]) => seat === mySeat);

  return (
    <div class="dice-game thief fit-game">
      <div class="round-head g-head">
        <b>{st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 · ` : ''}🦹 도둑잡기</b>
        <span class="head-right">
          {st.phase === 'play' && <span class={`timer${left <= 5 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <div {...oppGrid(opps.length)}>
        {opps.map(([seat, p]) => seatView(seat, p, 'pod'))}
      </div>
      <div class="g-mid">
        {myTurn ? pickRow : center}
        {!myTurn && lastLine && <div class="hint oc-last">{lastLine}</div>}
        {resultLine}
      </div>
      <div class="g-me">
        {meSeated && seatView(meSeated[0], meSeated[1], 'bar')}
        {iPlay && hand.length > 0 && st.phase === 'play' && (
          <div class="my-cup oc-hand th-hand">
            <span class={myShuffle ? 'shuffling' : undefined}>
              <Fan>
                {hand.map((c, i) => (
                  <PlayingCard key={c} card={c} big sel={beingDrawn && peek && st.aim === i}
                    extra={i === tagOf(mySeat) ? 'fresh' : undefined} />
                ))}
              </Fan>
            </span>
          </div>
        )}
      </div>
      <div class="g-ctrl">
        {beingDrawn && peek && st.aim >= 0 && <div class="hint">👆 {names[st.turn] ?? '?'}이(가) 내 카드에 손가락을 올렸어요</div>}
        {controls}
        {iPlay && hand.length > 1 && st.phase === 'play' && (
          <button class="btn ghost" onClick={() => { play('tap'); props.onAction({ type: 'shuffle' }); }}>🔀 내 손패 섞기</button>
        )}
      </div>
      {help && (
        <div class="modal-backdrop" onClick={() => setHelp(false)}>
          <div class="modal">
            <b>🦹 도둑잡기</b>
            <ul class="rule-text">{rulesText(st).map((t, i) => <li key={i}>{t}</li>)}</ul>
            <button class="btn primary" onClick={() => setHelp(false)}>알겠어</button>
          </div>
        </div>
      )}
    </div>
  );
}

// 세븐 포커 화면
// 내 카드는 privateView 로 받은 것만 보인다. 남은 보인 카드와 뒷면 장수만 보인다.
import { useEffect, useState } from 'preact/hooks';
import type { SevenAction, SevenState } from '../engine/sevenpoker';
import { TOTAL, alive, optsOf } from '../engine/sevenpoker';
import { CAT_NAME, evalHand, valueOf, type BetKind, type HandOpts } from '../engine/pokerMath';
import { SUIT_LABEL, suitOf, type Card } from '../engine/cards';
import type { ChatMsg, Player } from '../net/room';
import { Seat } from './Seat';
import { PlayingCard } from './Card';
import { oppGrid } from './Table';
import { buzz, play } from '../sound/sfx';

type View = Omit<SevenState, 'rng' | 'hands' | 'deck' | 'dropped'> & {
  counts?: Record<string, number>;
  deckCount?: number;
  /** 판이 끝나면 끝까지 남은 사람 카드 공개 */
  hands?: Record<string, Card[]>;
};

/** 보이는 카드만으로 본 힌트 (「K 원 페어」 「♥ 플러시 냄새…」). 모두에게 보이는 카드라 숨은 정보가 아니다. */
export function openHint(open: Card[], o: HandOpts): string {
  if (open.length === 0) return '';
  const v = evalHand(open, o);
  if (v.cat > 0) return v.name;
  const bySuit = [0, 0, 0, 0];
  for (const c of open) bySuit[suitOf(c)]++;
  const most = Math.max(...bySuit);
  if (most >= 3) return `${SUIT_LABEL[bySuit.indexOf(most)]} 플러시 냄새…`;
  const vals = new Set(open.map(valueOf));
  if (vals.has(14)) vals.add(1);
  for (let lo = 1; lo <= 10; lo++) {
    let k = 0;
    for (let x = lo; x < lo + 5; x++) if (vals.has(x)) k++;
    if (k >= 3) return '스트레이트 냄새…';
  }
  return v.name;
}

export const BET_NAME: Record<BetKind, string> = { check: '체크', bbing: '삥', call: '콜', ddadang: '따당', half: '하프', die: '다이' };

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s;
  return [
    `처음에 모두 기본 판돈 🪙 ${s.ante}을 내요.`,
    s.four === 'on' ? '카드 4장을 받아 1장은 버리고, 1장은 모두에게 보여요. 남은 2장은 나만 봐요.' : '카드 3장을 받아 1장을 모두에게 보여요.',
    '4 · 5 · 6번째 카드는 보이게, 7번째 카드는 숨겨서 받아요. 카드를 받을 때마다 돈을 걸어요.',
    '보인 카드가 가장 좋은 사람부터 말해요.',
    `🪙 체크(안 걸고 넘기기) · 삥(기본 판돈만큼 걸기) · 콜(맞추기) · 따당(두 배로 올리기)${s.half === 'on' ? ' · 하프(판돈의 반만큼 올리기)' : ''} · 다이(포기).`,
    `한 바퀴에 한 사람이 ${s.raises === 2 ? '두 번' : '한 번'}까지 올려요.${s.cap ? ` 한 바퀴에 거는 돈은 기본 판돈의 ${s.cap}배까지.` : ''}`,
    '7장 중 가장 좋은 5장으로 족보를 겨뤄요: 스트레이트 플러시 > 포카드 > 풀하우스 > 플러시 > 스트레이트 > 트리플 > 투 페어 > 원 페어 > 하이카드.',
    s.backHigh === 'on' ? '스트레이트는 마운틴(10-J-Q-K-A) > 백스트레이트(A-2-3-4-5) > 나머지.' : '백스트레이트(A-2-3-4-5)는 가장 낮은 스트레이트.',
    s.suitTie === 'on' ? '족보가 같으면 무늬로 가려요: ♠ > ◆ > ♥ > ♣.' : '족보가 같으면 판돈을 나눠요.',
    '다 다이하고 한 사람만 남으면 그 사람이 판돈을 가져가요.',
    `제한시간 ${s.time}초. 넘기면 맞출 돈이 없으면 체크, 있으면 다이.`,
    '배틀칩은 가족 게임용 가짜 돈이에요. 모자라면 가족 대출 500!',
  ];
}

export function SevenPokerGame(props: {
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
  onAction: (a: SevenAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false);
  const [drop, setDrop] = useState<Card | null>(null);
  const [show, setShow] = useState<Card | null>(null);
  const myTurn = !!st && st.phase === 'bet' && st.turn === mySeat;
  useEffect(() => {
    if (myTurn) { play('ding'); buzz([30, 50, 30]); }
  }, [myTurn, st?.street, st?.last?.at]);
  useEffect(() => { setDrop(null); setShow(null); }, [st?.round]);
  useEffect(() => {
    if (st?.phase === 'result') play(st.winners.includes(mySeat) ? 'win' : 'lose');
  }, [st?.phase, st?.round]);

  if (!st || st.game !== 'sevenpoker') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const iPlay = st.participants.includes(mySeat);
  const live = st.phase === 'pick' || st.phase === 'bet';
  const hand = props.priv && props.priv.round === st.round && live ? props.priv.hand ?? [] : st.hands?.[mySeat] ?? [];
  const myOpen = st.open[mySeat] ?? [];
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const count = (x: string) => st.counts?.[x] ?? st.hands?.[x]?.length ?? 0;
  const left = Math.max(0, Math.ceil((st.deadline - now) / 1000));
  const mine = hand.length > 0 ? evalHand(hand, optsOf(st.s)) : null;

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = Object.keys(st.bank).filter((x) => players[x])
      .map((x) => ({ x, gain: st.bank[x].n - st.bank[x].debt - (st.startNet[x] ?? st.bank[x].n) }))
      .sort((a, b) => b.gain - a.gain);
    return (
      <div class="dice-game final">
        <h2>🏁 ♠️ 세븐 포커 끝!</h2>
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

  const send = (a: SevenAction) => {
    play('tap');
    buzz(30);
    props.onAction(a);
  };

  // ── 가운데: 판돈 ──
  const center = st.phase === 'wait'
    ? <div class="target-box"><div class="cup">♠️</div><div>두 명 이상 모이면 시작해요 ({st.s.four === 'on' ? '여섯' : '일곱'} 명까지)</div></div>
    : (
      <div class="sp-pot">
        <small>판돈</small>
        <b>🪙 {st.pot}</b>
        {st.phase === 'bet' && <small>{st.street === TOTAL ? '마지막 바퀴 (7번째는 숨긴 카드)' : `${st.street}번째 카드`}{st.curBet > 0 ? ` · 이번 바퀴 ${st.curBet}` : ''}</small>}
        {st.phase === 'pick' && <small>모두 버릴 카드 · 보일 카드를 고르는 중</small>}
      </div>
    );
  const lastLine = st.last && st.phase === 'bet'
    ? <div class="lc-claim">{names[st.last.seat] ?? '?'}: {BET_NAME[st.last.kind]}{st.last.amount > 0 ? ` 🪙 ${st.last.amount}` : ''}</div>
    : null;

  // ── 내 조작 ──
  let controls = null;
  const pickedMe = !!st.picked[mySeat];
  if (st.phase === 'pick' && iPlay && !pickedMe) {
    const four = st.s.four === 'on';
    const step = four && drop === null ? 'drop' : 'show';
    controls = (
      <div class="oc-controls">
        <div class="hint strong">{step === 'drop' ? '1) 버릴 카드를 골라요' : `${four ? '2) ' : ''}모두에게 보일 카드를 골라요`}</div>
        <button class="btn primary big" disabled={show === null || (four && drop === null)}
          onClick={() => show !== null && send(drop === null ? { type: 'pick', open: show } : { type: 'pick', discard: drop, open: show })}>
          ✅ 정했어요
        </button>
        {four && drop !== null && <button class="btn ghost" onClick={() => { setDrop(null); setShow(null); }}>다시 고르기</button>}
      </div>
    );
  } else if (st.phase === 'pick' && iPlay) {
    controls = <div class="hint">다른 사람이 고르는 중…</div>;
  } else if (myTurn) {
    const toCall = st.curBet - (st.bets[mySeat] ?? 0);
    const canRaise = (st.raised[mySeat] ?? 0) < st.s.raises;
    const btn = (kind: BetKind, label: string, cls = 'btn big') => (
      <button key={kind} class={cls} onClick={() => send({ type: 'bet', kind })}>{label}</button>
    );
    const ups: ReturnType<typeof btn>[] = [];
    if (st.curBet === 0) ups.push(btn('bbing', `🪙 삥 ${st.s.ante}`, 'btn'));
    if (canRaise && st.curBet > 0) ups.push(btn('ddadang', '⏫ 따당 (두 배)', 'btn'));
    if (canRaise && st.s.half === 'on') ups.push(btn('half', '💥 하프', 'btn'));
    controls = (
      <div class="oc-controls bet-pad">
        {ups.length > 0 && <div class="bet-ups" style={{ '--n': ups.length }}>{ups}</div>}
        <div class="bet-main">
          {btn('die', '🏳️ 다이', 'btn ghost big')}
          {toCall === 0 ? btn('check', '✋ 체크', 'btn primary big') : btn('call', `🤝 콜 🪙 ${toCall}`, 'btn primary big')}
        </div>
      </div>
    );
  } else if (live && iPlay && st.folded[mySeat]) {
    controls = <div class="hint">다이했어요. 구경해요 👀</div>;
  } else if (live && iPlay) {
    controls = <div class="hint">{names[st.turn] ?? '?'} 차례예요…</div>;
  } else if (live || (st.phase === 'wait' && !iPlay)) {
    controls = <div class="hint">다음 판부터 같이 해요</div>;
  }

  let resultLine = null;
  if (st.phase === 'result' && st.winners.length > 0) {
    const w = st.winners;
    const how = st.shown[w[0]] ? st.shown[w[0]].name : '다 다이해서';
    resultLine = <div class="result-line">🏆 {w.map((x) => names[x] ?? '?').join(' · ')} {how} +{st.payout[w[0]] ?? 0}</div>;
  }

  // 내 카드 고르기 (고르는 단계)
  const tapPick = (c: Card) => {
    if (st.phase !== 'pick' || pickedMe) return;
    play('tap');
    if (st.s.four === 'on' && drop === null) { setDrop(c); return; }
    if (c === drop) return;
    setShow(show === c ? null : c);
  };

  const opts = optsOf(st.s);
  // ── 자리 하나 (상대 칸 · 내 줄 같이 씀) ──
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const inRound = st.participants.includes(seat);
    const win = st.phase === 'result' && st.winners.includes(seat);
    const shownAll = st.phase === 'result' && seat !== mySeat ? st.hands?.[seat] : undefined;
    const open = st.open[seat] ?? [];
    const backs = Math.max(0, count(seat) - open.length);
    const folded = inRound && st.folded[seat];
    const pod = seat !== mySeat;
    const hint = pod && inRound && !shownAll ? openHint(open, opts) : '';
    return (
      <Seat key={seat} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat}
        away={props.away[seat]} bubble={props.bubbles[seat]} active={st.phase === 'bet' && st.turn === seat} variant={variant} extra={folded ? 'folded' : undefined}>
        {pod && (
          <div class="dice sp-open">
            {!inRound ? <span class="hint">다음 판</span>
              : shownAll
                ? <span class="cards small-cards">{shownAll.map((c) => <PlayingCard key={c} card={c} can={st.shown[seat]?.best.includes(c) ? true : undefined} />)}</span>
                : (
                  <span class="cards small-cards">
                    {open.map((c) => <PlayingCard key={c} card={c} />)}
                    {backs > 0 && <span class="backn" aria-label={`엎은 카드 ${backs}장`}><i class="mini-backs" aria-hidden="true" />{backs}</span>}
                  </span>
                )}
          </div>
        )}
        {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        {hint && <div class="seen">👀 {hint}</div>}
        {folded && <div class="said fold-tag">🏳️ 다이</div>}
        {inRound && !folded && st.phase === 'bet' && (st.bets[seat] ?? 0) > 0 && <div class="said bet-tag">🪙 {st.bets[seat]}</div>}
        {inRound && st.phase === 'pick' && st.picked[seat] && <div class="said">✔ 골랐음</div>}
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
  const picking = st.phase === 'pick' && !pickedMe;
  const myCard = (c: Card) => {
    const opened = myOpen.includes(c) || (st.phase === 'pick' && c === show);
    return (
      <span key={c} class={`sp-card${opened ? ' open' : ''}${c === drop ? ' drop' : ''}`}>
        <PlayingCard card={c} big sel={c === show || c === drop}
          can={!picking && mine && mine.cat > 0 && mine.best.includes(c) ? true : undefined}
          extra={!opened && !picking ? 'hid' : undefined}
          onClick={picking ? () => tapPick(c) : undefined} />
        {picking && <small>{c === drop ? '버림' : opened ? '보임' : '숨김'}</small>}
      </span>
    );
  };
  const hidden = hand.filter((c) => !myOpen.includes(c));
  const shownMine = hand.filter((c) => myOpen.includes(c));

  return (
    <div class="dice-game sevenpoker fit-game">
      <div class="round-head g-head">
        <b>{st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 · ` : ''}♠️ 세븐 포커</b>
        <span class="head-right">
          {live && <span class={`timer${left <= 3 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <div {...oppGrid(opps.length, 3)}>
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
          <div class="g-hand">
            <div class="my-cup oc-hand sp-hand">
            {picking || myOpen.length === 0
              ? <span class="cards sp-row">{hand.map(myCard)}</span>
              : (
                <>
                  <span class="sp-group"><span class="cards">{hidden.map(myCard)}</span><small>🙈 나만 봐요</small></span>
                  <span class="sp-group"><span class="cards">{shownMine.map(myCard)}</span><small>👀 모두에게 보여요</small></span>
                </>
              )}
            </div>
            {!picking && mine && (
              <div class="pk-line">{alive(st).includes(mySeat) ? '지금 내 패' : '다이했어요'} <b class="hand-name">{mine.name}</b></div>
            )}
          </div>
        )}
      </div>
      <div class="g-ctrl">
        {controls}
      </div>
      {help && (
        <div class="modal-backdrop" onClick={() => setHelp(false)}>
          <div class="modal">
            <b>♠️ 세븐 포커</b>
            <ul class="rule-text">{rulesText(st).map((t, i) => <li key={i}>{t}</li>)}</ul>
            <button class="btn primary" onClick={() => setHelp(false)}>알겠어</button>
          </div>
        </div>
      )}
    </div>
  );
}

// 원카드 화면 (설계안 1-4, 3-2)
// 내 손패는 privateView 로 받은 것만 보인다. 남의 것은 장수만. 판이 끝나면 모두 공개된다.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { OnecardAction, OnecardState } from '../engine/onecard';
import { ATK, CALL_MS, playableCards } from '../engine/onecard';
import {
  BW_JOKER, COLOR_JOKER, RANK_LABEL, SUIT_LABEL, SUIT_NAME, SEVEN, isJoker, isRed, rankOf, suitOf, type Card,
} from '../engine/onecardMath';
import type { ChatMsg, Player } from '../net/room';
import { Seat } from './Seat';
import { buzz, play } from '../sound/sfx';

type View = Omit<OnecardState, 'rng' | 'deck' | 'hands' | 'callNpc'> & {
  counts?: Record<string, number>;
  deckLeft?: number;
  /** 판이 끝나면 공개 */
  hands?: Record<string, Card[]>;
};

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s;
  const [a, two, bw, cj] = ATK[s.atk] ?? ATK.basic;
  const lines = [
    '처음에 7장씩 받아요 (7명 이상이면 5장). 손패를 먼저 다 내면 이겨요.',
    '차례가 오면 바닥 카드와 같은 모양이나 같은 숫자를 내요. 조커는 언제나 낼 수 있어요.',
    '낼 카드가 없으면 1장 먹고 넘겨요. 시간이 다 되어도 1장 먹어요.',
    `공격: A ${a}장 · 2 ${two}장 · 흑백 조커 ${bw}장 · 컬러 조커 ${cj}장${s.spadeA === 'on' ? ' · ♠A 5장' : ''}. 공격을 받으면 막거나 그만큼 먹어요.`,
    `막기: 같은 숫자나 더 센 공격 카드로 받아쳐요 (2 → 같은 모양 A → 조커). 받아치면 장수가 쌓여요.${s.noJokerBlock === 'on' ? ' 조커 공격은 못 막아요.' : ''}`,
  ];
  const sp: string[] = [];
  if (s.j === 'on') sp.push('J 건너뛰기');
  if (s.q === 'on') sp.push('Q 방향 바꾸기');
  if (s.k === 'on') sp.push('K 한 장 더');
  if (s.seven === 'on') sp.push('7 모양 바꾸기');
  if (sp.length > 0) lines.push(`특수 카드: ${sp.join(' · ')}.`);
  if (s.block3 === 'on') lines.push('3으로 막기: 같은 모양 3으로 2 공격을 막아요.');
  if (s.multi === 'on') lines.push('같은 숫자 여러 장을 한 번에 낼 수 있어요.');
  lines.push(s.call === 'on'
    ? '1장 남으면 「원카드!」를 눌러요. 남이 먼저 누르면 1장 벌칙!'
    : '1장 남으면 원카드는 자동이에요.');
  if (s.bust > 0) lines.push(`${s.bust}장 넘게 들면 파산해서 구경해요.`);
  lines.push(`판이 끝나면 남은 카드 1장당 🪙 ${s.perCard}을 1등에게 내요${s.bust > 0 ? ` (파산은 ${s.perCard * 10})` : ''}. 모자라면 가족 대출 500!`);
  return lines;
}

export function OcCard(props: { card?: Card; back?: boolean; big?: boolean; can?: boolean; sel?: boolean; onClick?: () => void; label?: string }) {
  const size = props.big ? ' big' : '';
  if (props.back || props.card === undefined) return <span class={`card back${size}`} aria-label="엎은 카드">🂠</span>;
  const c = props.card;
  const cls = `card oc${size}${isRed(c) ? ' red' : ''}${c === COLOR_JOKER ? ' joker color' : c === BW_JOKER ? ' joker' : ''}${props.can === false ? ' dim' : ''}${props.can ? ' can' : ''}${props.sel ? ' sel' : ''}`;
  const name = isJoker(c) ? (c === BW_JOKER ? '흑백 조커' : '컬러 조커') : `${SUIT_LABEL[suitOf(c)]}${RANK_LABEL[rankOf(c)]}`;
  const body = isJoker(c)
    ? <><b>🃏</b><small>{c === BW_JOKER ? '흑백' : '컬러'}</small></>
    : <><b>{RANK_LABEL[rankOf(c)]}</b><small>{SUIT_LABEL[suitOf(c)]}</small></>;
  if (!props.onClick) return <span class={cls} aria-label={props.label ?? name}>{body}</span>;
  return <button class={cls} aria-label={props.label ?? name} onClick={props.onClick}>{body}</button>;
}

function SuitPicker(props: { onPick: (s: number) => void; onCancel: () => void }) {
  return (
    <div class="modal-backdrop" onClick={props.onCancel}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <b>7 · 어떤 모양으로 바꿀까요?</b>
        <div class="suit-pick">
          {[0, 1, 2, 3].map((s) => (
            <button key={s} class={`key suit-key${s === 1 || s === 2 ? ' red' : ''}`} aria-label={SUIT_NAME[s]}
              onClick={() => { play('tap'); props.onPick(s); }}>{SUIT_LABEL[s]}</button>
          ))}
        </div>
        <button class="btn ghost" onClick={props.onCancel}>취소</button>
      </div>
    </div>
  );
}

export function OnecardGame(props: {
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
  onAction: (a: OnecardAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false);
  const [sel, setSel] = useState<Card[]>([]);
  const [seven, setSeven] = useState<Card[] | null>(null);
  const myTurn = !!st && st.phase === 'play' && st.turn === mySeat;
  const attackOnMe = myTurn && (st?.attack ?? 0) > 0;
  useEffect(() => {
    if (myTurn) { play('ding'); buzz(attackOnMe ? [60, 40, 60] : [30, 50, 30]); }
    setSel([]);
  }, [myTurn, st?.pile.length, st?.round]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (myTurn) box.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); }, [myTurn]);

  if (!st || st.game !== 'onecard') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const iPlay = st.participants.includes(mySeat);
  const iOut = st.out.includes(mySeat);
  const hand = props.priv && props.priv.round === st.round && st.phase === 'play' ? props.priv.hand ?? [] : st.hands?.[mySeat] ?? [];
  const top = st.pile[st.pile.length - 1];
  const left = Math.max(0, Math.ceil((st.deadline - now) / 1000));
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const count = (x: string) => st.counts?.[x] ?? st.hands?.[x]?.length ?? 0;
  const callOpen = !!st.callSeat && st.phase === 'play' && now <= st.callAt + CALL_MS;
  const multi = st.s.multi === 'on';
  const can = myTurn ? new Set(playableCards(st, hand)) : new Set<Card>();

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = Object.keys(st.bank).filter((x) => players[x])
      .map((x) => ({ x, gain: st.bank[x].n - st.bank[x].debt - (st.startNet[x] ?? st.bank[x].n) }))
      .sort((a, b) => b.gain - a.gain);
    return (
      <div class="dice-game final">
        <h2>🏁 🃏 원카드 끝!</h2>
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

  const send = (cards: Card[], suit?: number) => {
    play('tap');
    setSel([]);
    props.onAction({ type: 'play', cards, ...(suit === undefined ? {} : { suit }) });
  };
  const tryPlay = (cards: Card[]) => {
    if (st.s.seven === 'on' && rankOf(cards[0]) === SEVEN) { setSeven(cards); return; }
    send(cards);
  };
  const tapCard = (c: Card) => {
    if (!myTurn) return;
    if (!multi) {
      if (!can.has(c)) { play('error'); return; }
      tryPlay([c]);
      return;
    }
    // 같은 숫자 한꺼번에: 첫 장은 낼 수 있는 것, 그다음은 같은 숫자만 골라 담는다
    if (sel.includes(c)) { setSel(sel.filter((x) => x !== c)); return; }
    if (sel.length === 0) {
      if (!can.has(c)) { play('error'); return; }
      setSel([c]);
      return;
    }
    if (isJoker(c) || isJoker(sel[0]) || rankOf(c) !== rankOf(sel[0])) { play('error'); return; }
    play('tap');
    setSel([...sel, c]);
  };

  // ── 가운데: 바닥 ──
  const suitNote = st.phase === 'play' && top !== undefined
    ? st.suit === -1 ? '아무 모양이나' : st.suit !== suitOf(top) ? `${SUIT_LABEL[st.suit]} 로 바뀜` : ''
    : '';
  const lastLine = st.lastSeat && st.phase === 'play'
    ? `${names[st.lastSeat] ?? '?'}: ${st.lastCards.length > 0 ? st.lastCards.map((c) => (isJoker(c) ? '🃏' : `${SUIT_LABEL[suitOf(c)]}${RANK_LABEL[rankOf(c)]}`)).join(' ') : '먹음'}`
    : '';
  const center = st.phase === 'wait'
    ? <div class="target-box"><div class="cup">🃏</div><div>두 명 이상 모이면 시작해요</div></div>
    : (
      <div class="oc-center">
        <div class="oc-deck"><OcCard back /><small>{st.deckLeft ?? 0}장</small></div>
        <div class="oc-pile">
          {top !== undefined && <OcCard card={top} big key={st.pile.length} />}
          {suitNote && <div class={`oc-suit${st.suit === 1 || st.suit === 2 ? ' red' : ''}`}>{suitNote}</div>}
        </div>
        <div class="oc-dir" title={st.dir === 1 ? '시계 방향' : '거꾸로'}>{st.dir === 1 ? '↻' : '↺'}</div>
      </div>
    );

  // ── 내 조작 ──
  let controls = null;
  if (st.phase === 'play' && myTurn) {
    controls = (
      <div class="oc-controls" ref={box}>
        {st.attack > 0 && <div class="oc-attack">⚔️ 공격 {st.attack}장! 막거나 먹어요</div>}
        {multi && sel.length > 0 && (
          <button class="btn primary big" onClick={() => tryPlay(sel)}>내기 ({sel.length}장)</button>
        )}
        <button class={`btn big${can.size === 0 ? ' primary' : ''}`} onClick={() => { play('tap'); props.onAction({ type: 'draw' }); }}>
          🂠 {st.attack > 0 ? `${st.attack}장 먹기` : '1장 먹고 넘기기'}
        </button>
      </div>
    );
  } else if (st.phase === 'play' && iOut) {
    controls = <div class="hint">파산해서 구경하는 중이에요</div>;
  } else if (st.phase === 'play' && iPlay) {
    controls = <div class="hint">{names[st.turn] ?? '?'} 차례예요…{st.attack > 0 ? ` (⚔️ ${st.attack}장 공격 중)` : ''}</div>;
  } else if (st.phase === 'play' || (st.phase === 'wait' && !iPlay)) {
    controls = <div class="hint">다음 판부터 같이 해요</div>;
  }

  // ── 결과 줄 ──
  let resultLine = null;
  if (st.phase === 'result' && st.winners.length > 0) {
    const w = st.winners[0];
    resultLine = <div class="result-line">🏆 {names[w] ?? '?'} +{st.payout[w] ?? 0}</div>;
  }

  return (
    <div class="dice-game onecard">
      <div class="round-head">
        <b>{st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 · ` : ''}🃏 원카드</b>
        <span class="head-right">
          {st.phase === 'play' && <span class={`timer${left <= 5 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      {center}
      {lastLine && <div class="hint oc-last">{lastLine}</div>}

      <div class="table">
        {seated.map(([seat, p]) => {
          const inRound = st.participants.includes(seat);
          const out = st.out.includes(seat);
          const n = count(seat);
          const win = st.phase === 'result' && st.winners.includes(seat);
          const shown = st.phase === 'result' ? st.hands?.[seat] ?? [] : [];
          return (
            <Seat key={seat} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat}
              away={props.away[seat]} bubble={props.bubbles[seat]} active={st.phase === 'play' && st.turn === seat}>
              <div class="dice">
                {!inRound ? <span class="hint">다음 판</span>
                  : out ? <span class="hint">💥 파산</span>
                    : st.phase === 'result'
                      ? <span class="cards small-cards">{shown.map((c, i) => <OcCard key={i} card={c} />)}{shown.length === 0 && '🎉'}</span>
                      : <span class={`oc-count${n === 1 ? ' one' : ''}`}>🂠 ×{n}</span>}
                {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
              </div>
              {callOpen && st.callSeat === seat && <div class="said">☝️ 1장!</div>}
              <div class="score">
                🪙 {st.bank[seat] ? st.bank[seat].n : '—'}
                {st.phase === 'result' && st.payout[seat] !== undefined && (
                  <b class={(st.payout[seat] ?? 0) >= 0 ? 'plus' : 'minus'}> {(st.payout[seat] ?? 0) > 0 ? '+' : ''}{st.payout[seat]}</b>
                )}
              </div>
              {win && <div class="crown">🏆</div>}
            </Seat>
          );
        })}
      </div>

      {callOpen && iPlay && !iOut && (
        <button class={`btn huge oc-call${st.callSeat === mySeat ? ' mine' : ''}`}
          onClick={() => { play('tap'); buzz(40); props.onAction({ type: 'onecard' }); }}>
          {st.callSeat === mySeat ? '☝️ 원카드!' : `🫵 원카드! (${names[st.callSeat] ?? '?'} 잡기)`}
        </button>
      )}

      {iPlay && !iOut && hand.length > 0 && st.phase === 'play' && (
        <div class="my-cup oc-hand">
          <span class="hint">내 손패 {hand.length}장{myTurn ? (multi ? ' · 고른 뒤 「내기」' : ' · 누르면 바로 내요') : ''}</span>
          <span class="cards">
            {hand.map((c) => (
              <OcCard key={c} card={c} big can={myTurn ? can.has(c) || (sel.length > 0 && !isJoker(c) && !isJoker(sel[0]) && rankOf(c) === rankOf(sel[0])) : undefined}
                sel={sel.includes(c)} onClick={myTurn ? () => tapCard(c) : undefined} />
            ))}
          </span>
        </div>
      )}

      <div class="actions column">
        {controls}
        {resultLine}
      </div>

      {seven && <SuitPicker onCancel={() => setSeven(null)} onPick={(s) => { const c = seven; setSeven(null); send(c, s); }} />}

      {help && (
        <div class="modal-backdrop" onClick={() => setHelp(false)}>
          <div class="modal">
            <b>🃏 원카드</b>
            <ul class="rule-text">{rulesText(st).map((t, i) => <li key={i}>{t}</li>)}</ul>
            <button class="btn primary" onClick={() => setHelp(false)}>알겠어</button>
          </div>
        </div>
      )}
    </div>
  );
}


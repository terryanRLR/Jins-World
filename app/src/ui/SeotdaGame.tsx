// 섯다 화면: 가운데에 판돈, 아래에 내 화투 두 장과 족보 이름. 남의 패는 끝까지 남았을 때만 펼쳐진다.
// 둘째 장은 엎어서 준다: 톡 누르면 뒤집힌다 (쪼는 맛). 내 차례가 오면 저절로 뒤집힌다.
import { GameMark } from './GameIcon';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { raiseTo, type SeotdaAction, type SeotdaState } from '../engine/seotda';
import { R, RANK_TABLE, SPECIAL_NAME, SPECIAL_TABLE, handOf, hwatuLabel, monthOf, type Hwatu, type Special } from '../engine/seotdaMath';
import type { BetKind } from '../engine/pokerMath';
import type { ChatMsg, Player } from '../net/room';
import { WinPlate } from './WinShow';
import { Seat } from './Seat';
import { HelpSheet } from './HelpSheet';
import { LobbySheet } from './LobbyParts';
import { FinalBoard, chipRows } from './FinalBoard';
import { oppGrid } from './Table';
import { HWATU_BACK, hwatuFace } from './hwatuArt';
import { buzz, play } from '../sound/sfx';
import * as S from '../sound/miniSound';

type View = Omit<SeotdaState, 'rng' | 'npcAt' | 'deck'> & { counts?: Record<string, number> };
type Priv = { round?: number; redo?: number; hand?: Hwatu[] } | null;
export const SEOTDA_BET: Record<BetKind, string> = { check: '체크', bbing: '삥', call: '콜', ddadang: '따당', half: '하프', die: '다이' };

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s;
  return [
    `판마다 모두 기본 판돈 🪙 ${s.ante}을 내고 화투를 두 장씩 받아요. 1월부터 10월까지 달마다 두 장, 모두 스무 장이에요.`,
    s.deal === 'one' ? '첫 장을 보고 한 바퀴 걸고, 둘째 장을 받고 또 한 바퀴 걸어요.' : '두 장을 보고 한 바퀴 걸어요.',
    '삥(기본 판돈만큼) · 콜(맞추기) · 따당(두 배로) · 하프(판돈의 반만큼 올리기) · 다이(포기). 앞 판을 이긴 사람이 먼저 말해요.',
    '끝까지 남은 사람끼리 패를 펼쳐서 족보가 가장 높은 사람이 판돈을 가져가요. 족보는 위쪽 「📜 족보」에 있어요.',
    s.special === 'on' ? '특수패: 땡잡이(3 · 7)는 9땡까지 잡고, 암행어사(4 · 7 열끗)는 일삼 · 일팔광땡을 잡고, 구사(4 · 9)는 판을 다시 하게 만들어요.' : '특수패(땡잡이 · 암행어사 · 구사)는 없어요.',
    s.tie === 'again' ? '비기면 판돈을 그대로 두고 비긴 사람끼리 다시 해요. 한 판에 세 번까지예요.' : '비기면 판돈을 나눠 가져요.',
    `한 사람이 한 바퀴에 ${s.raises === 2 ? '두 번' : '한 번'}까지 올려요.${s.cap ? ` 한 바퀴에 거는 돈은 기본 판돈의 ${s.cap}배까지예요.` : ''}`,
    `제한시간 ${s.time}초. 넘기면 맞출 돈이 없으면 체크, 있으면 다이예요.`,
    '배틀칩은 가족 게임용 가짜 돈이에요. 모자라면 가족 대출 500!',
  ];
}

/** 화투 한 장. 크기는 부모의 --hw (폭) */
export function HwatuCard(props: { card?: Hwatu; small?: boolean; hot?: boolean; label?: string; extra?: string; onClick?: () => void }) {
  const { card, small } = props; const back = card === undefined;
  const html = useMemo(() => ({ __html: back ? HWATU_BACK : hwatuFace(card, small) }), [card, small]); const label = props.label ?? (back ? '엎은 화투' : hwatuLabel(card));
  const cls = `hw${back ? ' back' : ''}${props.hot ? ' hot' : ''}${props.extra ? ` ${props.extra}` : ''}`; const art = <svg viewBox="0 0 60 94" aria-hidden="true" dangerouslySetInnerHTML={html} />;
  return props.onClick ? <button class={cls} aria-label={label} onClick={props.onClick}>{art}</button> : <span class={cls} role="img" aria-label={label}>{art}</span>;
}

/** 족보 표. 지금 내 족보가 있는 줄은 금색 */
function RankSheet(props: { mine: { name: string; rank: number } | null; special: boolean; onClose: () => void }) {
  const m = props.mine; const n = m?.rank ?? -1;
  const mineRow = (name: string, i: number) => !!m && (name === m.name || (i === 1 && n === R.gwang) || (i === 3 && n > R.ttaeng && n < R.jang) || (i === 11 && n >= 1 && n <= 8 && m.name.endsWith('끗')));
  const row = (r: (typeof RANK_TABLE)[number], on: boolean) => <li key={r.name} class={on ? 'on' : ''}><span class="hw-two">{r.cards.map((c) => <HwatuCard key={c} card={c} small />)}</span><span><b>{r.name}</b><small>{r.how}</small></span></li>;
  return (
    <LobbySheet title="📜 섯다 족보 (높은 것부터)" done="알겠어" onClose={props.onClose}>
      <ol class="hw-ranks">{RANK_TABLE.map((r, i) => row(r, mineRow(r.name, i)))}</ol>
      {props.special && <><h3>특수패</h3><ol class="hw-ranks">{SPECIAL_TABLE.map((r) => row(r, m?.name === r.name))}</ol></>}
    </LobbySheet>
  );
}

export function SeotdaGame(props: {
  state: View | null;
  priv: Priv;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: SeotdaAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false); const [ranks, setRanks] = useState(false); const [opened, setOpened] = useState(''); const [sent, setSent] = useState('');
  const myTurn = !!st && st.phase === 'bet' && st.turn === mySeat; const dealKey = st ? `${st.round}:${st.redo}:${mySeat}` : '';
  const hand = st && props.priv && props.priv.round === st.round && (props.priv.redo ?? 0) === st.redo ? props.priv.hand ?? [] : [];
  useEffect(() => { if (myTurn) { play('ding'); buzz([30, 50, 30]); } }, [myTurn, st?.last?.at, st?.street, st?.redo]);
  // 엎은 둘째 장이 내 차례에 뒤집힌다
  const shut = !!st && st.phase === 'bet' && hand.length === 2 && opened !== dealKey && !myTurn;
  useEffect(() => { if (st && hand.length === 2 && opened !== dealKey && (myTurn || st.phase !== 'bet')) { setOpened(dealKey); S.card(); } }, [myTurn, st?.phase, hand.length, dealKey]);

  if (!st || st.game !== 'seotda') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const special = st.s.special === 'on'; const iPlay = st.participants.includes(mySeat); const live = st.phase === 'bet'; const folded = !!st.folded[mySeat];
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player').sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const left = Math.max(0, Math.min(st.s.time, Math.ceil((st.deadline - now) / 1000)));
  if (st.phase === 'final') return <FinalBoard title="🎴 섯다" rows={chipRows(st, players)} players={players} names={names} mySeat={mySeat} isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby} />;

  const betKey = `${dealKey}:${st.street}:${st.last?.at ?? 0}`; const send = (kind: BetKind) => { if (sent === betKey) return; setSent(betKey); setTimeout(() => setSent((v) => (v === betKey ? '' : v)), 1500); play('tap'); buzz(30); props.onAction({ type: 'bet', kind }); };
  const mine = hand.length === 2 && !shut ? handOf(hand, special) : null; const peek = () => { S.card(); buzz(20); setOpened(dealKey); };

  let controls = null;
  if (myTurn) {
    const toCall = st.curBet - (st.bets[mySeat] ?? 0); const canRaise = (st.raised[mySeat] ?? 0) < st.s.raises; const mineBet = st.bets[mySeat] ?? 0;
    const up = (kind: 'ddadang' | 'half', label: string) => { const to = raiseTo(st, mySeat, kind); return to > st.curBet ? <button key={kind} class="btn" aria-label={`${label} 🪙 ${to - mineBet}`} onClick={() => send(kind)}><span>{label}</span><small>🪙 {to - mineBet}</small></button> : null; };
    const ups = [st.curBet === 0 ? <button key="bbing" class="btn" aria-label={`🪙 삥 🪙 ${st.s.ante}`} onClick={() => send('bbing')}><span>🪙 삥</span><small>🪙 {st.s.ante}</small></button> : null, canRaise ? up('ddadang', '⏫ 따당') : null, canRaise ? up('half', '💥 하프') : null].filter(Boolean);
    controls = (
      <div class="oc-controls bet-pad">
        {ups.length > 0 && <div class="bet-ups" style={{ '--n': ups.length }}>{ups}</div>}
        <div class="bet-main">
          <button class="btn ghost big" onClick={() => send('die')}>🏳️ 다이</button>
          <button class="btn primary big" onClick={() => send(toCall === 0 ? 'check' : 'call')}>{toCall === 0 ? '✋ 체크' : `🤝 콜 🪙 ${toCall}`}</button>
        </div>
      </div>
    );
  } else if (live && iPlay) controls = <div class="hint">{folded ? '다이했어요. 구경해요 👀' : shut ? '엎은 화투를 눌러서 살짝 봐요' : `${names[st.turn] ?? '?'} 차례예요…`}</div>;
  else if (st.phase === 'again') controls = <div class="hint">{st.who.includes(mySeat) ? '판돈은 그대로! 곧 새 패를 받아요' : '다시 하는 것을 구경해요 👀'}</div>;
  else if (live || (st.phase === 'wait' && !iPlay)) controls = <div class="hint">다음 판부터 같이 해요</div>;

  const againWord = st.again === 'tie' ? '비겼어요!' : st.again ? `${SPECIAL_NAME[st.again as Special]}가 나왔어요!` : '';
  const center = st.phase === 'wait' ? <div class="target-box"><div class="cup">🎴</div><div>두 명 이상 모이면 시작해요 (여덟 명까지)</div></div> : (
    <>
      <div class="sp-pot">
        <small>{st.redo ? `판돈 (다시 ${st.redo}번째)` : '판돈'}</small>
        <b>🪙 {st.pot}</b>
        {live && <small>{st.curBet > 0 ? `맞출 돈 ${st.curBet}` : st.s.deal === 'one' ? `${st.street === 1 ? '첫 장' : '둘째 장'} 걸기` : '아직 아무도 안 걸었어요'}</small>}
      </div>
      {st.phase === 'again' && <div class="lc-claim">🔁 {againWord} {st.who.length < st.participants.length ? `${st.who.map((x) => names[x] ?? '?').join(' · ')} 다시` : '모두 다시'}</div>}
      {live && st.last && <div class="lc-claim">{names[st.last.seat] ?? '?'}: {SEOTDA_BET[st.last.kind]}{st.last.amount > 0 ? ` 🪙 ${st.last.amount}` : ''}</div>}
    </>
  );

  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const inRound = st.participants.includes(seat); const out = inRound && !!st.folded[seat]; const pod = variant === 'pod'; const open = st.phase === 'again' || st.phase === 'result' ? st.hands?.[seat] ?? [] : []; const win = st.phase === 'result' && st.winners.includes(seat); const n = open.length || st.counts?.[seat] || 0;
    return (
      <Seat key={seat} variant={variant} extra={out ? 'folded' : undefined} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat} away={props.away[seat]} bubble={props.bubbles[seat]} active={live && st.turn === seat}>
        {pod && <div class="dice">{!inRound ? <span class="hint">다음 판</span> : !out && n > 0 && st.phase !== 'wait' ? <span class="small-cards hw-two">{Array.from({ length: n }, (_, i) => <HwatuCard key={open[i] ?? `b${i}`} card={open[i]} small hot={win} />)}</span> : null}</div>}
        {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        {out && <div class="said fold-tag">🏳️ 다이</div>}
        {inRound && !out && live && (st.bets[seat] ?? 0) > 0 && <div class="said bet-tag">🪙 {st.bets[seat]}</div>}
        {!live && st.shown[seat] && <div class="said hw-name">{st.shown[seat].name}</div>}
        <div class="score">🪙 {st.bank[seat] ? st.bank[seat].n : '—'}
          {st.phase === 'result' && st.payout[seat] !== undefined && <b class={st.payout[seat] >= 0 ? 'plus' : 'minus'}> {st.payout[seat] > 0 ? '+' : ''}{st.payout[seat]}</b>}
        </div>
        {win && <div class="crown">🏆</div>}
      </Seat>
    );
  };
  const opps = seated.filter(([seat]) => seat !== mySeat); const me = seated.find(([seat]) => seat === mySeat);
  return (
    <div class="dice-game fit-game seotda">
      <div class="round-head g-head">
        <b>{st.round}/{st.s.rounds}판 · <GameMark id="seotda" />섯다</b>
        <span class="head-right">
          {live && <span class={`timer${left <= 3 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => { play('tap'); setRanks(true); }}>📜 족보</button>
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <div {...oppGrid(opps.length)}>{opps.map(([seat, p]) => seatView(seat, p, 'pod'))}</div>
      <div class="g-mid">{center}</div>
      <div class="g-me">
        {me && seatView(me[0], me[1], 'bar')}
        {hand.length > 0 && st.phase !== 'wait' && (
          <div class={`my-cup oc-hand pk-hand hw-hand${folded ? ' folded' : ''}`}>
            <span class="cards">
              <HwatuCard key={`a${hand[0]}`} card={hand[0]} />
              {hand.length > 1 && (shut ? <HwatuCard key="back" extra="peek" label="엎은 화투, 누르면 뒤집어요" onClick={peek} /> : <HwatuCard key={`b${hand[1]}`} card={hand[1]} extra="turn" />)}
            </span>
            <span class="pk-name">
              <small>{folded ? '다이했어요' : shut ? '둘째 장은?' : '지금 내 패'}</small>
              <b class="hand-name">{mine ? mine.name : `${monthOf(hand[0])}월 + ?`}</b>
              {mine?.special && !folded && <small>{SPECIAL_TABLE.find((x) => x.name === mine.name)?.how.split('. ')[1]}</small>}
            </span>
          </div>
        )}
      </div>
      <div class="g-ctrl">{controls}<WinPlate /></div>
      {help && <HelpSheet title="🎴 섯다" lines={rulesText(st)} onClose={() => setHelp(false)} />}
      {ranks && <RankSheet mine={mine} special={special} onClose={() => setRanks(false)} />}
    </div>
  );
}

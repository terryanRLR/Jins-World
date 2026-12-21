// 추이니우 화면 (설계안 1-2, 3-3)
// 내 컵은 privateView 로 받은 것만 보인다. 카이가 나오면 컵을 하나씩 열며 센다.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ChuiniuAction, ChuiniuState } from '../engine/chuiniu';
import { REVEAL_STEP_MS, bidRules, lastBid } from '../engine/chuiniu';
import { isWild, minCount, type Bid } from '../engine/chuiniuMath';
import type { ChatMsg, Player } from '../net/room';
import { Seat } from './Seat';
import { PIPS } from './DiceGame';
import { buzz, play } from '../sound/sfx';

type View = Omit<ChuiniuState, 'rng'>;

/** 「5가」 「3이」: 숫자를 읽는 소리에 맞춘 조사 */
const ga = (face: number) => ([1, 3, 6].includes(face) ? '이' : '가');

export function bidLabel(b: { count: number; face: number; zhai: boolean }): string {
  return `${b.face}${ga(b.face)} ${b.count}개${b.zhai ? ' (짜이)' : ''}`;
}

function rulesText(st: View): string[] {
  const s = st.s;
  const lines = [
    '각자 주사위 5개를 컵에 숨겨요. 내 것만 보여요.',
    '차례대로 「모두의 주사위를 합치면 ○가 N개 이상」을 불러요. 다음 사람은 개수나 눈을 올려서 부르거나, 「카이!」로 거짓말이라고 지목해요.',
    '같은 개수에서는 2 < 3 < 4 < 5 < 6 < 1 순서로 높아요.',
    '카이가 나오면 다 열어서 세요. 부른 만큼 있으면 카이한 사람이, 없으면 부른 사람이 져요.',
    '1은 만능이에요 (다른 눈으로 세요). 「1이 N개」를 부르면 1은 1로만 세요.',
    `처음 부르기는 ${st.firstMin}개 이상. 시간이 다 되면 무난한 부르기를 대신 내요.`,
  ];
  if (s.zhai === 'on') lines.push('짜이: 「짜이!」를 붙여 부르면 1이 만능이 아니에요. 짜이 다음에는 짜이로만 불러요.');
  if (s.zhai === 'on' && s.fly === 'on') lines.push('페이: 짜이 때 개수의 2배 이상을 부르면 짜이가 풀려요.');
  if (s.pi === 'on') lines.push('피: 카이하면서 벌칙 2배. 피를 받은 사람은 판피로 다시 2배(모두 4배)를 걸 수 있어요.');
  if (s.shunzi === 'on') lines.push('순쯔: 내 주사위가 1-2-3-4-5면 0개로 쳐요.');
  if (s.baozi === 'on') lines.push('바오쯔: 내 5개가 다 같으면 1개 더 쳐 줘요.');
  lines.push(s.lose === 'dice'
    ? '지면 주사위를 1개 빼요. 다 잃으면 구경해요. 마지막 한 사람이 이겨요.'
    : `진 사람이 이긴 사람에게 🪙 ${s.bet}을 내요. 모자라면 가족 대출 500!`);
  return lines;
}

function Cup(props: { dice: number[]; face?: number; zhai?: boolean; count?: number; open: boolean; n: number }) {
  if (!props.open) return <span class="cup-closed" aria-label={`주사위 ${props.n}개`}>🥤<small>×{props.n}</small></span>;
  const hit = (d: number) => props.face !== undefined && (props.count ?? 0) > 0
    && (d === props.face || (isWild(props.face, !!props.zhai) && d === 1) || props.count === 6);
  return (
    <span class="dice-row small cup-open">
      {props.dice.map((d, i) => <span key={i} class={`die${hit(d) ? ' hit' : ''}`}>{PIPS[d]}</span>)}
    </span>
  );
}

function BidPicker(props: { st: View; myDice: number[]; onAction: (a: ChuiniuAction) => void }) {
  const { st } = props;
  const r = bidRules(st.s);
  const prev = lastBid(st);
  const most = useMemo(() => {
    let best = 2;
    for (let f = 2; f <= 6; f++) {
      const n = (d: number) => props.myDice.filter((x) => x === d || x === 1).length;
      if (n(f) > n(best)) best = f;
    }
    return best;
  }, [props.myDice.join()]);
  const [face, setFace] = useState(prev?.face ?? most);
  const [zhai, setZhai] = useState(!!prev?.zhai);
  const [count, setCount] = useState(0);
  const minFor = (f: number, z: boolean) => minCount(prev, f, z, r, st.firstMin, st.maxCount);
  const min = minFor(face, zhai);

  // 새 부르기가 나오면 가장 작게 올릴 수 있는 개수로 맞춘다
  useEffect(() => {
    const z = !!prev?.zhai;
    setZhai(z);
    let f = face;
    if (minFor(f, z) === null) f = [2, 3, 4, 5, 6, 1].find((x) => minFor(x, z) !== null) ?? f;
    setFace(f);
    setCount(minFor(f, z) ?? 0);
  }, [st.bids.length, st.round]);
  useEffect(() => {
    if (min !== null && count < min) setCount(min);
  }, [face, zhai]);

  // 내 차례가 오면 고르는 곳이 화면에 보이게
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); }, []);

  const can = min !== null && count >= min && count <= st.maxCount;
  const bid = { count, face, zhai };
  const zhaiLabel = prev?.zhai ? (zhai ? '🕊 페이 (1 다시 만능)' : '🕊 페이 취소') : zhai ? '🚫 짜이 취소' : '🚫 짜이 (1 만능 아님)';
  const showZhai = r.zhai && (!prev?.zhai || r.fly);

  return (
    <div class="bid-picker" ref={box}>
      <div class="bid-row">
        <span class="bid-label">개수</span>
        <button class="key" aria-label="개수 줄이기" disabled={min === null || count <= min}
          onClick={() => { play('tap'); setCount(count - 1); }}>−</button>
        <b class="bid-count">{count}</b>
        <button class="key" aria-label="개수 늘리기" disabled={min === null || count >= st.maxCount}
          onClick={() => { play('tap'); setCount(Math.max(min ?? 0, count + 1)); }}>+</button>
      </div>
      <div class="bid-faces">
        {[2, 3, 4, 5, 6, 1].map((f) => (
          <button key={f} class={`face-btn${f === face ? ' on' : ''}`} aria-label={`눈 ${f}`} disabled={minFor(f, zhai) === null}
            onClick={() => { play('tap'); setFace(f); }}>{PIPS[f]}</button>
        ))}
      </div>
      {showZhai && (
        <button class={`chip${(prev?.zhai ? !zhai : zhai) ? ' on' : ''}`} disabled={minFor(face, !zhai) === null}
          onClick={() => { play('tap'); setZhai(!zhai); }}>{zhaiLabel}</button>
      )}
      <button class="btn primary big" disabled={!can}
        onClick={() => { play('tap'); props.onAction({ type: 'bid', ...bid }); }}>
        📣 부르기: {bidLabel(bid)}
      </button>
      {prev && (
        <div class="actions kai-row">
          <button class="btn big kai" onClick={() => { play('tap'); buzz(40); props.onAction({ type: 'kai' }); }}>카이! 🫵</button>
          {st.s.pi === 'on' && (
            <button class="btn big pi" onClick={() => { play('tap'); buzz([40, 30, 40]); props.onAction({ type: 'kai', pi: true }); }}>피! ×2</button>
          )}
        </div>
      )}
    </div>
  );
}

export function ChuiniuGame(props: {
  state: View | null;
  priv: { round?: number; dice?: number[] } | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: ChuiniuAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false);
  const myTurn = !!st && st.phase === 'play' && st.turn === mySeat;
  useEffect(() => {
    if (myTurn) { play('ding'); buzz([30, 50, 30]); }
  }, [myTurn, st?.bids.length]);

  if (!st || st.game !== 'chuiniu') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const diceMode = st.s.lose === 'dice';
  const iPlay = st.participants.includes(mySeat);
  const myDice = props.priv && props.priv.round === st.round ? props.priv.dice ?? [] : [];
  const prev = lastBid(st);
  const left = Math.max(0, Math.ceil((st.deadline - now) / 1000));
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));

  // 컵 열기: 한 사람씩 열면서 센다
  const opening = st.phase === 'reveal' || st.phase === 'result' || st.phase === 'final';
  const step = st.phase === 'reveal' ? Math.min(st.participants.length, Math.floor((now - st.phaseAt) / REVEAL_STEP_MS) + 1) : st.participants.length;
  const opened = new Set(opening ? st.participants.slice(0, step) : []);
  const counted = st.participants.filter((x) => opened.has(x)).reduce((a, x) => a + (st.counts[x] ?? 0), 0);
  const revealDone = st.phase !== 'reveal' || step >= st.participants.length;

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = diceMode
      ? [...Object.keys(st.alive).filter((x) => (st.alive[x] ?? 0) > 0), ...[...st.out].reverse()]
        .filter((x) => players[x]).map((x) => ({ seat: x, main: (st.alive[x] ?? 0) > 0 ? `🎲 ${st.alive[x]}개 남음` : '탈락', sub: '' }))
      : Object.keys(st.bank).filter((x) => players[x])
        .map((x) => ({ x, gain: st.bank[x].n - st.bank[x].debt - (st.startNet[x] ?? st.bank[x].n) }))
        .sort((a, b) => b.gain - a.gain)
        .map(({ x, gain }) => ({ seat: x, main: `${gain >= 0 ? '+' : ''}${gain}`, sub: `🪙 ${st.bank[x].n}${st.bank[x].debt > 0 ? ` (빚 ${st.bank[x].debt})` : ''}` }));
    return (
      <div class="dice-game final">
        <h2>🏁 🥤 추이니우 끝!</h2>
        <ol class="ranking">
          {rows.map((r, i) => (
            <li key={r.seat} class={r.seat === mySeat ? 'mine' : ''}>
              <span>{['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`} {names[r.seat]}</span>
              <span class={r.main.startsWith('-') || r.main === '탈락' ? 'minus' : 'plus'}>{r.main}</span>
              {r.sub && <small>{r.sub}</small>}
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

  // ── 가운데: 지금 부르기 ──
  let center = null;
  if (st.phase === 'wait') {
    center = <div class="target-box"><div class="cup">🥤</div><div>두 명 이상 모이면 시작해요</div></div>;
  } else if (prev) {
    center = (
      <div class="bid-now" key={`${st.round}:${st.bids.length}`}>
        <div class="hint">지금 · {names[prev.seat] ?? '?'}</div>
        <div class="bid-big">{PIPS[prev.face]} 「{bidLabel(prev)}」</div>
        {opening && (
          <div class={`bid-count-up${revealDone ? (st.total >= prev.count ? ' yes' : ' no') : ''}`}>
            {revealDone ? `${st.total}개 ${st.total >= prev.count ? '있다! ⭕' : '없다! ❌'}` : `세는 중… ${counted}개`}
          </div>
        )}
      </div>
    );
  } else {
    center = (
      <div class="bid-now">
        <div class="bid-big">🥤 흔들흔들…</div>
        <div class="hint">{names[st.turn] ?? '?'} 차례 · 처음은 {st.firstMin}개 이상</div>
      </div>
    );
  }

  // ── 내 조작 ──
  let controls = null;
  if (st.phase === 'play' && myTurn) {
    controls = <BidPicker st={st} myDice={myDice} onAction={props.onAction} />;
  } else if (st.phase === 'play' && iPlay) {
    controls = <div class="hint">{names[st.turn] ?? '?'} 차례예요…</div>;
  } else if (st.phase === 'pi') {
    controls = st.bidder === mySeat ? (
      <div class="pi-box">
        <div><b>{names[st.caller]}</b>이(가) 피! 벌칙 2배를 걸었어요</div>
        <div class="actions">
          <button class="btn big" onClick={() => { play('tap'); props.onAction({ type: 'fanpi', yes: false }); }}>그냥 열기 ×2</button>
          <button class="btn big primary" onClick={() => { play('tap'); buzz([40, 30, 40]); props.onAction({ type: 'fanpi', yes: true }); }}>판피! ×4</button>
        </div>
      </div>
    ) : <div class="hint">🔥 피! {names[st.bidder]}이(가) 판피할지 고르는 중…</div>;
  } else if (st.phase === 'play' || (st.phase === 'wait' && !iPlay)) {
    controls = <div class="hint">{diceMode && st.round > 0 ? '구경하는 중이에요' : '다음 판부터 같이 해요'}</div>;
  }

  // ── 결과 줄 ──
  let resultLine = null;
  if (opening && revealDone && st.winners.length > 0) {
    const w = st.winners[0];
    const l = st.losers[0];
    const by = st.mult > 1 ? ` (×${st.mult})` : '';
    resultLine = diceMode
      ? <div class="result-line">😭 {names[l] ?? '?'} 주사위 −{st.mult}{(st.alive[l] ?? 0) === 0 ? ' · 탈락!' : ''}</div>
      : <div class="result-line">🏆 {names[w] ?? '?'} +{st.payout[w] ?? 0} · 😭 {names[l] ?? '?'} {st.payout[l] ?? 0}{by}</div>;
  }

  // 컵 열기가 끝나기 전에는 배틀칩 숫자도 바뀌기 전 것을 보여 준다
  const chipsOf = (x: string) => (st.bank[x]?.n ?? 0) - (opening && !revealDone ? st.payout[x] ?? 0 : 0);
  const lastOf = (x: string): Bid | undefined => [...st.bids].reverse().find((b) => b.seat === x);

  return (
    <div class="dice-game chuiniu">
      <div class="stage">
      <div class="round-head">
        <b>{diceMode ? `${st.round}판 · 주사위 빼기` : `${st.round}/${st.s.rounds}판`} · 🥤 추이니우</b>
        <span class="head-right">
          {(st.phase === 'play' || st.phase === 'pi') && <span class={`timer${left <= 5 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      {center}

      <div class="table">
        {seated.map(([seat, p]) => {
          const ps = st.players[seat];
          const inRound = st.participants.includes(seat);
          const open = opened.has(seat);
          const mine = lastOf(seat);
          const win = revealDone && opening && st.winners.includes(seat);
          const lose = revealDone && opening && st.losers.includes(seat);
          return (
            <Seat key={seat} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat}
              away={props.away[seat]} bubble={props.bubbles[seat]}
              active={(st.phase === 'play' && st.turn === seat) || (st.phase === 'pi' && st.bidder === seat)}>
              <div class="dice">
                {!inRound
                  ? <span class="hint">{diceMode && st.round > 0 && (st.alive[seat] ?? 0) === 0 ? '탈락' : '다음 판'}</span>
                  : <Cup dice={ps?.dice ?? []} n={ps?.n ?? 0} open={open} face={prev?.face} zhai={prev?.zhai} count={st.counts[seat]} />}
                {open && <b class="val">{st.counts[seat] ?? 0}</b>}
                {ps?.proxy && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
              </div>
              {inRound && mine && !opening && <div class="said">「{bidLabel(mine)}」</div>}
              {seat === st.caller && opening && <div class="said">{st.mult > 1 ? '피!' : '카이!'} 🫵</div>}
              <div class="score">
                {diceMode ? `🎲 ${st.alive[seat] ?? 0}` : `🪙 ${st.bank[seat] ? chipsOf(seat) : '—'}`}
                {(win || lose) && !diceMode ? <b class={win ? 'plus' : 'minus'}> {win ? '+' : ''}{st.payout[seat] ?? 0}</b> : ''}
              </div>
              {win && <div class="crown">🏆</div>}
            </Seat>
          );
        })}
      </div>

      </div>
      <div class="side">
      {iPlay && myDice.length > 0 && (st.phase === 'play' || st.phase === 'pi') && (
        <div class="my-cup">
          <span class="hint">내 컵</span>
          <span class="dice-row big">{myDice.map((d, i) => <span key={i} class="die">{PIPS[d]}</span>)}</span>
          <span class="hint">{prev?.zhai ? '짜이: 1은 1로만' : '1은 만능'}</span>
        </div>
      )}

      <div class="actions column">
        {controls}
        {resultLine}
      </div>

      {st.bids.length > 1 && !opening && (
        <ol class="bid-log">
          {st.bids.slice(-6, -1).reverse().map((b, i) => (
            <li key={i}>{names[b.seat] ?? '?'} 「{bidLabel(b)}」</li>
          ))}
        </ol>
      )}

      </div>
      {help && (
        <div class="modal-backdrop" onClick={() => setHelp(false)}>
          <div class="modal">
            <b>🥤 추이니우</b>
            <ul class="rule-text">{rulesText(st).map((t, i) => <li key={i}>{t}</li>)}</ul>
            <button class="btn primary" onClick={() => setHelp(false)}>알겠어</button>
          </div>
        </div>
      )}
    </div>
  );
}

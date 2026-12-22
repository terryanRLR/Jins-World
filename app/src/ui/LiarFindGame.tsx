// 라이어 찾기 화면
// 내 낱말은 privateView 로만 받는다. 설명은 입으로 하고, 화면은 차례 · 시간 · 투표 · 결과만.
import { useEffect, useState } from 'preact/hooks';
import type { LiarFindAction, LiarFindState } from '../engine/liarfind';
import { CITIZEN_WIN, LIAR_WIN, MIN_PLAYERS, speakerOf, topicOf } from '../engine/liarfind';
import type { ChatMsg, Player } from '../net/room';
import { Seat } from './Seat';
import { FinalBoard } from './FinalBoard';
import { OppRow } from './SeatStrip';
import { buzz, play } from '../sound/sfx';

type View = Omit<LiarFindState, 'rng' | 'word' | 'liarWord'>;
type Priv = { round?: number; word?: string; liar?: boolean; vote?: string } | null;

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s;
  return [
    '판마다 주제가 나와요. 모두 같은 낱말을 받는데, 한 명만 「너는 라이어!」를 받아요.',
    s.mode === 'fool' ? '🤪 바보 라이어: 라이어도 같은 주제의 다른 낱말을 받아서 자기가 라이어인 줄 몰라요.' : '라이어는 주제만 알고 낱말은 몰라요. 들키지 않게 아는 척해요!',
    `차례대로 낱말을 한마디씩 설명해요 (말로). 한 사람 ${s.talk}초${s.laps === 2 ? ', 두 바퀴' : ''}. 다 말하면 「다 말했어요」.`,
    '너무 쉽게 말하면 라이어가 낱말을 알아채고, 너무 어렵게 말하면 내가 라이어로 몰려요.',
    '다 같이 라이어라고 생각하는 사람에게 투표해요. 가장 많이 받은 사람이 뽑혀요 (같으면 아무도 안 뽑혀요).',
    `라이어가 아닌 사람이 뽑히거나 아무도 안 뽑히면 라이어 승리 (+${LIAR_WIN}).`,
    `라이어가 뽑히면 마지막 기회: 보기 8개 중 낱말을 맞히면 라이어 승리, 틀리면 나머지 모두 +${CITIZEN_WIN}.`,
    `사람끼리 하는 게임이라 NPC 는 쉬어요. ${MIN_PLAYERS}명부터.`,
  ];
}

export function LiarFindGame(props: {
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
  onAction: (a: LiarFindAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false);
  const mySpeak = !!st && st.phase === 'talk' && speakerOf(st) === mySeat;
  useEffect(() => { if (mySpeak) { play('ding'); buzz([30, 50, 30]); } }, [mySpeak, st?.speaker]);
  useEffect(() => {
    if (st?.phase === 'result' && st.reveal) {
      const iWon = st.outcome === 'liar' ? st.reveal.liar === mySeat : st.reveal.liar !== mySeat;
      play(iWon ? 'win' : 'lose');
    }
  }, [st?.phase, st?.round]);

  if (!st || st.game !== 'liarfind') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const iPlay = st.participants.includes(mySeat);
  const priv = props.priv && props.priv.round === st.round ? props.priv : null;
  const topic = st.topic ? topicOf(st.topic) : null;
  const left = Math.max(0, Math.ceil((st.deadline - now) / 1000));
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const send = (a: LiarFindAction) => { play('tap'); buzz(20); props.onAction(a); };

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = Object.keys(st.points).filter((x) => players[x]).sort((a, b) => (st.points[b] ?? 0) - (st.points[a] ?? 0))
      .map((x) => ({ seat: x, main: `${st.points[x] ?? 0}점` }));
    return (
      <FinalBoard title="🕵️ 라이어 찾기" rows={rows} players={players} names={names} mySeat={mySeat}
        isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby} />
    );
  }

  // ── 가운데: 주제 · 내 낱말 ──
  let center = null;
  if (st.phase === 'wait') {
    center = <div class="target-box"><div class="cup">🕵️</div><div>사람이 {MIN_PLAYERS}명 이상 모이면 시작해요 (NPC 는 쉬어요)</div></div>;
  } else if (st.phase === 'result' && st.reveal) {
    const r = st.reveal;
    center = (
      <div class="target-box lf-reveal">
        <div>{topic?.emoji} 주제 <b>{topic?.title}</b> · 낱말 <b class="target">{r.word}</b></div>
        <div>🕵️ 라이어는 <b>{names[r.liar] ?? '?'}</b>{r.liarWord ? ` (받은 낱말: ${r.liarWord})` : ''}</div>
        <div class="result-line">{st.outcome === 'liar' ? `🤥 라이어 승리! +${LIAR_WIN}` : `🎉 라이어를 찾았다! 모두 +${CITIZEN_WIN}`}</div>
        {st.guess && <small class="hint">라이어가 고른 낱말: {st.guess}</small>}
      </div>
    );
  } else {
    center = (
      <div class="target-box lf-word">
        <div>{topic?.emoji} 주제: <b>{topic?.title}</b></div>
        {iPlay && st.phase !== 'guess' && (
          priv?.liar
            ? <div class="lf-secret liar">🤥 너는 <b>라이어</b>! 들키지 마</div>
            : priv?.word ? <div class="lf-secret">내 낱말: <b>{priv.word}</b></div> : <div class="hint">낱말을 받는 중…</div>
        )}
      </div>
    );
  }

  // ── 조작 ──
  let controls = null;
  if (st.phase === 'word' && iPlay) {
    controls = st.seen[mySeat]
      ? <div class="hint">다른 사람이 낱말을 보는 중…</div>
      : <button class="btn primary big" onClick={() => send({ type: 'seen' })}>👀 확인했어요</button>;
  } else if (st.phase === 'talk') {
    const sp = speakerOf(st);
    const lap = st.s.laps === 2 ? ` (${Math.floor(st.speaker / Math.max(1, st.order.length)) + 1}바퀴)` : '';
    controls = (
      <div class="oc-controls">
        <div class="lc-claim">🎤 {names[sp] ?? '?'} 설명 차례{lap}</div>
        {sp === mySeat ? <button class="btn primary big" onClick={() => send({ type: 'done' })}>✅ 다 말했어요</button>
          : <div class="hint">잘 듣고 라이어를 찾아요 👂</div>}
      </div>
    );
  } else if (st.phase === 'vote' && iPlay) {
    const mine = priv?.vote ?? '';
    controls = mine
      ? <div class="hint">🗳 {names[mine] ?? '?'} 에게 투표했어요. 다른 사람을 기다려요</div>
      : (
        <div class="oc-controls">
          <div class="hint strong">🗳 라이어라고 생각하는 사람을 골라요</div>
          <div class="bj-buttons">
            {st.participants.filter((x) => x !== mySeat).map((x) => (
              <button key={x} class="btn big" onClick={() => send({ type: 'vote', seat: x })}>{names[x] ?? '?'}</button>
            ))}
          </div>
        </div>
      );
  } else if (st.phase === 'guess') {
    controls = st.liar === mySeat ? (
      <div class="oc-controls">
        <div class="hint strong">😱 들켰어요! 낱말을 맞히면 그래도 이겨요</div>
        <div class="choices grid">
          {st.choices.map((w) => <button key={w} class="btn big" onClick={() => send({ type: 'guess', word: w })}>{w}</button>)}
        </div>
      </div>
    ) : <div class="lc-claim">🕵️ {names[st.liar] ?? '?'} 이(가) 라이어! 낱말을 맞히는 중…</div>;
  } else if (!iPlay && st.phase !== 'result') {
    controls = <div class="hint">다음 판부터 같이 해요</div>;
  }

  // ── 자리 하나 (상대 칸 · 내 줄 같이 씀) ──
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const inRound = st.participants.includes(seat);
    const r = st.phase === 'result' ? st.reveal : null;
    const got = r ? Object.values(r.votes).filter((v) => v === seat).length : 0;
    let mark = null;
    const short = variant === 'pod'; // 상대 칸은 좁아서 그림으로만
    if (!inRound) mark = <span class="hint">{p.isNpc ? '쉬는 중' : '다음 판'}</span>;
    else if (st.phase === 'word') mark = st.seen[seat] ? <span aria-label="낱말을 봤음">{short ? '✔' : '✔ 봤음'}</span> : <span class="hint" aria-label="낱말을 보는 중">{short ? '⏳' : '보는 중…'}</span>;
    else if (st.phase === 'talk') mark = speakerOf(st) === seat ? <b aria-label="말하는 중">{short ? '🎤' : '🎤 말하는 중'}</b> : null;
    else if (st.phase === 'vote') mark = st.votes[seat] ? <span aria-label="투표 냈음">{short ? '🗳' : '🗳 냈음'}</span> : <span class="hint" aria-label="고르는 중">{short ? '⏳' : '고르는 중…'}</span>;
    else if (r) mark = <span>{r.liar === seat ? (short ? '🤥' : '🤥 라이어') : ''}{got > 0 ? ` 🗳 ${got}` : ''}</span>;
    return (
      <Seat key={seat} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat} variant={variant}
        away={props.away[seat]} bubble={props.bubbles[seat]} active={st.phase === 'talk' && speakerOf(st) === seat}>
        {inRound && <div class="score">⭐ {st.points[seat] ?? 0}</div>}
        {mark && <div class="dice">{mark}</div>}
        {r && r.votes[seat] && <div class="said">→ {names[r.votes[seat]] ?? '?'}</div>}
      </Seat>
    );
  };
  const opps = seated.filter(([seat]) => seat !== mySeat);
  const meSeated = seated.find(([seat]) => seat === mySeat);

  return (
    <div class="dice-game fit-game liarfind">
      <div class="round-head g-head">
        <b>{st.round}/{st.s.rounds}판 · 🕵️ 라이어 찾기</b>
        <span class="head-right">
          {st.phase !== 'wait' && st.phase !== 'result' && <span class={`timer${left <= 5 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <OppRow n={opps.length} all={st.phase === 'result'} focus={st.phase === 'talk' ? speakerOf(st) ?? undefined : undefined} says={{ seats: opps.map(([seat]) => seat), bubbles: props.bubbles, names, players }}>
        {opps.map(([seat, p]) => seatView(seat, p, 'pod'))}
      </OppRow>
      <div class="g-mid">{center}</div>
      <div class="g-me">{meSeated && seatView(meSeated[0], meSeated[1], 'bar')}</div>
      <div class="g-ctrl">{controls}</div>
      {help && (
        <div class="modal-backdrop" onClick={() => setHelp(false)}>
          <div class="modal">
            <b>🕵️ 라이어 찾기</b>
            <ul class="rule-text">{rulesText(st).map((t, i) => <li key={i}>{t}</li>)}</ul>
            <button class="btn primary" onClick={() => setHelp(false)}>알겠어</button>
          </div>
        </div>
      )}
    </div>
  );
}

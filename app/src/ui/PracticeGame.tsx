// 연습 주사위 화면 (0단계 확인용 작은 게임)
import type { PracticeState } from '../engine/practice';
import type { ChatMsg, Player } from '../net/room';
import { WinPlate } from './WinShow';
import { Seat } from './Seat';
import { DieFace } from './Table';
import { OppRow } from './SeatStrip';

export function PracticeGame(props: {
  state: (Omit<PracticeState, 'rng' | 'npcDelay'> & { rolled?: Record<string, boolean> }) | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  now: number;
  onRoll: () => void;
}) {
  const { state: s, players, names, mySeat, now } = props;
  if (!s || s.game !== 'practice') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const seated = Object.entries(players)
    .filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const iPlay = s.participants.includes(mySeat);
  const myRoll = s.rolls[mySeat];
  const left = Math.max(0, Math.ceil((s.deadline - now) / 1000));

  const Roll = (p: { roll: [number, number]; big?: boolean; win?: boolean }) => (
    <span class={`dice-row${p.big ? ' big' : ''}${p.win ? ' win' : ''}`}>{p.roll.map((n, i) => <DieFace key={i} n={n} />)}</span>
  );
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const roll = s.rolls[seat];
    const win = s.phase === 'result' && s.winners.includes(seat);
    return (
      <Seat key={seat} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat} variant={variant}
        away={props.away[seat]} bubble={props.bubbles[seat]}
        active={s.phase === 'roll' && s.participants.includes(seat) && !roll && !s.rolled?.[seat]}>
        <div class={`dice${win ? ' win' : ''}`}>
          {roll ? <><Roll roll={roll} win={win} /> <b class="val">{roll[0] + roll[1]}</b></>
            : s.phase === 'roll' && s.rolled?.[seat] ? <span class="cup-closed" title="굴렸어요. 모두 굴리면 함께 열어요">🥤</span>
            : <span class="hint">{s.participants.includes(seat) ? '…' : '다음 판'}</span>}
          {s.proxied.includes(seat) && <span class="proxy" title="자리를 비워서 NPC가 대신 굴렸어요">대리</span>}
        </div>
        <div class="score">⭐ {s.scores[seat] ?? 0}</div>
        {win && <div class="crown">🏆</div>}
      </Seat>
    );
  };
  const opps = seated.filter(([seat]) => seat !== mySeat);
  const meSeated = seated.find(([seat]) => seat === mySeat);

  return (
    <div class="dice-game fit-game practice">
      <div class="round-head g-head">
        <b>{s.round}라운드</b>
        <span class="head-right">
          {s.phase === 'roll' && <span class={`timer${left <= 5 ? ' hurry' : ''}`}>⏱ {left}</span>}
          {s.phase === 'result' && <span class="timer">결과!</span>}
          {s.phase === 'wait' && <span class="timer">기다리는 중</span>}
        </span>
      </div>
      <OppRow n={opps.length} says={{ seats: opps.map(([seat]) => seat), bubbles: props.bubbles, names, players }}>
        {opps.map(([seat, p]) => seatView(seat, p, 'pod'))}
      </OppRow>
      <div class="g-mid">
        {myRoll ? <><Roll roll={myRoll} big /><b class="target">{myRoll[0] + myRoll[1]}</b></> : <div class="cup">🥤</div>}
      </div>
      <div class="g-me">{meSeated && seatView(meSeated[0], meSeated[1], 'bar')}</div>
      <div class="g-ctrl">
        {iPlay && s.phase === 'roll' && !myRoll && (
          <button class="btn primary huge" onClick={props.onRoll}>🎲 굴리기</button>
        )}
        {iPlay && myRoll && s.phase === 'roll' && <div class="hint">모두 굴리면 한꺼번에 열어요 🥤</div>}
        {!iPlay && s.phase === 'roll' && <div class="hint">다음 라운드부터 같이 해요</div>}
        <WinPlate />
      </div>
    </div>
  );
}

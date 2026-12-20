// 연습 주사위 화면 (0단계 확인용 작은 게임)
import type { PracticeState } from '../engine/practice';
import type { ChatMsg, Player } from '../net/room';
import { Seat } from './Seat';

const PIPS = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

export function PracticeGame(props: {
  state: Omit<PracticeState, 'rng' | 'npcDelay'> | null;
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

  return (
    <div class="practice">
      <div class="round-head">
        <b>{s.round}라운드</b>
        {s.phase === 'roll' && <span class={`timer${left <= 5 ? ' hurry' : ''}`}>⏱ {left}</span>}
        {s.phase === 'result' && <span class="timer">결과!</span>}
        {s.phase === 'wait' && <span class="timer">기다리는 중</span>}
      </div>

      <div class="table">
        {seated.map(([seat, p]) => {
          const roll = s.rolls[seat];
          const win = s.phase === 'result' && s.winners.includes(seat);
          return (
            <Seat key={seat} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat}
              away={props.away[seat]} bubble={props.bubbles[seat]}
              active={s.phase === 'roll' && s.participants.includes(seat) && !roll}>
              <div class={`dice${win ? ' win' : ''}`}>
                {roll ? (
                  <>
                    <span class="die">{PIPS[roll[0]]}</span>
                    <span class="die">{PIPS[roll[1]]}</span>
                    <span class="sum">{roll[0] + roll[1]}</span>
                  </>
                ) : s.participants.includes(seat) ? (
                  <span class="hint">…</span>
                ) : (
                  <span class="hint">다음 판</span>
                )}
                {s.proxied.includes(seat) && <span class="proxy" title="자리를 비워서 NPC가 대신 굴렸어요">대리</span>}
              </div>
              <div class="score">⭐ {s.scores[seat] ?? 0}</div>
              {win && <div class="crown">🏆</div>}
            </Seat>
          );
        })}
      </div>

      <div class="actions">
        {iPlay && s.phase === 'roll' && !myRoll && (
          <button class="btn primary huge" onClick={props.onRoll}>🎲 굴리기</button>
        )}
        {iPlay && myRoll && s.phase === 'roll' && <div class="hint">다른 사람을 기다리는 중…</div>}
        {!iPlay && s.phase === 'roll' && <div class="hint">다음 라운드부터 같이 해요</div>}
        {s.phase === 'result' && (
          <div class="result-line">
            {s.winners.length === 0 ? '이번 판은 아무도 없어요' : `🏆 ${s.winners.map((w) => names[w] ?? '?').join(', ')} 승리!`}
          </div>
        )}
      </div>
    </div>
  );
}

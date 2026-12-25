// 끝난 게임 결과판: 1등은 크게, 나머지는 얼굴 있는 줄로. 모든 게임이 같이 쓴다.
// 순위 아래에 붙는 룰 카드 고르기 · 사진 저장은 Room / LocalApp 이 FinalExtra 로 넘긴다. 모양은 styles.css 「결과」.
import { createContext, type ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
import type { Player } from '../net/room';
import type { Chips } from '../engine/types';
import { GameLabel } from './GameIcon';
import { Avatar } from './Avatar';
import { WinCtx } from './WinShow';

/** 결과판 안에 같이 넣을 것 (룰 카드 고르기 · 사진 저장). 게임 화면들을 거치지 않고 바로 넘긴다 */
export const FinalExtra = createContext<ComponentChildren>(null);

export interface FinalRow {
  seat: string;
  /** 오른쪽 큰 글자 (+120 · 32점) */
  main: string;
  minus?: boolean;
  /** 이름 옆 작은 말 (대부호 계급 등) */
  note?: string;
  /** 둘째 줄 */
  sub?: ComponentChildren;
  /** 등수 (같은 등수가 있는 게임). 없으면 줄 순서 */
  place?: number;
}

/** 🪙 1240 (빚 500) */
export function ChipText(props: { chips?: Chips }) {
  const c = props.chips;
  return <>🪙 {c?.n ?? 0}{(c?.debt ?? 0) > 0 ? <b class="minus"> (빚 {c!.debt})</b> : ''}</>;
}

/** 배틀칩 게임의 결과 줄: 이번 게임에서 번 만큼 많은 사람부터 */
export function chipRows(
  st: { bank: Record<string, Chips>; startNet: Record<string, number> },
  players: Record<string, unknown>,
  more?: (seat: string) => Partial<FinalRow> & { before?: string },
): FinalRow[] {
  return Object.keys(st.bank).filter((x) => players[x])
    .map((seat) => ({ seat, gain: st.bank[seat].n - st.bank[seat].debt - (st.startNet[seat] ?? st.bank[seat].n) }))
    .sort((a, b) => b.gain - a.gain)
    .map(({ seat, gain }) => {
      const { before, ...rest } = more?.(seat) ?? {};
      return { seat, main: `${gain >= 0 ? '+' : ''}${gain}`, minus: gain < 0, sub: <>{before}<ChipText chips={st.bank[seat]} /></>, ...rest };
    });
}

export function FinalBoard(props: {
  title: string;
  rows: FinalRow[];
  players: Record<string, Player>;
  names: Record<string, string>;
  mySeat: string;
  isHost: boolean;
  onAgain: () => void;
  onLobby: () => void;
  /** 순위 아래에 더 보일 것 (요트 점수표 등) */
  children?: ComponentChildren;
}) {
  const { rows, players, names, mySeat } = props;
  const extra = useContext(FinalExtra);
  const cheer = useContext(WinCtx).live;
  return (
    <div class="dice-game final fb">
      <div class="fb-scroll">
        <div class="fb-left">
          <h2 class="fb-title"><GameLabel text={props.title} /> 끝!</h2>
          <ol class="ranking">
            {rows.map((r, i) => {
              const place = r.place ?? i + 1;
              return (
                <li key={r.seat} id={`seat-${r.seat}`} class={`${r.seat === mySeat ? 'mine' : ''}${i === 0 ? ` first${cheer ? ' cheer' : ''}` : ''}`}>
                  <span class="fb-medal">{['🥇', '🥈', '🥉'][place - 1] ?? place}</span>
                  <Avatar avatar={players[r.seat].avatar} size={i === 0 ? 64 : 40} ring={players[r.seat].color} />
                  <span class="fb-name">
                    <b>{names[r.seat]}{r.seat === mySeat && <span class="me-tag">나</span>}</b>
                    {(r.note || r.sub) && <small>{r.note}{r.note && r.sub ? ' · ' : ''}{r.sub}</small>}
                  </span>
                  <span class={`fb-main ${r.minus ? 'minus' : 'plus'}`}>{r.main}</span>
                </li>
              );
            })}
          </ol>
          {props.children}
        </div>
        {extra && <div class="fb-right">{extra}</div>}
      </div>
      {props.isHost ? (
        <div class="actions fb-act">
          <button class="btn ghost" onClick={props.onLobby}>대기실로</button>
          <button class="btn primary huge" onClick={props.onAgain}>🔁 한 판 더</button>
        </div>
      ) : <p class="hint fb-act">방장이 다음 판을 고르고 있어요</p>}
    </div>
  );
}

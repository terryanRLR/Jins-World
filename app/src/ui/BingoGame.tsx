// 빙고 화면: 가운데에 내 판이 꽉 차게, 아래에 큰 단추. 내 판은 privateView 로만 받는다.
// 꾸미기: 두 칸을 차례로 누르면 자리가 바뀐다. 부르기: 칸을 누르고 「부르기」 (잘못 누르면 다른 칸을 누르면 된다).
import { GameMark } from './GameIcon';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { goalOf, type BingoAction, type BingoState } from '../engine/bingo';
import { doneLines, labelOf } from '../engine/bingoMath';
import type { ChatMsg, Player } from '../net/room';
import { WinPlate } from './WinShow';
import { Seat } from './Seat';
import { HelpSheet } from './HelpSheet';
import { FinalBoard, chipRows } from './FinalBoard';
import { oppGrid } from './Table';
import { buzz, play } from '../sound/sfx';
import * as S from '../sound/miniSound';

type View = Omit<BingoState, 'rng' | 'npcAt' | 'boards'>;
type Priv = { round?: number; board?: number[] } | null;
/** 꾸민 판을 이만큼 쉬었다가 한 번에 보낸다 */
const SAVE_MS = 500;

export function rulesText(st: { s: View['s'] }): string[] {
  const s = st.s; const n = s.size ** 2; const goal = goalOf(s);
  return [
    `모두 같은 ${s.deck === 'num' ? `숫자 1부터 ${n}까지` : `그림 ${n}개`}를 저마다 다른 자리에 받아요.`,
    '시작하기 전에 판을 섞거나, 두 칸을 차례로 눌러 자리를 바꿀 수 있어요.',
    `차례가 오면 ${s.deck === 'num' ? '숫자' : '그림'} 하나를 불러요. 부른 것은 모두의 판에서 지워져요.`,
    `가로, 세로${s.diag === 'on' ? ', 대각선' : ''}으로 한 줄이 다 지워지면 한 줄이에요. ${goal}줄을 먼저 만들면 빙고!`,
    '한 번에 여럿이 빙고가 되면 함께 이겨요.',
    '남의 판은 안 보여요. 몇 줄 만들었는지와 한 칸 남은 사람(🔥)만 보여요.',
    `${s.stake ? `진 사람은 저마다 🪙 ${s.stake}을 내고 이긴 사람이 가져가요. ` : ''}제한시간 ${s.time}초 (넘기면 대신 불러 줘요).`,
  ];
}

export function BingoGame(props: {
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
  onAction: (a: BingoAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false); const [sel, setSel] = useState(-1); const [sent, setSent] = useState(''); const [peek, setPeek] = useState('');
  const served = props.priv && props.priv.round === st?.round ? props.priv.board ?? [] : [];
  // 꾸미는 동안은 이 폰의 판이 먼저다 (심판에게는 조금 뒤에 모아서 보낸다)
  const key = `${st?.round}:${mySeat}`; const [draft, setDraft] = useState<{ key: string; board: number[] } | null>(null); const setting = st?.phase === 'set' && !!st && !st.ready[mySeat];
  const board = (setting || st?.phase === 'set') && draft?.key === key ? draft.board : served;
  const act = useRef(props.onAction); act.current = props.onAction; const save = useRef<ReturnType<typeof setTimeout> | 0>(0);
  const stopSave = () => { if (save.current) clearTimeout(save.current); save.current = 0; };
  // 고른 것 비우기는 화면이 그려지기 전에: 그린 뒤에 하면 그 사이에 누른 카드가 지워진다
  useLayoutEffect(() => { setSel(-1); return stopSave; }, [key, st?.phase, st?.called.length]);
  useEffect(() => { setPeek(''); }, [st?.round, st?.phase]);
  const myTurn = st?.phase === 'play' && st.turn === mySeat; const turnKey = `${st?.round}:${st?.called.length}`;
  useEffect(() => { if (myTurn) { play('ding'); buzz([30, 50, 30]); } }, [myTurn, turnKey]);
  const called = st?.called ?? []; const shownSeat = st?.phase === 'result' ? peek || (st.winners.includes(mySeat) ? mySeat : st.winners[0] ?? '') : ''; const cells = shownSeat ? st?.shown[shownSeat] ?? [] : board.length ? board : st?.items ?? [];
  const lines = useMemo(() => (st && cells.length ? doneLines(cells, called, st.s.size, st.s.diag === 'on') : []), [cells.join(), called.length, st?.round]);

  if (!st || st.game !== 'bingo') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const goal = goalOf(st.s); const iPlay = st.participants.includes(mySeat); const live = st.phase === 'play'; const size = st.s.size; const deck = st.s.deck;
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player').sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const left = Math.max(0, Math.min(st.phase === 'set' ? 99 : st.s.time, Math.ceil((st.deadline - now) / 1000)));
  if (st.phase === 'final') {
    // 함께 이긴 사람은 같은 등수
    const rows = chipRows(st, players); const place = (main: string) => rows.filter((r) => Number(r.main) > Number(main)).length + 1;
    return <FinalBoard title="🎱 빙고" rows={rows.map((r) => ({ ...r, place: place(r.main) }))} players={players} names={names} mySeat={mySeat} isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby} />;
  }

  const lb = (v: number) => labelOf(deck, v); const word = (v: number) => { const l = lb(v); return `${l.emoji}${l.emoji ? ' ' : ''}${l.text}`; };
  const change = (b: number[]) => { setDraft({ key, board: b }); stopSave(); save.current = setTimeout(() => { save.current = 0; act.current({ type: 'arrange', board: b }); }, SAVE_MS); };
  const mix = () => { S.card(); buzz(15); setSel(-1); const b = [...board]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } change(b); };
  const done = () => { stopSave(); play('tap'); buzz(20); setSel(-1); props.onAction({ type: 'ready', board }); };
  const canCall = myTurn && sent !== turnKey; const picked = sel >= 0 && canCall && !called.includes(cells[sel]) ? cells[sel] : null;
  const call = () => { if (picked === null) return; setSent(turnKey); setTimeout(() => setSent((v) => (v === turnKey ? '' : v)), 1500); play('tap'); buzz(30); props.onAction({ type: 'call', item: picked }); };
  const tap = (i: number) => {
    if (setting && iPlay) { if (sel < 0) { S.pickUp(); setSel(i); return; } if (sel !== i) { const b = [...board]; [b[sel], b[i]] = [b[i], b[sel]]; S.putBox(false); change(b); } setSel(-1); return; }
    if (canCall && !called.includes(cells[i])) { S.pickUp(); setSel(i === sel ? -1 : i); }
  };
  const lit = new Set(lines.flat()); const canTap = (setting && iPlay) || canCall;

  let controls = null;
  if (st.phase === 'set' && iPlay) controls = setting ? (
    <>
      <div class="hint">두 칸을 차례로 누르면 자리가 바뀌어요</div>
      <div class="bg-acts"><button class="btn big" onClick={mix}>🔀 다시 섞기</button><button class="btn primary big" disabled={!board.length} onClick={done}>✅ 이대로 할게요</button></div>
    </>
  ) : <div class="hint">다른 사람이 판을 꾸미는 중이에요 ({st.participants.filter((x) => st.ready[x]).length}/{st.participants.length})</div>;
  else if (myTurn) controls = (
    <>
      <div class="hint">{picked === null ? '내 차례예요! 부를 칸을 눌러요' : '이걸로 부를까요?'}</div>
      <button class="btn primary huge" disabled={picked === null} onClick={call}>{picked === null ? '📣 부르기' : `📣 ${word(picked)} 부르기`}</button>
    </>
  );
  else if (live && iPlay) controls = <div class="hint">{names[st.turn] ?? '?'} 차례예요…</div>;
  else if (live || st.phase === 'set' || (st.phase === 'wait' && !iPlay)) controls = <div class="hint">다음 판부터 같이 해요</div>;

  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const inRound = st.participants.includes(seat); const n = st.count[seat] ?? 0; const open = st.phase === 'result' && !!st.shown[seat];
    return (
      <Seat key={seat} variant={variant} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat} away={props.away[seat]} bubble={props.bubbles[seat]} active={live && st.turn === seat} extra={st.near[seat] ? 'bg-near' : ''}>
        <div class="dice bg-count">
          {!inRound ? <span class="hint">다음 판</span> : st.phase === 'set' ? <span aria-label={st.ready[seat] ? '다 꾸몄음' : '꾸미는 중'}>{st.ready[seat] ? '✅' : '✏️'}</span>
            : <span class="bg-pips" aria-label={`${n}줄`}>{Array.from({ length: goal }, (_, i) => <i key={i} class={i < n ? 'on' : ''} />)}</span>}
          {st.near[seat] && <b class="bg-fire" title="빙고까지 한 칸">🔥</b>}
          {open && <button class={`chip bg-peek${shownSeat === seat ? ' on' : ''}`} onClick={() => { play('tap'); setPeek(seat); }}>{variant === 'bar' ? '내 판' : '판'}</button>}
          {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        </div>
        <div class="score">🪙 {st.bank[seat] ? st.bank[seat].n : '—'}
          {st.phase === 'result' && st.payout[seat] !== undefined && <b class={st.payout[seat] >= 0 ? 'plus' : 'minus'}> {st.payout[seat] > 0 ? '+' : ''}{st.payout[seat]}</b>}
        </div>
        {st.phase === 'result' && st.winners.includes(seat) && <div class="crown">🏆</div>}
      </Seat>
    );
  };
  const opps = seated.filter(([seat]) => seat !== mySeat); const me = seated.find(([seat]) => seat === mySeat); const last = st.last;
  return (
    <div class="dice-game fit-game bg">
      <div class="round-head g-head">
        <b>{st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 · ` : ''}<GameMark id="bingo" />빙고 · {goal}줄 먼저</b>
        <span class="head-right">
          {(live || (st.phase === 'set' && iPlay)) && now >= (live ? st.readyAt : 0) && <span class={`timer${left <= 5 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <div {...oppGrid(opps.length)}>{opps.map(([seat, p]) => seatView(seat, p, 'pod'))}</div>
      <div class="g-mid">
        {st.phase === 'wait' ? <div class="target-box"><div class="cup">🎱</div><div>두 명 이상 모이면 시작해요</div></div> : (
          <>
            <div class="bg-last" role="status">
              {st.phase === 'set' ? <span>{iPlay ? '내 판을 꾸며요' : '판을 꾸미는 중'}</span>
                : st.phase === 'result' ? <span><b>{names[shownSeat] ?? '?'}</b>의 판</span>
                  : last ? <span key={last.at} class="bg-pop"><b style={{ color: players[last.seat]?.color }}>{names[last.seat] ?? '?'}</b> <strong>{word(last.item)}</strong></span> : <span>{names[st.turn] ?? '?'}부터 불러요</span>}
            </div>
            <div class="bg-fit">
            <div class={`bg-board n${size}${deck === 'num' ? '' : ' pic'}${canTap ? ' tap' : ''}`} style={{ '--n': size }} role="group" aria-label="빙고 판">
              {cells.map((v, i) => {
                const on = called.includes(v); const l = lb(v); const cls = `bg-cell${on ? ' on' : ''}${lit.has(i) ? ' line' : ''}${sel === i && canTap ? ' sel' : ''}${last?.item === v && live ? ' new' : ''}`;
                return (
                  <button key={i} class={cls} disabled={!canTap || (!setting && on)} aria-pressed={sel === i && canTap} aria-label={`${l.text}${on ? ', 지워짐' : ''}`} onClick={() => tap(i)}>
                    {l.emoji ? <><i>{l.emoji}</i><small>{l.text}</small></> : l.text}
                  </button>
                );
              })}
            </div>
            </div>
          </>
        )}
      </div>
      <div class="g-me">{me && seatView(me[0], me[1], 'bar')}</div>
      <div class="g-ctrl">{controls}<WinPlate /></div>
      {help && <HelpSheet title="🎱 빙고" lines={rulesText(st)} onClose={() => setHelp(false)} />}
    </div>
  );
}

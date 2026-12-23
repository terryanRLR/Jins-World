// 땅따먹기 화면: 가운데에 점판(SVG)이 꽉 차고, 선을 톡 누르면 미리 보이고 「긋기」나 한 번 더 누르면 그어진다.
// 선마다 마름모꼴 자리가 있어서 조금 빗나가도 가장 가까운 선이 잡힌다. 숨길 것이 없는 게임이라 privateView 는 없다.
import { useEffect, useState } from 'preact/hooks';
import type { DotsAction, DotsState } from '../engine/dots';
import { closedBy, lineAt, lineCount } from '../engine/dotsMath';
import type { ChatMsg, Player } from '../net/room';
import { WinPlate } from './WinShow';
import { Seat } from './Seat';
import { HelpSheet } from './HelpSheet';
import { FinalBoard, chipRows } from './FinalBoard';
import { oppGrid } from './Table';
import { buzz, play } from '../sound/sfx';
import * as S from '../sound/miniSound';

type View = Omit<DotsState, 'rng' | 'npcAt'>;

export function rulesText(st: { s: View['s'] }): string[] {
  const s = st.s;
  return [
    '차례가 오면 점과 점 사이에 선을 하나 그어요.',
    '네모의 마지막 선을 그은 사람이 그 땅을 가져요. 땅을 가지면 한 번 더 그어요.',
    '선이 셋인 네모를 만들면 다음 사람이 가져가니 조심해요!',
    ...(s.star === 'on' ? ['⭐ 별이 있는 땅은 2점이에요.'] : []),
    `${s.size} × ${s.size}칸이 모두 차면 끝나요. ${s.star === 'on' ? '점수가' : '땅이'} 가장 많은 사람이 이기고, 똑같으면 함께 이겨요.`,
    `${s.stake ? `진 사람은 저마다 🪙 ${s.stake}을 내고 이긴 사람이 가져가요. ` : ''}제한시간 ${s.time}초 (넘기면 대신 그어 줘요).`,
  ];
}

/** 자리마다 다른 색이 되게: 고른 색이 겹치면 정해 둔 색에서 */
const SPARE = ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#da77f2', '#ffa94d', '#63e6be', '#f783ac'];
export function landColors(seats: string[], players: Record<string, Player>): string[] {
  const used = new Set<string>(); return seats.map((x) => { const c = (players[x]?.color ?? '').toLowerCase(); const pick = c && !used.has(c) ? c : SPARE.find((v) => !used.has(v)) ?? SPARE[0]; used.add(pick); return pick; });
}

const PAD = 26; const GAP = 100;
function Board(props: { st: View; players: Record<string, Player>; names: Record<string, string>; colors: string[]; can: boolean; sel: number; onTap: (e: number) => void }) {
  const { st, colors, can, sel } = props; const n = st.s.size; const W = PAD * 2 + n * GAP; const on = new Set(st.lines); const xy = (r: number, c: number) => [PAD + c * GAP, PAD + r * GAP];
  const ends = (e: number) => { const l = lineAt(n, e); const [x, y] = xy(l.r, l.c); return { x, y, x2: l.across ? x + GAP : x, y2: l.across ? y : y + GAP, across: l.across }; };
  const will = sel >= 0 ? closedBy(n, on, sel) : []; const me = st.participants.indexOf(st.turn); const H = GAP / 2;
  return (
    <svg class={`dt-board${can ? ' tap' : ''}`} viewBox={`0 0 ${W} ${W}`} role="group" aria-label="땅따먹기 판">
      <rect class="dt-ground" x="4" y="4" width={W - 8} height={W - 8} rx="26" />
      {st.land.map((who, b) => {
        const [x, y] = xy(Math.floor(b / n), b % n); const star = st.stars.includes(b); const face = who >= 0 ? props.players[st.participants[who]]?.avatar.face ?? '' : ''; const fresh = st.last?.boxes.includes(b);
        return (
          <g key={b}>
            {who >= 0 ? <g class={`dt-land${fresh ? ' new' : ''}`} style={{ transformOrigin: `${x + H}px ${y + H}px` }}><rect x={x + 7} y={y + 7} width={GAP - 14} height={GAP - 14} rx="14" fill={colors[who]} /><text x={x + H} y={y + H + 17} text-anchor="middle" font-size="48">{face}</text></g>
              : will.includes(b) ? <rect x={x + 7} y={y + 7} width={GAP - 14} height={GAP - 14} rx="14" fill={colors[me]} opacity=".35" /> : null}
            {star && <text class="dt-star" x={who >= 0 ? x + GAP - 22 : x + H} y={who >= 0 ? y + 32 : y + H + 15} text-anchor="middle" font-size={who >= 0 ? 24 : 42}>⭐</text>}
          </g>
        );
      })}
      {Array.from({ length: lineCount(n) }, (_, e) => {
        const p = ends(e); const i = st.lines.indexOf(e); if (i >= 0) return <line key={e} class={`dt-line${st.last?.e === e ? ' new' : ''}`} x1={p.x} y1={p.y} x2={p.x2} y2={p.y2} pathLength={1} stroke={colors[st.by[i]] ?? '#fff'} />;
        // 누를 자리: 선을 가운데 둔 마름모. 판 전체를 빈틈없이 나눠 갖는다
        const d = p.across ? `M${p.x} ${p.y} l${H} ${-H} l${H} ${H} l${-H} ${H} Z` : `M${p.x} ${p.y} l${H} ${H} l${-H} ${H} l${-H} ${-H} Z`;
        return (
          <g key={e}>
            <line class={`dt-slot${sel === e ? ' sel' : ''}`} x1={p.x} y1={p.y} x2={p.x2} y2={p.y2} stroke={sel === e ? colors[me] : undefined} />
            {can && <path class="dt-hit" d={d} role="button" tabIndex={0} aria-label={`${p.across ? '가로' : '세로'} ${lineAt(n, e).r + 1}줄 ${lineAt(n, e).c + 1}칸 선`} aria-pressed={sel === e} onClick={() => props.onTap(e)} onKeyDown={(k) => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); props.onTap(e); } }} />}
          </g>
        );
      })}
      {Array.from({ length: (n + 1) ** 2 }, (_, i) => { const [x, y] = xy(Math.floor(i / (n + 1)), i % (n + 1)); return <circle key={i} class="dt-dot" cx={x} cy={y} r="9" />; })}
    </svg>
  );
}

export function DotsGame(props: {
  state: View | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: DotsAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props; const [help, setHelp] = useState(false); const [sel, setSel] = useState(-1); const [sent, setSent] = useState('');
  const count = st?.lines.length ?? 0; const key = `${st?.round}:${count}`; const myTurn = !!st && st.phase === 'play' && st.turn === mySeat; const again = myTurn && st!.last?.seat === mySeat && (st!.last?.boxes.length ?? 0) > 0;
  useEffect(() => { setSel(-1); }, [key]);
  useEffect(() => { if (myTurn && !again) { play('ding'); buzz([30, 50, 30]); } }, [myTurn, st?.round]);

  if (!st || st.game !== 'dots') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const live = st.phase === 'play'; const iPlay = st.participants.includes(mySeat); const colors = landColors(st.participants, players); const unit = st.s.star === 'on' ? '점' : '칸';
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player').sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0)); const left = Math.max(0, Math.min(st.s.time, Math.ceil((st.deadline - now) / 1000)));
  if (st.phase === 'final') {
    // 함께 이긴 사람은 같은 등수
    const rows = chipRows(st, players); const place = (main: string) => rows.filter((r) => Number(r.main) > Number(main)).length + 1;
    return <FinalBoard title="🏡 땅따먹기" rows={rows.map((r) => ({ ...r, place: place(r.main) }))} players={players} names={names} mySeat={mySeat} isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby} />;
  }
  const can = myTurn && sent !== key; const picked = can && sel >= 0 && !st.lines.includes(sel) ? sel : -1;
  const draw = (e: number) => { if (!can || e < 0) return; setSent(key); setTimeout(() => setSent((v) => (v === key ? '' : v)), 1500); play('tap'); buzz(30); props.onAction({ type: 'line', e }); };
  const tap = (e: number) => { if (e === picked) draw(e); else { S.pickUp(); setSel(e); } };
  const gain = picked >= 0 ? closedBy(st.s.size, new Set(st.lines), picked).reduce((s, b) => s + (st.stars.includes(b) ? 2 : 1), 0) : 0;

  let controls = null;
  if (myTurn) controls = (
    <>
      <div class="hint">{picked >= 0 ? (gain ? `${gain}${unit} 내 땅! 한 번 더 그어요` : '한 번 더 누르면 그어져요') : again ? '한 번 더! 어디에 그을까요?' : '내 차례예요! 그을 자리를 눌러요'}</div>
      <button class="btn primary huge" disabled={picked < 0} onClick={() => draw(picked)}>✏️ 여기에 긋기</button>
    </>
  );
  else if (live && iPlay) controls = <div class="hint">{names[st.turn] ?? '?'} 차례예요…</div>;
  else if (live || (st.phase === 'wait' && !iPlay)) controls = <div class="hint">다음 판부터 같이 해요</div>;

  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const i = st.participants.indexOf(seat);
    return (
      <Seat key={seat} variant={variant} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat} away={props.away[seat]} bubble={props.bubbles[seat]} active={live && st.turn === seat}>
        <div class="dice dt-count">
          {i < 0 ? <span class="hint">다음 판</span> : <span class="dt-own" aria-label={`땅 ${st.score[seat] ?? 0}${unit}`}><i style={{ background: colors[i] }} />{st.score[seat] ?? 0}</span>}
          {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        </div>
        <div class="score">🪙 {st.bank[seat] ? st.bank[seat].n : '—'}
          {st.phase === 'result' && st.payout[seat] !== undefined && <b class={st.payout[seat] >= 0 ? 'plus' : 'minus'}> {st.payout[seat] > 0 ? '+' : ''}{st.payout[seat]}</b>}
        </div>
        {st.phase === 'result' && st.winners.includes(seat) && <div class="crown">🏆</div>}
      </Seat>
    );
  };
  const opps = seated.filter(([seat]) => seat !== mySeat); const me = seated.find(([seat]) => seat === mySeat); const rest = st.land.filter((x) => x < 0).length;
  return (
    <div class="dice-game fit-game dt">
      <div class="round-head g-head">
        <b>{st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 · ` : ''}🏡 땅따먹기{st.phase !== 'wait' ? ` · 남은 땅 ${rest}` : ''}</b>
        <span class="head-right">
          {live && now >= st.readyAt && <span class={`timer${left <= 5 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <div {...oppGrid(opps.length)}>{opps.map(([seat, p]) => seatView(seat, p, 'pod'))}</div>
      <div class="g-mid">
        {st.phase === 'wait' ? <div class="target-box"><div class="cup">🏡</div><div>두 명 이상 모이면 시작해요</div></div>
          : <div class="dt-fit"><Board st={st} players={players} names={names} colors={colors} can={can} sel={picked} onTap={tap} /></div>}
        <span class="sr-only" aria-live="polite">{st.last ? `${names[st.last.seat] ?? ''} ${st.last.boxes.length ? `땅 ${st.last.boxes.length}칸` : '선을 그음'}` : ''}</span>
      </div>
      <div class="g-me">{me && seatView(me[0], me[1], 'bar')}</div>
      <div class="g-ctrl">{controls}<WinPlate /></div>
      {help && <HelpSheet title="🏡 땅따먹기" lines={rulesText(st)} onClose={() => setHelp(false)} />}
    </div>
  );
}

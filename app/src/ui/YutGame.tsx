// 윷놀이 화면: 가운데 조각보 말판(캔버스)과 윷가락 접시, 아래에 큰 버튼.
// 던지기는 버튼이나 판을 톡. 말은 번호 버튼이나 판 위의 빛나는 자리를 톡. 숨길 것이 없는 게임이라 privateView 는 안 쓴다.
import { GameMark } from './GameIcon';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { YutAction, YutState } from '../engine/yut';
import { optionsOf, sideOf } from '../engine/yut';
import { CAST_NAME, HOME, OUT, MID, type Man, type Move } from '../engine/yutMath';
import type { ChatMsg, Player } from '../net/room';
import { WinPlate } from './WinShow';
import { Seat } from './Seat';
import { HelpSheet } from './HelpSheet';
import { FinalBoard, chipRows } from './FinalBoard';
import { oppGrid } from './Table';
import { fullFx } from './Moments';
import { fit } from './mini/Stage';
import { Particles } from './mini/particles';
import { playNow } from './mini/playClock';
import { MARK, SIDE, SIDE_NAME, THROW_END, drawYut, hopMs, layYut, ptAt, type Pick, type YutView } from './yutArt';
import { buzz, play } from '../sound/sfx';

type View = Omit<YutState, 'rng' | 'npcAt'>;
/** 이보다 오래된 일은 그림으로 틀지 않는다 (다시 들어온 폰) */
const FRESH = 2500;

export function rulesText(st: { s: View['s'] }): string[] {
  const s = st.s; const n = s.pieces;
  return [
    '차례가 오면 윷 네 가락을 던져요. 하얀 배가 위로 온 가락을 세서 하나면 도(1칸), 둘은 개(2칸), 셋은 걸(3칸), 넷은 윷(4칸), 하나도 없으면 모(5칸)예요.',
    '윷이나 모가 나오면 한 번 더 던져요. 결과가 여럿이면 어느 말에 무엇을 쓸지 골라요.',
    s.back === 'on' ? '빨간 화살표가 있는 가락 하나만 배가 나오면 빽도: 나가 있는 말이 뒤로 한 칸. 나간 말이 없으면 그냥 넘어가요.' : '빽도는 없어요.',
    '화살표가 있는 모서리나 가운데 방에 딱 멈추면 다음에는 지름길로 가요.',
    `같은 편 말과 만나면 업고 같이 움직여요. ${s.hinder === 'off' ? '상대 방해를 꺼 둬서 남의 말은 안 잡고 같은 자리에 같이 서요' : `남의 말이 있는 자리에 멈추면 잡아서 처음으로 돌려보내요${s.again === 'on' ? '. 잡으면 한 번 더 던져요' : ''}`}.`,
    ...(s.nak === 'on' ? ['가끔 가락이 멍석 밖으로 나가면 낙! 그 번은 꽝이에요.'] : []),
    `출발 자리를 지나쳐야 말이 나요. 말 ${n}개를 모두 먼저 내보내면 이겨요${s.mode === 'team' ? '. 같은 편은 말을 같이 써요' : ''}.`,
    `${s.stake ? `진 사람은 저마다 🪙 ${s.stake}을 내고 이긴 편이 나눠 가져요. ` : ''}제한시간 ${s.time}초 (넘기면 대신 해 줘요).`,
  ];
}

export function Token(props: { side: number; size?: number; off?: boolean }) {
  const k = props.side % 8; const s = props.size ?? 22;
  return (
    <svg class={`yu-tok${props.off ? ' off' : ''}`} width={s} height={s} viewBox="-15.5 -15.5 31 31" role="img" aria-label={`${SIDE_NAME[k]} 말`}>
      <circle r="14.5" fill={props.off ? 'none' : SIDE[k][0]} stroke={SIDE[k][0]} stroke-width="2" /><path d={MARK[k]} fill={props.off ? SIDE[k][0] : '#fff'} />
    </svg>
  );
}

/** 말판 캔버스. 움직이는 것이 있을 때만 다시 그린다 */
function Board(props: { st: View; now: number; picks: (Pick & { move: Move })[]; mySide: number; onPick: (m: Move) => void; onTap?: () => void }) {
  const { st, now, picks } = props;
  const ref = useRef<HTMLCanvasElement>(null); const ps = useMemo(() => new Particles(fullFx()), []);
  const seen = useRef({ last: 0, moved: 0, lastAt: 0, movedAt: 0, first: true, boom: 0 }); const S = seen.current;
  const L = st.last; const M = st.moved;
  if (L && L.at !== S.last) { S.last = L.at; S.lastAt = !S.first && now - L.at < FRESH ? playNow() : 0; }
  if (M && M.at !== S.moved) { S.moved = M.at; S.movedAt = !S.first && now - M.at < FRESH ? playNow() : 0; S.boom = S.movedAt ? 1 : 0; }
  S.first = false;
  const live = useRef(props); live.current = props;
  const dirty = useRef(true); dirty.current = true;
  useEffect(() => {
    let id = 0; let was = playNow(); const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const size = () => { dirty.current = true; }; window.addEventListener('resize', size);
    const loop = () => {
      id = requestAnimationFrame(loop); const t = playNow(); const c = ref.current; const g = c?.getContext?.('2d'); if (!c || !g) return;
      const p = live.current; const s = p.st; const mv = s.moved;
      const busy = t - S.lastAt < THROW_END + 60 || t - S.movedAt < hopMs(mv) + 700 || ps.size > 0 || p.picks.length > 0; const b = c.clientWidth && c.width === 0;
      if (!busy && !dirty.current && !b) { was = t; return; }
      dirty.current = false; const { w, h, k } = fit(c); if (w < 20 || h < 20) { dirty.current = true; return; }
      const l = layYut(w, h);
      if (S.boom && mv && t - S.movedAt >= hopMs(mv)) {
        S.boom = 0; const e = ptAt(l, mv.path[mv.path.length - 1]);
        if (mv.caught.length) { ps.burst(e.x, e.y, ['#ff6b6b', '#ffe066', '#fff'], 26, 210, { size: 5, shard: true, ms: 650 }); ps.ring(e.x, e.y, '#ffe066', l.s * 0.16); ps.quake(6); }
        else if (mv.out) { ps.burst(e.x, e.y, ['#ffe066', '#8ce99a', '#74c0fc', '#fff'], 30, 190, { size: 4, ms: 900, gravity: 160 }); ps.text(e.x - l.s * 0.08, e.y - l.s * 0.1, '났다!', '#ffe066', Math.max(18, l.s * 0.09)); }
        else if (mv.stacked) { ps.ring(e.x, e.y, '#8ce99a', l.s * 0.12); ps.text(e.x, e.y - l.s * 0.11, '업었다!', '#b2f2bb', Math.max(16, l.s * 0.075)); }
        else ps.burst(e.x, e.y, ['#fff', '#ffe8cc'], 7, 70, { size: 2.6, ms: 320 });
      }
      ps.step(Math.min(60, t - was)); was = t;
      const v: YutView = { men: s.men, last: s.last, lastAt: S.lastAt, moved: mv, movedAt: S.movedAt, picks: p.picks, mySide: p.mySide, now: t, word: wordOf(s.last), sub: s.last && !s.last.nak ? (s.last.v < 0 ? '뒤로 1칸' : `${s.last.v}칸${s.last.v > 3 ? ' · 한 번 더' : ''}`) : s.last ? '멍석 밖으로' : '', back: s.s.back === 'on' };
      g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); g.save(); ps.jolt(g); drawYut(g, w, h, v, ps, mk, k); g.restore();
    };
    id = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(id); window.removeEventListener('resize', size); };
  }, []);
  const tap = (e: PointerEvent) => {
    const c = ref.current; if (!c) return; const b = c.getBoundingClientRect(); const x = e.clientX - b.left; const y = e.clientY - b.top; const l = layYut(b.width, b.height);
    if (!picks.length) { props.onTap?.(); return; }
    let best: Move | null = null; let near = l.s * 0.105;
    for (const p of picks) for (const at of [p.to, p.from]) { const q = ptAt(l, at); const d = Math.hypot(q.x - x, q.y - y); if (d < near) { near = d; best = p.move; } }
    if (best) props.onPick(best);
  };
  return <canvas class="yu-board" ref={ref} role="img" aria-label="윷놀이 말판" onPointerUp={tap as never} />;
}
const wordOf = (l: YutState['last']) => (!l ? '' : l.nak ? '낙!' : `${CAST_NAME[l.v]}${l.v < 0 || l.v > 3 ? '!' : ''}`);

export function YutGame(props: {
  state: View | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: YutAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false); const [sel, setSel] = useState(-1); const [sent, setSent] = useState('');
  // 그림이 끝날 때까지 버튼을 기다리게 한다. 폰 하나 모드는 사람 차례에 게임 시계가 서서, 폰의 시계로 센다
  const key = st ? `${st.round}:${st.turnNo}:${st.acts}:${st.phase}` : ''; const [open, setOpen] = useState('');
  const wait = st ? Math.max(0, st.readyAt - now) : 0;
  // 고른 것 비우기는 화면이 그려지기 전에: 그린 뒤에 하면 그 사이에 누른 카드가 지워진다
  useLayoutEffect(() => { setSel(-1); }, [key]);
  useEffect(() => { if (wait <= 0) { setOpen(key); return; } const id = setTimeout(() => setOpen(key), Math.min(4000, wait)); return () => clearTimeout(id); }, [key]);
  const ready = open === key || wait <= 0;
  const myTurn = !!st && (st.phase === 'throw' || st.phase === 'move') && st.turn === mySeat;
  useEffect(() => { if (myTurn && st!.acts === 0) { play('ding'); buzz([30, 50, 30]); } }, [myTurn, st?.turnNo]);

  if (!st || st.game !== 'yut') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const live = st.phase === 'throw' || st.phase === 'move'; const iPlay = st.participants.includes(mySeat); const team = st.s.mode === 'team';
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player').sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const left = Math.max(0, Math.min(st.s.time, Math.ceil((st.deadline - now) / 1000)));
  if (st.phase === 'final') {
    // 같은 편은 같은 등수
    const rows = chipRows(st, players); const place = (main: string) => rows.filter((r) => Number(r.main) > Number(main)).length + 1;
    return <FinalBoard title="🐴 윷놀이" rows={rows.map((r) => ({ ...r, place: place(r.main) }))} players={players} names={names} mySeat={mySeat} isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby} />;
  }

  const send = (a: YutAction, k = key) => { if (sent === k) return; setSent(k); setTimeout(() => setSent((v) => (v === k ? '' : v)), 1500); buzz(30); props.onAction(a); };
  const mySide = sideOf(st, mySeat); const can = myTurn && ready && sent !== key; const all = can ? optionsOf(st) : [];
  const now0 = sel >= 0 && sel < st.got.length ? sel : Math.max(0, st.got.findIndex((g) => all.some((o) => o.v === g))); const v = st.got[now0]; const list = all.filter((o) => o.v === v);
  const picks = list.map((m, i) => ({ no: i + 1, from: st.men[mySide][m.men[0]].at, path: m.path, to: m.to, move: m }));
  const go = (m: Move) => { play('tap'); send({ type: 'move', i: st.got.indexOf(m.v), m: m.men[0] }); };
  const roll = () => { if (can && st.phase === 'throw') { play('tap'); send({ type: 'throw' }); } };
  /** 이 말을 옮기면 무슨 일이 생기나 */
  const effect = (m: Move) => {
    if (m.to === OUT) return m.men.length > 1 ? `🏁 ${m.men.length}개 나요!` : '🏁 나요!';
    if (st.s.hinder !== 'off' && st.men.some((x, s) => s !== mySide && x.some((y) => y.at === m.to))) return '⚔️ 잡아요!';
    if (st.men[mySide].some((x, k) => x.at === m.to && !m.men.includes(k))) return '🤝 업어요';
    return m.to === 5 || m.to === 10 || m.to === MID ? '↗️ 지름길로' : m.v < 0 ? '뒤로 1칸' : `${m.v}칸`;
  };

  let controls = null;
  if (myTurn && st.phase === 'throw') controls = (
    <>
      <div class="hint">{!ready ? '…' : st.acts === 0 ? '내 차례예요!' : '한 번 더!'}</div>
      <button class="btn primary huge yu-throw" disabled={!can} onClick={roll}>🐴 윷 던지기</button>
    </>
  );
  else if (myTurn) controls = (
    <>
      {st.got.length > 1 && ready && <div class="yu-got" role="group" aria-label="쓸 결과">{st.got.map((g, i) => <button key={i} aria-pressed={i === now0} class={`yu-chip${i === now0 ? ' on' : ''}`} onClick={() => { play('tap'); setSel(i); }}>{CAST_NAME[g]} <small>{g < 0 ? '뒤로 1' : g}</small></button>)}</div>}
      {(st.got.length < 2 || !ready || !list.length) && <div class="hint">{!ready ? '…' : list.length ? `${CAST_NAME[v]}! 어느 말을 옮길까요?` : '빽도는 나가 있는 말이 있어야 써요. 다른 것부터 써요'}</div>}
      <div class={`yu-opts n${picks.length}`}>
        {picks.map((p) => <button key={p.no} class="btn yu-opt" onClick={() => go(p.move)}><i>{p.no}</i><Token side={mySide} size={26} /><span><b>{p.from === HOME ? '새 말' : p.move.men.length > 1 ? `업은 말 ${p.move.men.length}개` : '나간 말'}</b><small>{effect(p.move)}</small></span></button>)}
      </div>
    </>
  );
  else if (live && iPlay) controls = <div class="hint">{names[st.turn] ?? '?'} 차례예요{team && sideOf(st, st.turn) === mySide ? ' (우리 편!)' : ''}…</div>;
  else if (live || (st.phase === 'wait' && !iPlay)) controls = <div class="hint">다음 판부터 같이 해요</div>;

  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const side = sideOf(st, seat); const men = side >= 0 ? st.men[side] : [];
    return (
      <Seat key={seat} variant={variant} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat} away={props.away[seat]} bubble={props.bubbles[seat]} active={live && st.turn === seat}>
        <div class="dice yu-men">
          {side < 0 ? <span class="hint">다음 판</span> : men.map((m: Man, i) => <span key={i} class={m.at === OUT ? 'out' : ''}><Token side={side} size={variant === 'bar' ? 22 : 17} off={m.at === HOME} />{m.at === OUT && <em>✓</em>}</span>)}
          {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        </div>
        <div class="score">🪙 {st.bank[seat] ? st.bank[seat].n : '—'}
          {st.phase === 'result' && st.payout[seat] !== undefined && <b class={st.payout[seat] >= 0 ? 'plus' : 'minus'}> {st.payout[seat] > 0 ? '+' : ''}{st.payout[seat]}</b>}
        </div>
        {st.phase === 'result' && st.winners.includes(seat) && <div class="crown">🏆</div>}
      </Seat>
    );
  };
  const opps = seated.filter(([seat]) => seat !== mySeat); const me = seated.find(([seat]) => seat === mySeat);
  return (
    <div class="dice-game yut fit-game">
      <div class="round-head g-head">
        <b>{st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 · ` : ''}<GameMark id="yut" />윷놀이{team ? ' · 두 편' : ''}</b>
        <span class="head-right">
          {live && now >= st.readyAt && <span class={`timer${left <= 3 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <div {...oppGrid(opps.length)}>{opps.map(([seat, p]) => seatView(seat, p, 'pod'))}</div>
      <div class="g-mid">
        {st.phase === 'wait' ? <div class="target-box"><div class="cup">🐴</div><div>두 명 이상 모이면 시작해요</div></div>
          : <Board key={st.round} st={st} now={now} picks={picks} mySide={mySide} onPick={go} onTap={roll} />}
        <span class="sr-only" aria-live="polite">{st.last ? `${names[st.last.seat] ?? ''} ${wordOf(st.last)}` : ''}</span>
      </div>
      <div class="g-me">{me && seatView(me[0], me[1], 'bar')}</div>
      <div class="g-ctrl">{controls}<WinPlate /></div>
      {help && <HelpSheet title="🐴 윷놀이" lines={rulesText(st)} onClose={() => setHelp(false)} />}
    </div>
  );
}

// 🥊 으라차차 링 화면. 셈은 engine/ring (내 폰이 굴리는 RingRun), 3D 그림은 ui/ring/scene.ts, 몸짓은 ui/ring/pose.ts, 소리는 sound/ringSound.ts.
// 왼손은 움직이기, 오른손은 단추 셋: 👊 때리기(톡톡 · 꾹) · ⤴ 뛰기 · 재주. 모양은 쿵쾅 탱크의 칸(.tk-*)을 같이 쓰고 다른 것만 .rg 로 덧붙인다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { BACK_MS, HEAL, KO_POINTS, LIVES, TOSS_MS, armsOf, raceNo, rankOf, type RingAction } from '../engine/ring';
import { ARMS, DREAM_ARMS, HOME_ARMS, HP, moveOf, type ArmId } from '../engine/ring/arms';
import { RINGS, edgeOf, ringKind, tideOf } from '../engine/ring/rings';
import { S_ICE } from '../engine/ring/line';
import { RingRun, type RingEvent, type RingView, type Seen } from '../engine/ring/run';
import type { ChatMsg, Player } from '../net/room';
import type { LiveLink, OpenLive } from '../net/live';
import { buzz } from '../sound/sfx';
import * as M from '../sound/miniSound';
import * as S from '../sound/ringSound';
import { Avatar, Face } from './Avatar';
import { paintFace } from './faces';
import { FinalBoard } from './FinalBoard';
import { HelpSheet } from './HelpSheet';
import { fullFx } from './Moments';
import { WinPlate } from './WinShow';
import { setClock, untilServer } from './mini/common';
import { isStopped, playNow } from './mini/playClock';
import { Stage } from './mini/Stage';
import { NPC_COLORS } from './kart/kartArt';
import { hex, openGL } from './tank/gl';
import * as H from './tank/hud';
import { Scene, TINT, type Mover } from './ring/scene';

const SIDES = ['#339af0', '#ff6b6b']; const TAU = Math.PI * 2; const WORDS = ['팍!', '퍽!', '뿅!', '쿵!', '찰싹!', '딱!'];
const sideName = (s: RingView['s'], i: number): string => (s.side === 'robots' ? ['가족', '로봇'][i] : ['파란 편', '빨간 편'][i]) ?? '';
export function rulesText(s: RingView['s']): string[] {
  return [
    s.mode === 'last' ? `목숨이 ${LIVES}개예요. 링에서 떨어지거나 힘이 다하면 하나씩 줄어요. 끝까지 남은 ${s.side === 'solo' ? '사람' : '편'}이 이겨요.` : `때린 만큼 점수가 나고, 떨어뜨리거나 힘을 다 빼면 ${KO_POINTS}점을 더 받아요. 떨어져도 금방 다시 나와요.`,
    ...(s.side === 'robots' ? ['사람은 모두 한편이에요. NPC 로봇들과 겨뤄요.'] : s.side === 'team' ? ['같은 편은 때려도 안 아파요.'] : []),
    '힘이 줄어들수록 맞았을 때 더 멀리 날아가요. 힘이 빠진 상대를 끝으로 몰아 보세요!',
    '👈 왼쪽을 누른 채 밀면 움직여요.', '👊 톡톡톡 누르면 이어서 치고, 꾹 눌렀다 놓으면 세게 쳐요.', '⤴️ 뛰기는 공중에서 한 번 더 할 수 있어요. 떨어질 때 링 쪽으로 뛰면 돌아와요. 끝에 닿으면 저절로 붙잡고 올라와요.', '뛰어올라 👊 를 누르면 엉덩방아를 찧어요. 둘레에 있던 상대가 튕겨 나가요.',
    ...(s.help === 'on' ? ['도우미가 켜져 있어서 가까운 상대 쪽으로 돌아서서 치고, 걷다가 떨어지지는 않아요.'] : []),
    `🍙 주먹밥을 먹으면 힘이 ${HEAL} 차요.`, ...(s.mode === 'last' ? [s.hinder === 'on' ? '목숨을 다 쓰면 구름 위에서 물풍선이나 주먹밥을 던질 수 있어요.' : '목숨을 다 쓰면 구름 위에서 주먹밥을 던져 줄 수 있어요. (상대 방해 끔)'] : []),
    ...(s.arms === 'all' ? ['✨ 로망 무기는 재주가 찼을 때 👊 를 끝까지 모았다 놓으면 필살기가 나가요. 재주까지 같이 써 버리고, 끝나면 한참 빈틈이 생겨요.', '바닥에 동그라미가 보이면 곧 터져요. 안이 다 차기 전에 비켜요!'] : []),
    ...armsOf(s).map((a) => { const x = ARMS[a]; return `${x.emoji} ${x.name}: ${x.text}. 꾹 치면 ${x.hard}. 재주 ${x.trick.emoji} ${x.trick.name}, ${x.trick.text}${x.last ? `. ✨ 필살기 ${x.last.name}, ${x.last.text}` : ''}`; }),
    ...RINGS.filter((r) => r.wild).map((r) => `${r.emoji} ${r.name}: ${r.text}`),
    '컴퓨터: 화살표나 WASD 로 움직이고, J 때리기, K 뛰기, L 재주예요.',
  ];
}
type Shelf = 'home' | 'dream'; const shelfOf = (a: ArmId): Shelf => (DREAM_ARMS.includes(a) ? 'dream' : 'home'); const SHELF: Record<Shelf, { arms: ArmId[]; name: string }> = { home: { arms: HOME_ARMS, name: '🏠 집안 물건' }, dream: { arms: DREAM_ARMS, name: '🔥 로망 무기' } };
/** 무기 묶음 둘을 오가는 단추 */
function Shelves(p: { on: Shelf; onPick: (s: Shelf) => void }) { return <div class="rg-shelf" role="tablist" aria-label="무기 묶음">{(['home', 'dream'] as const).map((k) => <button key={k} role="tab" aria-selected={p.on === k} class={p.on === k ? 'on' : ''} onClick={() => { M.clack(50); p.onPick(k); }}>{SHELF[k].name}</button>)}</div>; }
interface Hud { live: boolean; left: number; hp: number; lives: number; big: string; note: string; good: boolean; dead: number; out: boolean; sp: number; feed: string; pick: boolean; start: number; moved: boolean; combo: number; toss: number; air: boolean; /** 필살기: 0 아님 · 1 모으는 중 · 2 다 모음 */ last: number }
const HUD0: Hud = { live: false, left: 0, hp: HP, lives: 0, big: '', note: '', good: false, dead: -1, out: false, sp: 0, feed: '', pick: true, start: 15, moved: false, combo: 0, toss: 0, air: false, last: 0 };

export function RingGame(props: {
  state: RingView | null; players: Record<string, Player>; names: Record<string, string>; away: Record<string, boolean>; bubbles: Record<string, ChatMsg>; mySeat: string; hostSeat?: string; isHost: boolean; now: number;
  onAction: (a: RingAction) => void; onAgain: () => void; onLobby: () => void;
  /** 화면 시계 (폰 하나 모드 · 미리보기). 없으면 서버 시각 */ clock?: () => number;
  /** 폰끼리 자리를 바로 나누는 길 (온라인만) */ live?: OpenLive;
  /** 미리보기에서 빠르기를 잴 때: 지난 ms · 그리는 데 걸린 ms · 그림 크기 */ onFrame?: (dt: number, cost: number, q: number) => void;
}) {
  setClock(props.clock); const { state: st, players, names, mySeat } = props; const [help, setHelp] = useState(false);
  if (!st || st.game !== 'ring') return <div class="center hint">게임을 준비하고 있어요…</div>;
  if (st.phase === 'final') {
    const one = st.s.rounds === 1; const list = Object.keys(st.points).filter((x) => players[x]).sort((a, b) => st.points[b] - st.points[a] || st.order.indexOf(a) - st.order.indexOf(b)); const place = (x: string) => list.filter((y) => st.points[y] > st.points[x]).length + 1;
    return <FinalBoard title="🥊 으라차차 링" rows={list.map((x) => ({ seat: x, place: place(x), main: one && st.s.side === 'solo' && st.s.mode === 'score' ? `${st.sc[x] ?? 0}점` : `${st.points[x]}점`, sub: <>날려 버림 {st.ko[x] ?? 0} · 떨어짐 {st.down[x] ?? 0}{st.s.side !== 'solo' && one ? ` · ${sideName(st.s, st.side[x])}` : ''}</> }))} players={players} names={names} mySeat={mySeat} isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby} />;
  }
  if (st.phase === 'wait') return <div class="dice-game fit-game tk rg"><div class="target-box"><div class="cup">🥊</div><div>두 명 이상 모이면 시작해요</div></div></div>;
  return (
    <div class={`dice-game fit-game tk rg ${st.ring}`}>
      <Bout key={`${raceNo(st)}`} {...props} st={st} onHelp={() => setHelp(true)} />
      {st.phase === 'result' && <Result {...props} st={st} />}
      {help && <HelpSheet title="🥊 으라차차 링" lines={rulesText(st.s)} onClose={() => setHelp(false)} />}
    </div>
  );
}
type P = Parameters<typeof RingGame>[0] & { st: RingView };
const colorOf = (st: RingView, players: Record<string, Player>, seat: string): string => (st.s.side !== 'solo' ? SIDES[st.side[seat]] ?? SIDES[0] : players[seat]?.isNpc ? NPC_COLORS[st.participants.indexOf(seat) % NPC_COLORS.length] : players[seat]?.color ?? '#adb5bd');

function Result(p: P) {
  const { st, players, names, mySeat } = p; const team = st.s.side !== 'solo'; const won = st.order.length ? st.side[st.order[0]] : 0; const draw = new Set(st.order.filter((x) => st.place[x] === 0).map((x) => st.side[x])).size > 1;
  return (
    <div class="kt-result tk-result" role="status">
      <h2>{team ? (draw ? '비겼어요!' : `🏆 ${sideName(st.s, won)}이 이겼어요!`) : `🥊 ${st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 ` : ''}끝!`}</h2>
      <ol>{st.order.map((x) => <li key={x} class={x === mySeat ? 'mine' : ''}><b>{['🥇', '🥈', '🥉'][st.place[x]] ?? st.place[x] + 1}</b>{players[x] && <Avatar avatar={players[x].avatar} size={30} ring={colorOf(st, players, x)} />}<span>{names[x] ?? '?'}</span><small>{ARMS[st.arm[x]]?.emoji} 🪂{st.ko[x] ?? 0}</small><i>{st.s.mode === 'last' ? (st.left[x] ? `♥${st.left[x]}` : '끝') : `${st.sc[x] ?? 0}점`}</i></li>)}</ol>
      <WinPlate />
    </div>
  );
}

/** 무기 고르기 */
function Rack(p: P & { pics: Partial<Record<ArmId, string>>; arm: ArmId; ready: boolean; left: number; onArm: (a: ArmId) => void; onGo: () => void }) {
  const { st, players } = p; const w = ringKind(st.ring); const x = ARMS[p.arm]; const two = st.s.arms !== 'home'; const [shelf, setShelf] = useState<Shelf>(two ? shelfOf(p.arm) : 'home'); const others = st.participants.filter((y) => y !== p.mySeat);
  return (
    <div class="tk-pick">
      <header><small>{w.emoji} {w.name}{st.s.rounds > 1 ? ` · ${st.round}/${st.s.rounds}판` : ''}{st.s.side !== 'solo' && st.side[p.mySeat] !== undefined ? ` · 나는 ${sideName(st.s, st.side[p.mySeat])}` : ''}</small><h2>무기를 골라요</h2><span class="tk-left" role="timer">{p.left}</span></header>
      {two && <Shelves on={shelf} onPick={setShelf} />}
      <div class="tk-cards" role="radiogroup" aria-label="무기">{SHELF[shelf].arms.map((a) => <button key={a} role="radio" aria-checked={a === p.arm} class={a === p.arm ? 'on' : ''} onClick={() => p.onArm(a)}>{p.pics[a] ? <img src={p.pics[a]} alt="" /> : <i>{ARMS[a].emoji}</i>}<b>{ARMS[a].name}</b><span class="tk-who">{others.filter((y) => st.arm[y] === a).map((y) => players[y] && <Face key={y} face={players[y].avatar.face} />)}</span></button>)}</div>
      <div class="tk-info"><p><b>{x.emoji} {x.name}</b> {x.text}</p><p class="sp"><i>👊</i><span><b>꾹 치면</b> {x.hard}</span></p><p class="sp"><i>{x.trick.emoji}</i><span><b>{x.trick.name}</b> {x.trick.text}</span></p>{x.last && <p class="sp last"><i>✨</i><span><b>필살기 {x.last.name}</b> {x.last.text}</span></p>}</div>
      <button class="btn primary tk-go" disabled={p.ready} onClick={p.onGo}>{p.ready ? '곧 시작해요…' : `${x.name} 들고 나가기!`}</button>
    </div>
  );
}

interface Pop { x: number; y: number; z: number; t: string; at: number; c: string; s: number }
type Mv = Mover & { gone: boolean; hp: number; z: number; dustAt: number };
function Bout(p: P & { onHelp: () => void }) {
  const { st, players, names, mySeat: me } = p; const now = useRef(p); now.current = p; const T0 = useRef(0); T0.current = playNow() + untilServer(st.goAt); const zero = useRef(T0.current); const goAt = useRef(st.goAt); if (goAt.current !== st.goAt) { goAt.current = st.goAt; zero.current = T0.current; } const clock = () => playNow() - zero.current;
  const link = useRef<LiveLink | null>(null); const run = useRef<RingRun>(null as never); run.current ??= new RingRun(me, st, { act: (a) => now.current.onAction(a), send: (l) => link.current?.send(l), fast: () => link.current?.fast() ?? false }, clock()); const R = run.current;
  const V = useRef({ ms: 0, shown: -1e9, sc: null as Scene | null, q: 1, slow: 0, even: 0, was: 0, qWas: 1, fixed: false, big: '', bigAt: -1e9, note: '', noteAt: -1e9, good: false, count: 4, left: 99, keys: new Set<string>(), pad: -1, ox: 0, oy: 0, dx: 0, dy: 0, fire: -1, mv: new Map<string, Mv>(), pops: [] as Pop[], shake: 0, ice: new Set<string>(), tide: false, feed: [] as { by: string; to: string; fell: boolean; at: number }[], deadAt: -1e9, fell: false, killer: '', x: 0, y: 0, faces: null as HTMLCanvasElement | null, faceOk: false, faceAt: -1e9, moved: false, dt: 16, sig: '', hold: 0, hotAt: -1e9, aim: null as { x: number; y: number } | null, toss: 'pop' as 'pop' | 'rice', word: 0, edgeAt: -1e9 }).current;
  const [hud, setHud] = useState<Hud>(HUD0); const [pics, setPics] = useState<Partial<Record<ArmId, string>>>({}); const [flat, setFlat] = useState(false); const [arm, setArm] = useState<ArmId>(st.want[me] ?? 'bang'); const [ready, setReady] = useState(!!st.set[me]); const [down, setDown] = useState(false); const [touch, setTouch] = useState(true); const [toss, setToss] = useState<'pop' | 'rice'>(st.s.hinder === 'on' ? 'pop' : 'rice'); V.toss = toss;
  const glRef = useRef<HTMLCanvasElement>(null); const spRef = useRef<HTMLButtonElement>(null); const brb = !!players[me]?.brb; const inIt = st.participants.includes(me); const big = (text: string) => { V.big = text; V.bigAt = V.ms; }; const note = (text: string, good = false) => { V.note = text; V.noteAt = V.ms; V.good = good; }; const nm = (x: string) => names[x] ?? '누군가';

  useEffect(() => { link.current = p.live?.((seat, line) => R.hear(seat, line, clock())) ?? null; return () => link.current?.stop(); }, []); useEffect(() => { R.sync(st, clock()); }, [st]); useEffect(() => { R.sleep(brb); }, [brb]);
  useEffect(() => {
    const c = glRef.current; if (!c) return; const open = () => {
      const painter = openGL(c); if (!painter) { setFlat(true); return; } V.sc = new Scene(painter, R, fullFx()); V.faceOk = false; V.faceAt = -1e9;
      if (st.phase === 'ready' && T0.current - playNow() > 1_000) try { const o = document.createElement('canvas'); o.width = 220; o.height = 160; const g = o.getContext('2d'); if (g) { c.width = 220; c.height = 160; const col = hex(colorOf(st, players, me)); const list: Partial<Record<ArmId, string>> = {}; for (const a of armsOf(st.s)) { V.sc.portrait(a, 220, 160, col, [hex('#a5d8ff'), hex('#fff3bf')]); g.drawImage(c, 0, 0); list[a] = o.toDataURL('image/png'); } setPics(list); } } catch { /* 사진 없이도 고를 수 있다 */ }
    };
    open(); const lost = (e: Event) => { e.preventDefault(); V.sc = null; }; const back = () => open(); c.addEventListener('webglcontextlost', lost); c.addEventListener('webglcontextrestored', back); return () => { c.removeEventListener('webglcontextlost', lost); c.removeEventListener('webglcontextrestored', back); const s = V.sc; V.sc = null; s?.p.free(); };
  }, []);

  // ── 손 ──
  const hands = () => { const k = V.keys; let x = (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0); let y = (k.has('u') ? 1 : 0) - (k.has('d') ? 1 : 0); if (V.pad >= 0) { const L = Math.hypot(V.dx, V.dy); if (L > 8) { const q = Math.min(1, (L - 8) / 26); x = (V.dx / L) * q; y = (-V.dy / L) * q; V.moved = true; } } else if (x || y) { const L = Math.hypot(x, y); x /= L; y /= L; V.moved = true; } R.go = { x, y }; };
  const press = () => { if (st.phase === 'play') { R.press(); setDown(true); } }; const release = () => { setDown(false); R.release(); }; const jump = () => { if (st.phase === 'play') R.jump(); }; const special = () => { if (R.special()) buzz(22); };
  const grab = (e: PointerEvent) => { try { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* 없어도 된다 */ } };
  const pad = (e: PointerEvent, type: 'down' | 'move' | 'up') => {
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect(); const x = e.clientX - b.left; const y = e.clientY - b.top; const mouse = e.pointerType === 'mouse'; if (type === 'down') { e.preventDefault(); grab(e); if (mouse === touch) setTouch(!mouse); }
    if (st.out[me] !== undefined && st.phase === 'play') { if (type === 'up') { if (V.aim && V.sc) { const ok = R.toss(V.toss, V.aim.x, V.aim.y); if (ok) { S.leap(true); buzz(20); note(V.toss === 'pop' ? '💧 물풍선 던졌어요!' : '🍙 주먹밥 던졌어요!', true); } } V.aim = null; } else if ((type === 'down' || V.aim) && V.sc && R.T >= R.tossAt) { const f = V.sc.floor(x, y, b.width, b.height); const q = edgeOf(R.g, f.x, f.y); V.aim = q.d > 0.2 ? f : { x: f.x + q.nx * (q.d - 0.3), y: f.y + q.ny * (q.d - 0.3) }; } return; }
    if (type === 'down') { if (mouse) { if (e.button === 2) special(); else press(); return; } if (V.pad < 0) { V.pad = e.pointerId; V.ox = x; V.oy = y; V.dx = V.dy = 0; } }
    else if (type === 'move') { if (e.pointerId === V.pad) { V.dx = x - V.ox; V.dy = y - V.oy; const L = Math.hypot(V.dx, V.dy); if (L > 56) { V.ox += (V.dx * (L - 56)) / L; V.oy += (V.dy * (L - 56)) / L; } if (L > 48) { V.dx *= 48 / L; V.dy *= 48 / L; } } }
    else { if (mouse) release(); if (e.pointerId === V.pad) { V.pad = -1; V.dx = V.dy = 0; } }
  };
  const keys = useRef<(e: KeyboardEvent, on: boolean) => void>(() => {});
  keys.current = (e, on) => {
    if ((e.target as HTMLElement | null)?.closest?.('input,textarea')) return; const k = e.key.toLowerCase(); const m = ({ w: 'u', 'ㅈ': 'u', arrowup: 'u', s: 'd', 'ㄴ': 'd', arrowdown: 'd', a: 'l', 'ㅁ': 'l', arrowleft: 'l', d: 'r', 'ㅇ': 'r', arrowright: 'r' } as Record<string, string>)[k];
    if (m) { if (on) { V.keys.add(m); setTouch(false); } else V.keys.delete(m); } else if (k === 'j' || k === 'ㅓ' || k === 'z' || k === 'ㅋ') { if (on && !e.repeat) press(); else if (!on) release(); } else if (k === 'k' || k === 'ㅏ' || k === 'x' || k === 'ㅌ' || k === ' ') { if (k === ' ' && hud.pick) return; if (on && !e.repeat) jump(); } else if (k === 'l' || k === 'ㅣ' || k === 'c' || k === 'ㅊ' || k === 'e' || k === 'ㄷ') { if (on && !e.repeat) special(); } else return; e.preventDefault();
  };
  useEffect(() => { const a = (e: KeyboardEvent) => keys.current(e, true); const b = (e: KeyboardEvent) => keys.current(e, false); const off = () => { V.keys.clear(); V.pad = V.fire = -1; V.dx = V.dy = 0; R.cancel(); setDown(false); }; window.addEventListener('keydown', a); window.addEventListener('keyup', b); window.addEventListener('blur', off); document.addEventListener('visibilitychange', off); return () => { window.removeEventListener('keydown', a); window.removeEventListener('keyup', b); window.removeEventListener('blur', off); document.removeEventListener('visibilitychange', off); }; }, []);

  // ── 일어난 일 ──
  const near = (x: number, y: number) => 1 / (1 + ((x - V.x) ** 2 + (y - V.y) ** 2) / 70); const armOf = (x: string): ArmId => (x === me ? R.arm : st.arm[x] ?? 'bang');
  const say = (list: RingEvent[]) => {
    const sc = V.sc; for (const e of list) switch (e.k) {
      case 'swing': { const a = armOf(e.by); const m = moveOf(a, e.m); if (!m) break; const heavy = 'h3svfz'.includes(e.m); if (e.m === 'f' && ARMS[a].last) { S.finale(a, e.by === me ? 1 : near(e.x, e.y)); if (e.by === me) { big(`${ARMS[a].last!.name}!`); buzz([20, 30, 60]); } else if (near(e.x, e.y) > 0.4) V.pops.push({ x: e.x, y: e.y, z: e.z + 2.4, t: `${ARMS[a].last!.name}!`, at: V.ms, c: '#ffe066', s: 22 }); } if (e.m === 'a') { S.slam(near(e.x, e.y)); sc?.wave(e.x, e.y, m.reach, '#ffffff'); sc?.dust(e.x, e.y, 9); if (e.by === me) V.shake = Math.max(V.shake, 5); } else { S.swing(a, heavy, e.by === me ? 1 : near(e.x, e.y) * 0.6); if (m.lift) sc?.wave(e.x, e.y, m.reach, '#ff8fab'); if (m.guard && e.by === me) M.shieldOn(); if (m.low) { sc?.wave(e.x, e.y, m.reach, '#ffd43b', 460); } } break; }
      case 'smack': { const mine = e.by === me; const hurt = e.to === me; const k = mine || hurt ? 1 : near(e.x, e.y) * 0.7; S.smack(armOf(e.by), e.big, k); sc?.smack(e.x, e.y, e.z, e.big); const m = V.mv.get(e.to); if (m) m.flash = 1; if (mine || hurt) { V.shake = Math.max(V.shake, e.big ? 8 : 2.5); buzz(hurt ? (e.big ? [50, 20, 60] : 35) : e.big ? 35 : 14); } if (mine) { V.hold = e.big ? 70 : 32; V.pops.push({ x: e.x, y: e.y, z: e.z + 0.9, t: String(e.n), at: V.ms, c: e.big ? '#ffa94d' : '#ffffff', s: e.big ? 28 : 20 }); } if (hurt) { V.killer = e.by; V.hotAt = V.ms; } if (e.big && (mine || hurt || k > 0.4)) V.pops.push({ x: e.x, y: e.y, z: e.z + 0.3, t: WORDS[V.word++ % WORDS.length], at: V.ms, c: '#ffe066', s: 30 }); break; }
      case 'ting': S.ting(near(e.x, e.y)); sc?.wave(e.x, e.y, 1.4, '#74c0fc'); sc?.star(e.x, e.y, e.z, ['#a5d8ff', '#ffffff'], 10, 3); V.pops.push({ x: e.x, y: e.y, z: e.z + 0.7, t: '팅!', at: V.ms, c: '#a5d8ff', s: 26 }); if (e.by === me) buzz(25); break;
      case 'burst': if (e.water) { S.splash(near(e.x, e.y)); sc?.splash(e.x, e.y); } else { S.smack('gyul', true, near(e.x, e.y)); sc?.wave(e.x, e.y, e.r, '#ffa94d', 380); sc?.star(e.x, e.y, 0.3, ['#ff9a2e', '#ffd43b', '#3fae52'], 18, 4); } break;
      case 'ko': { V.feed = [...V.feed, { by: e.by, to: e.to, fell: e.fell, at: V.ms }].slice(-3); if (e.by === me && e.to !== me) { S.won(); buzz([30, 30, 80]); big(e.fell ? '날려 버렸다!' : '이겼다!'); note(`${nm(e.to)}${st.s.mode === 'score' ? ` +${KO_POINTS}점` : ' 목숨 하나 줄었어요'}`, true); } break; }
      case 'dead': if (e.fell) S.falling(); else S.lost(); buzz([90, 40, 120]); V.deadAt = V.ms; V.fell = e.fell; setDown(false); break; case 'born': M.shieldOn(); V.killer = ''; note(`${ARMS[R.arm].name} 들고 다시! 잠깐은 안 맞아요`, true); break; case 'back': note('다시 내가 움직여요', true); break;
      case 'food': M.gotIt(); buzz(20); note(`🍙 냠냠! 힘이 ${HEAL} 찼어요`, true); if (R.me) sc?.star(R.me.x, R.me.y, 0.8, ['#ffffff', '#8ce99a'], 12); break; case 'full': S.full(e.super); buzz(e.super ? [20, 20, 40] : 12); break;
      case 'zone': { const k = near(e.x, e.y); S.blast(e.look, e.last, e.burn, k); sc?.burst(e.look, e.x, e.y, e.r, e.last, e.burn); if (!e.burn && (e.look === 'meteor' || e.look === 'lava' || e.look === 'dragon' || e.look === 'bolt' || (e.look === 'lift' && e.last))) V.shake = Math.max(V.shake, (e.r > 2 ? 9 : 4) * k); if (e.look === 'hole' && e.last) V.pops.push({ x: e.x, y: e.y, z: 1.6, t: '펑!', at: V.ms, c: TINT.hole[1], s: 28 }); break; } case 'ready': S.ready(); break; case 'wait': break; case 'jump': S.leap(e.air); if (R.me) sc?.dust(R.me.x, R.me.y, e.air ? 3 : 5); break;
      case 'do': if (e.h === 'boing') { S.boing(); buzz(20); sc?.dust(e.x, e.y, 6); } else if (e.h === 'down' || e.h === 'land') { sc?.dust(e.x, e.y, e.h === 'down' ? 9 : 3); if (e.h === 'down') M.thud(); } else if (e.h === 'hang') { note('끝을 붙잡았어요!', true); buzz(25); M.putBox(true); } break;
    }
  };
  const step = (dt0: number) => {
    // 맞힌 순간은 아주 잠깐 멈춘 것처럼 (그림만)
    const dt = dt0; V.ms += dt; V.dt = dt; V.hold = Math.max(0, V.hold - dt); const T = clock(); const live = !isStopped(); const c = Math.ceil(-T / 1000); if (T < 0 && c <= 3 && c < V.count) { V.count = c; M.count(c); big(String(c)); } else if (T >= 0 && V.count > 0) { V.count = 0; if (T < 1_500) { M.green(); big('으라차차!'); buzz(60); } }
    const all0 = Math.max(0, (st.endAt - st.goAt - T) / 1000); const sec = Math.ceil(all0); if (st.phase === 'play' && sec <= 5 && sec > 0 && sec < V.left) M.hurry(sec); if (st.phase === 'play' && sec === 30 && V.left > 30) { big('30초!'); M.rushBell(); } V.left = sec; if (live) { hands(); R.step(T); }
    const all = R.seen(Math.max(0, T)); const mine = all.find((x) => x.seat === me);
    for (const x of all) { let m = V.mv.get(x.seat); if (!m) { m = { face: st.participants.indexOf(x.seat), color: hex(colorOf(st, players, x.seat)), flash: 0, bob: 0, deadAt: -1e9, fell: false, gone: x.dead, hp: x.hp, z: x.z, dustAt: 0 }; V.mv.set(x.seat, m); } m.flash = Math.max(0, m.flash - dt / 150); m.bob += x.v * dt * 0.0042; if (x.dead && !m.gone) { m.deadAt = V.sc?.t ?? 0; m.fell = m.z < -0.6; if (m.fell) { if (x.seat !== me) S.falling(near(x.x, x.y) * 0.8); } else V.sc?.star(x.x, x.y, x.z + 1, [colorOf(st, players, x.seat), '#ffe066', '#ffffff'], 26, 4); } if (!x.dead) { m.z = x.z; if (x.fly && x.v > 5 && V.ms - m.dustAt > 45) { m.dustAt = V.ms; V.sc?.trail(x.x, x.y, x.z); } } m.gone = x.dead; m.hp = x.hp; const cold = x.s === S_ICE && !x.dead; if (cold !== V.ice.has(x.seat)) { if (cold) { V.ice.add(x.seat); S.freeze(near(x.x, x.y)); V.pops.push({ x: x.x, y: x.y, z: x.z + 2.2, t: '꽁꽁!', at: V.ms, c: '#a5dcff', s: 26 }); if (x.me) note('🥶 꽁꽁 얼었어요!'); } else { V.ice.delete(x.seat); S.crack(near(x.x, x.y)); V.sc?.shatter(x.x, x.y, x.z); } } }
    const tide = live && st.phase === 'play' && tideOf(R.g, T).shake > 0; if (tide && !V.tide) { note('🏛️ 바깥 바닥이 떨어져요! 안쪽으로!'); S.rumble(); } V.tide = tide;
    if (mine && !mine.dead) { V.x = mine.x; V.y = mine.y; } if (R.events.length) { const l = R.events; R.events = []; say(l); } V.shake = Math.max(0, V.shake - dt * 0.03); const s = spRef.current; if (s) { const v = Math.max(0, Math.min(1, 1 - (R.spAt - T) / ARMS[R.arm].trick.rest)).toFixed(2); if (V.sig !== v) { V.sig = v; s.style.setProperty('--q', v); } }
    if (V.ms - V.shown > 100) {
      V.shown = V.ms; V.feed = V.feed.filter((f) => V.ms - f.at < 4_500); const dead = inIt && st.phase === 'play' && !R.alive; const b = R.me; const h: Hud = { live: T > 0, left: sec, hp: Math.round(R.hp), lives: st.left[me] ?? 0, big: V.ms - V.bigAt < 1_000 ? V.big : '', note: V.ms - V.noteAt < 1_900 ? V.note : '', good: V.good, dead: dead ? Math.max(0, Math.ceil((BACK_MS - (V.ms - V.deadAt)) / 1000)) : -1, out: st.out[me] !== undefined, sp: Math.max(0, Math.ceil((R.spAt - T) / 1000)), feed: V.feed.map((f) => `${f.by}>${f.to}>${f.fell ? 1 : 0}`).join(' '), pick: st.phase === 'ready' && T < -3_200 + (ready ? -200 : 700), start: Math.max(0, c), moved: V.moved, combo: T - R.comboAt < 1_500 && R.combo > 2 ? R.combo : 0, toss: Math.max(0, Math.ceil((R.tossAt - T) / 1000)), air: !!b && R.alive && !!b.air && b.z < 0.2 && edgeOf(R.g, b.x, b.y).d < 0, last: b && b.k === 'c' && R.super ? (R.charge >= 1 ? 2 : 1) : 0 };
      setHud((o) => ((Object.keys(h) as (keyof Hud)[]).every((x) => o[x] === h[x]) ? o : h));
    }
  };
  const faces = (sc: Scene) => { if (V.faceOk || V.ms - V.faceAt < 300) return; V.faceAt = V.ms; const c = (V.faces ??= document.createElement('canvas')); c.width = 512; c.height = 256; const g = c.getContext('2d'); if (!g) { V.faceOk = true; return; } let ok = true; st.participants.forEach((x, i) => { const cx = (i % 4) * 128 + 64; const cy = Math.floor(i / 4) * 128 + 64; g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 57, 0, TAU); g.fill(); ok = paintFace(g, now.current.players[x]?.avatar.face ?? '🙂', cx, cy, 108) && ok; }); sc.p.setFaces(c); V.faceOk = ok || V.ms > 12_000; };
  const draw = (g: H.G, w: number, h: number) => {
    const t0 = performance.now(); const T = Math.max(0, clock()); const all = R.seen(T); const mine = all.find((x) => x.seat === me); const c = glRef.current; const sc = V.sc; const lively = fullFx(); if (!sc || !c) return;
    // 느린 폰은 3D 그림을 조금 작게 그려서 늘린다 (쿵쾅 탱크와 같다)
    V.slow = V.slow < 0 ? V.slow + 1 : Math.max(0, V.slow + (V.dt > 25 ? 1 : V.dt < 19 ? -0.35 : 0)); if (V.even) V.even += (V.dt - V.even) * 0.03; else V.even = V.dt; if (V.slow > 34 && V.q > 0.5 && !V.fixed) { if (V.was && V.even > V.was * 0.9) { V.q = V.qWas; V.fixed = true; } else { V.was = V.even; V.qWas = V.q; V.q = Math.max(0.5, V.q - 0.18); } V.slow = -60; } const k = Math.min(window.devicePixelRatio || 1, 2) * V.q; const W = Math.max(2, Math.round(w * k)); const Hh = Math.max(2, Math.round(h * k)); if (c.width !== W || c.height !== Hh) { c.width = W; c.height = Hh; } faces(sc);
    const wide = w > h; const gone = !mine || mine.dead; const alive = all.filter((x) => !x.dead && x.z > -2); const watch = gone && st.phase === 'play' && (st.out[me] !== undefined || !inIt); sc.aim((alive.length ? alive : all).map((x) => ({ x: x.x, y: x.y, me: x.seat === me })), w, h, V.dt, { top: wide ? 0.08 : 0.13, bottom: wide ? 0.1 : watch ? 0.16 : 0.27, all: watch || T <= 0 || st.phase === 'result' });
    sc.draw(W, Hh, all.map((s) => ({ s, m: V.mv.get(s.seat) ?? { face: 0, color: [1, 1, 1], flash: 0, bob: 0, deadAt: 0, fell: false } })), T, V.hold > 0 ? V.dt * 0.25 : V.dt, { shake: lively ? V.shake : 0, drops: R.drops(T), aim: V.aim, me });
    const at = (x: number, y: number, z: number) => sc.at(x, y, z, w, h); const live = st.phase === 'play' || clock() > -3_000;
    if (live) for (const x of all) { if (x.dead) continue; const q = at(x.x, x.y, Math.max(-1.5, x.z) + 2.15); if (!q) continue; const col = colorOf(st, players, x.seat); if (q.x < 6 || q.x > w - 6 || q.y < 40 || q.y > h - 10) { if (x.seat !== me && x.z > -1) arrow(g, Math.max(20, Math.min(w - 20, q.x)), Math.max(56, Math.min(h - 24, q.y)), Math.atan2(q.y - h / 2, q.x - w / 2), col); continue; } tag(g, q.x, q.y, x.seat === me ? '나' : nm(x.seat), x, col, Math.max(0.78, Math.min(1.1, 11 / q.d)), x.seat === me, x.side === mine?.side && st.s.side !== 'solo'); if (x.k === 'c' || x.s === 6) { const r = 15; g.lineCap = 'round'; g.strokeStyle = 'rgba(25,22,38,.6)'; g.lineWidth = 7; g.beginPath(); g.arc(q.x, q.y - 34, r, 0, TAU); g.stroke(); g.strokeStyle = x.c >= 1 ? (x.me && R.super ? '#cc7dff' : '#ff6b6b') : '#ffe066'; g.lineWidth = 4.5; g.beginPath(); g.arc(q.x, q.y - 34, r, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.03, x.c)); g.stroke(); } }
    V.pops = V.pops.filter((q) => V.ms - q.at < 850); for (const q of V.pops) { const a = (V.ms - q.at) / 850; const o = at(q.x, q.y, q.z + a * 0.9); if (!o) continue; g.globalAlpha = Math.min(1, (1 - a) * 2.6); H.word(g, q.t, o.x, o.y, q.s * (a < 0.12 ? 0.7 + a * 3 : 1), q.c); g.globalAlpha = 1; }
    if (mine && !gone) { if (V.ms - V.hotAt < 420) H.edge(g, w, h, 0.6 * (1 - (V.ms - V.hotAt) / 420)); else if (st.phase === 'play' && mine.hp <= 25) H.edge(g, w, h, 0.22 + 0.1 * Math.sin(V.ms / 220)); }
    if (inIt && !gone && touch && st.phase === 'play') { if (V.pad >= 0) H.stick(g, V.ox, V.oy, V.dx, V.dy, 48, true); else H.stick(g, Math.max(70, w * (wide ? 0.13 : 0.19)), h - 84, 0, 0, 46, false); } now.current.onFrame?.(V.dt, performance.now() - t0, V.q);
  };

  const pickArm = (a: ArmId) => { setArm(a); M.clack(50); p.onAction({ type: 'pick', arm: a }); }; const go = () => { if (ready) return; setReady(true); M.power(); buzz(25); p.onAction({ type: 'pick', arm, go: true }); };
  const [mini, setMini] = useState<Shelf | null>(null); const shelf = mini ?? shelfOf(st.want[me] ?? R.arm);
  const x = ARMS[st.phase === 'ready' ? arm : R.arm]; const order = rankOf(st).order; const team = st.s.side !== 'solo'; const last = st.s.mode === 'last'; const sum = (i: number) => st.participants.reduce((a, y) => a + (st.side[y] === i ? (last ? st.left[y] ?? 0 : st.sc[y] ?? 0) : 0), 0);
  const bubbles = Object.entries(p.bubbles).filter(([y, m]) => y !== me && m?.text).slice(-2); const play = inIt && !brb && st.phase === 'play' && hud.dead < 0 && !hud.out; const clockText = `${Math.floor(hud.left / 60)}:${String(hud.left % 60).padStart(2, '0')}`; const q = Math.max(0, Math.min(1, hud.hp / HP)); const picking = hud.pick && st.phase === 'ready' && inIt && !brb; const cloud = inIt && hud.out && st.phase === 'play' && !brb;
  return (
    <>
      <canvas class="tk-gl" ref={glRef} aria-hidden="true" />
      <Stage label={`링. ${ringKind(st.ring).name}`} class="tank" step={step} draw={draw} />
      <div class={`tk-touch${touch ? '' : ' mouse'}`} onPointerDown={(e) => pad(e as never, 'down')} onPointerMove={(e) => pad(e as never, 'move')} onPointerUp={(e) => pad(e as never, 'up')} onPointerCancel={(e) => pad(e as never, 'up')} onContextMenu={(e) => e.preventDefault()} />
      {flat && st.phase !== 'result' && <div class="kt-tip">이 폰은 3D 그림을 못 그려요<br /><small>크롬이나 사파리를 새로 고친 뒤 다시 열어 보세요</small></div>}
      {!picking && <div class="tk-top">
        <span class={`tk-time${hud.live && hud.left <= 10 ? ' hot' : ''}`} role="timer">{hud.live ? clockText : '준비'}</span>
        {team ? <span class="tk-teams">{[0, 1].map((i) => <b key={i} style={{ '--c': SIDES[i] }} class={st.side[me] === i ? 'me' : ''}>{sideName(st.s, i)} {last ? `♥${sum(i)}` : sum(i)}</b>)}</span> : inIt && <span class="tk-mine">{last ? '♥'.repeat(Math.max(0, hud.lives)) || '끝' : `${st.sc[me] ?? 0}점`}</span>}
        <button class="chip ghost tk-help" onClick={p.onHelp} aria-label="규칙 보기">?</button>
      </div>}
      {!picking && inIt && !hud.out && <div class={`tk-hp${q <= 0.3 ? ' low' : ''}`} role="img" aria-label={`내 힘 ${hud.hp}`}><i style={{ width: `${q * 100}%` }} /><b>{x.emoji} {hud.hp}</b></div>}
      {!picking && <ol class={`tk-list${st.participants.length > 5 ? ' many' : ''}`} aria-label="순위">{order.map((y) => players[y] && <li key={y} id={`seat-${y}`} class={`${y === me ? 'me' : ''}${st.dead[y] !== undefined || st.out[y] !== undefined ? ' off' : ''}`} style={{ '--c': colorOf(st, players, y) }}><span class="seat-avatar"><Face face={players[y].avatar.face} /></span><b>{p.away[y] ? '💤' : last ? `♥${st.left[y] ?? 0}` : st.sc[y] ?? 0}</b></li>)}</ol>}
      {!picking && hud.feed && <ul class="tk-feed" aria-live="polite">{hud.feed.split(' ').map((f, i) => { const [by, to, fell] = f.split('>'); return <li key={`${f}${i}`}>{by && players[by] && <><Face face={players[by].avatar.face} /><b>{nm(by)}</b></>}<i>{fell === '1' ? '🪂' : '💫'}</i>{players[to] && <Face face={players[to].avatar.face} />}<b>{nm(to)}</b></li>; })}</ul>}
      {hud.big && !picking && <div class="kt-big tk-big" key={hud.big} aria-live="assertive">{hud.big}</div>}
      {hud.note && !picking && !hud.big && <div class={`kt-note tk-note${hud.good ? ' ok' : ''}`} key={hud.note} role="status">{hud.note}</div>}
      {hud.combo > 0 && play && <div class="rg-combo" key={hud.combo} aria-hidden="true"><b>{hud.combo}</b>연속!</div>}
      {bubbles.length > 0 && !picking && <div class="kt-talk tk-talk rg-talk">{bubbles.map(([y, m]) => <div key={y}>{players[y] && <Face face={players[y].avatar.face} />} {m.text}</div>)}</div>}
      {picking && <Rack {...p} pics={pics} arm={arm} ready={ready} left={hud.start} onArm={pickArm} onGo={go} />}
      {st.phase === 'ready' && !picking && inIt && <div class="kt-tip tk-tip"><b>{x.emoji} {x.name}</b><small>{touch ? '왼쪽을 밀어 움직여요' : '화살표나 WASD 로 움직여요'}<br />{touch ? '👊 톡톡 치고, 꾹 눌렀다 놓으면 세게 쳐요' : 'J 때리기 · K 뛰기 · L 재주'}</small></div>}
      {play && hud.live && !hud.moved && hud.left < st.s.time - 3 && <div class="kt-tip low tk-low">{touch ? '왼쪽을 누른 채 밀어 보세요' : '화살표로 움직여요'}</div>}
      {play && hud.air && <div class="rg-save" role="status">⤴️ 뛰어서 돌아가요!</div>}
      {hud.dead >= 0 && !hud.out && !brb && st.phase === 'play' && <div class="tk-dead" role="status"><b>{V.killer ? `${nm(V.killer)}에게 ${V.fell ? '날아갔어요' : '졌어요'}` : V.fell ? '번지! 떨어졌어요' : '힘이 다 빠졌어요'}</b><small>{hud.dead > 0 ? `${hud.dead}초 뒤에 줄을 타고 내려와요` : '곧 나와요…'}{last ? ` · 남은 목숨 ${hud.lives}` : ''}</small>{st.s.arms !== 'home' && <Shelves on={shelf} onPick={setMini} />}<div class="tk-mini">{SHELF[shelf].arms.map((a) => <button key={a} class={(st.want[me] ?? R.arm) === a ? 'on' : ''} aria-label={`무기 바꾸기: ${ARMS[a].name}`} aria-pressed={(st.want[me] ?? R.arm) === a} onClick={() => pickArm(a)}><i>{ARMS[a].emoji}</i><small>{a === 'bang' ? '뿅망치' : ARMS[a].name.split(' ').pop()}</small></button>)}</div></div>}
      {cloud && <div class="rg-cloud"><b>{hud.toss > 0 ? `☁️ 구름 위에서 구경 중 · ${hud.toss}초 뒤에 던질 수 있어요` : '☁️ 링을 눌러서 던져요!'}</b>{st.s.hinder === 'on' && <span role="radiogroup" aria-label="던질 것">{([['pop', '💧 물풍선'], ['rice', '🍙 주먹밥']] as const).map(([k, t]) => <button key={k} role="radio" aria-checked={toss === k} class={toss === k ? 'on' : ''} onClick={() => { setToss(k); M.clack(50); }}>{t}</button>)}</span>}<i style={{ width: `${Math.round(100 * (1 - (hud.toss * 1000) / TOSS_MS))}%` }} /></div>}
      {!inIt && <div class="kt-tip low tk-low">다음 판부터 같이 겨뤄요</div>}
      {brb && <div class="kt-tip low tk-low">🚽 쉬는 동안 NPC가 싸우고 있어요</div>}
      {play && (
        <div class="tk-btns">
          <button ref={spRef} class={`tk-sp${hud.sp > 0 ? '' : ' on'}`} onPointerDown={(e) => { e.preventDefault(); special(); }} aria-label={`재주 ${x.trick.name}${hud.sp > 0 ? ` ${hud.sp}초 뒤` : ''}`}><i>{x.trick.emoji}</i><small>{hud.sp > 0 ? hud.sp : x.trick.name.split(' ')[0]}</small></button>
          <button class="tk-eye" onPointerDown={(e) => { e.preventDefault(); jump(); }} aria-label="뛰기"><i>⤴️</i><small>뛰기</small></button>
          <button class={`tk-fire${down ? ' on' : ''}${hud.last ? ` last${hud.last}` : ''}`} onPointerDown={(e) => { e.preventDefault(); grab(e as never); V.fire = e.pointerId; press(); }} onPointerUp={(e) => { if (e.pointerId === V.fire) { V.fire = -1; release(); } }} onPointerCancel={() => { V.fire = -1; setDown(false); R.cancel(); }} onContextMenu={(e) => e.preventDefault()} aria-label="때리기. 톡톡 누르거나 꾹 눌렀다 놓기"><i>{hud.last === 2 ? '✨' : '👊'}</i><small>{hud.last === 2 ? '놓으면 필살기!' : hud.last ? '끝까지 모아요' : '톡톡 · 꾹'}</small></button>
        </div>
      )}
    </>
  );
}
/** 머리 위 이름과 힘: 힘이 빠질수록 빨개진다 (더 멀리 날아간다) */
function tag(g: H.G, x: number, y: number, name: string, s: Seen, color: string, k: number, me: boolean, mate: boolean): void { const q = s.hp / HP; const w = 54 * k; const hh = 7 * k; H.word(g, name, x, y - 9 * k, 13 * k, me ? '#ffe066' : mate ? '#b2f2bb' : '#ffffff'); g.fillStyle = 'rgba(25,22,38,.8)'; H.round(g, x - w / 2 - 2, y - 2, w + 4, hh + 4, 5); g.fill(); g.fillStyle = q > 0.6 ? '#51cf66' : q > 0.3 ? '#fcc419' : '#ff6b6b'; if (q > 0) { H.round(g, x - w / 2, y, Math.max(3, w * q), hh, 3); g.fill(); } g.fillStyle = color; g.beginPath(); g.arc(x - w / 2 - 7 * k, y + hh / 2, 4.4 * k, 0, TAU); g.fill(); }
/** 화면 밖에 있는 사람 쪽 */
function arrow(g: H.G, x: number, y: number, a: number, c: string): void { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.strokeStyle = 'rgba(25,22,38,.85)'; g.lineWidth = 3; g.beginPath(); g.moveTo(12, 0); g.lineTo(-7, 10); g.lineTo(-3, 0); g.lineTo(-7, -10); g.closePath(); g.fill(); g.stroke(); g.restore(); }

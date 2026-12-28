// 💥 쿵쾅 탱크 화면. 셈은 engine/tank (내 폰이 굴리는 TankRun), 3D 그림은 ui/tank/scene.ts, 위에 얹는 그림은 ui/tank/hud.ts, 소리는 sound/tankSound.ts.
// 평소에는 탱크 바로 뒤에서 보고, 🔭 를 누르면 포수의 눈(조준경)이 된다. 왼손은 움직이기, 오른손은 둘러보기와 쏘기. 컴퓨터는 WASD · 마우스, 또는 화살표 · 스페이스.
import { useEffect, useRef, useState } from 'preact/hooks';
import { ARMS, ARM_IDS, LOOT, type ArmId } from '../engine/tank/arms';
import { clear, groundAt, wayOf } from '../engine/tank/land';
import { TankRun, type Seen, type TankEvent, type TankView } from '../engine/tank/run';
import { windAt } from '../engine/tank/shell';
import { BACK_MS, KO_POINTS, LIVES, raceNo, rankOf, type TankAction } from '../engine/tank';
import type { ChatMsg, Player } from '../net/room';
import type { LiveLink, OpenLive } from '../net/live';
import { buzz } from '../sound/sfx';
import * as M from '../sound/miniSound';
import * as S from '../sound/tankSound';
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
import { Scene, type Cam, type Mover } from './tank/scene';
import { hex, openGL } from './tank/gl';
import * as H from './tank/hud';

const SIDES = ['#339af0', '#ff6b6b']; const TAU = Math.PI * 2; const wrap = (a: number) => a - TAU * Math.round(a / TAU);
const sideName = (s: TankView['s'], i: number): string => (s.side === 'robots' ? ['가족', '로봇'][i] : ['파란 편', '빨간 편'][i]) ?? '';
export function rulesText(s: TankView['s']): string[] {
  return [
    s.mode === 'last' ? `목숨이 ${LIVES}개예요. 끝까지 남은 ${s.side === 'solo' ? '사람' : '편'}이 이겨요.` : `포탄으로 맞힌 만큼 점수가 나고, 쓰러뜨리면 ${KO_POINTS}점을 더 받아요. 쓰러져도 금방 다시 나와요.`,
    ...(s.side === 'robots' ? ['사람은 모두 한편이에요. NPC 로봇들과 겨뤄요.'] : s.side === 'team' ? ['같은 편 포탄은 안 아파요.'] : []),
    '👈 왼쪽을 누른 채 밀면 움직여요. 오른쪽을 밀면 둘러봐요.',
    '🔥 꾹 누르면 힘이 차고, 놓으면 쏴요. 오래 누를수록 멀리 가요. 누른 채 밀면 겨눌 수 있어요.',
    ...(s.help === 'on' ? ['🔥 톡 누르기만 하면 앞에 있는 상대에게 어림잡아 쏴요. 포탑도 상대 쪽으로 슬쩍 돌아가요.'] : []),
    '🔭 누르면 조준경으로 봐요. 멀리 있는 상대를 겨눌 때 좋아요. 다시 누르면 돌아와요.',
    '벽과 상자 뒤에 숨으면 안 맞아요. 하지만 포탄에 맞으면 무너져요. 포를 높이 들면 벽을 넘겨 쏠 수 있어요.',
    '포탄은 땅도 파요. 물이 나올 때까지 파이면 탱크가 빠져요. 상대 발밑을 파 보세요!',
    '떨어지는 상자를 밟으면 좋은 일이 생겨요. ' + (['heal', 'wind', 'big'] as const).map((k) => `${LOOT[k].emoji} ${LOOT[k].name}: ${LOOT[k].text}`).join(' · '),
    ...ARM_IDS.map((a) => { const x = ARMS[a]; return `${x.emoji} ${x.name}: ${x.text}. 특기 ${x.special.emoji} ${x.special.name}, ${x.special.text}`; }),
    '컴퓨터: WASD 로 움직이고 마우스로 겨눠요. 왼쪽 단추는 쏘기, 오른쪽 단추는 조준경, E 는 특기. 화살표와 스페이스만으로도 할 수 있어요.',
  ];
}
interface Hud { live: boolean; left: number; hp: number; top: number; lives: number; big: string; note: string; good: boolean; dead: number; out: boolean; sp: number; rush: number; shots: number; pot: boolean; scope: boolean; warn: boolean; feed: string; pick: boolean; start: number; back: boolean }
const HUD0: Hud = { live: false, left: 0, hp: 100, top: 100, lives: 0, big: '', note: '', good: false, dead: -1, out: false, sp: 0, rush: 0, shots: 0, pot: false, scope: false, warn: false, feed: '', pick: true, start: 14, back: false };

export function TankGame(props: {
  state: TankView | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: TankAction) => void;
  onAgain: () => void;
  onLobby: () => void;
  /** 화면 시계 (폰 하나 모드 · 미리보기). 없으면 서버 시각 */
  clock?: () => number;
  /** 폰끼리 자리를 바로 나누는 길 (온라인만) */
  live?: OpenLive;
  /** 미리보기에서 빠르기를 잴 때: 지난 ms · 그리는 데 걸린 ms · 그림 크기 */
  onFrame?: (dt: number, cost: number, q: number) => void;
}) {
  setClock(props.clock); const { state: st, players, names, mySeat } = props; const [help, setHelp] = useState(false);
  if (!st || st.game !== 'tank') return <div class="center hint">게임을 준비하고 있어요…</div>;
  if (st.phase === 'final') {
    const one = st.s.rounds === 1; const list = Object.keys(st.points).filter((x) => players[x]).sort((a, b) => st.points[b] - st.points[a] || st.order.indexOf(a) - st.order.indexOf(b)); const place = (x: string) => list.filter((y) => st.points[y] > st.points[x]).length + 1;
    return <FinalBoard title="💥 쿵쾅 탱크" rows={list.map((x) => ({ seat: x, place: place(x), main: one && st.s.side === 'solo' && st.s.mode === 'score' ? `${st.sc[x] ?? 0}점` : `${st.points[x]}점`, sub: <>쓰러뜨림 {st.ko[x] ?? 0} · 쓰러짐 {st.down[x] ?? 0}{st.s.side !== 'solo' && one ? ` · ${sideName(st.s, st.side[x])}` : ''}</> }))} players={players} names={names} mySeat={mySeat} isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby} />;
  }
  if (st.phase === 'wait') return <div class="dice-game fit-game tk"><div class="target-box"><div class="cup">💥</div><div>두 명 이상 모이면 시작해요</div></div></div>;
  return (
    <div class={`dice-game fit-game tk ${st.way}`}>
      <Battle key={`${raceNo(st)}`} {...props} st={st} onHelp={() => setHelp(true)} />
      {st.phase === 'result' && <Result {...props} st={st} />}
      {help && <HelpSheet title="💥 쿵쾅 탱크" lines={rulesText(st.s)} onClose={() => setHelp(false)} />}
    </div>
  );
}
type P = Parameters<typeof TankGame>[0] & { st: TankView };
const colorOf = (st: TankView, players: Record<string, Player>, seat: string): string => (st.s.side !== 'solo' ? SIDES[st.side[seat]] ?? SIDES[0] : players[seat]?.isNpc ? NPC_COLORS[st.participants.indexOf(seat) % NPC_COLORS.length] : players[seat]?.color ?? '#adb5bd');

function Result(p: P) {
  const { st, players, names, mySeat } = p; const team = st.s.side !== 'solo'; const won = st.order.length ? st.side[st.order[0]] : 0; const draw = new Set(st.order.filter((x) => st.place[x] === 0).map((x) => st.side[x])).size > 1;
  return (
    <div class="kt-result tk-result" role="status">
      <h2>{team ? (draw ? '비겼어요!' : `🏆 ${sideName(st.s, won)}이 이겼어요!`) : `💥 ${st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 ` : ''}끝!`}</h2>
      <ol>{st.order.map((x) => (
        <li key={x} class={x === mySeat ? 'mine' : ''}><b>{['🥇', '🥈', '🥉'][st.place[x]] ?? st.place[x] + 1}</b>{players[x] && <Avatar avatar={players[x].avatar} size={30} ring={colorOf(st, players, x)} />}<span>{names[x] ?? '?'}</span><small>💥{st.ko[x] ?? 0}</small><i>{st.sc[x] ?? 0}점</i></li>
      ))}</ol>
      <WinPlate />
    </div>
  );
}

const Bars = ({ a }: { a: ArmId }) => { const x = ARMS[a]; const l: [string, number][] = [['튼튼', x.hp / 150], ['빠르기', (x.speed - 2.6) / 3.4], ['세기', (x.main.dmg * (x.main.n > 1 ? 2.1 : 1)) / 48], ['연속', 1 - (x.reload - 700) / 2_000]]; return <div class="tk-bars">{l.map(([t, v]) => <span key={t}><small>{t}</small><i><em style={{ width: `${Math.round(Math.max(0.12, Math.min(1, v)) * 100)}%` }} /></i></span>)}</div>; };
/** 탱크 고르기 */
function Garage(p: P & { pics: Partial<Record<ArmId, string>>; arm: ArmId; ready: boolean; left: number; onArm: (a: ArmId) => void; onGo: () => void }) {
  const { st, players } = p; const w = wayOf(st.way); const x = ARMS[p.arm]; const others = st.participants.filter((y) => y !== p.mySeat);
  return (
    <div class="tk-pick">
      <header><small>{w.emoji} {w.name}{st.s.rounds > 1 ? ` · ${st.round}/${st.s.rounds}판` : ''}{st.s.side !== 'solo' && st.side[p.mySeat] !== undefined ? ` · 나는 ${sideName(st.s, st.side[p.mySeat])}` : ''}</small><h2>탱크를 골라요</h2><span class="tk-left" role="timer">{p.left}</span></header>
      <div class="tk-cards" role="radiogroup" aria-label="탱크">{ARM_IDS.map((a) => <button key={a} role="radio" aria-checked={a === p.arm} class={a === p.arm ? 'on' : ''} onClick={() => p.onArm(a)}>{p.pics[a] ? <img src={p.pics[a]} alt="" /> : <i>{ARMS[a].emoji}</i>}<b>{ARMS[a].name}</b><span class="tk-who">{others.filter((y) => st.arm[y] === a).map((y) => players[y] && <Face key={y} face={players[y].avatar.face} />)}</span></button>)}</div>
      <div class="tk-info"><p><b>{x.name}</b> {x.text}</p><p class="sp"><i>{x.special.emoji}</i><span><b>{x.special.name}</b> {x.special.text}</span></p><Bars a={p.arm} /></div>
      <button class="btn primary tk-go" disabled={p.ready} onClick={p.onGo}>{p.ready ? '곧 시작해요…' : `${x.name}로 갈래요!`}</button>
    </div>
  );
}

interface Pop { x: number; y: number; z: number; n: number; at: number; ko: boolean }
function Battle(p: P & { onHelp: () => void }) {
  const { st, players, names, mySeat: me } = p; const now = useRef(p); now.current = p; const T0 = useRef(0); T0.current = playNow() + untilServer(st.goAt); const zero = useRef(T0.current);
  // 모두 골라서 시작이 당겨지면 시계도 따라간다. 싸우는 동안은 흔들리지 않게 그대로 둔다
  const goAt = useRef(st.goAt); if (goAt.current !== st.goAt) { goAt.current = st.goAt; zero.current = T0.current; } const clock = () => playNow() - zero.current;
  const link = useRef<LiveLink | null>(null); const run = useRef<TankRun>(null as never);
  run.current ??= new TankRun(me, st, { act: (a) => now.current.onAction(a), send: (l) => link.current?.send(l), fast: () => link.current?.fast() ?? false }, clock()); const R = run.current;
  const V = useRef({ ms: 0, shown: -1e9, sc: null as Scene | null, no3d: false, q: 1, slow: 0, even: 0, was: 0, qWas: 1, fixed: false, big: '', bigAt: -1e9, note: '', noteAt: -1e9, good: false, count: 4, left: 99, scope: false, lens: 0, keys: new Set<string>(), pad: -1, ox: 0, oy: 0, dx: 0, dy: 0, eye: -1, ex: 0, ey: 0, fire: -1, fx: 0, fy: 0, edge: 0, mv: new Map<string, Mover & { v: number; seen: number; shot: number; hp: number }>(), pops: [] as Pop[], hits: [] as { dir: number; at: number }[], hot: 0, shake: 0, zoom: 0, feed: [] as { by: string; to: string; sunk: boolean; at: number }[], deadAt: -1e9, deadYaw: 0, x: 0, y: 0, z: 0, warnAt: -1e9, watch: '', wyaw: 0, faces: null as HTMLCanvasElement | null, faceOk: false, faceAt: -1e9, radar: new H.Radar(), moved: false, w: 390, h: 640, cost: 0, dt: 16, sig: '', killer: '', sunk: false }).current;
  const [hud, setHud] = useState<Hud>(HUD0); const [pics, setPics] = useState<Partial<Record<ArmId, string>>>({}); const [flat, setFlat] = useState(false); const [arm, setArm] = useState<ArmId>(st.want[me] ?? 'can'); const [ready, setReady] = useState(!!st.set[me]); const [down, setDown] = useState(false); const [touch, setTouch] = useState(true);
  const glRef = useRef<HTMLCanvasElement>(null); const spRef = useRef<HTMLButtonElement>(null); const brb = !!players[me]?.brb; const inIt = st.participants.includes(me);
  const big = (text: string) => { V.big = text; V.bigAt = V.ms; }; const note = (text: string, good = false) => { V.note = text; V.noteAt = V.ms; V.good = good; }; const nm = (x: string) => names[x] ?? '누군가';

  useEffect(() => { link.current = p.live?.((seat, line) => R.hear(seat, line, clock())) ?? null; return () => link.current?.stop(); }, []);
  useEffect(() => { R.sync(st, clock()); }, [st]);
  useEffect(() => { R.sleep(brb); }, [brb]);
  // 3D 그림판
  useEffect(() => {
    const c = glRef.current; if (!c) return; const open = () => {
      const painter = openGL(c); if (!painter) { V.no3d = true; setFlat(true); return; } V.sc = new Scene(painter, R, fullFx()); V.faceOk = false; V.faceAt = -1e9;
      if (st.phase === 'ready' && T0.current - playNow() > 1_000) try { const o = document.createElement('canvas'); o.width = 220; o.height = 160; const g = o.getContext('2d'); if (g) { c.width = 220; c.height = 160; const col = hex(colorOf(st, players, me)); const list: Partial<Record<ArmId, string>> = {}; for (const a of ARM_IDS) { V.sc.portrait(a, 220, 160, col, [hex('#a5d8ff'), hex('#fff3bf')]); g.drawImage(c, 0, 0); list[a] = o.toDataURL('image/png'); } setPics(list); } } catch { /* 사진 없이도 고를 수 있다 */ }
    };
    open(); const lost = (e: Event) => { e.preventDefault(); V.sc = null; }; const back = () => open(); c.addEventListener('webglcontextlost', lost); c.addEventListener('webglcontextrestored', back);
    return () => { c.removeEventListener('webglcontextlost', lost); c.removeEventListener('webglcontextrestored', back); const s = V.sc; V.sc = null; s?.p.free(); };
  }, []);

  // ── 손 ──
  const hands = () => {
    const k = V.keys; let f = (k.has('f') ? 1 : 0) - (k.has('b') ? 1 : 0); let r = (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0); if (V.pad >= 0) { const L = Math.hypot(V.dx, V.dy); if (L > 9) { const q = Math.min(1, (L - 9) / 34); r = (V.dx / L) * q; f = (-V.dy / L) * q; V.moved = true; } } else if (f || r) { const L = Math.hypot(f, r); f /= L; r /= L; V.moved = true; }
    const yaw = R.me?.yaw ?? 0; const c = Math.cos(yaw); const s = Math.sin(yaw); R.go = { x: c * f + s * r, y: s * f - c * r };
  };
  const turn = (dx: number, dy: number, k = 1) => { const q = 0.0066 * k * (V.scope ? 0.42 : 1) * (R.pow >= 0 ? 0.72 : 1); R.look(-dx * q, -dy * q * 0.8); };
  const press = () => { if (st.phase === 'play') { R.press(); setDown(true); } }; const release = () => { setDown(false); R.fire(); };
  const sight = (on = !V.scope) => { if (V.scope === on) return; V.scope = on; S.scope(on); buzz(10); }; const special = () => { if (!R.special()) return; buzz(25); };
  const grab = (e: PointerEvent) => { try { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* 없어도 된다 */ } };
  const pad = (e: PointerEvent, type: 'down' | 'move' | 'up') => {
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect(); const x = e.clientX - b.left; const y = e.clientY - b.top; const mouse = e.pointerType === 'mouse'; if (type === 'down') { e.preventDefault(); grab(e); } if (mouse === touch) setTouch(!mouse);
    if (mouse) { if (type === 'down') { if (e.button === 2) sight(); else press(); } else if (type === 'up') { if (e.button !== 2) release(); } else { if (V.eye === 1) turn(x - V.ex, y - V.ey, 0.62); V.eye = 1; V.ex = x; V.ey = y; V.edge = x < b.width * 0.05 ? -1 : x > b.width * 0.95 ? 1 : 0; } return; }
    if (type === 'down') { if (!R.alive && st.phase === 'play') { V.watch = ''; } if (x < b.width * 0.46 && V.pad < 0) { V.pad = e.pointerId; V.ox = x; V.oy = y; V.dx = V.dy = 0; } else if (V.eye < 0) { V.eye = e.pointerId; V.ex = x; V.ey = y; } }
    else if (type === 'move') { if (e.pointerId === V.pad) { V.dx = x - V.ox; V.dy = y - V.oy; const L = Math.hypot(V.dx, V.dy); if (L > 62) { V.ox += (V.dx * (L - 62)) / L; V.oy += (V.dy * (L - 62)) / L; } if (L > 52) { V.dx *= 52 / L; V.dy *= 52 / L; } } else if (e.pointerId === V.eye) { turn(x - V.ex, y - V.ey); V.ex = x; V.ey = y; } }
    else { if (e.pointerId === V.pad) { V.pad = -1; V.dx = V.dy = 0; } if (e.pointerId === V.eye) V.eye = -1; }
  };
  // 쏘기 단추: 누른 채 밀면 겨눈다
  const trig = (e: PointerEvent, type: 'down' | 'move' | 'up' | 'off') => { if (type === 'down') { e.preventDefault(); grab(e); V.fire = e.pointerId; V.fx = e.clientX; V.fy = e.clientY; press(); return; } if (e.pointerId !== V.fire) return; if (type === 'move') { turn(e.clientX - V.fx, e.clientY - V.fy); V.fx = e.clientX; V.fy = e.clientY; return; } V.fire = -1; if (type === 'off') { setDown(false); R.cancel(); } else release(); };
  const keys = useRef<(e: KeyboardEvent, on: boolean) => void>(() => {});
  keys.current = (e, on) => {
    if ((e.target as HTMLElement | null)?.closest?.('input,textarea')) return; const k = e.key.toLowerCase(); const map: Record<string, string> = { w: 'f', 'ㅈ': 'f', arrowup: 'f', s: 'b', 'ㄴ': 'b', arrowdown: 'b', a: 'l', 'ㅁ': 'l', d: 'r', 'ㅇ': 'r', arrowleft: 'tl', arrowright: 'tr', r: 'up', 'ㄱ': 'up', f: 'dn', 'ㄹ': 'dn' }; const m = map[k];
    if (m) { if (on) V.keys.add(m); else V.keys.delete(m); if (on && m !== 'f') setTouch(false); } else if (k === ' ' || k === 'enter') { if ((e.target as HTMLElement | null)?.closest?.('button') && hud.pick) return; if (on && !e.repeat) press(); else if (!on) release(); } else if (k === 'shift' || k === 'q' || k === 'ㅂ') { if (on && !e.repeat) sight(); } else if (k === 'e' || k === 'ㄷ' || k === 'control') { if (on && !e.repeat) special(); } else return; e.preventDefault();
  };
  useEffect(() => {
    const a = (e: KeyboardEvent) => keys.current(e, true); const b = (e: KeyboardEvent) => keys.current(e, false); const off = () => { V.keys.clear(); V.pad = V.eye = V.fire = -1; V.dx = V.dy = V.edge = 0; R.cancel(); setDown(false); }; window.addEventListener('keydown', a); window.addEventListener('keyup', b); window.addEventListener('blur', off); document.addEventListener('visibilitychange', off);
    return () => { window.removeEventListener('keydown', a); window.removeEventListener('keyup', b); window.removeEventListener('blur', off); document.removeEventListener('visibilitychange', off); };
  }, []);

  // ── 일어난 일 ──
  const near = (x: number, y: number) => 1 / (1 + ((x - V.x) ** 2 + (y - V.y) ** 2) / 110);
  const say = (list: TankEvent[], all: Seen[]) => {
    const sc = V.sc; for (const e of list) switch (e.k) {
      case 'fire': { const mine = e.by === me; const a = st.arm[e.by]; sc?.puff(e.x, e.y, e.z, e.yaw, e.big > 0 || a === 'pot'); S.cannon(e.big > 0 || a === 'pot' ? 2 : a === 'frog' || a === 'hog' ? 1 : 0, mine ? 1 : near(e.x, e.y) * 0.8); const m = V.mv.get(e.by); if (m) { m.kick = 1; m.shot = V.ms; } if (mine) { V.shake = Math.max(V.shake, 5); buzz(30); } break; }
      case 'boom': { const water = e.on === '~'; sc?.boom(e.x, e.y, e.z, e.r, water, e.dug > 0); const k = near(e.x, e.y); if (water) S.splash(k); else S.boom(e.r, k, e.dug > 0); const d = Math.hypot(e.x - V.x, e.y - V.y); if (d < 9 && !water) V.shake = Math.max(V.shake, (e.r * 5) / (1 + d * 0.5)); if (e.on && e.on !== '~') { const m = V.mv.get(e.on); if (m) m.flash = 1; } break; }
      case 'mark': { V.pops.push({ x: e.x, y: e.y, z: e.z + 0.9, n: e.n, at: V.ms, ko: false }); S.mark(e.n); buzz(18); V.hot = V.ms; const m = V.mv.get(e.to); if (m) m.flash = 1; break; }
      case 'ouch': S.ouch(); buzz([50, 30, 50]); V.shake = Math.max(V.shake, 6 + e.n * 0.16); V.hits.push({ dir: e.dir, at: V.ms }); if (e.by !== me) V.killer = e.by; else note('내 포탄에 맞았어요! 너무 가까워요'); { const m = V.mv.get(me); if (m) m.flash = 1; } break;
      case 'ko': { V.feed = [...V.feed, { by: e.by, to: e.to, sunk: e.sunk, at: V.ms }].slice(-3); const v = all.find((x) => x.seat === e.to); if (v) sc?.star(v.x, v.y, v.z + 0.6, [colorOf(st, players, e.to), '#ffe066', '#ffffff'], 20); if (e.by === me && e.to !== me) { S.knocked(); buzz([30, 30, 80]); big(e.sunk ? '퐁당!' : '쓰러뜨렸다!'); note(`${nm(e.to)} +${KO_POINTS}점`, true); if (v) V.pops.push({ x: v.x, y: v.y, z: v.z + 1.7, n: KO_POINTS, at: V.ms, ko: true }); } else if (st.side[e.by] === st.side[me] && e.by) M.good(2); break; }
      case 'dead': S.down(); buzz([90, 40, 120]); V.deadAt = V.ms; V.deadYaw = R.me?.yaw ?? 0; V.sunk = (R.me?.wet ?? 0) > 0; V.scope = false; setDown(false); break;
      case 'born': M.shieldOn(); V.killer = ''; note(`${ARMS[R.arm].name} 다시 출발! 잠깐은 안 맞아요`, true); break; case 'back': note('다시 내가 몰아요', true); break;
      case 'loot': M.gotIt(); buzz(25); note(`${LOOT[e.l].emoji} ${LOOT[e.l].name}! ${LOOT[e.l].text}`, true); if (R.me) sc?.star(R.me.x, R.me.y, V.z + 0.5, ['#ffe066', '#ffffff', '#8ce99a'], 14); break;
      case 'splash': if (R.me) { S.splash(1); sc?.boom(R.me.x, R.me.y, 1, 1, true, false); note('물에 빠졌어요! 어서 나와요'); } break; case 'hop': M.hop(); break; case 'pot': M.shieldOn(); break; case 'wall': M.putBox(true); M.thud(); buzz(25); break;
      case 'full': S.full(); buzz(12); break; case 'ready': S.loaded(); break; case 'blocked': M.shieldPop(); buzz(20); if (ARMS[R.arm].special.kind === 'wall' && R.T >= R.potTo) note('여기에는 벽을 못 세워요'); break;
    }
  };

  const step = (dt: number) => {
    V.ms += dt; V.dt = dt; const T = clock(); const live = !isStopped(); const c = Math.ceil(-T / 1000);
    if (T < 0 && c <= 3 && c < V.count) { V.count = c; M.count(c); big(String(c)); } else if (T >= 0 && V.count > 0) { V.count = 0; if (T < 1_500) { M.green(); big('발사!'); buzz(60); } }
    const all0 = Math.max(0, (st.endAt - st.goAt - T) / 1000); const sec = Math.ceil(all0); if (st.phase === 'play' && sec <= 5 && sec > 0 && sec < V.left) M.hurry(sec); if (st.phase === 'play' && sec === 30 && V.left > 30 && st.s.mode === 'score') { big('30초!'); M.rushBell(); } V.left = sec;
    if (live) {
      const k = dt / 1000; const spin = (V.keys.has('tr') ? 1 : 0) - (V.keys.has('tl') ? 1 : 0) + V.edge; if (spin) R.look(-spin * k * (V.scope ? 0.7 : 2.1), 0); const nod = (V.keys.has('up') ? 1 : 0) - (V.keys.has('dn') ? 1 : 0); if (nod) R.look(0, nod * k * 0.8); hands(); R.step(T);
    }
    const all = R.seen(Math.max(0, T)); const mine = all.find((x) => x.seat === me);
    for (const x of all) { let m = V.mv.get(x.seat); if (!m) { m = { face: st.participants.indexOf(x.seat), color: hex(colorOf(st, players, x.seat)), kick: 0, flash: 0, bob: 0, pitch: 0, roll: 0, z: x.z, deadAt: -1e9, v: 0, seen: -1e9, shot: -1e9, hp: x.hp }; V.mv.set(x.seat, m); } const q = Math.min(1, dt / 90); m.z = x.air || Math.abs(x.z - m.z) > 1.6 ? x.z : m.z + (x.z - m.z) * q; m.kick = Math.max(0, m.kick - dt / 230); m.flash = Math.max(0, m.flash - dt / 170); m.bob += x.v * dt * 0.011; const a = (x.v - m.v) * 0.045; const cx = Math.cos(x.a) * 0.45; const cy = Math.sin(x.a) * 0.45; const G = (dx: number, dy: number) => (x.air ? 0 : groundAt(R.land, x.x + dx, x.y + dy)); const lean = (d: number) => Math.max(-0.42, Math.min(0.42, d * 0.42)); m.pitch += (Math.max(-0.13, Math.min(0.13, a + (x.air ? 0.12 : 0))) + lean(G(cx, cy) - G(-cx, -cy)) - m.pitch) * q * 0.6; m.roll += (lean(G(-cy, cx) - G(cy, -cx)) - m.roll) * q * 0.6; m.v += (x.v - m.v) * q * 0.5; if (x.dead) { if (m.hp > 0) { m.hp = 0; m.deadAt = V.sc?.t ?? 0; if (T > 0 && near(x.x, x.y) > 0.08) { V.sc?.boom(x.x, x.y, x.z + 0.3, 2.1, false, false); if (x.seat !== me) S.boom(2, near(x.x, x.y) * 0.8, false); } } } else m.hp = Math.max(1, x.hp); }
    if (mine) { V.x = mine.x; V.y = mine.y; V.z = V.mv.get(me)!.z; } if (R.events.length) { const l = R.events; R.events = []; say(l, all); }
    V.shake = Math.max(0, V.shake - dt * 0.022); V.lens += ((V.scope ? 1 : 0) - V.lens) * Math.min(1, dt / 70); const dg = live && st.phase === 'play' && T > 0 ? R.danger(T) : null; if (dg && V.ms - V.warnAt > 750) { V.warnAt = V.ms; M.siren(); }
    // 단추 둘레의 남은 때
    const s = spRef.current; if (s) { const rest = ARMS[R.arm].special.rest; const q = Math.max(0, Math.min(1, 1 - (R.spAt - T) / rest)); const v = q.toFixed(2); if (V.sig !== v) { V.sig = v; s.style.setProperty('--q', v); } }
    if (V.ms - V.shown > 110) {
      V.shown = V.ms; V.feed = V.feed.filter((f) => V.ms - f.at < 4_500); const dead = inIt && st.phase === 'play' && !R.alive; const h: Hud = { live: T > 0, left: sec, hp: Math.round(R.hp), top: ARMS[R.arm].hp, lives: st.left[me] ?? 0, big: V.ms - V.bigAt < 1_000 ? V.big : '', note: V.ms - V.noteAt < 1_900 ? V.note : '', good: V.good, dead: dead ? Math.max(0, Math.ceil((BACK_MS - (V.ms - V.deadAt)) / 1000)) : -1, out: st.out[me] !== undefined, sp: Math.max(0, Math.ceil((R.spAt - T) / 1000)), rush: Math.max(0, Math.ceil((R.rushTo - T) / 1000)), shots: R.big, pot: T < R.potTo, scope: V.scope, warn: !!dg, feed: V.feed.map((f) => `${f.by}>${f.to}>${f.sunk ? 1 : 0}`).join(' '), pick: st.phase === 'ready' && T < -3_200 + (ready ? -200 : 700), start: Math.max(0, c), back: V.moved };
      setHud((o) => ((Object.keys(h) as (keyof Hud)[]).every((x) => o[x] === h[x]) ? o : h));
    }
  };

  /** 얼굴 여덟을 한 장에 (그림이 다 읽힐 때까지 다시 올린다) */
  const faces = (sc: Scene) => {
    if (V.faceOk || V.ms - V.faceAt < 300) return; V.faceAt = V.ms; const c = (V.faces ??= document.createElement('canvas')); c.width = 512; c.height = 256; const g = c.getContext('2d'); if (!g) { V.faceOk = true; return; } let ok = true; st.participants.forEach((x, i) => { const cx = (i % 4) * 128 + 64; const cy = Math.floor(i / 4) * 128 + 64; g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 57, 0, TAU); g.fill(); const pl = now.current.players[x]; ok = paintFace(g, pl?.avatar.face ?? '🙂', cx, cy, 108) && ok; }); sc.p.setFaces(c); V.faceOk = ok || V.ms > 12_000;
  };
  const draw = (g: H.G, w: number, h: number) => {
    const t0 = performance.now(); V.w = w; V.h = h; const T = Math.max(0, clock()); const all = R.seen(T); const mine = all.find((x) => x.seat === me); const c = glRef.current; const sc = V.sc; const lively = fullFx();
    if (!sc || !c) return;
    // 느린 폰은 3D 그림을 조금 작게 그려서 늘린다. 작게 그려도 안 빨라지면(폰이 스스로 1초 30장으로 묶은 것) 도로 크게
    V.slow = V.slow < 0 ? V.slow + 1 : Math.max(0, V.slow + (V.dt > 25 ? 1 : V.dt < 19 ? -0.35 : 0)); if (V.even) V.even += (V.dt - V.even) * 0.03; else V.even = V.dt; if (V.slow > 34 && V.q > 0.5 && !V.fixed) { if (V.was && V.even > V.was * 0.9) { V.q = V.qWas; V.fixed = true; } else { V.was = V.even; V.qWas = V.q; V.q = Math.max(0.5, V.q - 0.18); } V.slow = -60; } const k = Math.min(window.devicePixelRatio || 1, 2) * V.q; const W = Math.max(2, Math.round(w * k)); const Hh = Math.max(2, Math.round(h * k)); if (c.width !== W || c.height !== Hh) { c.width = W; c.height = Hh; } faces(sc);
    // 눈
    let cam: Cam; const m = R.me; const gone = !mine || mine.dead; let host = mine; if (gone) { const alive = all.filter((x) => !x.dead); host = !mine || st.out[me] !== undefined ? alive.find((x) => x.seat === V.watch) ?? alive.sort((a, b) => (st.sc[b.seat] ?? 0) - (st.sc[a.seat] ?? 0))[0] ?? all[0] : mine; V.watch = host?.seat ?? ''; } if (!host) return; const hz = V.mv.get(host.seat)?.z ?? host.z;
    if (host === mine && m && !gone) { V.x = mine!.x; V.y = mine!.y; cam = V.scope ? sc.scope(m.x, m.y, hz, m.yaw, m.pit, w, h) : sc.behind(m.x, m.y, hz, m.yaw, m.pit, w, h, R.pow >= 0 ? 0.6 : 0, V.dt); V.wyaw = m.yaw; }
    else { V.wyaw = gone && host === mine ? V.deadYaw + (V.ms - V.deadAt) / 5_000 : wrap(V.wyaw + wrap(host.yaw - V.wyaw) * 0.06); V.x = host.x; V.y = host.y; cam = sc.behind(host.x, host.y, hz + (gone && host === mine ? 0.9 : 0), V.wyaw, gone && host === mine ? -0.5 : 0.1, w, h, 0, V.dt); }
    const help = st.s.help === 'on'; const guess = R.guess; const hot = !!guess && all.some((x) => !x.me && !x.dead && x.side !== mine?.side && Math.hypot(x.x - guess.x, x.y - guess.y) < 1.6);
    sc.draw(cam, W, Hh, all.map((s) => ({ s, m: V.mv.get(s.seat) ?? { face: 0, color: [1, 1, 1], kick: 0, flash: 0, bob: 0, pitch: 0, roll: 0, z: s.z, deadAt: 0 } })), T, V.dt, { hideMe: V.scope && !gone, ring: guess && help ? { x: guess.x, y: guess.y, z: guess.z, hot, r: 1.15 } : null, crates: R.crates(T), shake: lively ? V.shake : 0 });
    // ── 위에 얹기 ──
    const live = !gone && st.phase === 'play' && clock() > -3_000; const at = (x: number, y: number, z: number) => sc.at(x, y, z, w, h); const L = R.land;
    for (const x of all) {
      if (x.dead || (x === host && !(gone && x !== mine)) || x === mine) continue; const mate = x.side === mine?.side; const mv = V.mv.get(x.seat); const z = mv?.z ?? x.z; const see = clear(L, cam.x, cam.y, cam.z, x.x, x.y, z + 0.95); if (see && mv) mv.seen = V.ms; if (!see && !mate && !gone) continue; const q = at(x.x, x.y, z + 1.75); if (!q || q.x < -40 || q.x > w + 40 || q.y < 0 || q.y > h) continue; const s = Math.max(0.72, Math.min(1.15, 1.35 - q.d * 0.028)); H.tag(g, q.x, q.y, nm(x.seat), x.hp / x.top, colorOf(st, players, x.seat), s, mate && st.s.side !== 'solo'); if (x.seat === R.foe && live && !mate) { const b = at(x.x, x.y, z + 0.6); if (b) { const r = Math.max(15, (V.scope ? 78 : 58) * (8 / Math.max(4, b.d)) * 1.2); g.strokeStyle = 'rgba(255,107,107,.95)'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(b.x + i * r, b.y + j * r * 0.6); g.lineTo(b.x + i * r, b.y + j * r); g.lineTo(b.x + i * r * 0.6, b.y + j * r); } g.stroke(); } }
    }
    for (const o of R.crates(T)) { const q = at(o.x, o.y, 2.4 + (L.g[Math.floor(o.y) * L.n + Math.floor(o.x)] ?? 2) / 2); if (q && q.d < 22) { g.font = `${Math.max(15, 26 - q.d * 0.5)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(LOOT[o.k].emoji, q.x, q.y); } }
    if (live && m) {
      const pts = R.arc(help ? 26 : 9); if (pts.length && (help || R.pow >= 0)) H.path(g, pts.slice(1).map((q) => { const o = at(...q); return o && o.d > 0.9 ? o : null; }), hot);
      if (V.lens > 0.02) { const r = H.lens(g, w, h, V.lens); const f = all.find((x) => x.seat === R.foe); if (f && V.scope) H.word(g, `${Math.round(Math.hypot(f.x - m.x, f.y - m.y))}칸`, w / 2, h / 2 + r * 0.82, 15, '#ffe066'); }
      const cy = Math.cos(m.yaw) * Math.cos(m.pit); const sy = Math.sin(m.yaw) * Math.cos(m.pit); const D = 11; const q = at(m.x + cy * D, m.y + sy * D, hz + 1.18 + Math.sin(m.pit) * D * (V.scope ? 0.22 : 0.4)); const x = V.scope ? w / 2 : q?.x ?? w / 2; const y = V.scope ? h / 2 : Math.max(h * 0.16, Math.min(h * 0.6, q?.y ?? h / 2)); H.sight(g, x, y, V.scope ? 24 : 21, R.pow < 0 ? -1 : R.pow / 100, 1 - Math.max(0, R.fireAt - R.T) / R.reload(), hot || V.ms - V.hot < 220);
    }
    V.pops = V.pops.filter((q) => V.ms - q.at < 1_000); for (const q of V.pops) { const a = (V.ms - q.at) / 1_000; const o = at(q.x, q.y, q.z + a * 0.9); if (!o) continue; g.globalAlpha = Math.min(1, (1 - a) * 2.4); H.word(g, q.ko ? `+${q.n}` : String(q.n), o.x, o.y, (q.ko ? 28 : 19 + Math.min(12, q.n * 0.22)) * (a < 0.12 ? 0.7 + a * 2.6 : 1), q.ko ? '#ffe066' : q.n >= 34 ? '#ffa94d' : '#ffffff'); g.globalAlpha = 1; }
    if (mine) { V.hits = V.hits.filter((q) => V.ms - q.at < 1_300); for (const q of V.hits) H.from(g, w / 2, h / 2, Math.min(w, h) * 0.3, wrap(m!.yaw - q.dir), 0.9 * (1 - (V.ms - q.at) / 1_300)); const last = V.hits[V.hits.length - 1]; if (last) H.edge(g, w, h, 0.85 * Math.max(0, 1 - (V.ms - last.at) / 620)); else if (!gone && st.phase === 'play' && mine.hp / mine.top < 0.3) H.edge(g, w, h, 0.32 + 0.14 * Math.sin(V.ms / 210)); if (R.T < R.potTo) H.edge(g, w, h, 0.5, '116,192,252'); const d = live ? R.danger(T) : null; if (d) H.from(g, w / 2, h / 2, Math.min(w, h) * 0.24, wrap(m!.yaw - d.dir), 0.55 + 0.35 * Math.sin(V.ms / 60), '255,224,102'); }
    if (st.phase !== 'ready' || clock() > -3_000) {
      const wide = w > h; const r = wide ? Math.min(50, h * 0.15) : Math.min(46, w * 0.12); const mx = w - r - 10; const my = 52 + r; V.radar.draw(g, mx, my, r, L, R.landNo, sc.look, { x: host.x, y: host.y, yaw: cam.yaw }, all.filter((x) => !x.dead && (x.side === mine?.side || V.ms - (V.mv.get(x.seat)?.seen ?? -1e9) < 1_600 || V.ms - (V.mv.get(x.seat)?.shot ?? -1e9) < 1_800)).map((x) => ({ x: x.x, y: x.y, c: colorOf(st, players, x.seat), me: x === host, a: x.a, dim: false })), R.crates(T));
      if (st.s.wind === 'on' && wayOf(st.way).wind) { const v = windAt(st.seed, T, st.way, true); H.wind(g, mx, my + r + 18, wrap(cam.yaw - Math.atan2(v.y, v.x)), Math.round(v.v * 2)); }
    }
    if (inIt && !gone && touch && st.phase === 'play') { if (V.pad >= 0) H.stick(g, V.ox, V.oy, V.dx, V.dy, 52, true); else H.stick(g, Math.max(66, w * 0.17), h - 78, 0, 0, 46, false); }
    V.cost = performance.now() - t0; now.current.onFrame?.(V.dt, V.cost, V.q);
  };

  const pickArm = (a: ArmId) => { setArm(a); M.clack(50); p.onAction({ type: 'pick', arm: a }); }; const go = () => { if (ready) return; setReady(true); M.power(); buzz(25); p.onAction({ type: 'pick', arm, go: true }); };
  const x = ARMS[st.phase === 'ready' ? arm : R.arm]; const order = rankOf(st).order; const team = st.s.side !== 'solo'; const sum = (i: number) => st.participants.reduce((a, y) => a + (st.side[y] === i ? (st.s.mode === 'last' ? st.left[y] ?? 0 : st.sc[y] ?? 0) : 0), 0); const last = st.s.mode === 'last';
  const bubbles = Object.entries(p.bubbles).filter(([y, m]) => y !== me && m?.text).slice(-2); const drive = inIt && !brb && st.phase === 'play' && hud.dead < 0 && !hud.out; const clockText = `${Math.floor(hud.left / 60)}:${String(hud.left % 60).padStart(2, '0')}`; const q = Math.max(0, Math.min(1, hud.hp / hud.top)); const picking = hud.pick && st.phase === 'ready' && inIt && !brb;
  return (
    <>
      <canvas class="tk-gl" ref={glRef} aria-hidden="true" />
      <Stage label={`탱크 싸움터. ${wayOf(st.way).name}`} class="tank" step={step} draw={draw} />
      <div class={`tk-touch${touch ? '' : ' mouse'}`} onPointerDown={(e) => pad(e as never, 'down')} onPointerMove={(e) => pad(e as never, 'move')} onPointerUp={(e) => pad(e as never, 'up')} onPointerCancel={(e) => pad(e as never, 'up')} onPointerLeave={() => { V.edge = 0; if (!touch) V.eye = -1; }} onContextMenu={(e) => e.preventDefault()} />
      {flat && st.phase !== 'result' && <div class="kt-tip">이 폰은 3D 그림을 못 그려요<br /><small>크롬이나 사파리를 새로 고친 뒤 다시 열어 보세요</small></div>}
      {!picking && <div class="tk-top">
        <span class={`tk-time${hud.live && hud.left <= 10 ? ' hot' : ''}`} role="timer">{hud.live ? clockText : '준비'}</span>
        {team ? <span class="tk-teams">{[0, 1].map((i) => <b key={i} style={{ '--c': SIDES[i] }} class={st.side[me] === i ? 'me' : ''}>{sideName(st.s, i)} {last ? `♥${sum(i)}` : sum(i)}</b>)}</span> : inIt && <span class="tk-mine">{last ? '♥'.repeat(Math.max(0, hud.lives)) || '끝' : `${st.sc[me] ?? 0}점`}</span>}
        <button class="chip ghost tk-help" onClick={p.onHelp} aria-label="규칙 보기">?</button>
      </div>}
      {!picking && inIt && <div class={`tk-hp${q <= 0.3 ? ' low' : ''}${hud.pot ? ' pot' : ''}`} role="img" aria-label={`내 힘 ${hud.hp}`}><i style={{ width: `${q * 100}%` }} /><b>{x.emoji} {hud.hp}</b></div>}
      {!picking && <ol class={`tk-list${st.participants.length > 5 ? ' many' : ''}`} aria-label="순위">{order.map((y) => players[y] && <li key={y} id={`seat-${y}`} class={`${y === me ? 'me' : ''}${st.dead[y] !== undefined || st.out[y] !== undefined ? ' off' : ''}`} style={{ '--c': colorOf(st, players, y) }}><span class="seat-avatar"><Face face={players[y].avatar.face} /></span><b>{p.away[y] ? '💤' : last ? `♥${st.left[y] ?? 0}` : st.sc[y] ?? 0}</b></li>)}</ol>}
      {!picking && hud.feed && <ul class="tk-feed" aria-live="polite">{hud.feed.split(' ').map((f, i) => { const [by, to, sunk] = f.split('>'); return <li key={`${f}${i}`}>{by && players[by] && <><Face face={players[by].avatar.face} /><b>{nm(by)}</b></>}<i>{sunk === '1' ? '🌊' : '💥'}</i>{players[to] && <Face face={players[to].avatar.face} />}<b>{nm(to)}</b></li>; })}</ul>}
      {hud.big && !picking && <div class="kt-big tk-big" key={hud.big} aria-live="assertive">{hud.big}</div>}
      {hud.note && !picking && <div class={`kt-note tk-note${hud.good ? ' ok' : ''}`} key={hud.note} role="status">{hud.note}</div>}
      {bubbles.length > 0 && !picking && <div class="kt-talk tk-talk">{bubbles.map(([y, m]) => <div key={y}>{players[y] && <Face face={players[y].avatar.face} />} {m.text}</div>)}</div>}
      {picking && <Garage {...p} pics={pics} arm={arm} ready={ready} left={hud.start} onArm={pickArm} onGo={go} />}
      {st.phase === 'ready' && !picking && inIt && <div class="kt-tip tk-tip"><b>{x.emoji} {x.name}</b><small>{touch ? '왼쪽을 밀어 움직이고, 오른쪽을 밀어 둘러봐요' : 'WASD 로 움직이고 마우스로 겨눠요'}<br />{touch ? '🔥 꾹 눌렀다 놓으면 쏴요' : '왼쪽 단추를 꾹 눌렀다 놓으면 쏴요'}</small></div>}
      {drive && hud.live && !hud.back && hud.left < st.s.time - 3 && <div class="kt-tip low tk-low">{touch ? '왼쪽을 누른 채 밀어 보세요' : 'W A S D 로 움직여요'}</div>}
      {hud.dead >= 0 && !hud.out && !brb && st.phase === 'play' && <div class="tk-dead" role="status"><b>{V.sunk ? '퐁당! 물에 빠졌어요' : V.killer ? `${nm(V.killer)}에게 당했어요` : '앗, 쓰러졌어요'}</b><small>{hud.dead > 0 ? `${hud.dead}초 뒤에 다시 나와요` : '곧 나와요…'}{last ? ` · 남은 목숨 ${hud.lives}` : ''}</small><div class="tk-mini">{ARM_IDS.map((a) => <button key={a} class={(st.want[me] ?? R.arm) === a ? 'on' : ''} aria-label={`${ARMS[a].name}로 바꾸기`} aria-pressed={(st.want[me] ?? R.arm) === a} onClick={() => pickArm(a)}>{pics[a] ? <img src={pics[a]} alt="" /> : <i>{ARMS[a].emoji}</i>}<small>{ARMS[a].name}</small></button>)}</div></div>}
      {hud.out && st.phase === 'play' && <div class="kt-tip low tk-low">👀 {nm(V.watch)}의 눈으로 구경해요</div>}
      {!inIt && <div class="kt-tip low tk-low">다음 판부터 같이 싸워요</div>}
      {brb && <div class="kt-tip low tk-low">🚽 쉬는 동안 NPC가 몰고 있어요</div>}
      {drive && (
        <div class="tk-btns">
          {(hud.rush > 0 || hud.shots > 0) && <div class="tk-buff">{hud.rush > 0 && <span>⚙️ {hud.rush}</span>}{hud.shots > 0 && <span>💥 {hud.shots}</span>}</div>}
          <button ref={spRef} class={`tk-sp${hud.sp > 0 ? '' : ' on'}`} onPointerDown={(e) => { e.preventDefault(); special(); }} aria-label={`특기 ${x.special.name}${hud.sp > 0 ? ` ${hud.sp}초 뒤` : ''}`}><i>{x.special.emoji}</i><small>{hud.sp > 0 ? hud.sp : x.special.name}</small></button>
          <button class={`tk-eye${hud.scope ? ' on' : ''}`} onPointerDown={(e) => { e.preventDefault(); sight(); }} aria-pressed={hud.scope} aria-label="조준경"><i>🔭</i><small>{hud.scope ? '돌아가기' : '조준경'}</small></button>
          <button class={`tk-fire${down ? ' on' : ''}`} onPointerDown={(e) => trig(e as never, 'down')} onPointerMove={(e) => trig(e as never, 'move')} onPointerUp={(e) => trig(e as never, 'up')} onPointerCancel={(e) => trig(e as never, 'off')} onContextMenu={(e) => e.preventDefault()} aria-label="쏘기. 꾹 눌렀다 놓기"><i>🔥</i><small>꾹 쏘기</small></button>
        </div>
      )}
    </>
  );
}

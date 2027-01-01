// 🏰 거대 대장 토벌 화면. 셈은 engine/raid (내 폰이 굴리는 RaidRun), 3D 그림은 ui/raid/scene.ts, 손과 조준점은 쿵쾅 탱크의 것(ui/tank), 소리는 sound/raidSound.ts.
// 위에는 대장의 갑옷과 모두의 하트, 왼쪽에는 식구들, 아래에는 쿵쾅 탱크와 같은 단추. 갑옷을 다 벗기면 🔥 하나만 커다랗게 남는다.
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { ARMS, ARM_IDS, LOOT, type ArmId } from '../engine/tank/arms';
import { clear, wayOf } from '../engine/tank/land';
import { raceNo } from '../engine/tank';
import { AID_MS, ALL_MS, ALONE_MS, FILL_MS, PRAISE, SMASH_MS, STATS, bossOf, dealFor, plateOf, praiseOf, starsOf, type RaidAction, type RaidView } from '../engine/raid';
import { MOVES, standAt } from '../engine/raid/acts';
import { BOSSES } from '../engine/raid/boss';
import { SUPERS, traitOf } from '../engine/raid/deal';
import { RaidRun, type RaidEvent } from '../engine/raid/run';
import { eul, iga, roOf } from '../engine/josa';
import type { ChatMsg, Player } from '../net/room';
import type { LiveLink, OpenLive } from '../net/live';
import { buzz } from '../sound/sfx';
import * as M from '../sound/miniSound';
import * as S from '../sound/tankSound';
import * as RS from '../sound/raidSound';
import { Avatar, Face } from './Avatar';
import { paintFace } from './faces';
import { FinalExtra } from './FinalBoard';
import { GameLabel } from './GameIcon';
import { HelpSheet } from './HelpSheet';
import { fullFx } from './Moments';
import { Gauge, lookOf, type Lv } from './gfx';
import { WinPlate } from './WinShow';
import { setClock, untilServer } from './mini/common';
import { isStopped, playNow } from './mini/playClock';
import { Stage } from './mini/Stage';
import { NPC_COLORS } from './kart/kartArt';
import { RaidScene } from './raid/scene';
import { rideOn, type Cam, type Mover } from './tank/scene';
import { hex, openGL } from './tank/gl';
import { newHands, useHands } from './tank/hands';
import * as H from './tank/hud';

const TAU = Math.PI * 2; const wrap = (a: number) => a - TAU * Math.round(a / TAU);
export function rulesText(): string[] {
  return [
    '온 가족이 한편이에요. 장난감 탱크를 몰고 커다란 대장 하나를 같이 쓰러뜨려요.',
    '빛나는 갑옷 조각을 쏘면 벗겨져요. 한 겹을 다 벗기면 대장이 주저앉아요. 그때는 더 아파요!',
    '갑옷 세 겹을 다 벗기면 마지막 한 방! 다 같이 🔥를 꾹 누르고 있다가, 신호가 오면 같이 놓아요.',
    '바닥이 빨개지면 곧 아픈 자리예요. 얼른 나와요. 물결이 올 때는 초록 틈에 서면 안 맞아요.',
    '벽 뒤에 숨으면 불과 광선을 막아 줘요. 내려찍기와 돌진은 벽도 부숴요.',
    '힘이 다하면 탱크가 뒤집혀요. 식구가 곁에 가면 금방 일어나요. 아무도 안 오면 모두의 하트를 하나 써요.',
    '하트가 없는데 모두 뒤집히거나 6분이 지나면 대장이 돌아가요.',
    '보라색 태엽이 돌면 대장이 거의 안 아파요. 태엽부터 부숴요.',
    '반짝이는 로망 상자를 밟으면 용이나 번개, 별똥별, 얼음이 우리를 도와줘요.',
    '👈 왼쪽을 밀면 움직이고, 오른쪽을 밀면 둘러봐요. 🔥 꾹 눌렀다 놓으면 쏴요. 톡 누르면 어림잡아 쏴요.',
    '떨어지는 상자: ' + (['heal', 'wind', 'big'] as const).map((k) => `${LOOT[k].emoji} ${LOOT[k].name}`).join(' · '),
    '별 셋: 하트를 반 넘게 남기고 이기기. 별 둘: 이기기. 별 하나: 갑옷 두 겹 벗기기.',
    '컴퓨터: WASD 로 움직이고 마우스로 겨눠요. 왼쪽 단추는 쏘기, 오른쪽 단추는 조준경, E 는 특기.',
  ];
}
const Stars = (p: { n: number; big?: boolean }) => <span class={`bs-stars${p.big ? ' big' : ''}`} role="img" aria-label={`별 ${p.n}개`}>{[0, 1, 2].map((i) => <i key={i} class={i < p.n ? 'on' : ''} style={{ '--i': i }}>★</i>)}</span>;
interface Hud { live: boolean; left: number; hp: number; top: number; big: string; note: string; kind: string; dead: number; aid: number; sp: number; rush: number; shots: number; pot: boolean; scope: boolean; pick: boolean; start: number; back: boolean; bars: string; pods: number; fin: '' | 'hold' | 'held' | 'let' | 'fly' | 'done'; crew: string }
const HUD0: Hud = { live: false, left: 0, hp: 100, top: 100, big: '', note: '', kind: '', dead: -1, aid: 0, sp: 0, rush: 0, shots: 0, pot: false, scope: false, pick: true, start: 14, back: false, bars: '', pods: 0, fin: '', crew: '' };

export function RaidGame(props: {
  state: RaidView | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: RaidAction) => void;
  onAgain: () => void;
  onLobby: () => void;
  /** 화면 시계 (폰 하나 모드 · 미리보기). 없으면 서버 시각 */
  clock?: () => number;
  /** 폰끼리 자리를 바로 나누는 길 (온라인만) */
  live?: OpenLive;
  /** 미리보기에서 빠르기를 잴 때 */
  onFrame?: (dt: number, cost: number, lv: Lv, q: number) => void;
}) {
  setClock(props.clock); const { state: st } = props; const [help, setHelp] = useState(false);
  if (!st || st.game !== 'raid') return <div class="center hint">게임을 준비하고 있어요…</div>;
  if (st.phase === 'final') return <TeamBoard {...props} st={st} />;
  if (st.phase === 'wait') return <div class="dice-game fit-game tk rd"><div class="target-box"><div class="cup">🏰</div><div>한 명이라도 앉으면 시작해요</div></div></div>;
  return (
    <div class={`dice-game fit-game tk rd ${st.way}`}>
      <Battle key={`${raceNo(st as never)}`} {...props} st={st} onHelp={() => setHelp(true)} />
      {st.phase === 'result' && <Closed {...props} st={st} />}
      {help && <HelpSheet title="🏰 거대 대장 토벌" lines={rulesText()} onClose={() => setHelp(false)} />}
    </div>
  );
}
type P = Parameters<typeof RaidGame>[0] & { st: RaidView };
const colorOf = (st: RaidView, players: Record<string, Player>, seat: string): string => (players[seat]?.isNpc ? NPC_COLORS[Math.max(0, st.participants.indexOf(seat)) % NPC_COLORS.length] : players[seat]?.color ?? '#adb5bd');
const minutes = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const FAME = ['다음에는 꼭!', '갑옷을 두 겹이나!', '대장을 물리쳤다!', '완벽한 토벌대!'];

// ═══ 끝 ═══
function Closed({ st }: P) {
  const b = BOSSES[bossOf(st)]; const n = starsOf(st); const won = !!st.over?.won;
  return (
    <div class="kt-result bs-closed rd-closed" role="status">
      <h2>{won ? `${b.emoji} ${eul(b.name)} 물리쳤다!` : `${iga(b.name)} 돌아갔어요`}</h2><Stars n={n} big />
      <ul><li>걸린 때 <b>{minutes(st.secs)}</b></li><li>벗긴 갑옷 <b>{Math.min(3, st.layer)}/3겹</b></li><li>남은 하트 <b>{st.spare}/{st.spare0}</b></li></ul>
      <p class="bs-more">{won ? (n < 3 ? '하트를 반 넘게 남기면 별 셋!' : b.bye) : '갑옷이 빛나는 데를 노리고, 뒤집힌 식구를 먼저 일으켜 보세요'}</p>
      <WinPlate />
    </div>
  );
}
function TeamBoard(p: P) {
  const { st, players, names, mySeat } = p; const extra = useContext(FinalExtra); const b = BOSSES[bossOf(st)]; const n = starsOf(st); const seats = Object.keys(st.did).filter((x) => players[x]).sort((x, y) => (st.did[y]?.[0] ?? 0) - (st.did[x]?.[0] ?? 0)); const pr = praiseOf(st.did, seats);
  return (
    <div class="dice-game final fb bs-final">
      <div class="fb-scroll">
        <div class="fb-left">
          <h2 class="fb-title"><GameLabel text="🏰 거대 대장 토벌" /> 끝!</h2>
          <div class="bs-fame"><small>{b.emoji} {b.name}</small><b>{FAME[n]}</b><Stars n={n} /><span>{minutes(st.secs)} · 갑옷 {Math.min(3, st.layer)}/3겹 · 하트 {st.spare}/{st.spare0}</span></div>
          <ol class="ranking bs-praise">{seats.map((x) => { const q = pr[x]; const a = PRAISE[q?.stat ?? 'dmg']; const d = st.did[x] ?? []; const more = [d[STATS.indexOf('crack')] ? `갑옷 ${d[1]}` : '', d[STATS.indexOf('aid')] ? `일으킴 ${d[2]}` : ''].filter(Boolean).join(' · '); return <li key={x} id={`seat-${x}`} class={x === mySeat ? 'mine' : ''}><Avatar avatar={players[x].avatar} size={40} ring={colorOf(st, players, x)} /><span class="fb-name"><b>{names[x]}{x === mySeat && <span class="me-tag">나</span>}</b><small>때림 {(d[0] ?? 0).toLocaleString('ko-KR')}{more && ` · ${more}`}</small></span><span class="bs-tag">{a.emoji} {a.title}</span></li>; })}</ol>
        </div>
        {extra && <div class="fb-right">{extra}</div>}
      </div>
      {p.isHost ? <div class="actions fb-act"><button class="btn ghost" onClick={p.onLobby}>대기실로</button><button class="btn primary huge" onClick={p.onAgain}>🔁 한 번 더</button></div> : <p class="hint fb-act">방장이 다음 판을 고르고 있어요</p>}
    </div>
  );
}

// ═══ 고르기 ═══ 오늘의 대장과 버릇을 보여 주고 탱크를 고른다
function Muster(p: P & { pics: Partial<Record<ArmId, string>>; boss: string; arm: ArmId; ready: boolean; left: number; onArm: (a: ArmId) => void; onGo: () => void }) {
  const { st, players } = p; const b = BOSSES[bossOf(st)]; const t = traitOf(dealFor(st).trait); const w = wayOf(st.way); const x = ARMS[p.arm]; const others = st.participants.filter((y) => y !== p.mySeat);
  return (
    <div class="tk-pick rd-pick">
      <header class="rd-foe">{p.boss ? <img src={p.boss} alt="" /> : <i>{b.emoji}</i>}<div><small>오늘의 대장 · {w.emoji} {w.name}</small><h2>{b.name}</h2><p>{b.line}</p><p class="rd-trait">{t.emoji} <b>{t.name}</b> {t.text}</p></div><span class="tk-left" role="timer">{p.left}</span></header>
      <div class="tk-cards" role="radiogroup" aria-label="탱크">{ARM_IDS.map((a) => <button key={a} role="radio" aria-checked={a === p.arm} class={a === p.arm ? 'on' : ''} onClick={() => p.onArm(a)}>{p.pics[a] ? <img src={p.pics[a]} alt="" /> : <i>{ARMS[a].emoji}</i>}<b>{ARMS[a].name}</b><span class="tk-who">{others.filter((y) => st.arm[y] === a).map((y) => players[y] && <Face key={y} face={players[y].avatar.face} />)}</span></button>)}</div>
      <div class="tk-info"><p><b>{x.name}</b> {x.text}</p><p class="sp"><i>{x.special.emoji}</i><span><b>{x.special.name}</b> {x.special.text}</span></p></div>
      <button class="btn primary tk-go" disabled={p.ready} onClick={p.onGo}>{p.ready ? '곧 시작해요…' : `${x.name}${roOf(x.name)} 출동!`}</button>
    </div>
  );
}

// ═══ 싸움 ═══
interface Pop { x: number; y: number; z: number; n: number; at: number; full: boolean }
type Rider = Mover & { hp: number };
function Battle(p: P & { onHelp: () => void }) {
  const { st, players, names, mySeat: me } = p; const now = useRef(p); now.current = p; const T0 = useRef(0); T0.current = playNow() + untilServer(st.goAt); const zero = useRef(T0.current);
  // 모두 골라서 시작이 당겨지면 시계도 따라간다. 싸우는 동안은 흔들리지 않게 그대로 둔다
  const goAt = useRef(st.goAt); if (goAt.current !== st.goAt) { goAt.current = st.goAt; zero.current = T0.current; } const clock = () => playNow() - zero.current;
  const link = useRef<LiveLink | null>(null); const run = useRef<RaidRun>(null as never);
  run.current ??= new RaidRun(me, st, { act: (a) => now.current.onAction(a), send: (l) => link.current?.send(l), fast: () => link.current?.fast() ?? false }, clock()); const R = run.current;
  const V = useRef({ ...newHands(), ms: 0, shown: -1e9, sc: null as RaidScene | null, G: null as Gauge | null, big: '', bigAt: -1e9, note: '', noteAt: -1e9, kind: '', count: 4, left: 999, lens: 0, mv: new Map<string, Rider>(), pops: [] as Pop[], hot: 0, shake: 0, hurtAt: -1e9, deadAt: -1e9, deadYaw: 0, x: 0, y: 0, z: 0, warnAt: -1e9, wyaw: 0, faces: null as HTMLCanvasElement | null, faceKey: '', faceOk: false, faceAt: -1e9, radar: new H.Radar(), dt: 16, sig: '', smashed: false, gatherAt: -1e9, roared: false, told: new Set<string>(), aidAt: -1e9 }).current;
  const gauge = (): Gauge => { const look = lookOf(); return V.G?.look === look ? V.G : (V.G = new Gauge(look)); };
  const [hud, setHud] = useState<Hud>(HUD0); const [pics, setPics] = useState<Partial<Record<ArmId, string>>>({}); const [pic, setPic] = useState(''); const [flat, setFlat] = useState(false); const [arm, setArm] = useState<ArmId>(st.want[me] ?? 'can'); const [ready, setReady] = useState(!!st.set[me]);
  const glRef = useRef<HTMLCanvasElement>(null); const spRef = useRef<HTMLButtonElement>(null); const brb = !!players[me]?.brb; const inIt = st.participants.includes(me); const deal = dealFor(st); const boss = BOSSES[deal.boss];
  const big = (text: string) => { V.big = text; V.bigAt = V.ms; }; /** kind: '' 나쁜 일 · ok 좋은 일 · way 어떻게 피하나 */ const note = (text: string, kind = '') => { V.note = text; V.noteAt = V.ms; V.kind = kind; }; const once = (k: string, text: string, kind = 'ok') => { if (V.told.has(k)) return; V.told.add(k); note(text, kind); }; const nm = (x: string) => names[x] ?? '누군가';

  useEffect(() => { link.current = p.live?.((seat, line) => R.hear(seat, line, clock())) ?? null; return () => link.current?.stop(); }, []);
  useEffect(() => { R.sync(st as never, clock()); }, [st]);
  useEffect(() => { R.sleep(brb); }, [brb]);
  // 3D 그림판
  useEffect(() => {
    const c = glRef.current; if (!c) return; const open = () => {
      const painter = openGL(c, gauge().spec.smooth); if (!painter) { setFlat(true); return; } const sc = new RaidScene(painter, R, gauge().spec); V.sc = sc; V.faceOk = false; V.faceAt = -1e9;
      if (st.phase === 'ready' && T0.current - playNow() > 1_000) try {
        const o = document.createElement('canvas'); const g = o.getContext('2d'); if (g) { const snap = (w: number, h: number, f: () => void) => { o.width = c.width = w; o.height = c.height = h; f(); g.drawImage(c, 0, 0); return o.toDataURL('image/png'); }; setPic(snap(360, 360, () => sc.bossPic(360, 360))); const col = hex(colorOf(st, players, me)); const list: Partial<Record<ArmId, string>> = {}; for (const a of ARM_IDS) list[a] = snap(220, 160, () => sc.portrait(a, 220, 160, col, [hex('#a5d8ff'), hex('#fff3bf')])); setPics(list); }
      } catch { /* 사진 없이도 고를 수 있다 */ }
    };
    open(); const lost = (e: Event) => { e.preventDefault(); V.sc = null; }; const back = () => open(); c.addEventListener('webglcontextlost', lost); c.addEventListener('webglcontextrestored', back);
    return () => { c.removeEventListener('webglcontextlost', lost); c.removeEventListener('webglcontextrestored', back); const s = V.sc; V.sc = null; s?.p.free(); };
  }, []);
  const { hands, spin, down, setDown, touch, sight, special, pad, trig } = useHands(R, V, () => st.phase === 'play', () => hud.pick);

  // ── 일어난 일 ──
  const near = (x: number, y: number) => 1 / (1 + ((x - V.x) ** 2 + (y - V.y) ** 2) / 130); const quake = (k: number, x: number, y: number) => { V.shake = Math.max(V.shake, k * (0.35 + near(x, y))); };
  const say = (list: RaidEvent[]) => {
    const sc = V.sc; const T = R.T; for (const e of list) switch (e.k) {
      case 'fire': { const mine = e.by === me; const a = st.arm[e.by]; sc?.puff(e.x, e.y, e.z, e.yaw, e.big > 0 || a === 'pot'); S.cannon(e.big > 0 || a === 'pot' ? 2 : a === 'frog' || a === 'hog' ? 1 : 0, mine ? 1 : near(e.x, e.y) * 0.55); const m = V.mv.get(e.by); if (m) m.kick = 1; if (mine) { V.shake = Math.max(V.shake, 4); buzz(30); } break; }
      case 'boom': { const water = e.on === '~'; sc?.boom(e.x, e.y, e.z, e.r, water, e.dug > 0); const k = near(e.x, e.y); if (water) S.splash(k); else S.boom(e.r, k * 0.7, e.dug > 0); break; }
      case 'crack': { const id = R.rv.layer * 10 + e.plate; sc?.chips(e.x, e.y, e.z, e.full); if (sc) { sc.hitAt = sc.t; if (e.plate >= 0 && e.full) sc.hitPlate.set(id, sc.t); } if (e.mine) { V.pops.push({ x: e.x, y: e.y, z: e.z + 0.4, n: e.n, at: V.ms, full: e.full }); RS.clang(e.full); buzz(e.full ? 18 : 8); V.hot = V.ms; if (!e.full && e.plate >= 0) once('graze', '빛나는 갑옷을 맞히면 훨씬 아파요', 'way'); } break; }
      case 'warn': { const a = e.act; const v = MOVES[a.k]; if (v.name) { RS.warn(a.k); note(`${v.name}! ${v.hint ?? ''}`, 'way'); } if (a.k === 'roar' || a.k === 'enter') RS.roar(deal.boss); if (a.k === 'walk') RS.stomp(0.1); if (a.k === 'enter') { V.shake = 12; } break; }
      case 'zone': { const z = e.z; if (z.k === 'beam') RS.beam(); else if (z.k === 'cone') RS.flame(); else if (z.k === 'rush' || z.k === 'pull') RS.whoosh(); else if (z.k === 'blast' || z.k === 'wave' || z.k === 'fan' || (z.k === 'line' && z.id.endsWith('.0'))) { const small = z.act === 'bombs' || z.act === 'rain'; if (z.k !== 'wave' || z.act === 'stomp') { RS.stomp(small ? 0.2 : 0.9); quake(small ? 5 : 14, z.x, z.y); } if (z.k === 'blast' && z.act !== 'spin' && z.act !== 'stomp') sc?.boom(z.x, z.y, 2, z.r * 0.8, false, true); } if (z.act === 'spin' && z.k === 'blast' && !z.ri) once(`in${z.id}`, '이번에는 안쪽으로 뛰어들어요!', 'way'); break; }
      case 'slap': S.ouch(); buzz([50, 30, 50]); V.shake = Math.max(V.shake, 8 + e.n * 0.2); V.hurtAt = V.ms; { const m = V.mv.get(me); if (m) m.flash = 1; } break;
      case 'broke': { sc?.pop(e.plate, T); RS.plate(); buzz([20, 20, 40]); quake(8, V.x, V.y); const q = plateOf(st, e.plate); note(e.by === me ? `내가 ${eul(q?.name ?? '갑옷')} 벗겼다!` : `${iga(q?.name ?? '갑옷')} 벗겨졌다!`, 'ok'); break; }
      case 'layer': if (e.n < 3) { RS.layer(e.n); big(e.n === 1 ? '한 겹 벗겼다!' : '두 겹 벗겼다!'); note('주저앉았어요! 지금 마구 쏴요', 'ok'); buzz([40, 30, 90]); V.shake = 14; } break;
      case 'pods': RS.pods(); note('태엽이 대장을 지켜요. 보라색 태엽부터 부숴요!', 'way'); break; case 'podko': RS.podDown(); sc?.boom(e.x, e.y, 3, 1.8, false, false); sc?.star(e.x, e.y, 3.4, ['#ffd43b', '#d0bfff', '#7a5cff'], 22); break;
      case 'gift': RS.gift(); note('로망 상자가 떨어졌어요. 먼저 밟아 봐요!', 'ok'); break;
      case 'call': { const c = R.rv.calls.find((x) => x.id === e.id); if (!c) break; const q = SUPERS[c.k]; RS.call(c.k); big(`${q.emoji} ${q.name}!`); note(c.by === me ? '내가 불렀다!' : `${iga(nm(c.by))} 불렀어요!`, 'ok'); buzz([30, 40, 90]); break; }
      case 'up': RS.rescue(); if (e.seat !== me) { const v = R.seen(T).find((x) => x.seat === e.seat); if (v) sc?.star(v.x, v.y, v.z + 0.8, ['#8ce99a', '#ffffff', '#ffe066'], 16); note(`${iga(nm(e.seat))} 일어났어요!`, 'ok'); } break;
      case 'down': if (e.seat !== me) { M.bad(); if (!R.rv.fin) note(`${iga(nm(e.seat))} 뒤집혔어요. 곁에 가면 일어나요!`); } break;
      case 'fin': big('마지막 한 방!'); RS.layer(3); buzz([60, 40, 120]); V.scope = false; V.shake = 16; break; case 'filled': RS.brim(); buzz([20, 20, 20, 20, 60]); break; case 'blow': RS.launch(); big('발사!!'); break; case 'over': if (!e.won) { RS.roar(deal.boss); big('다음에 또 봐요'); } break;
      case 'dead': S.down(); buzz([90, 40, 120]); V.deadAt = V.ms; V.deadYaw = R.me?.yaw ?? 0; V.scope = false; setDown(false); break;
      case 'born': if (T > 2_000 && !R.rv.fin) { M.shieldOn(); note('다시 일어났어요! 잠깐은 안 맞아요', 'ok'); if (R.me) sc?.star(R.me.x, R.me.y, V.z + 0.6, ['#8ce99a', '#ffffff', '#ffe066'], 18); } break; case 'back': note('다시 내가 몰아요', 'ok'); break;
      case 'loot': M.gotIt(); buzz(25); note(`${LOOT[e.l].emoji} ${LOOT[e.l].name}! ${LOOT[e.l].text}`, 'ok'); if (R.me) sc?.star(R.me.x, R.me.y, V.z + 0.5, ['#ffe066', '#ffffff', '#8ce99a'], 14); break;
      case 'splash': if (R.me) { S.splash(1); sc?.boom(R.me.x, R.me.y, 1, 1, true, false); note('물에 빠졌어요! 어서 나와요'); } break; case 'hop': M.hop(); break; case 'pot': M.shieldOn(); break; case 'wall': M.putBox(true); M.thud(); buzz(25); break;
      case 'full': S.full(); buzz(12); break; case 'ready': S.loaded(); break; case 'blocked': M.shieldPop(); buzz(20); if (ARMS[R.arm].special.kind === 'wall' && R.T >= R.potTo) note('여기에는 벽을 못 세워요'); break;
    }
  };

  const step = (dt: number) => {
    V.ms += dt; V.dt = dt; const T = clock(); const live = !isStopped(); const c = Math.ceil(-T / 1000); const v = R.rv; const f = v.fin;
    if (T < 0 && c <= 3 && c < V.count) { V.count = c; M.count(c); big(String(c)); } else if (T >= 0 && V.count > 0) { V.count = 0; if (T < 1_500) { big(`${boss.name}!`); buzz(60); } }
    const sec = Math.ceil(Math.max(0, (st.endAt - st.goAt - T) / 1000)); if (st.phase === 'play' && !f && sec === 60 && V.left > 60) { big('1분 남았어요!'); M.rushBell(); } if (st.phase === 'play' && !f && sec <= 5 && sec > 0 && sec < V.left) M.hurry(sec); V.left = sec;
    if (live) { spin(dt); hands(); if (f) R.go = { x: 0, y: 0 }; R.step(T); }
    // 마지막 한 방: 힘이 모이는 소리 · 맞는 순간
    if (f && live) { if (!f.fire && T > f.t && V.ms - V.gatherAt > 260) { const on = Object.keys(f.on).length / Math.max(1, v.participants.length); if (on > 0 && (!f.full || T < f.full)) { V.gatherAt = V.ms; RS.gather(f.full ? 1 : on * 0.8); V.shake = Math.max(V.shake, 3 + on * 4); } } if (f.fire && T >= f.fire + SMASH_MS && !V.smashed) { V.smashed = true; if (T < f.fire + SMASH_MS + 1_500) { V.sc?.smash(T); RS.smash(); V.shake = 26; buzz([120, 40, 200]); big('콰아앙!!'); } } }
    const all = R.seen(Math.max(0, T)); const mine = all.find((x) => x.seat === me);
    for (const x of all) { let m = V.mv.get(x.seat); if (!m) { m = { face: v.participants.indexOf(x.seat), color: hex(colorOf(v, players, x.seat)), kick: 0, flash: 0, bob: 0, pitch: 0, roll: 0, z: x.z, deadAt: -1e9, hp: x.hp }; V.mv.set(x.seat, m); } rideOn(m, x, R.land, dt); if (x.dead) { if (m.hp > 0) { m.hp = 0; m.deadAt = V.sc?.t ?? 0; if (T > 0) V.sc?.boom(x.x, x.y, x.z + 0.3, 1.5, false, false); } } else m.hp = Math.max(1, x.hp); }
    if (mine) { V.x = mine.x; V.y = mine.y; V.z = V.mv.get(me)!.z; } if (R.events.length) { const l = R.events as RaidEvent[]; R.events = []; say(l); }
    V.shake = Math.max(0, V.shake - dt * 0.024); V.lens += ((V.scope ? 1 : 0) - V.lens) * Math.min(1, dt / 70); const dg = live && st.phase === 'play' && T > 0 ? R.threat(T) : -1; if (dg >= 0 && V.ms - V.warnAt > 800) { V.warnAt = V.ms; M.siren(); }
    const s = spRef.current; if (s) { const rest = ARMS[R.arm].special.rest; const q = Math.max(0, Math.min(1, 1 - (R.spAt - T) / rest)).toFixed(2); if (V.sig !== q) { V.sig = q; s.style.setProperty('--q', q); } }
    if (V.ms - V.shown > 100) {
      V.shown = V.ms; const lv = R.live(); const dead = inIt && st.phase === 'play' && !R.alive && !f; const deadT = v.dead[me] ?? T; const alone = v.participants.every((x) => v.dead[x] !== undefined); const on = f?.on[me] !== undefined || R.held;
      const h: Hud = { live: T > 0, left: sec, hp: Math.round(R.hp), top: ARMS[R.arm].hp, big: V.ms - V.bigAt < 1_150 ? V.big : '', note: V.ms - V.noteAt < 2_100 ? V.note : '', kind: V.kind, dead: dead ? Math.max(0, Math.ceil((deadT + (alone ? ALL_MS : ALONE_MS) - T) / 1000)) : -1, aid: dead ? Math.round(Math.min(1, (v.aid[me] ?? 0) / AID_MS) * 20) : 0, sp: Math.max(0, Math.ceil((R.spAt - T) / 1000)), rush: Math.max(0, Math.ceil((R.rushTo - T) / 1000)), shots: R.big, pot: T < R.potTo, scope: V.scope, pick: st.phase === 'ready' && T < -3_200 + (ready ? -200 : 700), start: Math.max(0, c), back: V.moved, bars: lv.plates.map((q, i) => Math.ceil((q / Math.max(1, lv.top[i])) * 50)).join(' '), pods: lv.pods.filter((x) => x.hp > 0 && T >= x.t).length, fin: !f || T < f.t ? '' : f.fire ? (T > f.fire + SMASH_MS ? 'done' : 'fly') : f.full && T >= f.full ? 'let' : on ? 'held' : 'hold', crew: f ? v.participants.map((x) => ((f.full && T >= f.full ? f.off[x] !== undefined : f.on[x] !== undefined || (x === me && R.held)) ? 1 : 0)).join('') : '' };
      setHud((o) => ((Object.keys(h) as (keyof Hud)[]).every((x) => o[x] === h[x]) ? o : h));
    }
  };

  const faces = (sc: RaidScene) => {
    const key = R.rv.participants.join(); if (key !== V.faceKey) { V.faceKey = key; V.faceOk = false; V.faceAt = -1e9; } if (V.faceOk || V.ms - V.faceAt < 300) return; V.faceAt = V.ms; const c = (V.faces ??= document.createElement('canvas')); c.width = 512; c.height = 256; const g = c.getContext('2d'); if (!g) { V.faceOk = true; return; } let ok = true; R.rv.participants.forEach((x, i) => { const cx = (i % 4) * 128 + 64; const cy = Math.floor(i / 4) * 128 + 64; g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 57, 0, TAU); g.fill(); ok = paintFace(g, now.current.players[x]?.avatar.face ?? '🙂', cx, cy, 108) && ok; }); sc.p.setFaces(c); V.faceOk = ok || V.ms > 12_000;
  };
  const draw = (g: H.G, w: number, h: number) => {
    const t0 = performance.now(); const T = Math.max(0, clock()); const v = R.rv; const all = R.seen(T); const mine = all.find((x) => x.seat === me); const c = glRef.current; const sc = V.sc; const lively = fullFx(); if (!sc || !c) return;
    const G = gauge(); G.frame(V.dt); if (sc.spec !== G.spec) sc.setSpec(G.spec); const k = Math.min(window.devicePixelRatio || 1, G.spec.dots) * G.q; const W = Math.max(2, Math.round(w * k)); const Hh = Math.max(2, Math.round(h * k)); if (c.width !== W || c.height !== Hh) { c.width = W; c.height = Hh; } faces(sc);
    // 눈: 싸울 때는 탱크 뒤, 마지막 한 방에는 옆으로 돌아가며 멀리서
    const m = R.me; const f = v.fin; const at0 = standAt(v.acts, T); const host = mine ?? all.find((x) => x.seat === V.watch && !x.dead) ?? all.find((x) => !x.dead) ?? all[0]; if (!host) return; V.watch = host.seat; const gone = !mine || mine.dead; const hz = V.mv.get(host.seat)?.z ?? host.z; let cam: Cam;
    if ((f && T > f.t) || v.over) { const u = f ? (T - f.t) / 1000 : 0; const a = Math.atan2(host.y - at0.y, host.x - at0.x) + 0.55 + u * 0.035; const tall = h > w; const D = f?.fire && T > f.fire + SMASH_MS ? Math.max(tall ? 12 : 9.5, 19 - (T - f.fire - SMASH_MS) / 240) : tall ? 21 : 18; const n = v.n; const x = Math.max(0.5, Math.min(n - 0.5, at0.x + Math.cos(a) * D)); const y = Math.max(0.5, Math.min(n - 0.5, at0.y + Math.sin(a) * D)); const z = 6.4; const look = f?.fire && T > f.fire + SMASH_MS + 700 ? 3.4 : 6.6; const q = { x, y, z, yaw: Math.atan2(at0.y - y, at0.x - x), pit: Math.atan2(look - z, D), fov: tall ? 1.28 : 0.98 }; cam = q; }
    else if (!gone && m) { V.x = mine!.x; V.y = mine!.y; cam = V.scope ? sc.scope(m.x, m.y, hz, m.yaw, m.pit, w, h) : sc.over(m.x, m.y, hz, m.yaw, m.pit, w, h, R.pow >= 0 ? 0.6 : 0, V.dt); if (V.scope) { const q = R.mark; if (q) cam.pit = Math.max(cam.pit, Math.min(0.5, Math.atan2(q.z - cam.z, Math.hypot(q.x - cam.x, q.y - cam.y)))); } V.wyaw = m.yaw; }
    else { const to = Math.atan2(at0.y - host.y, at0.x - host.x); V.wyaw = wrap(V.wyaw + wrap(to - V.wyaw) * 0.04); cam = sc.over(host.x, host.y, hz + 0.6, V.wyaw, -0.2, w, h, 0, V.dt); }
    const guess = R.guess; const hot = R.hot; const show = !f && !v.over;
    sc.draw(cam, W, Hh, all.map((s) => ({ s, m: V.mv.get(s.seat) ?? { face: 0, color: [1, 1, 1], kick: 0, flash: 0, bob: 0, pitch: 0, roll: 0, z: s.z, deadAt: 0 } })), T, V.dt, { hideMe: V.scope && !gone && show, ring: guess && show && guess.on !== '~' ? { x: guess.x, y: guess.y, z: guess.z, hot, r: 1.0 } : null, crates: show ? R.crates(T) : [], shake: lively ? V.shake : 0 });
    // ── 위에 얹기 ──
    const live = !gone && st.phase === 'play' && clock() > -3_000 && show; const at = (x: number, y: number, z: number) => sc.at(x, y, z, w, h); const L = R.land;
    /** 멀리 있거나 등 뒤에 있는 것은 화면 가장자리에 화살로 */
    const pin = (x: number, y: number, z: number, emoji: string, color: string, always = false) => { const q = at(x, y, z); const pad2 = 40; if (q && q.x > pad2 && q.x < w - pad2 && q.y > 60 && q.y < h * 0.72) { if (always) { g.font = `${Math.max(17, 30 - q.d * 0.5)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, q.x, q.y); } return; } const a = wrap(Math.atan2(y - cam.y, x - cam.x) - cam.yaw); const side = a > 0 ? -1 : 1; const px = w / 2 + side * (w / 2 - 26); const py = h * (0.42 + 0.1 * Math.cos(a)); g.save(); g.fillStyle = 'rgba(25,22,38,.72)'; g.strokeStyle = color; g.lineWidth = 3; g.beginPath(); g.arc(px, py, 19, 0, TAU); g.fill(); g.stroke(); g.fillStyle = color; g.beginPath(); g.moveTo(px + side * 28, py); g.lineTo(px + side * 19, py - 8); g.lineTo(px + side * 19, py + 8); g.closePath(); g.fill(); g.font = '19px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, px, py + 1); g.restore(); };
    if (show) for (const x of all) { if (x === host) continue; const z = V.mv.get(x.seat)?.z ?? x.z; if (x.dead) { pin(x.x, x.y, z + 2.3, '🆘', '#ff8787', true); const q = at(x.x, x.y, z + 1.5); if (q && q.d < 26) H.word(g, nm(x.seat), q.x, q.y, 14, '#ffc9c9'); continue; } if (!clear(L, cam.x, cam.y, cam.z, x.x, x.y, z + 1.2)) continue; const q = at(x.x, x.y, z + 1.75); if (!q || q.x < -40 || q.x > w + 40 || q.y < 0 || q.y > h) continue; H.tag(g, q.x, q.y, nm(x.seat), x.hp / x.top, colorOf(v, players, x.seat), Math.max(0.62, Math.min(1, 1.2 - q.d * 0.03)), true); }
    if (show) { for (const o of R.crates(T)) { const q = at(o.x, o.y, 2.4 + (L.g[Math.floor(o.y) * L.n + Math.floor(o.x)] ?? 2) / 2); if (q && q.d < 24) { g.font = `${Math.max(15, 26 - q.d * 0.5)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(LOOT[o.k].emoji, q.x, q.y); } } const gf = R.gift; if (gf && T > gf.t + 700) pin(gf.x, gf.y, 4.4, SUPERS[gf.k].emoji, '#ffe066', true); if (live) for (const o of R.live().pods) if (o.hp > 0 && T >= o.t) { pin(o.x, o.y, 5.2, '⚙️', '#d0bfff'); const q = at(o.x, o.y, 5.1); if (q && q.d < 30) { const bw = Math.max(26, 60 - q.d * 1.4); g.fillStyle = 'rgba(25,22,38,.78)'; H.round(g, q.x - bw / 2 - 2, q.y - 2, bw + 4, 10, 5); g.fill(); g.fillStyle = '#b197fc'; H.round(g, q.x - bw / 2, q.y, Math.max(3, (bw * o.hp) / o.top), 6, 3); g.fill(); } } }
    if (live && m) {
      const pts = R.arc(26); if (pts.length) H.path(g, pts.slice(1).map((q) => { const o = at(...q); return o && o.d > 0.9 ? o : null; }), hot);
      if (V.lens > 0.02) H.lens(g, w, h, V.lens);
      // 겨누고 있는 갑옷: 꺾쇠와 이름
      const q = R.mark; if (q) { const b = at(q.x, q.y, q.z); const e = at(q.x, q.y, q.z + q.r); if (b && e) { const r = Math.max(15, Math.min(90, Math.hypot(b.x - e.x, b.y - e.y) * 1.05)); g.lineCap = 'round'; for (const [cl, lw] of [['rgba(25,22,38,.55)', 6], [hot ? '#ff6b6b' : '#ffe066', 3]] as [string, number][]) { g.strokeStyle = cl; g.lineWidth = lw; g.beginPath(); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(b.x + i * r, b.y + j * r * 0.55); g.lineTo(b.x + i * r, b.y + j * r); g.lineTo(b.x + i * r * 0.55, b.y + j * r); } g.stroke(); } const name = q.pod ? '태엽' : plateOf(v, v.layer * 10 + (q.plate % 10))?.name ?? ''; if (R.pow < 0 && b.y - r > 100) H.word(g, name, b.x, b.y - r - 10, 13.5, '#ffe066'); } }
      const cy = Math.cos(m.yaw) * Math.cos(m.pit); const sy = Math.sin(m.yaw) * Math.cos(m.pit); const D = 11; const o = at(m.x + cy * D, m.y + sy * D, hz + 1.18 + Math.sin(m.pit) * D * (V.scope ? 0.22 : 0.4)); const x = V.scope ? w / 2 : o?.x ?? w / 2; const y = V.scope ? h / 2 : Math.max(h * 0.16, Math.min(h * 0.66, o?.y ?? h / 2)); H.sight(g, x, y, V.scope ? 24 : 21, R.pow < 0 ? -1 : R.pow / 100, 1 - Math.max(0, R.fireAt - R.T) / R.reload(), hot || V.ms - V.hot < 220);
      // 이만큼 모으면 닿는다
      if (R.pow >= 0 && R.need >= 0) { const a = -Math.PI / 2 + (TAU * R.need) / 100; const rr = (V.scope ? 24 : 21) * 1.2; g.strokeStyle = '#8ce99a'; g.lineWidth = 5; g.beginPath(); g.moveTo(x + Math.cos(a) * (rr - 7), y + Math.sin(a) * (rr - 7)); g.lineTo(x + Math.cos(a) * (rr + 8), y + Math.sin(a) * (rr + 8)); g.stroke(); }
    }
    V.pops = V.pops.filter((q) => V.ms - q.at < 950); for (const q of V.pops) { const a = (V.ms - q.at) / 950; const o = at(q.x, q.y, q.z + a * 1.4); if (!o) continue; g.globalAlpha = Math.min(1, (1 - a) * 2.4); H.word(g, String(q.n), o.x, o.y, (q.full ? 27 : 17) * (a < 0.12 ? 0.7 + a * 2.6 : 1), q.full ? '#ffe066' : '#ffffff'); g.globalAlpha = 1; }
    if (mine) { const age = V.ms - V.hurtAt; if (age < 620) H.edge(g, w, h, 0.85 * (1 - age / 620)); else if (live && mine.hp / mine.top < 0.3) H.edge(g, w, h, 0.32 + 0.14 * Math.sin(V.ms / 210)); if (R.T < R.potTo) H.edge(g, w, h, 0.5, '116,192,252'); if (live && R.threat(T) >= 0) { H.edge(g, w, h, 0.35 + 0.25 * Math.sin(V.ms / 60), '255,146,43'); } }
    if (show && (st.phase !== 'ready' || clock() > -3_000)) { const wide = w > h; const r = wide ? Math.min(50, h * 0.15) : Math.min(44, w * 0.115); V.radar.draw(g, w - r - 10, 52 + r, r, L, R.landNo, sc.look, { x: host.x, y: host.y, yaw: cam.yaw }, [{ x: at0.x, y: at0.y, c: '#e03131', me: false, a: 0, dim: false, r: 10 }, ...R.live().pods.filter((x) => x.hp > 0 && T >= x.t).map((x) => ({ x: x.x, y: x.y, c: '#9775fa', me: false, a: 0, dim: false })), ...all.map((x) => ({ x: x.x, y: x.y, c: x.dead ? '#ff8787' : colorOf(v, players, x.seat), me: x === host, a: x.a, dim: x.dead && V.ms % 600 < 300 }))], [...R.crates(T), ...(R.gift ? [R.gift] : [])]); }
    if (inIt && live && touch && st.phase === 'play') { if (V.pad >= 0) H.stick(g, V.ox, V.oy, V.dx, V.dy, 52, true); else H.stick(g, Math.max(66, w * 0.17), h - 78, 0, 0, 46, false); }
    now.current.onFrame?.(V.dt, performance.now() - t0, G.lv, G.q);
  };

  const pickArm = (a: ArmId) => { setArm(a); M.clack(50); p.onAction({ type: 'pick', arm: a }); }; const go = () => { if (ready) return; setReady(true); M.power(); buzz(25); p.onAction({ type: 'pick', arm, go: true }); };
  const x = ARMS[st.phase === 'ready' ? arm : R.arm]; const f = st.fin; const bubbles = Object.entries(p.bubbles).filter(([y, m]) => y !== me && m?.text).slice(-2); const q = Math.max(0, Math.min(1, hud.hp / hud.top)); const picking = hud.pick && st.phase === 'ready' && inIt && !brb; const drive = inIt && !brb && st.phase === 'play' && !st.over; const bars = hud.bars ? hud.bars.split(' ').map(Number) : []; const fin = hud.fin;
  const crewName = (i: number) => st.participants[i];
  return (
    <>
      <canvas class="tk-gl" ref={glRef} aria-hidden="true" />
      <Stage label={`대장 싸움터. ${boss.name}, ${wayOf(st.way).name}`} class="tank" step={step} draw={draw} spec={() => gauge().spec} />
      <div class={`tk-touch${touch ? '' : ' mouse'}`} onPointerDown={(e) => pad(e as never, 'down')} onPointerMove={(e) => pad(e as never, 'move')} onPointerUp={(e) => pad(e as never, 'up')} onPointerCancel={(e) => pad(e as never, 'up')} onPointerLeave={() => { V.edge = 0; if (!touch) V.eye = -1; }} onContextMenu={(e) => e.preventDefault()} />
      {flat && st.phase !== 'result' && <div class="kt-tip">이 폰은 3D 그림을 못 그려요<br /><small>크롬이나 사파리를 새로 고친 뒤 다시 열어 보세요</small></div>}
      {!picking && !fin && <div class="tk-top">
        <span class={`tk-time${hud.live && hud.left <= 30 ? ' hot' : ''}`} role="timer">{hud.live ? minutes(hud.left) : '준비'}</span>
        <span class="rd-hearts" role="img" aria-label={`모두의 하트 ${st.spare}개`}><i>♥</i>{st.spare}</span>
        <button class="chip ghost tk-help" onClick={p.onHelp} aria-label="규칙 보기">?</button>
      </div>}
      {!picking && !fin && st.phase !== 'result' && <div class={`rd-boss${hud.pods ? ' guard' : ''}`} role="img" aria-label={`${boss.name} 갑옷 ${st.layer + 1}번째 겹`}>
        <b>{boss.emoji} {boss.name}</b><span class="rd-layers">{[0, 1, 2].map((i) => <i key={i} class={i < st.layer ? 'off' : i === st.layer ? 'on' : ''}>🛡️</i>)}</span>
        <div class="rd-bars">{bars.map((v, i) => <i key={i} class={v <= 0 ? 'off' : v < 17 ? 'low' : ''}><em style={{ width: `${v * 2}%` }} /></i>)}</div>
        {hud.pods > 0 && <small>⚙️ 태엽 {hud.pods}개를 먼저!</small>}
      </div>}
      {!picking && inIt && !fin && <div class={`tk-hp${q <= 0.3 ? ' low' : ''}${hud.pot ? ' pot' : ''}`} role="img" aria-label={`내 힘 ${hud.hp}`}><i style={{ width: `${q * 100}%` }} /><b>{x.emoji} {hud.hp}</b></div>}
      {!picking && !fin && <ol class={`tk-list${st.participants.length > 5 ? ' many' : ''}`} aria-label="식구들">{st.participants.map((y) => players[y] && <li key={y} id={`seat-${y}`} class={`${y === me ? 'me' : ''}${st.dead[y] !== undefined ? ' sos' : ''}`} style={{ '--c': colorOf(st, players, y) }}><span class="seat-avatar"><Face face={players[y].avatar.face} /></span><b>{p.away[y] ? '💤' : st.dead[y] !== undefined ? '🆘' : <i class="rd-mini"><em style={{ width: `${Math.round(((st.hp[y] ?? 0) / ARMS[st.arm[y] ?? 'can'].hp) * 100)}%` }} /></i>}</b></li>)}</ol>}
      {hud.big && !picking && <div class="kt-big tk-big rd-big" key={hud.big} aria-live="assertive">{hud.big}</div>}
      {hud.note && !picking && !fin && <div class={`kt-note tk-note rd-note ${hud.kind}`} key={hud.note} role="status">{hud.note}</div>}
      {bubbles.length > 0 && !picking && <div class="kt-talk tk-talk">{bubbles.map(([y, m]) => <div key={y}>{players[y] && <Face face={players[y].avatar.face} />} {m.text}</div>)}</div>}
      {picking && <Muster {...p} pics={pics} boss={pic} arm={arm} ready={ready} left={hud.start} onArm={pickArm} onGo={go} />}
      {st.phase === 'ready' && !picking && inIt && <div class="kt-tip tk-tip"><b>{x.emoji} {x.name}</b><small>{touch ? '왼쪽을 밀어 움직이고, 오른쪽을 밀어 둘러봐요' : 'WASD 로 움직이고 마우스로 겨눠요'}<br />빛나는 갑옷을 노려요!</small></div>}
      {drive && hud.live && !hud.back && hud.left < 354 && hud.dead < 0 && !fin && <div class="kt-tip low tk-low">{touch ? '왼쪽을 누른 채 밀어 보세요' : 'W A S D 로 움직여요'}</div>}
      {hud.dead >= 0 && !brb && st.phase === 'play' && !fin && <div class="tk-dead" role="status"><b>{hud.aid > 0 ? '식구가 일으키고 있어요!' : '앗, 뒤집어졌어요'}</b><small>{hud.aid > 0 ? '조금만 기다려요' : st.spare > 0 ? `식구가 곁에 오면 일어나요. 아니면 ${hud.dead}초 뒤에 하트를 써요` : '하트가 없어요. 식구가 곁에 오면 일어나요'}</small><div class="rd-aid"><i style={{ width: `${hud.aid * 5}%` }} /></div><div class="tk-mini">{ARM_IDS.map((a) => <button key={a} class={(st.want[me] ?? R.arm) === a ? 'on' : ''} aria-label={`${ARMS[a].name}로 바꾸기`} aria-pressed={(st.want[me] ?? R.arm) === a} onClick={() => pickArm(a)}>{pics[a] ? <img src={pics[a]} alt="" /> : <i>{ARMS[a].emoji}</i>}<small>{ARMS[a].name}</small></button>)}</div></div>}
      {!inIt && <div class="kt-tip low tk-low">{st.participants.length >= 8 ? '자리가 꽉 찼어요. 다음 판부터 같이 해요' : '곧 끼워 드릴게요'}</div>}
      {brb && <div class="kt-tip low tk-low">🚽 쉬는 동안 NPC가 몰고 있어요</div>}
      {drive && hud.dead < 0 && !fin && (
        <div class="tk-btns">
          {(hud.rush > 0 || hud.shots > 0) && <div class="tk-buff">{hud.rush > 0 && <span>⚙️ {hud.rush}</span>}{hud.shots > 0 && <span>💥 {hud.shots}</span>}</div>}
          <button ref={spRef} class={`tk-sp${hud.sp > 0 ? '' : ' on'}`} onPointerDown={(e) => { e.preventDefault(); special(); }} aria-label={`특기 ${x.special.name}${hud.sp > 0 ? ` ${hud.sp}초 뒤` : ''}`}><i>{x.special.emoji}</i><small>{hud.sp > 0 ? hud.sp : x.special.name}</small></button>
          <button class={`tk-eye${hud.scope ? ' on' : ''}`} onPointerDown={(e) => { e.preventDefault(); sight(); }} aria-pressed={hud.scope} aria-label="조준경"><i>🔭</i><small>{hud.scope ? '돌아가기' : '조준경'}</small></button>
          <button class={`tk-fire${down ? ' on' : ''}`} onPointerDown={(e) => trig(e as never, 'down')} onPointerMove={(e) => trig(e as never, 'move')} onPointerUp={(e) => trig(e as never, 'up')} onPointerCancel={(e) => trig(e as never, 'off')} onContextMenu={(e) => e.preventDefault()} aria-label="쏘기. 꾹 눌렀다 놓기"><i>🔥</i><small>꾹 쏘기</small></button>
        </div>
      )}
      {fin && fin !== 'done' && st.phase === 'play' && f && (
        <div class={`rd-fin ${fin}`}>
          <div class="rd-crew">{[...hud.crew].map((v, i) => { const y = crewName(i); return y && players[y] && <span key={y} class={v === '1' ? 'ok' : ''}><Face face={players[y].avatar.face} /></span>; })}</div>
          <p aria-live="assertive">{fin === 'fly' ? '날아간다!' : fin === 'let' ? (R.letGo ? '식구들을 기다려요…' : '지금이야, 놓아요!') : fin === 'held' ? (f.full ? '힘이 다 모였다! 조금만 더…' : '좋아요, 그대로 누르고 있어요') : '다 같이 🔥를 꾹 눌러요!'}</p>
          {drive && fin !== 'fly' && <button class={`rd-blow${down ? ' on' : ''}`} style={{ '--fill': `${FILL_MS}ms` }} onPointerDown={(e) => trig(e as never, 'down')} onPointerUp={(e) => trig(e as never, 'up')} onPointerCancel={(e) => trig(e as never, 'up')} onContextMenu={(e) => e.preventDefault()} aria-label={fin === 'let' ? '손을 떼면 합체 포탄이 날아가요' : '꾹 누르고 있기'}><i>🔥</i><b>{fin === 'let' ? '놔!' : fin === 'held' ? '꾸욱…' : '꾹!'}</b></button>}
        </div>
      )}
      <span class="sr-only">{names[me]}</span>
    </>
  );
}

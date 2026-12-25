// 🛒 장보기 카트 화면. 달리는 셈은 engine/kart (내 폰이 굴리는 KartRun), 그림은 ui/kart, 규칙과 순위는 engine/kart.ts.
// 늘 저절로 달린다. 왼손은 방향(누른 채 옆으로 밀어도 된다), 오른손은 미끄럼과 아이템. 컴퓨터는 화살표 · 스페이스 · 위 화살표.
import { useEffect, useRef, useState } from 'preact/hooks';
import { ITEMS, ITEM_IDS, usesOf, type Item } from '../engine/kart/bot';
import { AIR_MS, CHARGE, SPIN_MS } from '../engine/kart/drive';
import { KartRun, type RunEvent, type RunView, type Seen } from '../engine/kart/run';
import { spotAt, trackOf, wrapA } from '../engine/kart/track';
import { POINTS, SPEEDS, raceNo, type KartAction } from '../engine/kart';
import type { ChatMsg, Player } from '../net/room';
import type { LiveLink, OpenLive } from '../net/live';
import { buzz } from '../sound/sfx';
import * as S from '../sound/miniSound';
import { Avatar } from './Avatar';
import { FinalBoard } from './FinalBoard';
import { HelpSheet } from './HelpSheet';
import { fullFx } from './Moments';
import { WinPlate } from './WinShow';
import { setClock, untilServer } from './mini/common';
import { isStopped, playNow } from './mini/playClock';
import { Stage } from './mini/Stage';
import { Fx, drawAir, drawSpeed, drawTears } from './kart/fx';
import { NPC_COLORS, airLift, drawGround, drawMap, drawSky, drawStanding, rampLift, round, type Look } from './kart/kartArt';
import { THEMES } from './kart/themes';
import { face, makeEye, type Eye, type G } from './kart/view3d';

const SEC = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${Math.floor((ms % 1000) / 100)}`;
export function rulesText(s: RunView['s']): string[] {
  return [
    `길을 ${s.laps}바퀴 먼저 돌면 이겨요. 카트는 저절로 달려요.`,
    '왼쪽 아래 화살표로 방향을 틀어요. 누른 채 옆으로 밀어도 돼요. 컴퓨터는 왼쪽 · 오른쪽 화살표예요.',
    '💨 미끄럼: 굽은 길에서 방향을 튼 채 꾹 누르면 확 꺾여요. 불꽃이 파래지거나 주황이 되면 놓으세요. 쭉 튀어 나가요! (컴퓨터는 스페이스)',
    ...(s.items === 'on' ? ['🧺 바구니를 지나가면 아이템이 나와요. 아이템 단추를 눌러 써요. (컴퓨터는 위쪽 화살표)', ...ITEM_IDS.filter((x) => s.hinder === 'on' || !ITEMS[x].rude).map((x) => `${ITEMS[x].emoji} ${ITEMS[x].title}: ${ITEMS[x].text}`), ...(s.hinder === 'on' ? ['넘어져도 일어나면 밀어 주고, 얼마 동안 다시 안 넘어져요. 뒤처질수록 따라잡는 아이템이 잘 나와요.'] : [])] : []),
    '길에 있는 파란 바람 발판을 밟으면 빨라지고, 줄무늬 뜀틀을 넘으면 붕 떠요. 떠 있는 동안은 아무것도 안 밟아요.',
    '풀밭은 느려요. 울타리에 닿아도 멈추지 않고 따라가요.', `첫 사람이 들어오면 남은 사람은 30초 안에 들어와요.${s.rounds > 1 ? ` ${s.rounds}판의 점수를 더해요 (1등 ${POINTS[0]}점).` : ''}`,
  ];
}
const colorOf = (st: RunView, players: Record<string, Player>, seat: string): string => (players[seat]?.isNpc ? NPC_COLORS[st.participants.indexOf(seat) % NPC_COLORS.length] : players[seat]?.color ?? '#adb5bd');

interface Hud { place: number; of: number; lap: number; hold: Item | null; order: string; big: string; note: string; live: boolean; goal: number | null; left: number; spin: boolean; warn: boolean; cry: boolean }
const HUD0: Hud = { place: 1, of: 1, lap: 1, hold: null, order: '', big: '', note: '', live: false, goal: null, left: 0, spin: false, warn: false, cry: false };

export function KartGame(props: {
  state: RunView | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: KartAction) => void;
  onAgain: () => void;
  onLobby: () => void;
  /** 화면 시계 (폰 하나 모드 · 미리보기). 없으면 서버 시각 */
  clock?: () => number;
  /** 폰끼리 자리를 바로 나누는 길 (온라인만) */
  live?: OpenLive;
}) {
  setClock(props.clock); const { state: st, players, names, mySeat } = props; const [help, setHelp] = useState(false);
  if (!st || st.game !== 'kart') return <div class="center hint">게임을 준비하고 있어요…</div>;
  if (st.phase === 'final') {
    const list = Object.keys(st.points).filter((x) => players[x]).sort((a, b) => st.points[b] - st.points[a] || st.order.indexOf(a) - st.order.indexOf(b));
    return <FinalBoard title="🛒 장보기 카트" rows={list.map((x) => ({ seat: x, main: st.goal[x] !== undefined && st.s.rounds === 1 ? SEC(st.goal[x]) : `${st.points[x]}점`, sub: st.s.rounds === 1 ? `${st.points[x]}점` : undefined }))} players={players} names={names} mySeat={mySeat} isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby} />;
  }
  if (st.phase === 'wait') return <div class="dice-game fit-game kt"><div class="target-box"><div class="cup">🛒</div><div>한 명만 있어도 시작해요</div></div></div>;
  return (
    <div class="dice-game fit-game kt">
      <Race key={`${raceNo(st)}`} {...props} st={st} onHelp={() => setHelp(true)} />
      {st.phase === 'result' && <Result {...props} st={st} />}
      {help && <HelpSheet title="🛒 장보기 카트" lines={rulesText(st.s)} onClose={() => setHelp(false)} />}
    </div>
  );
}
type P = Parameters<typeof KartGame>[0] & { st: RunView };

function Result(p: P) {
  const { st, players, names, mySeat } = p;
  return (
    <div class="kt-result" role="status">
      <h2>🏁 {st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 ` : ''}끝!</h2>
      <ol>{st.order.map((x, i) => (
        <li key={x} class={x === mySeat ? 'mine' : ''}><b>{['🥇', '🥈', '🥉'][i] ?? i + 1}</b>{players[x] && <Avatar avatar={players[x].avatar} size={30} ring={colorOf(st, players, x)} />}<span>{names[x] ?? '?'}</span><small>{st.goal[x] !== undefined ? SEC(st.goal[x]) : '못 들어옴'}</small><i>+{st.got[x] ?? 0}</i></li>
      ))}</ol>
      <WinPlate />
    </div>
  );
}

/** 밤길: 내 카트 앞을 비추는 불빛 */
function beam(g: G, e: Eye, k: Seen): void { const c = Math.cos(k.a); const s = Math.sin(k.a); const P = (f: number, u: number): [number, number, number] => [k.x + c * f + s * u, k.y + s * f - c * u, 0.012]; for (const [f, u, a] of [[15, 4.2, 0.07], [11, 3, 0.08], [7, 1.9, 0.1]]) face(g, e, [P(1.2, -0.5), P(1.2, 0.5), P(f, u), P(f + 1, u * 0.5), P(f + 1.3, 0), P(f + 1, -u * 0.5), P(f, -u)], `rgba(255,240,180,${a})`); }

function Race(p: P & { onHelp: () => void }) {
  const { st, players, names, mySeat: me } = p; const now = useRef(p); now.current = p; const t = trackOf(st.way); const th = THEMES[t.look]; const T0 = useRef(playNow() + untilServer(st.goAt)).current; const clock = () => playNow() - T0;
  const link = useRef<LiveLink | null>(null); const run = useRef<KartRun>(null as never);
  run.current ??= new KartRun(me, st, { act: (a) => now.current.onAction(a), send: (l) => link.current?.send(l), fast: () => link.current?.fast() ?? false, level: (x) => now.current.players[x]?.npcLevel ?? 'normal' }, clock()); const R = run.current;
  const V = useRef({ ms: 0, dir: spotAt(t, 0).a, set: false, shown: 0, big: '', bigAt: -1e9, note: '', noteAt: -1e9, count: 9, look: '', steer: 0, keys: { l: false, r: false, s: false }, pad: 0, padId: -1, btn: false, fx: new Fx(), seen: new Map<string, { spin: boolean; boost: boolean; fly: boolean; air: boolean; shield: boolean; airAt: number; z: number }>(), fast: 0, run: 0, orbit: 0, goalAt: -1, warnAt: -1e9, place: 0, shake: 0, w: 0, h: 0, moved: false, slideAt: 0 }).current;
  const [hud, setHud] = useState<Hud>(HUD0); const brb = !!players[me]?.brb;
  const big = (text: string) => { V.big = text; V.bigAt = V.ms; }; const note = (text: string) => { V.note = text; V.noteAt = V.ms; };

  useEffect(() => { link.current = p.live?.((seat, line) => R.hear(seat, line, clock())) ?? null; return () => link.current?.stop(); }, []);
  useEffect(() => { R.sync(st, clock()); }, [st]);
  useEffect(() => { R.sleep(brb); }, [brb]);

  const hands = () => { const q = (V.keys.r ? 1 : 0) - (V.keys.l ? 1 : 0); const want = q || V.pad; if (want) V.moved = true; R.hands.steer = -want; R.hands.slide = V.btn || V.keys.s; };
  const slide = (on: boolean) => { V.btn = on; hands(); }; const use = () => { if (clock() - R.heldAt >= 500) R.use(); };
  const fx = V.fx; const nm = (x: string) => names[x] ?? '누군가';
  const say = (list: RunEvent[]) => {
    const k = R.k!; const lively = fullFx();
    for (const e of list) switch (e) {
      case 'slide': S.sandy(); break; case 'spark': S.starUp(2); buzz(12); break; case 'fire': S.starUp(6); buzz(20); break; case 'boost': S.zoom(); buzz(20); break;
      case 'soda': S.cork(); buzz([20, 20, 60]); V.shake = 6; if (lively) { fx.word(k.x, k.y, 2.6, '펑!', '#a5f3fc'); fx.bang('165,243,252', 0.5); } break;
      case 'chili': S.roar(); buzz([20, 20, 60]); V.shake = 7; if (lively) { fx.word(k.x, k.y, 2.6, '화르륵!', '#ffa94d'); fx.bang('255,146,43', 0.5); } break;
      case 'open': S.brolly(); note('☂️ 9초 동안 한 번 막아 줘요'); break; case 'fly': S.liftoff(); buzz([30, 30, 90]); if (lively) fx.word(k.x, k.y, 2.6, '두둥실!', '#ffe066'); break; case 'down': S.land(); break;
      case 'roll': S.hurl(); S.roll(); if (lively) fx.word(k.x, k.y, 2.4, '데구루루', '#8ce99a'); break; case 'chop': S.chop(); note('🧅 앞선 사람들이 눈물을 흘려요'); break; case 'drop': S.plunge(); break;
      case 'box': S.gotIt(); buzz(12); if (lively) fx.burst(k.x, k.y, 1.1, ['#ffd43b', '#ff8787', '#8ce99a', '#fff'], 14, 0.9); break;
      case 'spin': S.boing(); buzz([60, 40, 60]); V.shake = 9; note(`🫙 ${nm(R.who)}의 참기름에 미끌!`); break; case 'bonk': S.splat(9); S.boing(); buzz([90, 40, 90]); V.shake = 14; note(`🍉 ${nm(R.who)}의 수박에 맞았어요!`); if (lively) fx.bang('255,107,107', 0.8); break;
      case 'block': S.shieldPop(); buzz(40); note('☂️ 우산이 막았어요!'); break; case 'cry': S.drizzle(); buzz([30, 60, 30]); note(`🧅 ${nm(R.who)}의 양파! 눈이 매워요`); break; case 'zap': S.perfect(4); buzz(30); note(`🎯 명중! ${nm(R.who)}`); break;
      case 'pad': S.zap(); buzz(15); if (lively) { fx.ring(k.x, k.y, '#66d9e8', 3.4); fx.bang('102,217,232', 0.35); } break; case 'jump': S.hop(); buzz(20); break; case 'land': S.land(); V.shake = 5; if (lively) { fx.ring(k.x, k.y, '#fff', 3); fx.burst(k.x, k.y, 0.1, ['#fff', '#e9ecef'], 10, 0.55, 5); } break;
      case 'rise': S.shieldOn(); break; case 'wall': S.thud(); buzz(25); V.shake = 3; if (lively) fx.burst(k.x, k.y, 0.5, ['#ffe066', '#fff'], 7, 0.7); break; case 'grass': S.flick(); break;
      case 'lap': S.ding(); big(`${Math.floor(k.S / t.len) + 1}바퀴째!`); break; case 'last': S.rushBell(); big('마지막 바퀴!'); if (lively) fx.bang('255,224,102', 0.6); break;
      case 'goal': S.clear(); S.firework(); buzz([40, 40, 40, 40, 120]); big('골인!'); V.goalAt = V.ms; if (lively) { fx.confetti(V.w, V.h, 110); fx.bang('255,255,255', 0.9); } break; case 'back': note('다시 내가 몰아요'); break;
    }
  };
  /** 모든 카트에서 달라진 것을 보고 터뜨린다 (내 것도 남의 것도 같은 눈으로) */
  const watch = (all: Seen[], dt: number) => {
    const lively = fullFx(); const mine = all.find((x) => x.seat === me) ?? all[0];
    for (const x of all) {
      let o = V.seen.get(x.seat); if (!o) { o = { spin: x.spin, boost: x.boost, fly: x.fly, air: x.air, shield: x.shield, airAt: V.ms, z: 0 }; V.seen.set(x.seat, o); } const near = !!mine && Math.abs(x.S - mine.S) < 70; const who = x.seat === me;
      if (x.air && !o.air) o.airAt = V.ms; const q = who && R.k ? 1 - R.k.air / AIR_MS : Math.min(1, ((V.ms - o.airAt) * R.rate) / AIR_MS); const to = x.fly ? 2.5 + 0.22 * Math.sin(V.ms / 300) : x.air ? airLift(Math.max(0, Math.min(1, q))) : rampLift(t, x.S); o.z = x.fly || (o.z > 0.7 && !x.air) ? o.z + (to - o.z) * Math.min(1, dt / 190) : to;
      if (lively && near) {
        if (x.spin && !o.spin) { fx.word(x.x, x.y, 2.7, who ? '빙글~' : '쾅!', '#ff8787'); fx.burst(x.x, x.y, 0.8, ['#ff6b6b', '#ffd43b', '#69db7c', '#fff'], 22, 1.15); fx.ring(x.x, x.y, '#ffd43b'); }
        if (o.shield && !x.shield && x.safe) { fx.word(x.x, x.y, 2.9, '팅!', '#74c0fc'); fx.burst(x.x, x.y, 2, ['#74c0fc', '#fff', '#ff8787'], 16); }
        if (x.boost && !o.boost) { fx.ring(x.x, x.y, x.hot ? '#ffa94d' : '#a5f3fc', 3); fx.burst(x.x, x.y, 0.4, x.hot ? ['#ffa94d', '#f03e3e', '#ffe066'] : ['#a5f3fc', '#fff'], 10, 0.8); } if (x.fly && !o.fly) fx.burst(x.x, x.y, 0.4, ['#fff', '#ffe066', '#74c0fc'], 20);
        if (x.boost || x.fly) fx.trail(x.x - Math.cos(x.a) * 1.4, x.y - Math.sin(x.a) * 1.4, 0.4 + o.z, -Math.cos(x.a) * 3, -Math.sin(x.a) * 3, x.fly ? ['#fff', '#ffe066', '#a5d8ff'][Math.floor(V.ms / 50) % 3] : x.hot ? ['#ff922b', '#ffe066', '#f03e3e'][Math.floor(V.ms / 40) % 3] : '#d8fbff');
        fx.skid(x.seat, (x.slide !== 0 || x.spin) && !x.fly && !x.air, x.x, x.y, x.a); } o.spin = x.spin; o.boost = x.boost; o.fly = x.fly; o.air = x.air; o.shield = x.shield;
    }
    const run = mine ? (mine.fly ? 1 : mine.boost ? 0.85 : 0) : 0; V.fast += (run - V.fast) * Math.min(1, dt / (run > V.fast ? 130 : 380)); V.run += ((mine?.v ?? 0) * dt) / 1000;
  };

  const step = (dt: number) => {
    V.ms += dt; const T = clock(); const live = !isStopped();
    const c = Math.ceil(-T / 1000); if (T < 0 && c <= 3 && c < V.count) { V.count = c; S.count(c); big(String(c)); } else if (T >= 0 && V.count > 0 && T < 1_500) { V.count = 0; S.green(); big('출발!'); buzz(60); }
    if (live) { R.step(T); if (R.events.length) { const l = R.events; R.events = []; say(l); } }
    V.shake = Math.max(0, V.shake - dt * 0.02); watch(R.seen(T), live ? dt : 0); fx.step(dt, V.w || 390, V.h || 640);
    const party = R.goalMs !== null && V.goalAt >= 0; if (fullFx() && (party || (th.night && T > 0))) fx.fireworks(V.ms, party ? 330 : 1_900);
    // 뒤에서 굴러오는 수박: 가까울수록 삐삐가 빨라진다
    const gap = T > 0 ? R.danger(T) : null; if (gap !== null && V.ms - V.warnAt > 160 + gap * 14) { V.warnAt = V.ms; S.siren(); buzz(15); }
    if (V.ms - V.shown > 140) {
      V.shown = V.ms; const order = R.rank(T); const S0 = R.k?.S ?? 0; const h: Hud = { place: order.indexOf(me) + 1, of: order.length, lap: Math.min(st.s.laps, Math.max(1, Math.floor(S0 / t.len) + 1)), hold: R.hold, left: R.left, spin: R.hold !== null && T - R.heldAt < 520, warn: gap !== null, cry: T < R.cryTo, order: order.join(' '), big: V.ms - V.bigAt < 1_100 ? V.big : '', note: V.ms - V.noteAt < 1_800 ? V.note : '', live: T > 0, goal: R.goalMs };
      if (T > 3_000 && V.place && h.place < V.place && R.goalMs === null) S.near(); V.place = h.place; setHud((o) => ((Object.keys(h) as (keyof Hud)[]).every((x) => o[x] === h[x]) ? o : h));
    }
  };
  const draw = (g: G, w: number, h: number) => {
    V.w = w; V.h = h; const T = clock(); const all = R.seen(T); const mine = all.find((x) => x.seat === me); const order = R.rank(T);
    // 구경하는 폰은 맨 앞 카트를 따라간다
    const cam: Seen = mine ?? all.find((x) => x.seat === order[0]) ?? all[0]; if (!cam) return; const road = spotAt(t, cam.S).a; const to = road + wrapA(cam.a - road) * 0.45;
    if (!V.set) { V.dir = to; V.set = true; } V.dir = wrapA(V.dir + wrapA(to - V.dir) * 0.13); const lively = fullFx(); const lift = (x: string) => V.seen.get(x)?.z ?? 0;
    // 출발 전에는 앞에서 돌아 들어오고, 골인하면 내 카트를 빙 돈다
    const intro = lively && T < 0 ? Math.max(0, Math.min(1, (-T - 3_100) / 3_000)) : 0; const ease = intro * intro * (3 - 2 * intro); const won = lively && V.goalAt >= 0 ? Math.min(1, (V.ms - V.goalAt) / 2_600) : 0; const turn = ease * 2.7 + (won * won * (3 - 2 * won)) * 2.6 + (won ? (V.ms - V.goalAt) / 9_000 : 0); const dir = wrapA(V.dir + turn);
    const e = makeEye(cam.x, cam.y, dir, w, h, 6.9 + V.fast * (lively ? 1.5 : 0.7) + ease * 4); const up = Math.min(2.6, lift(cam.seat)) * 0.55; e.z += up; e.hy += up * 5;
    g.save(); if (V.shake > 0 && lively) g.translate((Math.random() - 0.5) * V.shake, (Math.random() - 0.5) * V.shake); const oils = R.oils(); drawSky(g, e, dir, th, V.ms); fx.sky(g, e); drawGround(g, e, t, th, V.ms, st.s.items === 'on', oils); if (th.night) beam(g, e, cam); fx.ground(g, e);
    const looks: Look[] = all.map((x) => { const pl = now.current.players[x.seat]; const k = x.seat === me ? R.k : null; return { seat: x.seat, name: names[x.seat] ?? '?', face: pl?.avatar.face ?? '🙂', color: colorOf(st, players, x.seat), me: x.seat === cam.seat, x: x.x, y: x.y, a: x.a, steer: k ? -R.hands.steer : 0, slide: x.slide, boost: x.boost, hot: x.hot, shield: x.shield, fly: x.fly, z: lift(x.seat), spin: x.spin ? (k ? (1 - k.sp / SPIN_MS) * Math.PI * 4 : V.ms / 90) : 0, safe: x.safe, v: x.v, charge: k ? (k.ch >= CHARGE[1] ? 2 : k.ch >= CHARGE[0] ? 1 : 0) : x.slide ? 1 : 0, place: 0 }; });
    drawStanding(g, e, t, looks, { th, clock: V.ms, items: st.s.items === 'on', full: lively, oils, T, taken: (row, i) => (R.taken.row === row && R.taken.i === i ? V.ms - (T - R.taken.at) : -1e9) });
    fx.world(g, e); if (lively) { drawAir(g, th, w, h, e.hy, V.ms, V.run, (R.k?.w ?? 0)); drawSpeed(g, w, h, e.hy, V.ms, V.fast, cam.fly ? '255,224,102' : cam.hot ? '255,146,43' : '102,217,232'); }
    if (T < R.cryTo && R.goalMs === null) drawTears(g, w, h, V.ms, R.cryTo - T, lively); fx.screen(g, w, h);
    g.restore(); const m = Math.min(104, w * 0.26); drawMap(g, t, w - m - 12, 52, m, m * 0.8, looks.map((x) => ({ x: x.x, y: x.y, color: x.color, me: x.seat === me })));
    // 뒤에 바짝 붙은 사람: 화면 아래에 얼굴
    if (mine && !turn) for (const x of all) { const back = mine.S - x.S; if (x.seat === me || back < 3 || back > 16) continue; const by = h > w ? h * 0.75 : h - 26; const px = w / 2 + Math.max(-w * 0.3, Math.min(w * 0.3, (mine.d - x.d) * 16)); const z = 22 - back * 0.6; g.globalAlpha = 0.85; g.fillStyle = 'rgba(25,22,38,.6)'; round(g, px - z, by - z, z * 2, z * 2, z); g.fill(); g.font = `${z * 1.25}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(players[x.seat]?.avatar.face ?? '', px, by + 1); g.globalAlpha = 1; }
  };

  // 방향 판: 누른 곳이 가운데에서 어느 쪽인지로 정한다. 손을 안 떼고 옆으로 밀면 바로 반대쪽
  const pad = (e: PointerEvent, on: boolean) => { const b = (e.currentTarget as HTMLElement).getBoundingClientRect(); if (e.type === 'pointerdown') { e.preventDefault(); V.padId = e.pointerId; try { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* 없어도 된다 */ } } if (e.pointerId !== V.padId) return; if (!on) { V.pad = 0; V.padId = -1; } else { const q = (e.clientX - b.left - b.width / 2) / (b.width / 2); V.pad = Math.abs(q) < 0.06 ? 0 : Math.sign(q) * Math.min(1, 0.45 + Math.abs(q) * 0.75); } setDir(Math.sign(V.pad)); hands(); };
  const [dir, setDir] = useState(0); const [down, setDown] = useState(false);
  const keys = useRef<(e: KeyboardEvent, on: boolean) => void>(() => {});
  keys.current = (e, on) => {
    if ((e.target as HTMLElement | null)?.closest?.('input,textarea')) return; const k = e.key; const left = ['ArrowLeft', 'a', 'A', 'ㅁ'].includes(k); const right = ['ArrowRight', 'd', 'D', 'ㅇ'].includes(k);
    if (left || right) { V.keys[left ? 'l' : 'r'] = on; } else if ([' ', 'Shift', 'ArrowDown'].includes(k)) V.keys.s = on; else if (['ArrowUp', 'Enter', 'w', 'W', 'ㅈ'].includes(k)) { if (on && !e.repeat) use(); } else return; e.preventDefault(); hands();
  };
  useEffect(() => {
    const a = (e: KeyboardEvent) => keys.current(e, true); const b = (e: KeyboardEvent) => keys.current(e, false); const off = () => { V.keys = { l: false, r: false, s: false }; V.pad = 0; V.btn = false; setDir(0); setDown(false); hands(); }; window.addEventListener('keydown', a); window.addEventListener('keyup', b); window.addEventListener('blur', off); document.addEventListener('visibilitychange', off);
    return () => { window.removeEventListener('keydown', a); window.removeEventListener('keyup', b); window.removeEventListener('blur', off); document.removeEventListener('visibilitychange', off); };
  }, []);
  const hold = (e: PointerEvent, on: boolean) => { if (on) { e.preventDefault(); try { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* 없어도 된다 */ } } setDown(on); slide(on); };
  const inRace = st.participants.includes(me); const item = hud.hold ? ITEMS[hud.hold] : null; const order = hud.order ? hud.order.split(' ') : st.participants; const drive = inRace && hud.goal === null && st.phase !== 'result' && !brb;
  const bubbles = Object.entries(p.bubbles).filter(([x, m]) => x !== me && m?.text).slice(-2);
  return (
    <>
      <Stage label="카트 경주. 왼쪽 · 오른쪽 화살표로 방향을 틀어요" class="kart" step={step} draw={draw} />
      <div class="kt-top">
        <div class="kt-place" aria-live="off">{inRace ? <><b key={hud.place}>{hud.place}</b><small>등</small></> : <small>👀 구경</small>}</div>
        <div class="kt-lap">🏁 {inRace ? hud.lap : '–'}/{st.s.laps}{hud.goal !== null && <b> {SEC(hud.goal)}</b>}</div>
        <button class="chip ghost kt-help" onClick={p.onHelp} aria-label="규칙 보기">?</button>
      </div>
      <ol class="kt-order" aria-label="순위">{order.map((x, i) => players[x] && <li key={x} id={`seat-${x}`} class={x === me ? 'me' : ''} style={{ '--c': colorOf(st, players, x) }}><small>{i + 1}</small><span class="seat-avatar">{players[x].avatar.face}</span>{p.away[x] ? <i>💤</i> : st.goal[x] !== undefined ? <i>🏁</i> : null}</li>)}</ol>
      {hud.big && <div class="kt-big" key={hud.big} aria-live="assertive">{hud.big}</div>}
      {hud.note && <div class="kt-note" key={hud.note}>{hud.note}</div>}
      {hud.warn && drive && <div class="kt-warn" role="alert">🍉 뒤에서 굴러와요!</div>}
      {bubbles.length > 0 && <div class="kt-talk">{bubbles.map(([x, m]) => <div key={x}>{players[x]?.avatar.face} {m.text}</div>)}</div>}
      {!hud.live && st.phase === 'ready' && inRace && <div class="kt-tip"><b class="kt-way">{th.emoji} {t.name}</b>{st.s.speed !== 'normal' && <small>💨 {SPEEDS[st.s.speed].label}<br /></small>}{st.round > 1 ? `${st.round}판째! ` : ''}카트는 저절로 달려요<br /><small>⬅️ ➡️ 방향 · 굽은 길에서 💨 꾹 눌렀다 놓기</small></div>}
      {hud.goal !== null && st.phase === 'race' && <div class="kt-tip low">🏁 {hud.place}등으로 들어왔어요<br /><small>다른 사람을 기다려요</small></div>}
      {brb && <div class="kt-tip low">🚽 쉬는 동안 NPC가 몰고 있어요</div>}
      {!inRace && <div class="kt-tip low">다음 판부터 같이 달려요</div>}
      {drive && (
        <div class="kt-hands">
          <div class={`kt-pad${dir < 0 ? ' l' : dir > 0 ? ' r' : ''}`} role="group" aria-label="방향" onPointerDown={(e) => pad(e as never, true)} onPointerMove={(e) => pad(e as never, true)} onPointerUp={(e) => pad(e as never, false)} onPointerCancel={(e) => pad(e as never, false)}><i>◀</i><i>▶</i></div>
          <div class="kt-btns">
            {st.s.items === 'on' && <button class={`kt-item${item ? (hud.spin ? ' spin' : ' on') : ''}`} onPointerDown={(e) => { e.preventDefault(); use(); }} aria-label={item && !hud.spin ? `${item.title} 쓰기` : '아이템 없음'}>{item && hud.spin ? <span class="kt-reel"><span>{[...ITEM_IDS, ...ITEM_IDS].map((x, i) => <i key={i}>{ITEMS[x].emoji}</i>)}</span></span> : item ? <><i>{item.emoji}</i><small>{item.title}</small>{hud.hold && usesOf(hud.hold) > 1 && <em>{hud.left}</em>}</> : <i class="none">🧺</i>}</button>}
            <button class={`kt-slide${down ? ' on' : ''}`} onPointerDown={(e) => hold(e as never, true)} onPointerUp={(e) => hold(e as never, false)} onPointerCancel={(e) => hold(e as never, false)} onContextMenu={(e) => e.preventDefault()} aria-label="미끄럼 (꾹 누르기)"><i>💨</i><small>미끄럼</small></button>
          </div>
        </div>
      )}
    </>
  );
}

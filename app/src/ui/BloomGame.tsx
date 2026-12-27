// 💐 펑펑 꽃밭 화면. 셈은 engine/bloom (내 폰이 굴리는 BloomRun), 그림은 ui/bloom/art.ts, 규칙과 순위는 engine/bloom.ts.
// 왼손은 손가락을 댄 곳에서 밀어 걷고, 오른손은 심기. 컴퓨터는 화살표와 스페이스.
// 판은 세로로 11 × 13. 넓은 화면에서는 눕혀서 13 × 11 로 보인다 (가로 · 세로만 바꿔 그리고, 손의 방향도 바꾼다).
import { useEffect, useRef, useState } from 'preact/hooks';
import { POINTS, PACES, envOf, raceNo, spanOf, type BloomAction } from '../engine/bloom';
import { CELLS, H, JAR_WARN, LOOT, LOOT_IDS, W, isJar, startOf, xOf, yOf, type Dir } from '../engine/bloom/field';
import { BloomRun, type BloomView } from '../engine/bloom/run';
import { FLAME_MS, armsOf, budPos, burning, count, jarTime, lootAt, petals, popAt } from '../engine/bloom/world';
import { iga } from '../engine/josa';
import type { ChatMsg, Player } from '../net/room';
import type { LiveLink, OpenLive } from '../net/live';
import { buzz } from '../sound/sfx';
import * as S from '../sound/miniSound';
import { Avatar, Face } from './Avatar';
import { FinalBoard } from './FinalBoard';
import { HelpSheet } from './HelpSheet';
import { fullFx } from './Moments';
import { WinPlate } from './WinShow';
import { board, bud, bush, colorOf, falling, flame, jar, label, loot, patch, person, PETAL, type G } from './bloom/art';
import { spot } from './bloom/spot';
import { setClock, untilServer } from './mini/common';
import { Particles } from './mini/particles';
import { isStopped, playNow } from './mini/playClock';
import { Stage } from './mini/Stage';

export function rulesText(s: BloomView['s']): string[] {
  const field = s.mode === 'field';
  return [
    field ? '꽃망울을 심으면 펑 터지면서 꽃잎이 네 쪽으로 퍼지고, 지나간 자리에 내 꽃이 피어요. 끝났을 때 내 꽃이 가장 많으면 이겨요.' : `꽃망울을 심으면 펑 터지면서 꽃잎이 네 쪽으로 퍼져요. 꽃잎에 맞으면 하트가 하나 줄어요. 하트 ${s.hearts}개를 다 잃으면 나가고, 끝까지 남으면 이겨요.`,
    '화면 왼쪽을 누른 채 밀면 걸어요. 오른쪽 「심기」를 누르면 서 있는 칸에 심어요. (컴퓨터는 화살표와 스페이스)',
    '심고 나서 2초 반 뒤에 터져요. 내 꽃잎에도 맞으니 모퉁이를 돌아 숨어요. 다른 꽃망울에 닿으면 이어서 터져요.',
    '장독은 꽃잎을 막아요. 덤불은 꽃잎이 닿으면 걷히고, 그 꽃잎은 거기서 멈춰요.',
    ...(s.items === 'on' ? ['덤불 속에 아이템이 있어요. 나와 있는 아이템은 꽃잎에 맞으면 없어져요.', ...LOOT_IDS.map((x) => `${LOOT[x].emoji} ${LOOT[x].title}: ${LOOT[x].text}`)] : []),
    ...(field ? [s.hinder === 'on' ? '꽃잎에 맞으면 1초 남짓 주저앉아요.' : '남의 꽃잎에는 안 맞아요. 내 꽃잎에 맞으면 1초 남짓 주저앉아요.'] : [`${s.time}초가 지나면 바깥부터 장독이 떨어져 꽃밭이 좁아져요. 깔리면 바로 끝이에요.`]),
    '내 화면에서 피했으면 피한 거예요. 인터넷이 느려서 못 본 꽃망울에는 안 맞아요.', ...(s.rounds > 1 ? [`${s.rounds}판의 점수를 더해요 (1등 ${POINTS[0]}점).`] : []),
  ];
}
interface Hud { left: number; buds: number; big: string; note: string; live: boolean; out: boolean; stun: boolean; flowers: string; warn: boolean }
const HUD0: Hud = { left: 0, buds: 1, big: '', note: '', live: false, out: false, stun: false, flowers: '', warn: false };
const SEC = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function BloomGame(props: {
  state: BloomView | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: BloomAction) => void;
  onAgain: () => void;
  onLobby: () => void;
  /** 화면 시계 (폰 하나 모드 · 미리보기). 없으면 서버 시각 */
  clock?: () => number;
  /** 폰끼리 자리를 바로 나누는 길 (온라인만) */
  live?: OpenLive;
}) {
  setClock(props.clock); const { state: st, players, names, mySeat } = props; const [help, setHelp] = useState(false);
  if (!st || st.game !== 'bloom') return <div class="center hint">게임을 준비하고 있어요…</div>;
  if (st.phase === 'final') {
    const list = Object.keys(st.points).filter((x) => players[x]).sort((a, b) => st.points[b] - st.points[a] || st.order.indexOf(a) - st.order.indexOf(b));
    return <FinalBoard title="💐 펑펑 꽃밭" rows={list.map((x) => ({ seat: x, main: `${st.points[x]}점`, sub: st.s.rounds === 1 && st.participants.includes(x) ? (st.s.mode === 'field' ? `꽃 ${count(st.w.paint, st.participants.indexOf(x))}칸` : st.ko[x] ? `${st.ko[x]}번 맞힘` : undefined) : undefined }))} players={players} names={names} mySeat={mySeat} isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby} />;
  }
  if (st.phase === 'wait') return <div class="dice-game fit-game bl"><div class="target-box"><div class="cup">💐</div><div>두 명부터 시작해요. NPC도 좋아요</div></div></div>;
  return (
    <div class="dice-game fit-game bl">
      <Garden key={`${raceNo(st)}`} {...props} st={st} onHelp={() => setHelp(true)} />
      {st.phase === 'result' && <Result {...props} st={st} />}
      {help && <HelpSheet title="💐 펑펑 꽃밭" lines={rulesText(st.s)} onClose={() => setHelp(false)} />}
    </div>
  );
}
type P = Parameters<typeof BloomGame>[0] & { st: BloomView };

function Result(p: P) {
  const { st, players, names, mySeat } = p; const field = st.s.mode === 'field';
  return (
    <div class="kt-result" role="status">
      <h2>💐 {st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 ` : ''}끝!</h2>
      <ol>{st.order.map((x) => (
        <li key={x} class={x === mySeat ? 'mine' : ''}><b>{['🥇', '🥈', '🥉'][st.place[x]] ?? st.place[x] + 1}</b>{players[x] && <Avatar avatar={players[x].avatar} size={30} ring={colorOf(st.participants.indexOf(x))} />}<span>{names[x] ?? '?'}</span><small>{field ? `꽃 ${count(st.w.paint, st.participants.indexOf(x))}칸` : st.ko[x] ? `${st.ko[x]}번 맞힘` : ''}</small><i>+{st.got[x] ?? 0}</i></li>
      ))}</ol>
      <WinPlate />
    </div>
  );
}

/** 화면의 쪽 → 판의 쪽 (눕힌 판에서는 가로 · 세로가 바뀐다) */
const TURNED: Dir[] = [3, 2, 1, 0];
/** 넓은 화면에서 방 위쪽 단추가 판의 오른쪽 위 구석을 얼마나 덮나 */
function headOf(el: HTMLElement | null): { w: number; h: number } {
  const head = el?.closest('.fit')?.querySelector(':scope > .room-head'); const a = el?.parentElement?.getBoundingClientRect(); const b = head?.getBoundingClientRect(); const c = head?.firstElementChild?.getBoundingClientRect(); if (!a || !b || !c) return { w: 0, h: 0 };
  const w = a.right - c.left; const h = b.bottom - a.top; return h > 8 && w > 0 && w < a.width ? { w, h } : { w: 0, h: 0 };
}
const KEYS: Record<string, Dir> = { ArrowUp: 0, w: 0, W: 0, 'ㅈ': 0, ArrowRight: 1, d: 1, D: 1, 'ㅇ': 1, ArrowDown: 2, s: 2, S: 2, 'ㄴ': 2, ArrowLeft: 3, a: 3, A: 3, 'ㅁ': 3 };

function Garden(p: P & { onHelp: () => void }) {
  const { st, players, names, mySeat: me } = p; const now = useRef(p); now.current = p; const T0 = useRef(playNow() + untilServer(st.goAt)).current; const clock = () => playNow() - T0; const env = envOf(st); const field = st.s.mode === 'field';
  const link = useRef<LiveLink | null>(null); const run = useRef<BloomRun>(null as never); run.current ??= new BloomRun(me, st, { act: (a) => now.current.onAction(a), send: (l) => link.current?.send(l), fast: () => link.current?.fast() ?? false }, clock()); const R = run.current;
  const V = useRef({ ms: 0, count: 9, big: '', bigAt: -1e9, note: '', noteAt: -1e9, shown: 0, keys: [] as Dir[], stick: [] as Dir[], padId: -1, ox: 0, oy: 0, turned: false, s: 30, x0: 0, y0: 0, fx: new Particles(fullFx()), warned: false, tick: 99, popAt: -1e9, chain: 0, head: { w: 0, h: 0 }, headAt: -1e9, mid: '' }).current; const box = useRef<HTMLOListElement>(null);
  const [hud, setHud] = useState<Hud>(HUD0); const [knob, setKnob] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null); const brb = !!players[me]?.brb; const mine = st.participants.indexOf(me);
  const big = (t: string) => { V.big = t; V.bigAt = V.ms; }; const note = (t: string) => { V.note = t; V.noteAt = V.ms; }; const nm = (x: string) => names[x] ?? '누군가';

  useEffect(() => { link.current = p.live?.((seat, line) => R.hear(seat, line, clock())) ?? null; return () => link.current?.stop(); }, []);
  useEffect(() => { R.sync(st, clock()); }, [st]);
  useEffect(() => { R.sleep(brb); }, [brb]);

  const steer = () => { const l = V.keys.length ? [...V.keys].reverse().slice(0, 2) : V.stick; R.want = V.turned ? l.map((d) => TURNED[d]) : l; };
  const plant = () => { if (!R.plant() && R.alive && R.playing && R.left() < 1) S.knock(); };
  const px = (x: number, y: number): [number, number] => { const [u, v] = V.turned ? [y, x] : [x, y]; return [V.x0 + (u + 0.5) * V.s, V.y0 + (v + 0.5) * V.s]; };
  const pxc = (c: number) => px(xOf(c), yOf(c));

  const say = () => {
    const l = R.events; if (!l.length) return; R.events = []; const fx = V.fx; fx.full = fullFx(); const s = V.s; const at = (): [number, number] => (R.me ? px(R.me.x, R.me.y) : [0, 0]);
    for (const e of l) switch (e.k) {
      case 'pop': {
        const [x, y] = pxc(e.bud.c); const c = PETAL[st.participants.indexOf(e.bud.by) % 8] ?? PETAL[0]; V.chain = V.ms - V.popAt < 260 ? V.chain + 1 : 1; V.popAt = V.ms; const near = R.me ? Math.abs(R.me.x - xOf(e.bud.c)) + Math.abs(R.me.y - yOf(e.bud.c)) < 5 : false;
        if (e.bud.r >= 5 || V.chain >= 3) S.blast(4 + V.chain); else S.poof(); S.popAir(); if (e.bud.by === me || near) buzz(18); fx.quake(near ? 5 : 2.5); fx.burst(x, y, [c[0], c[1], '#fff3b0'], 16, s * 5, { size: s * 0.14, ms: 700, gravity: s * 5 }); fx.ring(x, y, c[1], s * 1.1);
        for (const a of petals(e.bud)) if (burning(R.w, a, clock())) { const [u, v] = pxc(a); fx.burst(u, v, ['#43a04f', '#7fd06f', '#2c7a3f'], 7, s * 3.4, { size: s * 0.12, shard: true, ms: 520, gravity: s * 9 }); }
        if (V.chain === 2 || V.chain === 4 || V.chain === 6) fx.text(x, y - s, V.chain > 3 ? '와르르 펑펑!' : '펑펑!', c[1], s * 0.85); break;
      }
      case 'jar': { const [x, y] = pxc(e.c); S.thud(); fx.quake(3); fx.burst(x, y + s * 0.3, ['#d8c3a5', '#fff'], 8, s * 3, { size: s * 0.1, ms: 420 }); break; }
      case 'plant': S.plop(0); buzz(10); break; case 'kick': { const [x, y] = at(); S.flickOff(); buzz(25); fx.text(x, y - s * 0.9, '뻥!', '#ffe066', s * 0.8); break; }
      case 'item': { const [x, y] = at(); S.gotIt(); buzz(12); fx.text(x, y - s * 0.9, `${LOOT[e.l].emoji} ${{ s: '하나 더!', w: '더 멀리!', v: '빨라졌다!', k: '뻥 차기!', h: '한 번 막기!' }[e.l]}`, '#ffe066', s * 0.62); fx.burst(x, y, ['#ffd43b', '#fff'], 8, s * 3, { size: s * 0.09, ms: 420 }); break; }
      case 'ouch': { const [x, y] = at(); S.splat(9); buzz([70, 40, 90]); fx.quake(11); fx.burst(x, y, ['#ff6b9d', '#ffd43b', '#9775fa', '#fff'], 26, s * 6, { size: s * 0.15, ms: 800, gravity: s * 6 }); if (!R.alive) { S.fall(); big('꽃범벅!'); } else { S.boing(); note(field ? '🌸 꽃범벅! 잠깐 주저앉아요' : '💔 꽃잎에 맞았어요'); } break; }
      case 'block': S.shieldPop(); buzz(40); note('👒 밀짚모자가 막았어요!'); break; case 'got': S.perfect(4); buzz(30); note(`🎯 ${iga(nm(e.who))} 내 꽃잎에 맞았어요!`); break;
      case 'dead': { if (e.who === me) { if (!hud.out) V.noteAt = V.ms; break; } const q = R.seen(clock()).find((x) => x.seat === e.who); if (q) { const [x, y] = px(q.x, q.y); fx.burst(x, y, ['#ff6b9d', '#ffd43b', '#9775fa', '#fff'], 26, s * 6, { size: s * 0.15, ms: 800, gravity: s * 6 }); } S.fall(); note(e.by === me ? `🎯 ${iga(nm(e.who))} 내 꽃잎에 나갔어요!` : e.by === '' ? `🏺 ${iga(nm(e.who))} 장독에 깔렸어요` : `🌸 ${iga(nm(e.who))} 나갔어요`); break; }
      case 'back': note('다시 내가 움직여요'); break;
    }
  };
  const step = (dt: number) => {
    V.ms += dt; const T = clock(); const c = Math.ceil(-T / 1000); if (T < 0 && c <= 3 && c < V.count) { V.count = c; S.count(c); big(String(c)); } else if (T >= 0 && V.count > 0 && T < 1_500) { V.count = 0; S.green(); big('심어라!'); buzz(60); }
    if (!isStopped()) { R.step(T); say(); } V.fx.step(dt); const span = spanOf(st.s); if (st.phase === 'play') { if (!field && !V.warned && T > span - 3_000 && T < span + 2_000) { V.warned = true; S.rushBell(); big('꽃밭이 좁아져요!'); } const s = Math.ceil((span - T) / 1000); if (field && s <= 5 && s > 0 && s < V.tick) { V.tick = s; S.hurry(s); } }
    if (V.ms - V.shown > 120) {
      V.shown = V.ms; const h: Hud = { left: Math.max(0, span - Math.max(0, T)), buds: R.left(), big: V.ms - V.bigAt < 1_100 ? V.big : '', note: V.ms - V.noteAt < 1_900 ? V.note : '', live: T > 0, out: !R.alive, stun: R.stunned(), flowers: field ? st.participants.map((_, i) => count(R.w.paint, i)).join(' ') : '', warn: !field && T > span };
      h.left = Math.ceil(h.left / 1000) * 1000; setHud((o) => ((Object.keys(h) as (keyof Hud)[]).every((x) => o[x] === h[x]) ? o : h));
    }
  };
  const draw = (g: G, w: number, h: number) => {
    const T = clock(); const wide = w > h; if (wide !== V.turned) { V.turned = wide; steer(); } const [cols, rows] = wide ? [H, W] : [W, H]; if (V.ms - V.headAt > 500) { V.headAt = V.ms; V.head = headOf(box.current); } const { s, x0, y0 } = spot(w, h, cols, rows, V.head); if (s < 6) return; const bw = s * cols; const bh = s * rows; V.s = s; V.x0 = x0; V.y0 = y0; const mid = `${Math.round(x0 + bw / 2)}px`; if (mid !== V.mid) { V.mid = mid; box.current?.parentElement?.style.setProperty('--mid', mid); }
    const world = R.w; const full = fullFx(); g.save(); V.fx.jolt(g); board(g, V.x0, V.y0, bw, bh, s, cols, rows);
    for (let c = 0; c < CELLS; c++) { if (world.paint[c] !== '.' && world.grid[c] === '.') { const [x, y] = pxc(c); patch(g, Number(world.paint[c]), s, x, y, c); } }
    // 시작 전: 내 자리를 알려 준다
    if (T < 0 && mine >= 0) { const [x, y] = pxc(startOf(mine)); g.fillStyle = `rgba(255,255,255,${0.35 + 0.25 * Math.sin(V.ms / 160)})`; g.beginPath(); g.arc(x, y, s * 0.62, 0, Math.PI * 2); g.fill(); }
    for (let c = 0; c < CELLS; c++) { const l = lootAt(world, c, T); if (l) { const [x, y] = pxc(c); loot(g, l, s, x, y, V.ms); } }
    for (const b of world.buds) if (b.x === undefined && b.at <= T) { const q = budPos(b, T); const [x, y] = px(q.x, q.y); bud(g, st.participants.indexOf(b.by), s, x, y, Math.min(1, Math.max(0, 1 - (popAt(b) - T) / 2_500)), V.ms); }
    for (const b of world.buds) if (b.x !== undefined && T >= b.x && T < b.x + FLAME_MS) { const q = (T - b.x) / FLAME_MS; const i = Math.max(0, st.participants.indexOf(b.by)); const x = xOf(b.c); const y = yOf(b.c); armsOf(b).forEach((a, d) => { for (let n = a.n; n >= 1; n--) { const [u, v] = px(x + [0, 1, 0, -1][d] * n, y + [-1, 0, 1, 0][d] * n); flame(g, i, s, u, v, q, (d % 2 === 1) !== wide ? 1 : 2, n === a.n, V.ms); } }); const [u, v] = pxc(b.c); flame(g, i, s, u, v, q, 0, false, V.ms); }
    // 서 있는 것들은 위에서 아래로: 아래 것이 앞을 가린다
    const seen = R.seen(T).filter((x) => !x.out); const line = (x: number, y: number) => (wide ? x : y); const folk = seen.map((x) => ({ x, v: line(x.x, x.y) }));
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) { const c = wide ? q * W + r : r * W + q; const [x, y] = [V.x0 + (q + 0.5) * s, V.y0 + (r + 0.5) * s]; if (world.grid[c] === '#') jar(g, s, x, y); else { if (world.grid[c] === 'b') bush(g, s, x, y, c, full ? Math.sin(V.ms / 700 + c) * s * 0.012 : 0); const j = jarTime(c, env) - T; if (j > 0 && j < JAR_WARN && !isJar(c)) falling(g, s, x, y, j, JAR_WARN, V.ms); } }
      for (const { x: k } of folk.filter((f) => Math.round(f.v) === r).sort((a, b) => a.v - b.v)) { const [x, y] = px(k.x, k.y); const pl = now.current.players[k.seat]; person(g, s, x, y, { i: st.participants.indexOf(k.seat), face: pl?.avatar.face ?? '🙂', acc: pl?.avatar.acc ?? '', go: k.go, hat: k.hat, safe: k.safe, stun: k.stun, me: k.seat === me, clock: V.ms + st.participants.indexOf(k.seat) * 137 }); }
    }
    if (T < 900) for (const { x: k } of folk) { const [x, y] = px(k.x, k.y); label(g, k.seat === me ? '나' : nm(k.seat), x, y - s > V.y0 ? y - s * 0.95 : y + s * 0.78, Math.max(12, s * 0.42), w, k.seat === me ? '#ffe066' : '#fff'); } V.fx.draw(g); g.restore();
  };

  // 걷는 판: 손가락을 댄 곳이 가운데. 많이 민 쪽이 첫째, 비스듬히 밀면 다른 쪽도 둘째로 (첫째가 막히면 그리로)
  const pad = (e: PointerEvent, on: boolean) => {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect(); if (e.type === 'pointerdown') { if (V.padId >= 0) return; e.preventDefault(); V.padId = e.pointerId; V.ox = e.clientX; V.oy = e.clientY; try { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* 없어도 된다 */ } } if (e.pointerId !== V.padId) return;
    if (!on) { V.padId = -1; V.stick = []; setKnob(null); steer(); return; } let dx = e.clientX - V.ox; let dy = e.clientY - V.oy; const l = Math.hypot(dx, dy); const far = 46; if (l > far) { V.ox += dx * (1 - far / l); V.oy += dy * (1 - far / l); dx *= far / l; dy *= far / l; }
    const ax = Math.abs(dx); const ay = Math.abs(dy); const u: Dir = dx > 0 ? 1 : 3; const v: Dir = dy > 0 ? 2 : 0; const was = V.stick[0]; const flat = was === undefined ? ax > ay : was % 2 === 1 ? ax * 1.25 > ay : ax > ay * 1.25; V.stick = Math.max(ax, ay) < 9 ? [] : flat ? (ay > ax * 0.42 ? [u, v] : [u]) : ax > ay * 0.42 ? [v, u] : [v]; setKnob({ x: V.ox - box.left, y: V.oy - box.top, dx, dy }); steer();
  };
  const keys = useRef<(e: KeyboardEvent, on: boolean) => void>(() => {}); keys.current = (e, on) => { if ((e.target as HTMLElement | null)?.closest?.('input,textarea,[role=dialog]')) return; const d = KEYS[e.key]; if (d !== undefined) { V.keys = V.keys.filter((x) => x !== d); if (on) V.keys.push(d); steer(); } else if (e.key === ' ' || e.key === 'Enter') { if (on && !e.repeat) plant(); } else return; e.preventDefault(); };
  useEffect(() => {
    const a = (e: KeyboardEvent) => keys.current(e, true); const b = (e: KeyboardEvent) => keys.current(e, false); const off = () => { V.keys = []; V.stick = []; V.padId = -1; setKnob(null); steer(); }; window.addEventListener('keydown', a); window.addEventListener('keyup', b); window.addEventListener('blur', off); document.addEventListener('visibilitychange', off);
    return () => { window.removeEventListener('keydown', a); window.removeEventListener('keyup', b); window.removeEventListener('blur', off); document.removeEventListener('visibilitychange', off); };
  }, []);
  const flowers = hud.flowers ? hud.flowers.split(' ') : []; const g = st.gear[me]; const can = mine >= 0 && !hud.out && !brb && st.phase !== 'result'; const bubbles = Object.entries(p.bubbles).filter(([x, m]) => x !== me && m?.text).slice(-2);
  return (
    <>
      <Stage label="꽃밭. 화살표로 걷고 스페이스로 꽃망울을 심어요" class="bloom" step={step} draw={draw} />
      <ol ref={box} class={`bl-who${st.participants.length > 5 ? ' many' : ''}`} aria-label="사람들">{st.participants.map((x, i) => players[x] && <li key={x} id={`seat-${x}`} class={`${x === me ? 'me' : ''}${st.out[x] !== undefined ? ' out' : ''}`} style={{ '--c': colorOf(i) }}><span class="seat-avatar"><Face face={players[x].avatar.face} /></span><b>{p.away[x] ? '💤' : field ? flowers[i] ?? 0 : st.out[x] !== undefined ? '🌸' : <><i class="ht">♥</i>{st.hp[x] ?? 0}</>}</b></li>)}</ol>
      <div class={`bl-time${hud.warn || (field && hud.live && hud.left <= 10_000) ? ' hot' : ''}`} role="timer">{hud.warn ? '🏺' : SEC(hud.left)}</div>
      {hud.big && <div class="kt-big bl-big" key={hud.big} aria-live="assertive">{hud.big}</div>}
      {hud.note && <div class="kt-note bl-note" key={hud.note}>{hud.note}</div>}
      {bubbles.length > 0 && <div class="kt-talk">{bubbles.map(([x, m]) => <div key={x}>{players[x] && <Face face={players[x].avatar.face} />} {m.text}</div>)}</div>}
      {!hud.live && st.phase === 'ready' && <div class="kt-tip bl-tip">{st.round > 1 ? `${st.round}판째! ` : ''}{field ? '내 꽃을 가장 많이 피워요' : '끝까지 남으면 이겨요'}<br /><small>{st.s.speed !== 'normal' ? `걸음 ${PACES[st.s.speed].label} · ` : ''}심고, 모퉁이로 숨기!</small></div>}
      {can ? (
        <>
          <div class="bl-pad" role="group" aria-label="걷기 (누른 채 밀기)" onPointerDown={(e) => pad(e as never, true)} onPointerMove={(e) => pad(e as never, true)} onPointerUp={(e) => pad(e as never, false)} onPointerCancel={(e) => pad(e as never, false)}>
            <div class={`bl-stick${knob ? ' on' : ''}`} style={knob ? { left: `${knob.x}px`, top: `${knob.y}px` } : undefined}><i style={knob ? { transform: `translate(${knob.dx}px, ${knob.dy}px)` } : undefined} /></div>
          </div>
          <div class="bl-btns">
            {g && <div class="bl-gear" aria-label="가진 것"><span>🌱{g.s}</span><span>🚿{g.w}</span>{g.v > 0 && <span>👟{g.v}</span>}{g.k > 0 && <span>🥾</span>}{g.h > 0 && <span>👒</span>}</div>}
            <button class={`bl-plant${hud.buds < 1 || hud.stun ? ' empty' : ''}`} style={{ '--c': colorOf(mine) }} onPointerDown={(e) => { e.preventDefault(); plant(); }} onContextMenu={(e) => e.preventDefault()} aria-label={`심기, ${hud.buds}개 남음`}><i>🌷</i><small>심기</small><em>{hud.buds}</em></button>
          </div>
        </>
      ) : st.phase !== 'result' && <div class="kt-tip low">{brb ? '🚽 쉬는 동안 NPC가 맡고 있어요' : mine < 0 ? '👀 다음 판부터 같이 해요' : '🌸 꽃범벅! 남은 사람을 구경해요'}</div>}
      <button class="chip ghost bl-help" onClick={p.onHelp} aria-label="규칙 보기">?</button>
    </>
  );
}

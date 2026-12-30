// 📦 택배 블록 대결 화면. 판의 셈은 engine/mini/parcel.ts, 그림은 parcelArt.ts, 누가 누구에게 보냈나는 심판(minigames.ts).
// 내 판은 이 폰에서만 돌고, 「보냈다 · 창고 높이 · 하트를 잃었다 · 문을 닫았다」만 보낸다. 반품은 보낸 뒤 몇 초 있다가 올라오니 인터넷이 조금 늦어도 된다.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { DUEL_MS, alive, boxesOf, closedRest, isOut, maxHp } from '../../engine/mini/battle';
import {
  PH, PW, RUSH_ID, RUSH_MS, fixParcel, parcelAt, rebuild, receive, rushAt, shove, skipTo, skyHeights, skyOf, slam, spin, startParcel, stepParcel, warnMs, type ParcelEvent, type ParcelRun,
} from '../../engine/mini/parcel';
import { buzz, play } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { loadDuel, saveDuel } from '../../profile/store';
import { Avatar } from '../Avatar';
import { fullFx } from '../Moments';
import { Hearts, type BattleProps } from './Battle';
import { untilServer, useTick } from './common';
import { LOOK, drawParcel, layoutOf, newParcelFx, type ParcelFx } from './parcelArt';
import { Particles } from './particles';
import { Stage, keyOf, mirrored, type Pointer } from './Stage';
import { isStopped, playLater, playNow, stopLater, type Later } from './playClock';

/** 이만큼 넘게 멈췄던 폰은 대리가 쌓던 판(높이)을 이어받는다. 자리 비움 기준(10초)보다 조금 짧게 */
const LOST_MS = 9_000;
/** 높이만 알리는 것은 이보다 자주 보내지 않는다 */
const BEAT_MS = 4_000;

/** 남의 창고: 세로줄 높이만 보인다 */
export function Sky(props: { sky?: string; out?: boolean }) {
  const h = skyHeights(props.sky);
  return <span class={`pk-sky${props.out ? ' out' : Math.max(...h) >= PH - 3 ? ' hot' : ''}`} role="img" aria-label={`창고 높이 ${Math.max(...h)}`}>{h.map((v, i) => <i key={i} style={{ height: `${Math.min(100, (v / PH) * 100)}%` }} />)}</span>;
}

export function DuelGame(p: BattleProps) {
  const { st, me, players, names } = p; const { bt, seed } = st; const lv = st.s.level; const P = st.participants;
  const now = useRef(p); now.current = p;
  const t0 = useRef(playNow() + untilServer(st.goAt)).current; const t = () => playNow() - t0;
  const key = `${st.goAt}:${me}`;
  const run = useRef<ParcelRun>(null as never); const fx = useRef<ParcelFx>(null as never); fx.current ??= newParcelFx(new Particles(fullFx()));
  const lost = useRef(false);
  if (!run.current) {
    const old = loadDuel(key); run.current = old ? fixParcel(old as Partial<ParcelRun>) : startParcel(lv);
    // 처음부터 못 한 폰: 보이던 높이로 판을 만든다
    if (!old && t() > 3_000) lost.current = true;
    if (isOut(bt, me)) run.current.out = bt.out[me];
  }
  const R = run.current;
  const [hud, setHud] = useState({ rows: 0, hp: R.hp, sec: 0, rush: false }); const [closed, setClosed] = useState(isOut(bt, me));
  const shown = useRef(0); const beat = useRef({ at: 0, sky: '' }); const soft = useRef(false); const rang = useRef(false); const done = bt.step === 'show';
  const live = alive(bt, P); const foes = live.filter((x) => x !== me); const resting = !!players[me]?.brb;
  const act: BattleProps['onAction'] = (a) => now.current.onAction(a);
  const say = (text: string, bad = false) => { fx.current.banner = { text, at: fx.current.clock, bad }; };

  // 나에게 온 것 · 내가 보낸 것
  useEffect(() => {
    if (R.out !== null || lost.current) return;
    for (const b of boxesOf(P, bt.box)) {
      if (b.id < R.got) continue;
      if (b.to === me && t() - b.at < 12_000) { receive(R, { n: b.n, at: Math.max(b.at, t() - warnMs(lv) + 1_200), id: b.id }); const who = names[b.by] ?? '누군가'; if (b.n < 0) { say(`${who}의 응원! 반품을 막아 줘요`); S.shieldOn(); } else { say(`${who}의 반품 ${b.n}줄!`, true); S.incoming(); buzz([25, 30, 25]); } }
      else if (b.by === me && b.n > 0) say(`${names[b.to] ?? '?'}에게 반품 ${b.n}줄!`);
    }
    R.got = bt.nbox;
  }, [bt.nbox]);
  useEffect(() => { if (isOut(bt, me) && !closed) { if (R.out === null) R.out = bt.out[me]; const id = playLater(() => setClosed(true), 1_400); return () => stopLater(id); } }, [bt.out[me]]);
  useEffect(() => { play('beep'); }, []);

  const px = () => { const c = document.querySelector('.pk .mst canvas')?.getBoundingClientRect(); return layoutOf(c?.width || 300, c?.height || 420); };
  const paint = (list: ParcelEvent[], hard = false) => {
    const f = fx.current; const L = px(); const cx = (x: number) => L.bx + (x + 0.5) * L.s; const cy = (y: number) => L.by + (y - 1.5) * L.s;
    for (const e of list) {
      if (e.type === 'land') {
        S.putBox(hard); soft.current = false; f.put = { at: f.clock, cells: e.cells }; const low = Math.max(...e.cells.map((c) => c[1]));
        if (hard) { buzz(12); f.ps.quake(1.6); for (const [x, y] of e.cells) if (y === low) f.ps.burst(cx(x), cy(y) + L.s * 0.4, ['#e8d5b7', '#c9b08a'], 5, 90, { size: 2.6, ms: 320, from: Math.PI, to: Math.PI * 2 }); }
      } else if (e.type === 'ship') {
        const n = e.ys.length; S.shipOut(n, e.combo); buzz(n > 1 ? [30, 30, 50] : 25); f.ship = { ys: e.ys, grid: e.before, link: e.link, at: f.clock, n }; f.trucks.push({ at: f.clock, y: e.ys[e.ys.length - 1], n });
        for (const y of e.ys) for (let x = 0; x < PW; x++) { const c = LOOK[e.before[y * PW + x].toLowerCase()]; f.ps.burst(cx(x), cy(y), c ? [c[0], c[1], '#ffffff'] : ['#b3a698', '#ffffff'], n > 2 ? 5 : 3, 170 + n * 25, { size: 3.4, shard: true, ms: 620, gravity: 420 }); }
        const mid = cx(PW / 2 - 0.5); const at = cy(e.ys[0]) - L.s; const word = e.empty ? '텅 빈 창고!' : n >= 4 ? '한 트럭 가득!' : n === 3 ? '세 줄 발송!' : n === 2 ? '두 줄 발송!' : e.combo >= 2 ? `${e.combo}연속 발송!` : '발송!';
        f.ps.text(mid, at, word, n >= 3 || e.empty ? '#ffd43b' : '#ffffff', Math.min(L.s * 1.35, 20 + n * 4), 950);
        if (e.star) { S.power(); f.ps.text(mid, at + L.s * 1.5, '⭐ 특급 +2', '#ffe066', L.s * 0.95, 1_000); }
        if (e.block > 0) { S.blocked(); f.ps.ring(L.bx, L.by + L.s * (PH - 1), '#63e6be', L.s * 2.4, 420); if (!e.send) f.ps.text(mid, at + L.s * 1.4, `반품 ${e.block}줄 막았다!`, '#63e6be', L.s * 0.9, 1_000); }
        if (n >= 3 || e.empty) { f.ps.quake(3); for (let i = 0; i < 4; i++) f.ps.burst(cx(i * 2 + 0.5), L.by + L.s * 4, ['#ffe066', '#ff8787', '#74c0fc', '#8ce99a'], 14, 220, { size: 4, ms: 1_000, gravity: 180 }); }
        if (e.send > 0) act({ type: st.s.hinder === 'off' ? 'beat' : 'send', n: e.send, sky: skyOf(R.grid) }); beat.current = e.send > 0 ? { at: R.t, sky: skyOf(R.grid) } : beat.current;
      } else if (e.type === 'rise') { S.comeBack(e.n); buzz([40, 25, 40]); f.rise = { at: f.clock, n: e.n }; f.ps.quake(1.4 + e.n * 0.6); f.ps.burst(cx(PW / 2 - 0.5), L.by + L.s * PH, ['#b3a698', '#fa5252', '#e8d5b7'], 18, 170, { size: 3.6, shard: true, from: Math.PI, to: Math.PI * 2, gravity: 300 }); }
      else if (e.type === 'rush' && !rang.current) { rang.current = true; S.rushBell(); say('🎑 명절 대목! 반품이 저절로 와요', true); }
      else if (e.type === 'tidy') { S.spillOver(); buzz([70, 40, 70]); f.tidy = { at: f.clock, grid: e.before, link: e.link }; f.ps.quake(5); f.ps.text(cx(PW / 2 - 0.5), L.by + L.s * 5, '와르르! 하트 하나', '#ff8787', L.s * 1.05, 1_300); act({ type: 'hurt', v: R.hp }); act({ type: 'beat', sky: skyOf(R.grid) }); }
      else if (e.type === 'out') { S.spillOver(); S.giveUp(); buzz([90, 50, 120]); f.ps.quake(6); for (let i = 0; i < 4; i++) f.ps.burst(cx(i * 2 + 0.5), L.by + L.s * 3, ['#c9a26d', '#8a5a2b', '#ffffff'], 12, 200, { size: 5, shard: true, ms: 1_000, gravity: 380 }); act({ type: 'out', v: R.out! }); }
    }
  };
  const step = (dt: number) => {
    const f = fx.current; f.clock += dt; f.ps.step(dt); const T = Math.min(DUEL_MS, t()); const q = now.current; if (T < 0) return;
    if (R.out === null && q.st.bt.step !== 'show' && !q.players[me]?.brb && T < DUEL_MS) {
      if (lost.current || T - R.t > LOST_MS) { // 대리가 쌓던 판을 이어받는다
        lost.current = false; Object.assign(R, rebuild(R, q.st.bt.sky[me], seed)); R.i = Math.max(R.i, Math.round(T / 2_250)); R.hp = q.st.bt.hp[me] ?? R.hp; R.got = q.st.bt.nbox; while (T >= rushAt(R.rush)) R.rush++; skipTo(R, T); R.wait = T + 900; say('다시 이어서 쌓아요');
      } else if (T - R.t > 500) skipTo(R, T);
      const had = R.i; paint(stepParcel(R, seed, lv, T, soft.current)); if (R.i !== had) saveDuel(key, R);
      if (T - beat.current.at > BEAT_MS) { const sky = skyOf(R.grid); if (sky !== beat.current.sky) { beat.current = { at: T, sky }; act({ type: 'beat', sky }); } }
    }
    if (f.clock - shown.current > 150) { shown.current = f.clock; const h = { rows: R.rows, hp: R.hp, sec: Math.max(0, Math.ceil((DUEL_MS - T) / 1000)), rush: T >= RUSH_MS }; setHud((o) => (o.rows === h.rows && o.hp === h.hp && o.sec === h.sec && o.rush === h.rush ? o : h)); }
  };
  // 쉬는 중(🚽)이던 사람이 돌아오면 대리가 쌓던 판부터
  useEffect(() => { if (resting) return () => { lost.current = true; }; }, [resting]);

  const can = () => !isStopped() && R.out === null && !done && !resting && t() >= 0; const kind = () => parcelAt(seed, lv, R.i);
  const go = (dx: number) => { if (can() && shove(R, kind(), dx)) { S.nudge(); return true; } return false; };
  const turn = () => { if (can() && spin(R, kind())) { S.turnBox(); buzz(8); } };
  const drop = () => { if (!can() || !R.on) return; paint(slam(R, seed, lv), true); saveDuel(key, R); };

  // 손가락: 옆으로 끌면 옮기고, 톡 치면 돌리고, 아래로 끌면 빨리 내리고, 아래로 휙 튕기면 쿵
  const finger = useRef<{ x0: number; y0: number; x: number; at: number; moved: boolean; i: number } | null>(null);
  const point = (q: Pointer, w: number, h: number) => {
    const L = layoutOf(w, h); const F = finger.current; const T = playNow();
    if (q.type === 'down') { finger.current = { x0: q.x, y0: q.y, x: q.x, at: T, moved: false, i: R.i }; return; }
    if (!F) return;
    if (q.type === 'move') {
      const one = Math.max(18, L.s * 0.85); while (Math.abs(q.x - F.x) >= one) { const d = Math.sign(q.x - F.x); F.x += d * one; F.moved = true; go(d); }
      const down = q.y - F.y0; const fresh = F.i === R.i; soft.current = fresh && down > 30 && down > Math.abs(q.x - F.x0) * 1.2 && T - F.at > 170; if (soft.current) F.moved = true;
      return;
    }
    finger.current = null; const down = q.y - F.y0; const ms = T - F.at; soft.current = false;
    if (down > 42 && ms < 280 && down > Math.abs(q.x - F.x0) * 1.6 && F.i === R.i) drop();
    else if (!F.moved && ms < 420 && Math.abs(down) < 20 && Math.abs(q.x - F.x0) < 16) turn();
  };
  // 단추: 누르고 있으면 이어서 움직인다
  const rep = useRef<Later | null>(null);
  const hold = (side: number) => ({
    onPointerDown: (e: PointerEvent) => { e.preventDefault(); const dx = mirrored() ? -side : side; go(dx); const again = () => { go(dx); rep.current = playLater(again, 62); }; if (rep.current) stopLater(rep.current); rep.current = playLater(again, 210); },
    onPointerUp: release, onPointerLeave: release, onPointerCancel: release, onContextMenu: (e: Event) => e.preventDefault(),
  });
  function release() { if (rep.current) stopLater(rep.current); rep.current = null; }
  useEffect(() => release, []);
  const keysRef = useRef({ go, turn, drop }); keysRef.current = { go, turn, drop };
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if ((e.target as HTMLElement | null)?.closest?.('input, textarea')) return; const k = keysRef.current; const way = keyOf(e.key); if (way === 'ArrowLeft') k.go(-1); else if (way === 'ArrowRight') k.go(1); else if (e.key === 'ArrowUp') { if (!e.repeat) k.turn(); } else if (e.key === 'ArrowDown') soft.current = true; else if (e.key === ' ') { if (!e.repeat) k.drop(); } else return; e.preventDefault(); };
    const up = (e: KeyboardEvent) => { if (e.key === 'ArrowDown') soft.current = false; };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  const warn = (at: number, id: number) => (id >= RUSH_ID ? 0 : at + warnMs(lv) - R.t);
  if (closed) return <Closed {...p} />;
  const tip = t() < 5_000 && R.rows === 0;
  return (
    <div class="mini-box full pk">
      <div class={`mh pk-hud${hud.rush ? ' hurry' : ''}`}><div class="mh-row"><b class="mh-main">🚚 {hud.rows}줄 <small>{hud.rush ? '명절 대목!' : `남은 창고 ${live.length}`}</small></b><span class="mh-right"><Hearts n={hud.hp} max={maxHp('duel', lv)} /></span></div><i class="mh-bar" style={{ transform: `scaleX(${Math.min(1, (hud.sec * 1000) / DUEL_MS)})` }} /></div>
      <Stage label="상자를 쌓아 한 줄씩 채우기" class="ware" step={step} draw={(g, w, h) => drawParcel(g, w, h, R, seed, lv, fx.current, { rush: hud.rush ? 1 : 0, warn, next: h < 260 ? 2 : 3 })} onPointer={point}>
        {tip && <span class="mst-tip pk-tip">👆 옆으로 끌기 · 톡 치면 돌리기 · 아래로 휙 쿵!</span>}
        {(done || resting) && <span class="mst-tip pk-tip">{resting ? '🚽 쉬는 동안 대리가 쌓고 있어요' : foes.length ? '⏱ 끝! 창고를 살펴봐요' : '🏆 마지막 창고!'}</span>}
      </Stage>
      <div class="pk-l"><button class="btn big pk-key" aria-label="왼쪽으로" {...hold(-1)}>◀</button><button class="btn big pk-key" aria-label="오른쪽으로" {...hold(1)}>▶</button></div>
      <div class="pk-r"><button class="btn big pk-key" aria-label="돌리기" onPointerDown={(e) => { e.preventDefault(); turn(); }}>🔄<small>돌리기</small></button><button class="btn big primary pk-key" aria-label="쿵 내리기" onPointerDown={(e) => { e.preventDefault(); drop(); }}>⏬<small>쿵!</small></button></div>
    </div>
  );
}

/** 떨어진 사람이 끼어드는 화면의 말과 그림. 동물 톡톡 대결도 같이 쓴다 */
interface ClosedLook { head: string; bad: string; good: string; icon: string; left: string; gauge: (seat: string) => ComponentChildren }
/** 문을 닫은 사람: 남은 창고에 반품이나 응원을 보내는 배달 기사 */
export function Closed(p: BattleProps & { look?: ClosedLook }) {
  const look = p.look ?? { head: '🛵 이제 배달 기사!', bad: '📦 반품 한 줄', good: '💝 응원 (한 줄 막기)', icon: '📦', left: '남은 창고', gauge: (x: string) => <Sky sky={p.st.bt.sky[x]} /> };
  const { st, me, players, names } = p; const { bt } = st; const P = st.participants; const live = alive(bt, P).filter((x) => x !== me); const calm = st.s.hinder === 'off'; // 상대 방해를 끈 판: 구경만
  const [help, setHelp] = useState(false); const [last, setLast] = useState(-1e9); const [aim, setAim] = useState(''); useTick(200, true);
  const rest = closedRest(bt, P); const wait = Math.max(0, rest - (playNow() - last)); const done = bt.step === 'show';
  const news = boxesOf(P, bt.box).pop();
  return (
    <div class="mini-box full wr pk-out">
      <div class="mh"><div class="mh-row"><b class="mh-main">{calm ? '👀 이제 구경해요' : look.head}</b><span class="mh-right">{done ? '끝!' : calm ? '' : wait > 0 ? `${Math.ceil(wait / 1000)}초` : '보내요!'}</span></div><i class="mh-bar" style={{ transform: `scaleX(${calm ? 0 : 1 - wait / rest})` }} /></div>
      {!calm && <div class="pk-pick" role="group" aria-label="보낼 것">
        <button class={`btn${help ? '' : ' on'}`} aria-pressed={!help} onClick={() => { play('tap'); setHelp(false); }}>{look.bad}</button>
        <button class={`btn${help ? ' on' : ''}`} aria-pressed={help} onClick={() => { play('tap'); setHelp(true); }}>{look.good}</button>
      </div>}
      <div class={`wr-foes n${live.length}`}>{live.map((x) => (
        <button key={x} class={`sn-card wr-foe${aim === x && wait > 0 ? ' aim' : ''}`} disabled={calm || wait > 0 || done} onPointerDown={(e) => { e.preventDefault(); if (calm || playNow() - last < rest) return; setLast(playNow()); setAim(x); if (help) S.shieldOn(); else S.hurl(); buzz(30); p.onAction({ type: 'throw', to: x, ...(help ? { help: true } : {}) }); }}>
          {players[x] && <Avatar avatar={players[x].avatar} size={44} ring={players[x].color} />}<b class="sn-name">{names[x]}</b>{look.gauge(x)}<Hearts n={bt.hp[x] ?? 0} />{aim === x && rest - wait < 1_200 && <span class="wr-fly">{help ? '💝' : look.icon}</span>}
        </button>))}</div>
      <div class="hint">{news && news.to ? `${names[news.by] ?? '?'} ${news.n < 0 ? '💝' : look.icon} ${names[news.to] ?? '?'}` : `${look.left} ${live.length}`}</div>
    </div>
  );
}

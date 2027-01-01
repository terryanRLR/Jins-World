// 🐾 동물 톡톡 대결 화면. 판의 셈은 engine/mini/zoo.ts, 그림은 zooArt.ts, 누가 누구에게 보냈나는 심판(minigames.ts).
// 내 판은 이 폰에서만 돌고, 「보냈다 · 밤송이 수 · 점수 · 하트를 잃었다 · 숲을 떠났다」만 보낸다 (택배 블록 대결과 같은 길).
// 점수 내기(기본)에는 하트가 없다: 판이 가득 차면 3초 동안 치우고 이어 한다. 끝나는 순간 마지막 점수를 한 번 더 보낸다.
import { timeText } from './lives';
import { useEffect, useRef, useState } from 'preact/hooks';
import { alive, boxesOf, isOut, maxHp } from '../../engine/mini/battle';
import {
  GUST_ID, GUST_MS, ZOO_STEP_MS, ZOO_SWAP_MS, burrsIn, burrsWaiting, catchBurrs, dueAt, fixZoo, playZoo, rebuildZoo, startZoo, stepScore, stepZoo, zooMoves, zooMs, zooNear, zooPlan, type ZooEvent, type ZooRun, type ZooStep,
} from '../../engine/mini/zoo';
import { buzz, play } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { loadDuel, saveDuel } from '../../profile/store';
import { fullFx } from '../Moments';
import { Hearts, type BattleProps } from './Battle';
import { untilServer } from './common';
import { box } from './dishArt';
import { Closed } from './Parcel';
import { Particles } from './particles';
import { Stage, type Pointer } from './Stage';
import { isStopped, playLater, playNow, stopLater } from './playClock';
import { BITS, drawTile } from './zooArt';

type G = CanvasRenderingContext2D;
const EAT = 160; const FALL = ZOO_STEP_MS - EAT; const NOPE = 240; const LAND = 260; const FILL = 420;
/** 이만큼 넘게 멈췄던 폰은 대리가 하던 판(밤송이 수)을 이어받는다 */
const LOST_MS = 9_000;
/** 밤송이 수만 알리는 것은 이보다 자주 보내지 않는다 */
const BEAT_MS = 2_500;
/** 이만큼 가만히 있으면 할 수 있는 것을 흔들어 알려 준다 */
const HINT = { easy: 3_000, normal: 5_000, hard: 9_000 } as const;
/** 판 위에 오는 밤송이가 줄 서는 띠 */
const STRIP = 34;

type Anim =
  | { k: 'swap' | 'nope'; at: number; a: number; b: number }
  | { k: 'eat'; at: number; step: ZooStep }
  | { k: 'fall'; at: number; step: ZooStep }
  /** 밤송이가 위에서 떨어진다 */
  | { k: 'land'; at: number; cells: number[]; next: string }
  /** 판이 통째로 새로 내려온다 */
  | { k: 'fill'; at: number };

/** 남의 숲: 밤송이가 얼마나 찼는지만 보인다 */
export function Load(props: { n?: number; cap: number; out?: boolean }) {
  const n = props.n ?? 0; const k = Math.min(1, n / props.cap);
  return <span class={`zo-load${props.out ? ' out' : k >= 0.7 ? ' hot' : ''}`} role="img" aria-label={`밤송이 ${n}개`}><i style={{ width: `${k * 100}%` }} /><b>🌰 {n}</b></span>;
}

export function ZooGame(p: BattleProps) {
  const { st, me, players, names } = p; const { bt, seed } = st; const lv = st.s.level; const P = st.participants; const plan = zooPlan(lv); const { n, cap } = plan;
  const sc = !st.span.life; const calm = st.s.hinder === 'off'; const MS = zooMs(sc, st.span.ms);
  const now = useRef(p); now.current = p;
  const t0 = useRef(playNow() + untilServer(st.goAt)).current; const t = () => playNow() - t0;
  const key = `zoo:${st.goAt}:${me}`; const run = useRef<ZooRun>(null as never); const lost = useRef(false);
  if (!run.current) {
    const old = loadDuel(key); run.current = old ? fixZoo(old as Partial<ZooRun>) : startZoo(seed, lv, sc);
    if (!old && t() > 3_000) lost.current = true; // 처음부터 못 한 폰: 보이던 밤송이 수로 판을 만든다
    if (isOut(bt, me)) run.current.out = bt.out[me];
  }
  const R = run.current; const ps = useRef<Particles>(null as never); ps.current ??= new Particles(fullFx());
  // 보이는 판은 셈한 판보다 늦게 따라간다
  const V = useRef({ cells: R.cells, anim: null as Anim | null, queue: [] as ZooStep[], after: null as null | (() => void), pick: -1, want: null as [number, number] | null, drag: null as { i: number; x: number; y: number } | null, clock: 0, idle: 0, sent: { at: 0, load: 0, score: 0 }, last: false, /** 이때까지는 숲을 치우는 중 */ hold: 0, shown: 0, banner: null as { text: string; at: number; bad: boolean } | null, gusty: false, geo: { x: 0, y: 0, s: 1 } }).current;
  const [hud, setHud] = useState({ pops: R.pops, score: R.score, sweep: false, hp: R.hp, sec: 0, load: burrsIn(R.cells), gust: false, combo: 0 }); const [closed, setClosed] = useState(isOut(bt, me));
  const done = bt.step === 'show'; const live = alive(bt, P); const foes = live.filter((x) => x !== me); const resting = !!players[me]?.brb;
  const act: BattleProps['onAction'] = (a) => now.current.onAction(a);
  const say = (text: string, bad = false) => { V.banner = { text, at: V.clock, bad }; };
  const at = (i: number) => ({ x: V.geo.x + ((i % n) + 0.5) * V.geo.s, y: V.geo.y + (Math.floor(i / n) + 0.5) * V.geo.s });
  const mid = () => ({ x: V.geo.x + (n * V.geo.s) / 2, y: V.geo.y + (n * V.geo.s) / 2 });

  // 나에게 온 것 · 내가 보낸 것
  useEffect(() => {
    if (R.out !== null || lost.current) return;
    for (const b of boxesOf(P, bt.box)) {
      if (b.id < R.got) continue;
      if (b.to === me && t() - b.at < 12_000) { catchBurrs(R, { n: b.n, at: Math.max(b.at, t() - plan.warn + 1_200), id: b.id }); const who = names[b.by] ?? '누군가'; if (b.n < 0) { say(`${who}의 응원! 밤송이를 막아 줘요`); S.shieldOn(); } else { say(`${who}의 밤송이 ${b.n}개!`, true); S.incoming(); buzz([25, 30, 25]); } }
      else if (b.by === me && b.n > 0) say(`${names[b.to] ?? '?'}에게 밤송이 ${b.n}개!`);
    }
    R.got = bt.nbox;
  }, [bt.nbox]);
  useEffect(() => { if (isOut(bt, me) && !closed) { if (R.out === null) R.out = bt.out[me]; const id = playLater(() => setClosed(true), 1_500); return () => stopLater(id); } }, [bt.out[me]]);
  useEffect(() => { play('beep'); }, []);
  useEffect(() => { if (resting) return () => { lost.current = true; }; }, [resting]);

  const can = () => !isStopped() && R.out === null && !done && !resting && t() >= V.hold && t() >= 0 && t() < MS;
  /** 밤송이 수와 점수를 알린다 */
  const tell = (send = 0) => { const load = burrsIn(R.cells); act({ type: send ? 'send' : 'beat', ...(send ? { n: send } : { }), load, ...(sc ? { score: R.score } : {}) } as Parameters<typeof act>[0]); V.sent = { at: t(), load, score: R.score }; };
  const attempt = (a: number, b: number) => {
    V.pick = -1; V.idle = V.clock; if (!can()) return;
    const m = playZoo(R, seed, lv, a, b, Math.max(t(), R.free));
    if (!m) { V.anim = { k: 'nope', at: V.clock, a, b }; S.bad(); buzz(20); return; }
    if (m.send > 0 && !calm) tell(m.send); saveDuel(key, R);
    V.queue = [...m.steps]; V.anim = { k: 'swap', at: V.clock, a, b }; S.flick();
    // 다 터진 뒤에 한마디
    V.after = () => {
      const c = mid(); const s = V.geo.s;
      if (m.block > 0) { S.blocked(); ps.current.ring(c.x, V.geo.y, '#63e6be', s * 1.5, 440); ps.current.text(c.x, V.geo.y + s * 0.8, `밤송이 ${m.block}개 막았다!`, '#63e6be', Math.min(30, s * 0.62), 1_000); }
      if (m.combo === 3 || (m.combo > 3 && m.combo % 5 === 0)) { S.good(m.combo); ps.current.text(c.x, c.y, `${m.combo}번 연속!`, '#ffd43b', Math.min(42, s * 0.85), 900); }
      if (m.send > 0 && !calm) { S.hurl(); for (let i = 0; i < Math.min(6, m.send); i++) ps.current.burst(c.x, V.geo.y - 6, BITS['#'], 5, 260, { size: s * 0.09, ms: 520, from: Math.PI * 1.15, to: Math.PI * 1.85 }); }
      if (m.mixed) { V.cells = R.cells; V.anim = { k: 'fill', at: V.clock }; ps.current.text(c.x, c.y, '새로 섞어요!', '#ffffff', 32, 1_000); S.toss(); }
    };
  };
  const eat = (s: ZooStep) => {
    V.anim = { k: 'eat', at: V.clock, step: s }; const q = ps.current; const z = V.geo.s; S.munch(s.chain, s.eat.length); buzz(s.eat.length > 5 ? 40 : 15); let mx = 0; let my = 0;
    for (const i of s.eat) { const o = at(i); mx += o.x; my += o.y; q.burst(o.x, o.y, BITS[s.before[i].toLowerCase()] ?? ['#fff'], s.eat.length > 9 ? 4 : 8, z * 4.4, { size: z * 0.09, ms: 460, gravity: z * 7 }); }
    for (const i of s.burrs) { const o = at(i); q.burst(o.x, o.y, BITS['#'], 9, z * 4, { size: z * 0.1, shard: true, ms: 560, gravity: z * 9 }); }
    for (const i of s.bangs) { const o = at(i); q.ring(o.x, o.y, '#ffe066', z * 1.9, 400); q.quake(3); } if (s.bangs.length) S.zap(); if (s.burrs.length) S.crumble();
    mx /= s.eat.length; my /= s.eat.length; const plus = sc ? ` +${stepScore(s)}` : ''; if (sc && s.chain < 2 && s.eat.length < 4) q.text(mx, my, plus.trim(), '#ffffff', Math.min(24, z * 0.5), 600);
    if (s.chain >= 2) q.text(mx, my, `${s.chain}번 이어서!${plus}`, '#ff922b', Math.min(40, 22 + s.chain * 4), 850); else if (s.eat.length >= 4) q.text(mx, my, `${s.eat.length >= 9 ? '와장창!' : '크게 톡!'}${plus}`, '#ffe066', Math.min(34, z * 0.7), 700);
  };
  const next = () => {
    const a = V.anim!;
    if (a.k === 'swap') { const c = [...V.cells]; [c[a.a], c[a.b]] = [c[a.b], c[a.a]]; V.cells = c.join(''); eat(V.queue[0]); }
    else if (a.k === 'eat') { V.cells = a.step.after; V.anim = { k: 'fall', at: V.clock, step: a.step }; }
    else if (a.k === 'fall') { V.queue.shift(); if (V.queue.length) eat(V.queue[0]); else { V.anim = null; S.land(); const f = V.after; V.after = null; f?.(); } }
    else if (a.k === 'land') { V.cells = a.next; V.anim = null; S.thud(); buzz(30); ps.current.quake(1.5 + a.cells.length * 0.5); for (const i of a.cells) { const o = at(i); ps.current.burst(o.x, o.y, BITS['#'], 6, V.geo.s * 3, { size: V.geo.s * 0.08, ms: 380 }); } if (R.cells !== V.cells && !V.after) { V.cells = R.cells; V.anim = { k: 'fill', at: V.clock }; } }
    else V.anim = null;
    if (!V.anim && V.want) { const [x, y] = V.want; V.want = null; attempt(x, y); }
  };
  const news = (list: ZooEvent[]) => {
    const c = mid(); const s = V.geo.s;
    for (const e of list) {
      if (e.type === 'gust' && !V.gusty) { V.gusty = true; S.rushBell(); say('🍂 가시바람! 밤송이가 저절로 와요', true); }
      else if (e.type === 'burr') { const b = [...V.cells]; for (const i of e.cells) b[i] = '#'; V.anim = { k: 'land', at: V.clock, cells: e.cells, next: b.join('') }; V.pick = -1; }
      else if (e.type === 'tidy') { S.spillOver(); buzz([70, 40, 70]); ps.current.quake(5); ps.current.text(c.x, c.y, sc ? '밤송이가 가득! 치우는 중' : '밤송이가 가득! 하트 하나', '#ff8787', Math.min(28, (s * n) / 13), 1_400); V.cells = R.cells; V.anim = { k: 'fill', at: V.clock }; if (sc) V.hold = R.free; else act({ type: 'hurt', v: R.hp }); tell(); }
      else if (e.type === 'out') { S.spillOver(); S.giveUp(); buzz([90, 50, 120]); ps.current.quake(6); V.cells = R.cells; for (let i = 0; i < 5; i++) ps.current.burst(V.geo.x + s * (i + 1), c.y, BITS['#'], 10, 220, { size: 5, shard: true, ms: 1_000, gravity: 380 }); act({ type: 'out', v: R.out! }); }
    }
    if (list.length) saveDuel(key, R);
  };
  const step = (dt: number) => {
    V.clock += dt; ps.current.step(dt); const T = Math.min(MS, t()); const q = now.current; if (T < 0) return;
    if (R.out === null && q.st.bt.step !== 'show' && !q.players[me]?.brb && T < MS) {
      if (lost.current || T - R.t > LOST_MS + ZOO_STEP_MS) { // 대리가 하던 판을 이어받는다
        lost.current = false; const hp = q.st.bt.hp[me] ?? R.hp; Object.assign(R, rebuildZoo(R, q.st.bt.load[me], seed, lv, T), { hp, got: q.st.bt.nbox, score: Math.max(R.score, q.st.bt.score[me] ?? 0) }); V.hold = 0; V.cells = R.cells; V.queue = []; V.after = null; V.want = null; V.anim = { k: 'fill', at: V.clock }; if (T > 3_000) say('다시 이어서 해요');
      } else if (!V.anim) news(stepZoo(R, seed, lv, T));
      const load = burrsIn(R.cells); if (T - V.sent.at > BEAT_MS && (load !== V.sent.load || (sc && R.score !== V.sent.score))) tell();
    }
    // 끝: 마지막 점수를 한 번 더 (심판이 조금 기다려 준다)
    if (sc && T >= MS && !V.last && !lost.current && !q.players[me]?.brb) { V.last = true; tell(); }
    const a = V.anim; const long = !a ? 0 : a.k === 'swap' ? ZOO_SWAP_MS : a.k === 'eat' ? EAT : a.k === 'fall' ? FALL : a.k === 'land' ? LAND : a.k === 'fill' ? FILL : NOPE; if (a && V.clock - a.at >= long) next();
    if (V.anim || V.pick >= 0) V.idle = V.clock;
    if (V.clock - V.shown > 150) { V.shown = V.clock; const h = { pops: R.pops, score: R.score, sweep: T < V.hold, hp: R.hp, sec: Math.max(0, Math.ceil((MS - T) / 1000)), load: burrsIn(R.cells), gust: !sc && T >= GUST_MS, combo: T - R.free < plan.combo ? R.combo : 0 }; setHud((o) => ((Object.keys(h) as (keyof typeof h)[]).every((k) => o[k] === h[k]) ? o : h)); }
  };
  const swapTo = (a: number, b: number) => { if (V.anim) V.want = [a, b]; else attempt(a, b); };
  const point = (q: Pointer) => {
    if (!can()) return;
    const { x, y, s } = V.geo; const cx = Math.floor((q.x - x) / s); const cy = Math.floor((q.y - y) / s); const on = cx >= 0 && cy >= 0 && cx < n && cy < n ? cy * n + cx : -1;
    if (q.type === 'down') {
      if (on < 0 || V.cells[on] === '#') { V.pick = -1; V.drag = null; return; }
      if (V.pick >= 0 && zooNear(V.pick, on, n)) { const a = V.pick; V.drag = null; V.pick = -1; swapTo(a, on); return; }
      V.pick = V.pick === on ? -1 : on; V.drag = { i: on, x: q.x, y: q.y }; S.pickUp();
    } else if (q.type === 'move' && V.drag) {
      const dx = q.x - V.drag.x; const dy = q.y - V.drag.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < s * 0.32) return;
      const a = V.drag.i; const col = a % n; const row = Math.floor(a / n); V.drag = null; V.pick = -1;
      const b = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? (col < n - 1 ? a + 1 : -1) : col > 0 ? a - 1 : -1) : dy > 0 ? (row < n - 1 ? a + n : -1) : row > 0 ? a - n : -1;
      if (b >= 0) swapTo(a, b);
    } else if (q.type === 'up') V.drag = null;
  };
  const draw = (g: G, w: number, h: number) => {
    const s = Math.max(8, Math.floor(Math.min((w - 14) / n, (h - 14 - STRIP) / n))); V.geo = { s, x: (w - s * n) / 2, y: STRIP + (h - STRIP - s * n) / 2 }; const { x: X, y: Y } = V.geo; const load = burrsIn(V.cells); const hot = load / cap;
    g.fillStyle = '#2b5a3a'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc((i * 97 + 30) % (w + 40), (i * 151 + 40) % (h + 40), 36, 0, Math.PI * 2); g.fill(); }
    ps.current.jolt(g);
    g.fillStyle = hot > 0.7 ? '#a13a1e' : '#6b4420'; box(g, X - 6, Y - 6, s * n + 12, s * n + 12, 14); g.fill(); g.fillStyle = '#eef7dc'; box(g, X - 2, Y - 2, s * n + 4, s * n + 4, 10); g.fill();
    for (let i = 0; i < n * n; i++) if ((Math.floor(i / n) + (i % n)) % 2) { g.fillStyle = 'rgba(106,160,84,.2)'; g.fillRect(X + (i % n) * s, Y + Math.floor(i / n) * s, s, s); }
    // 오는 밤송이: 줄 선 만큼 보이고, 곧 떨어질 것은 떨린다
    const wait = burrsWaiting(R); if (wait) { const k = STRIP - 8; const first = R.q[0]; const soon = dueAt(first, plan.warn) - R.t < 1_200; const gap = Math.min(k * 0.86, (s * n - k) / Math.max(1, wait - 1)); for (let i = 0; i < wait; i++) drawTile(g, '#', X + k / 2 + i * gap, Y - 8 - k / 2 + (soon && i < first.n ? Math.sin(V.clock / 28 + i) * 2 : 0), k, 1, V.clock); }
    const a = V.anim; const p01 = (ms: number) => Math.min(1, (V.clock - (a?.at ?? 0)) / ms); const hint = !a && V.pick < 0 && can() && V.clock - V.idle > HINT[lv] ? zooMoves(V.cells, n)[0] : null;
    if (V.pick >= 0 && !a) { const o = at(V.pick); g.fillStyle = '#ffe066'; box(g, o.x - s / 2 + 1, o.y - s / 2 + 1, s - 2, s - 2, s * 0.2); g.fill(); }
    g.save(); g.beginPath(); g.rect(X - 2, Y - 2, s * n + 4, s * n + 4); g.clip(); const ease = (q: number) => (q < 0.82 ? (q / 0.82) ** 2 : 1 - Math.sin(((q - 0.82) / 0.18) * Math.PI) * 0.03);
    for (let i = 0; i < n * n; i++) {
      const c = V.cells[i]; let { x, y } = at(i); let z = 1; const row = Math.floor(i / n);
      if (a?.k === 'swap' || a?.k === 'nope') { const o = i === a.a ? a.b : i === a.b ? a.a : -1; if (o >= 0) { const q = a.k === 'swap' ? p01(ZOO_SWAP_MS) : Math.sin(p01(NOPE) * Math.PI) * 0.45; const to = at(o); x += (to.x - x) * q; y += (to.y - y) * q; if (i === a.a) z = 1.08; } }
      else if (a?.k === 'eat') { if (a.step.eat.includes(i)) { const q = p01(EAT); z = q < 0.3 ? 1 + q * 0.7 : Math.max(0, 1.2 * (1 - (q - 0.3) / 0.7)); } else if (a.step.burrs.includes(i)) z = Math.max(0, 1 - p01(EAT)); }
      else if (a?.k === 'fall') { const r0 = a.step.from[i]; if (r0 !== row) y = Y + (r0 + (row - r0) * ease(p01(FALL)) + 0.5) * s; }
      else if (a?.k === 'fill') y -= n * s * (1 - ease(Math.min(1, p01(FILL) * 1.25 - (n - 1 - row) * 0.03)));
      else if (hint?.includes(i)) x += Math.sin(V.clock / 70) * s * 0.06;
      if (i === V.pick) z = 1.12; if (z > 0.02) drawTile(g, c, x, y, s, z, V.clock);
    }
    if (a?.k === 'eat') for (const m of a.step.made) { const o = at(m.at); drawTile(g, m.c, o.x, o.y, s, p01(EAT) * 1.1, V.clock); }
    if (a?.k === 'land') { const q = p01(LAND); for (const i of a.cells) { const o = at(i); drawTile(g, '#', o.x, Y - s + (o.y - Y + s) * q * q, s, 1.35 - 0.35 * q, V.clock); } }
    g.restore(); ps.current.draw(g);
    const b = V.banner; if (b && V.clock - b.at < 1_900) { const q = (V.clock - b.at) / 1_900; g.globalAlpha = Math.min(1, q * 9, (1 - q) * 5); g.font = '800 17px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const bw = Math.min(w - 8, g.measureText(b.text).width + 26); g.fillStyle = b.bad ? '#c92a2a' : '#2b8a3e'; box(g, w / 2 - bw / 2, 3, bw, 30, 15); g.fill(); g.fillStyle = '#fff'; g.fillText(b.text, w / 2, 19, bw - 14); g.globalAlpha = 1; }
  };

  if (closed) return <Closed {...p} look={{ head: '🐿️ 이제 숲 밖 다람쥐!', bad: '🌰 밤송이 둘', good: '💝 응원 (둘 막기)', icon: '🌰', left: '남은 숲', gauge: (x) => <Load n={bt.load[x]} cap={cap} /> }} />;
  const tip = t() < 5_000 && R.pops === 0; const rank = 1 + foes.filter((x) => (bt.score[x] ?? 0) > hud.score).length; const more = hud.combo >= 2 ? `${hud.combo}번 연속!` : '';
  return (
    <div class="mini-box full zo">
      <div class={`mh pk-hud${hud.gust ? ' hurry' : ''}`}><div class="mh-row">{sc
        ? <><b class="mh-main">⭐ {hud.score.toLocaleString()} <small>{more || `지금 ${rank}등`}</small></b><span class="mh-right">{!calm && <span class={hud.load / cap > 0.7 ? 'zo-hot' : ''}>🌰 {hud.load}/{cap} </span>}{timeText(hud.sec)}</span></>
        : <><b class="mh-main">🌰 {hud.load}<small>/{cap} {more || (hud.gust ? '가시바람!' : `남은 숲 ${live.length}`)}</small></b><span class="mh-right"><Hearts n={hud.hp} max={maxHp('zoo', lv)} /></span></>}</div><i class="mh-bar" style={{ transform: `scaleX(${Math.min(1, (hud.sec * 1000) / MS)})` }} /></div>
      <Stage label="같은 동물 셋을 나란히 놓기" class="zoo" step={step} draw={draw} onPointer={point}>
        {tip && <span class="mst-tip pk-tip">👆 동물을 옆으로 밀어요. 같은 것 셋이면 톡!<br />{sc ? (calm ? '이어서 터뜨리면 점수가 커져요' : '이어서 터뜨리면 점수가 커지고 밤송이도 날아가요') : calm ? '크게 터뜨려서 밤송이를 막아요' : '이어서 터뜨리면 밤송이가 날아가요'}</span>}
        {hud.sweep && !done && !resting && <span class="mst-tip pk-tip">🧹 밤송이를 치우고 있어요…</span>}
        {(done || resting) && <span class="mst-tip pk-tip">{resting ? '🚽 쉬는 동안 대리가 하고 있어요' : sc ? '⏱ 끝! 점수를 모으고 있어요' : foes.length ? '⏱ 끝! 숲을 살펴봐요' : '🏆 마지막 숲!'}</span>}
      </Stage>
    </div>
  );
}

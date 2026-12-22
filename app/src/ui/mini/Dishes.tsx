// 🍱 반찬 맞추기 화면. 셈은 engine/mini/sidedish.ts. 옆으로 밀거나, 하나를 누르고 이웃을 눌러서 바꾼다.
import { useRef, useState } from 'preact/hooks';
import { SD_MS, adjacent, hintOf, playSide, sidePlan, startSide, unstick, type Dish, type SideRun, type SideStep } from '../../engine/mini/sidedish';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { fullFx } from '../Moments';
import { Particles } from './particles';
import { Stage, type Pointer } from './Stage';
import { Hud, useCourse, type GameProps } from './common';
import { box, drawDish } from './dishArt';

type G = CanvasRenderingContext2D;
const BITS = [['#ffd43b', '#fff3bf'], ['#fa5252', '#ffc9c9'], ['#69db7c', '#d3f9d8'], ['#ffffff', '#ced4da'], ['#845ef7', '#d0bfff'], ['#ff922b', '#ffd8a8'], ['#343a40', '#f8f9fa']];
const SWAP = 150; const EAT = 200; const FALL = 260; const NOPE = 260;
/** 이만큼 가만히 있으면 할 수 있는 것을 흔들어 알려 준다 */
const HINT = { easy: 3_000, normal: 5_000, hard: 9_000 } as const;

/** 지금 보이는 움직임 하나 */
type Anim =
  | { k: 'swap' | 'nope'; at: number; a: number; b: number }
  | { k: 'eat'; at: number; step: SideStep }
  | { k: 'fall'; at: number; from: Map<number, number> };

export function Dishes(p: GameProps) {
  const lv = p.st.s.level; const seed = p.st.seed; const { n } = sidePlan(lv);
  const run = useRef<SideRun | null>(null); run.current ??= startSide(seed, lv); const R = run.current;
  const c = useCourse(p, () => R.score);
  // 보이는 판은 셈한 판보다 늦게 따라간다
  const V = useRef({ cells: [...R.cells] as (Dish | null)[], anim: null as Anim | null, queue: [] as SideStep[], pick: -1, want: null as [number, number] | null, drag: null as { i: number; x: number; y: number } | null, clock: 0, idle: 0, shuffled: false, score: 0, geo: { x: 0, y: 0, s: 1 } }).current;
  const ps = useRef<Particles | null>(null); ps.current ??= new Particles(fullFx());
  const [hud, setHud] = useState(0);
  const at = (i: number) => ({ x: V.geo.x + ((i % n) + 0.5) * V.geo.s, y: V.geo.y + (Math.floor(i / n) + 0.5) * V.geo.s });

  const attempt = (a: number, b: number) => {
    V.pick = -1; V.idle = V.clock;
    if (!c.running()) return;
    const steps = playSide(R, seed, lv, a, b);
    if (!steps) { V.anim = { k: 'nope', at: V.clock, a, b }; S.bad(); buzz(20); return; }
    V.shuffled = unstick(R, seed, lv);
    V.queue = steps; V.anim = { k: 'swap', at: V.clock, a, b }; S.flick();
  };
  const eat = (s: SideStep) => {
    V.anim = { k: 'eat', at: V.clock, step: s }; const q = ps.current!; const z = V.geo.s;
    S.munch(s.chain, s.eat.length); buzz(s.eat.length > 5 ? 40 : 15);
    let mx = 0; let my = 0;
    for (const i of s.eat) { const o = at(i); mx += o.x; my += o.y; const d = V.cells[i]; if (d) q.burst(o.x, o.y, BITS[d.k], s.eat.length > 8 ? 5 : 8, z * 4.4, { size: z * 0.09, ms: 480, gravity: z * 7 }); if (d?.pow) { S.zap(); q.ring(o.x, o.y, '#ffe066', z * 2.6, 420); q.quake(3); } }
    mx /= s.eat.length; my /= s.eat.length;
    q.text(mx, my, `+${s.gain}`, '#ffe066', Math.min(44, 22 + s.eat.length), 800);
    if (s.chain >= 2) q.text(V.geo.x + (n * z) / 2, V.geo.y + z * 0.9, `${s.chain}번 이어서!`, '#ff922b', Math.min(46, 28 + s.chain * 3), 900);
    V.score += s.gain; setHud(V.score);
  };
  const next = () => {
    const a = V.anim!; const t = V.clock;
    if (a.k === 'swap') { [V.cells[a.a], V.cells[a.b]] = [V.cells[a.b], V.cells[a.a]]; eat(V.queue[0]); }
    else if (a.k === 'eat') {
      // 어디서 떨어지나: 있던 것은 전 자리에서, 새것은 판 위에서
      const was = new Map<number, number>(); V.cells.forEach((d, i) => { if (d && !a.step.eat.includes(i)) was.set(d.id, Math.floor(i / n)); });
      for (const m of a.step.made) was.set(m.dish.id, Math.floor(m.at / n));
      const from = new Map<number, number>();
      for (let x = 0; x < n; x++) { let fresh = 0; for (let y = n - 1; y >= 0; y--) { const d = a.step.after[y * n + x]; if (!d) continue; const r = was.get(d.id); from.set(d.id, r ?? -1 - fresh++); } }
      V.cells = [...a.step.after]; V.anim = { k: 'fall', at: t, from };
    } else if (a.k === 'fall') {
      V.queue.shift();
      if (V.queue.length) eat(V.queue[0]);
      else { V.anim = null; S.land(); if (V.shuffled) { V.shuffled = false; V.cells = [...R.cells]; V.anim = { k: 'fall', at: t, from: new Map(R.cells.flatMap((d, i) => (d ? [[d.id, Math.floor(i / n) - n] as [number, number]] : []))) }; ps.current!.text(V.geo.x + (n * V.geo.s) / 2, V.geo.y + (n * V.geo.s) / 2, '새로 섞어요!', '#ffffff', 34, 1100); S.toss(); } }
    } else V.anim = null;
    if (!V.anim && V.want) { const [x, y] = V.want; V.want = null; attempt(x, y); }
  };
  const step = (dt: number) => {
    V.clock += dt; ps.current!.step(dt);
    const a = V.anim; const long = a?.k === 'swap' ? SWAP : a?.k === 'eat' ? EAT : a?.k === 'fall' ? FALL : NOPE;
    if (a && V.clock - a.at >= long) next();
    if (V.anim || V.pick >= 0) V.idle = V.clock;
  };
  const swapTo = (a: number, b: number) => { if (V.anim) V.want = [a, b]; else attempt(a, b); };
  const point = (q: Pointer) => {
    if (!c.running()) return;
    const { x, y, s } = V.geo; const cx = Math.floor((q.x - x) / s); const cy = Math.floor((q.y - y) / s); const on = cx >= 0 && cy >= 0 && cx < n && cy < n ? cy * n + cx : -1;
    if (q.type === 'down') {
      if (on < 0) { V.pick = -1; return; }
      if (V.pick >= 0 && adjacent(V.pick, on, n)) { const a = V.pick; V.drag = null; swapTo(a, on); return; }
      V.pick = V.pick === on ? -1 : on; V.drag = { i: on, x: q.x, y: q.y }; S.pickUp();
    } else if (q.type === 'move' && V.drag) {
      const dx = q.x - V.drag.x; const dy = q.y - V.drag.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < s * 0.32) return;
      const a = V.drag.i; const col = a % n; const row = Math.floor(a / n); V.drag = null;
      const b = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? (col < n - 1 ? a + 1 : -1) : col > 0 ? a - 1 : -1) : dy > 0 ? (row < n - 1 ? a + n : -1) : row > 0 ? a - n : -1;
      V.pick = -1; if (b >= 0) swapTo(a, b);
    } else if (q.type === 'up') V.drag = null;
  };
  const draw = (g: G, w: number, h: number) => {
    const s = Math.floor(Math.min((w - 16) / n, (h - 16) / n)); V.geo = { s, x: (w - s * n) / 2, y: (h - s * n) / 2 }; const { x: X, y: Y } = V.geo;
    g.fillStyle = '#7a4a21'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.07)'; for (let i = 0; i < h; i += 22) g.fillRect(0, i, w, 9);
    ps.current!.jolt(g);
    // 도시락 통
    g.fillStyle = '#5c1a1a'; box(g, X - 8, Y - 8, s * n + 16, s * n + 16, 16); g.fill(); g.fillStyle = '#fff4e0'; box(g, X - 3, Y - 3, s * n + 6, s * n + 6, 11); g.fill();
    for (let i = 0; i < n * n; i++) if ((Math.floor(i / n) + i) % 2) { g.fillStyle = 'rgba(214,140,70,.17)'; g.fillRect(X + (i % n) * s, Y + Math.floor(i / n) * s, s, s); }
    const a = V.anim; const p01 = (ms: number) => Math.min(1, (V.clock - (a?.at ?? 0)) / ms);
    const hint = !a && V.pick < 0 && c.running() && V.clock - V.idle > HINT[lv] ? hintOf(V.cells, n) : null;
    if (V.pick >= 0 && !a) { const o = at(V.pick); g.fillStyle = '#ffe066'; box(g, o.x - s / 2 + 1, o.y - s / 2 + 1, s - 2, s - 2, s * 0.2); g.fill(); }
    g.save(); g.beginPath(); g.rect(X - 2, Y - 2, s * n + 4, s * n + 4); g.clip();
    V.cells.forEach((d, i) => {
      if (!d) return; let { x, y } = at(i); let z = 1;
      if (a?.k === 'swap' || a?.k === 'nope') { const o = i === a.a ? a.b : i === a.b ? a.a : -1; if (o >= 0) { const q = a.k === 'swap' ? p01(SWAP) : Math.sin(p01(NOPE) * Math.PI) * 0.5; const e = a.k === 'swap' ? q * q * (3 - 2 * q) : q; const to = at(o); x += (to.x - x) * e; y += (to.y - y) * e; if (i === a.a) z = 1.08; } }
      else if (a?.k === 'eat' && a.step.eat.includes(i)) { const q = p01(EAT); z = q < 0.3 ? 1 + q * 0.6 : Math.max(0, 1.18 * (1 - (q - 0.3) / 0.7)); }
      else if (a?.k === 'fall') { const from = a.from.get(d.id); const row = Math.floor(i / n); if (from !== undefined && from !== row) { const q = p01(FALL); const e = q < 0.8 ? (q / 0.8) ** 2 : 1 + Math.sin(((q - 0.8) / 0.2) * Math.PI) * -0.03; y = Y + (from + (row - from) * e + 0.5) * s; } }
      else if (hint?.includes(i)) x += Math.sin(V.clock / 70) * s * 0.06;
      if (i === V.pick) z = 1.12;
      if (z > 0.02) drawDish(g, d, x, y, s, z, V.clock);
    });
    if (a?.k === 'eat') for (const m of a.step.made) { const o = at(m.at); drawDish(g, m.dish, o.x, o.y, s, p01(EAT) * 1.1, V.clock); }
    g.restore();
    ps.current!.draw(g);
  };
  return (
    <div class="mini-box full">
      <Hud c={c} total={SD_MS}>🍱 {c.done ? R.score : hud}점</Hud>
      <Stage label="같은 반찬 셋을 나란히 놓기" class="dish" step={step} draw={draw} onPointer={point}>
        {c.t() < 0 && <span class="mst-tip">👆 반찬을 옆으로 밀어요. 같은 것 셋이면 냠냠!</span>}
      </Stage>
    </div>
  );
}

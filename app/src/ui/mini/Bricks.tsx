// 🧱 벽돌 깨기 화면. 셈은 engine/mini/bricks.ts. 손가락(마우스)의 가로 자리를 막대가 따라간다.
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  BAR_H, BAR_Y, BRICK_H, BRICK_W, BR_H, BR_TOP, BR_W, ITEM_INFO, STEEL, ballR, barWidth, isOn, startBricks, stepBricks,
  type BricksEvent, type BricksRun, type Item,
} from '../../engine/mini/bricks';
import type { MiniLevel } from '../../engine/miniMath';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { fullFx } from '../Moments';
import { Particles } from './particles';
import { Stage, keyOf, type Pointer } from './Stage';
import { Hud, useCourse, type GameProps } from './common';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** 줄마다의 색: [밝은 쪽, 어두운 쪽] */
const COLOR: [string, string][] = [['#ff8787', '#c92a2a'], ['#ffc078', '#d9480f'], ['#ffe066', '#d9a406'], ['#8ce99a', '#2b8a3e'], ['#74c0fc', '#1864ab'], ['#d0a2ff', '#6741d9']];
const ITEM_LOOK: Record<Item, { bg: string; tag: string }> = { long: { bg: '#2f9e44', tag: '길게' }, pierce: { bg: '#e8590c', tag: '관통' }, multi: { bg: '#1c7ed6', tag: '공셋' }, slow: { bg: '#0c8599', tag: '느림' }, big: { bg: '#9c36b5', tag: '큰공' } };

function box(g: G, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

interface Fx { ps: Particles; tail: { x: number; y: number }[]; drop: number; bump: number; clock: number }

function draw(g: G, w: number, h: number, run: BricksRun, lv: MiniLevel, f: Fx) {
  const k = Math.min(w / BR_W, h / BR_H);
  g.fillStyle = '#141a33'; g.fillRect(0, 0, w, h);
  g.translate((w - BR_W * k) / 2, (h - BR_H * k) / 2); g.scale(k, k);
  g.save(); g.beginPath(); g.rect(0, 0, BR_W, BR_H); g.clip(); f.ps.jolt(g);
  const sky = g.createLinearGradient(0, 0, 0, BR_H); sky.addColorStop(0, '#2b2f6b'); sky.addColorStop(0.6, '#1d2150'); sky.addColorStop(1, '#121534'); g.fillStyle = sky; g.fillRect(-4, -4, BR_W + 8, BR_H + 8);
  g.strokeStyle = 'rgba(255,255,255,.045)'; g.lineWidth = 0.4; for (let i = 0; i < 9; i++) { const y = ((i * 17 + f.clock * 0.004) % 150) - 10; g.beginPath(); g.moveTo(0, y); g.lineTo(BR_W, y - 14); g.stroke(); }
  // 벽돌: 새 판이 오면 위에서 내려온다
  const dy = -f.drop * 60;
  for (const b of run.bricks) {
    const x = b.c * BRICK_W + 0.35; const y = BR_TOP + b.r * BRICK_H + 0.35 + dy * (1 + b.r * 0.12); const bw = BRICK_W - 0.7; const bh = BRICK_H - 0.7;
    const [a, z] = b.hp === STEEL ? ['#dee2e6', '#868e96'] : COLOR[b.k];
    g.fillStyle = z; box(g, x, y, bw, bh, 1.1); g.fill();
    g.fillStyle = a; box(g, x, y, bw, bh - 1, 1.1); g.fill();
    g.fillStyle = 'rgba(255,255,255,.45)'; box(g, x + 0.8, y + 0.6, bw - 1.6, 0.9, 0.4); g.fill();
    if (b.hp === STEEL) { g.fillStyle = '#868e96'; for (const q of [1.5, bw - 1.5]) { g.beginPath(); g.arc(x + q, y + 2.4, 0.5, 0, TAU); g.fill(); } }
    else if (b.hp === 2) { g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.7; box(g, x + 0.9, y + 0.9, bw - 1.8, bh - 2.4, 0.6); g.stroke(); }
    if (b.item) { g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(x + bw / 2, y + bh / 2 - 0.4, 0.95 + Math.sin(f.clock / 220 + b.c) * 0.2, 0, TAU); g.fill(); }
  }
  // 떨어지는 아이템: 색 알약에 우리말로
  for (const d of run.drops) {
    const L = ITEM_LOOK[d.item]; g.save(); g.translate(d.x, d.y); g.rotate(Math.sin(f.clock / 180 + d.x) * 0.12);
    g.fillStyle = '#ffffff'; box(g, -7, -3.6, 14, 7.2, 3.6); g.fill(); g.fillStyle = L.bg; box(g, -6.3, -2.9, 12.6, 5.8, 2.9); g.fill();
    g.fillStyle = '#ffffff'; g.font = '900 4.6px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(L.tag, 0, 0.3); g.restore();
  }
  // 막대
  const bw = barWidth(run, lv); const bx = run.bar - bw / 2; const by = BAR_Y + f.bump;
  const long = isOn(run, 'long');
  g.fillStyle = 'rgba(0,0,0,.35)'; box(g, bx + 0.5, by + 1.4, bw, BAR_H, 1.7); g.fill();
  const bar = g.createLinearGradient(0, by, 0, by + BAR_H); bar.addColorStop(0, long ? '#b2f2bb' : '#fff3bf'); bar.addColorStop(1, long ? '#2f9e44' : '#f08c00'); g.fillStyle = bar; box(g, bx, by, bw, BAR_H, 1.7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.7)'; box(g, bx + 2, by + 0.5, bw - 4, 0.8, 0.4); g.fill();
  // 공
  const r = ballR(run); const fire = isOn(run, 'pierce');
  for (const [i, t] of f.tail.entries()) { g.globalAlpha = (i / f.tail.length) * 0.4; g.fillStyle = fire ? '#ff922b' : '#a5d8ff'; g.beginPath(); g.arc(t.x, t.y, r * (0.4 + 0.5 * (i / f.tail.length)), 0, TAU); g.fill(); }
  g.globalAlpha = 1;
  for (const b of run.balls) { if (fire) { g.fillStyle = 'rgba(255,146,43,.45)'; g.beginPath(); g.arc(b.x, b.y, r * 1.8, 0, TAU); g.fill(); } g.fillStyle = fire ? '#ffd43b' : '#ffffff'; g.beginPath(); g.arc(b.x, b.y, r, 0, TAU); g.fill(); g.fillStyle = 'rgba(0,0,0,.14)'; g.beginPath(); g.arc(b.x + r * 0.25, b.y + r * 0.3, r * 0.65, 0, TAU); g.fill(); }
  if (run.serve && run.t > 0) { g.fillStyle = '#ffffff'; g.globalAlpha = 0.55 + 0.35 * Math.sin(f.clock / 90); g.beginPath(); g.arc(run.bar, BAR_Y - r - 0.5, r, 0, TAU); g.fill(); g.globalAlpha = 1; }
  f.ps.draw(g);
  g.restore();
}

export function Bricks(p: GameProps) {
  const lv = p.st.s.level; const seed = p.st.seed;
  const run = useRef<BricksRun | null>(null); run.current ??= startBricks(seed, lv, p.st.tw === 'balls', p.st.span); const R = run.current;
  const c = useCourse(p, () => R.score);
  const goal = useRef(BR_W / 2); const keys = useRef(new Set<string>()).current;
  const fx = useRef<Fx | null>(null); fx.current ??= { ps: new Particles(fullFx()), tail: [], drop: 1, bump: 0, clock: 0 };
  const [hud, setHud] = useState({ score: 0, on: '' }); const shown = useRef(0);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { keys.add(keyOf(e.key)); e.preventDefault(); } };
    const up = (e: KeyboardEvent) => { if (keys.delete(keyOf(e.key)) && keys.size === 0) goal.current = R.bar; };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  const paint = (e: BricksEvent) => {
    const { ps } = fx.current!;
    if (e.type === 'brick') { S.brick(e.n ?? 1); ps.burst(e.x, e.y, [...COLOR[e.k ?? 0], '#ffffff'], 9, 42, { size: 1.5, shard: true, ms: 520, gravity: 70 }); if ((e.n ?? 0) >= 4) ps.text(e.x, e.y, `${e.n}연속!`, '#ffe066', Math.min(8, 4.4 + (e.n ?? 0) * 0.25), 600); }
    else if (e.type === 'chip') { S.chip(); ps.burst(e.x, e.y, ['#ffffff', COLOR[e.k ?? 0][0]], 5, 26, { size: 0.9 }); }
    else if (e.type === 'steel') { S.steel(); ps.burst(e.x, e.y, ['#fff3bf', '#ffffff'], 4, 34, { size: 0.7, ms: 260 }); }
    else if (e.type === 'bar') { S.paddle((e.x - R.bar) / 14); fx.current!.bump = 1.6; ps.ring(e.x, e.y, '#ffe066', 5, 220); }
    else if (e.type === 'item') { const L = ITEM_LOOK[e.item!]; S.power(); buzz(25); ps.burst(e.x, e.y, [L.bg, '#ffffff'], 16, 50, { size: 1.2 }); ps.ring(R.bar, BAR_Y, L.bg, 20); ps.text(R.bar, BAR_Y - 14, `${ITEM_INFO[e.item!].name}!`, '#ffffff', 7.5, 900); }
    else if (e.type === 'lost') { S.dropBall(); buzz([40, 30, 40]); ps.text(50, 92, c.life ? '앗! 하트 하나' : '앗! 새 공이 나와요', c.life ? '#ff8787' : '#ffffff', 6.6, 1000); ps.quake(1.4); c.hurt(); }
    else if (e.type === 'clear') { S.clear(); buzz(60); fx.current!.drop = 1; fx.current!.tail = []; for (let i = 0; i < 5; i++) ps.burst(12 + i * 19, 34 + (i % 2) * 16, ['#ffe066', '#ff8787', '#74c0fc', '#8ce99a'], 14, 44, { size: 1.4, ms: 1000, gravity: 40 }); ps.text(50, 62, '다 깼다! +150', '#ffe066', 10, 1300); }
  };
  const step = (dt: number) => {
    const f = fx.current!; f.clock += dt; f.ps.step(dt); f.bump *= Math.exp(-dt / 60);
    const t = c.t(); if (t < 0) return;
    f.drop = f.drop < 0.004 ? 0 : f.drop * Math.exp(-dt / 160);
    if (keys.size) goal.current = R.bar + (keys.has('ArrowRight') ? 26 : 0) - (keys.has('ArrowLeft') ? 26 : 0);
    if (p.st.res[p.me] !== undefined || c.sent.current) return;
    // 하다가 다시 들어온 폰: 지난 시간은 건너뛰고 지금부터
    if (R.t === 0 && t > 900) { R.t = t; R.serve = t + 700; R.last = R.serve; }
    // 화면이 멈췄다 돌아오면 한꺼번에 몰아서 셈하지 않게
    if (t - R.t > 1_500) { const skip = t - R.t; R.t = t; for (const q of Object.keys(R.until) as Item[]) R.until[q] = R.until[q]! + skip; if (R.serve) R.serve += skip; R.last += skip; }
    for (const e of stepBricks(R, seed, lv, goal.current, Math.min(t, c.ms))) paint(e);
    if (R.balls[0]) { f.tail.push({ x: R.balls[0].x, y: R.balls[0].y }); if (f.tail.length > 9) f.tail.shift(); } else f.tail = [];
    if (t - shown.current > 100) { shown.current = t; const on = (Object.keys(R.until) as Item[]).filter((q) => isOn(R, q)).map((q) => ITEM_LOOK[q].tag).join(' · '); setHud((h) => (h.score === R.score && h.on === on ? h : { score: R.score, on })); }
  };
  const point = (q: Pointer, w: number, h: number) => { if (q.type === 'up') return; const k = Math.min(w / BR_W, h / BR_H); goal.current = (q.x - (w - BR_W * k) / 2) / k; };
  return (
    <div class="mini-box full">
      <Hud c={c} total={c.ms}>🧱 {hud.score}점{hud.on && <small> {hud.on}</small>}</Hud>
      <Stage label="막대로 공을 튕겨 벽돌 깨기" class="brick" step={step} draw={(g, w, h) => draw(g, w, h, R, lv, fx.current!)} onPointer={point}>
        {c.t() < 0 && <span class="mst-tip">👆 누르고 옆으로 움직여요 (컴퓨터는 마우스나 화살표 키)</span>}
      </Stage>
    </div>
  );
}

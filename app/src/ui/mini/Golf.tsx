// ⛳ 미니 골프 화면. 셈은 engine/mini/golf.ts, 그림은 golfArt.ts. 아무 데나 누르고 뒤로 당겼다 놓으면 바로 친다.
// 움직이는 문은 go 시작부터 지난 시간으로 돌아서 모두에게 똑같다. 4ms 씩 끊어 셈하니 느린 폰에서도 같다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { POW_MIN, SHOT_MAX, STEP_MS, golfPack, golfPlan, golfStep, golfTotal, isMoving, peekPath, shotName, shove, strike, type Ball } from '../../engine/mini/golf';
import { golfOf } from '../../engine/miniCourse';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { fullFx } from '../Moments';
import { Hud, useCourse, type GameProps } from './common';
import { drawAim, drawBall, drawFlag, drawHole, layGolf, toField, toScreen, type Lay } from './golfArt';
import { Particles } from './particles';
import { label } from './siegeArt';
import { Stage, keyOf, mirrored, type Pointer } from './Stage';
import { isStopped } from './playClock';

/** 넣은 뒤 다음 홀로 · 물에서 건지기 */
const NEXT_MS = 1_500;
const WET_MS = 800;
interface Play {
  k: number; ball: Ball; from: { x: number; y: number }; shots: number[]; n: number; /** 셈한 때까지 (go 부터 ms) */ t: number; sink: { sand: boolean; rim: number }; clock: number; roll: number; pops: number[];
  mode: 'aim' | 'roll' | 'in' | 'wet' | 'end'; at: number; note: { text: string; c: string; at: number } | null; lay: Lay | null; path: [number, number][]; pathAt: number;
}

export function GolfGame(p: GameProps & { color?: string }) {
  const lv = p.st.s.level; const holes = golfOf(p.st.seed, lv); const plan = golfPlan(lv);
  const run = useRef<Play>(null as never); run.current ??= { k: 0, ball: { x: holes[0].tee[0], y: holes[0].tee[1], vx: 0, vy: 0 }, from: { x: holes[0].tee[0], y: holes[0].tee[1] }, shots: [], n: 0, t: 0, sink: { sand: false, rim: 0 }, clock: 0, roll: 0, pops: [], mode: 'aim', at: 0, note: null, lay: null, path: [], pathAt: -1 };
  const R = run.current; const ps = useRef<Particles>(null as never); ps.current ??= new Particles(fullFx()); const [, draw] = useState(0); const redraw = () => draw((x) => x + 1);
  const c = useCourse(p, () => golfPack(golfTotal(R.shots, holes.length), plan.ms));
  const pull = useRef<{ x0: number; y0: number; x: number; y: number; tick: number } | null>(null); const aim = useRef<{ x: number; y: number; pow: number } | null>(null); const hand = useRef({ a: -90, pow: 50, on: false });
  const say = (text: string, col = '#ffe066') => { R.note = { text, c: col, at: R.clock }; };
  const spot = (x: number, y: number) => (R.lay ? toScreen(R.lay, x, y) : { x: 0, y: 0 });

  const hit = (dx: number, dy: number, pow: number) => {
    if (!c.running() || R.mode !== 'aim') return; R.from = { x: R.ball.x, y: R.ball.y }; strike(R.ball, dx, dy, pow); R.n++; R.mode = 'roll'; R.sink = { sand: false, rim: 0 }; S.putt(pow / 100); buzz(18); redraw();
  };
  /** 이 홀을 끝낸다 */
  const close = (sunk: boolean) => {
    const h = holes[R.k]; const n = sunk ? R.n : SHOT_MAX; R.shots[R.k] = n; R.mode = 'in'; R.at = R.clock; const e = spot(h.cup[0], h.cup[1]);
    if (sunk) { const good = n <= h.par; S.cupIn(); if (n < h.par) S.power(); buzz(good ? [40, 30, 80] : 40); say(shotName(n, h.par), good ? '#ffe066' : '#fff'); ps.current.burst(e.x, e.y, ['#ffe066', '#ff8787', '#74c0fc', '#8ce99a', '#ffffff'], good ? 40 : 16, good ? 300 : 180, { size: 5, ms: 1_100, gravity: 260, shard: good }); ps.current.ring(e.x, e.y, '#ffe066', 60, 480); }
    else { S.giveUp(); say(`${SHOT_MAX}타, 다음 홀로!`, '#ffc9c9'); }
    redraw();
  };
  const next = () => {
    R.k++; if (R.k >= holes.length) { R.k = holes.length - 1; R.mode = 'end'; if (!c.sent.current) c.send(golfPack(golfTotal(R.shots, holes.length), c.t())); S.clear(); redraw(); return; }
    const h = holes[R.k]; R.ball = { x: h.tee[0], y: h.tee[1], vx: 0, vy: 0 }; R.from = { x: h.tee[0], y: h.tee[1] }; R.n = 0; R.pops = []; R.mode = 'aim'; R.note = null; hand.current.on = false; S.unfold(); say(`${R.k + 1}번 홀 「${h.name}」`, '#fff'); redraw();
  };
  const step = (dt: number) => {
    R.clock += dt; ps.current.step(dt); if (R.mode === 'end') return; const now = c.t(); if (now < 0) return; if (now - R.t > 2_000) R.t = now - 2_000; const h = holes[R.k];
    if (!c.running()) { if (now >= plan.ms) pull.current = aim.current = null; return; }
    if (R.mode === 'in' && R.clock - R.at > NEXT_MS) { next(); return; }
    if (R.mode === 'wet' && R.clock - R.at > WET_MS) { R.ball = { ...R.from, vx: 0, vy: 0 }; if (R.n >= SHOT_MAX) close(false); else R.mode = 'aim'; redraw(); }
    while (R.t + STEP_MS <= now) {
      R.t += STEP_MS; if (R.mode === 'aim') { if (h.gates) shove(h, R.ball, R.t); continue; } if (R.mode !== 'roll') continue;
      const x = R.ball.x; const y = R.ball.y; const ev = golfStep(h, lv, R.ball, R.t, R.sink); R.roll += Math.hypot(R.ball.x - x, R.ball.y - y);
      for (const e of ev) {
        if (e.type === 'wall') { S.cushion(e.v); if (e.v > 30) { const q = spot(e.x, e.y); ps.current.burst(q.x, q.y, ['#f6d391', '#ffffff'], 5, 90, { size: 3, ms: 300 }); } }
        else if (e.type === 'dot') { R.pops[e.i] = R.clock; S.boing(); buzz(10); const q = spot(e.x, e.y); ps.current.ring(q.x, q.y, '#ffe066', 26, 260); }
        else if (e.type === 'sand') S.sandy(); else if (e.type === 'rim') { S.steel(); say('너무 세요!', '#ffc9c9'); }
        else if (e.type === 'water') { S.plunge(); buzz(40); const q = spot(e.x, e.y); ps.current.burst(q.x, q.y, ['#a5d8ff', '#ffffff', '#4dabf7'], 18, 170, { size: 4.5, ms: 600, gravity: 320 }); R.n++; say('풍덩! 한 타 더', '#a5d8ff'); R.mode = 'wet'; R.at = R.clock; redraw(); }
        else if (e.type === 'cup') close(true); else if (e.type === 'stop') { if (R.n >= SHOT_MAX) close(false); else { R.mode = 'aim'; redraw(); } }
      }
    }
    if (R.mode === 'roll' && isMoving(R.ball) && ps.current.full) { const q = spot(R.ball.x, R.ball.y); ps.current.trail(q.x, q.y, 'rgba(255,255,255,.7)', 2.4, 0, 0, 260); }
  };
  const paint = (g: CanvasRenderingContext2D, w: number, hh: number) => {
    const l = layGolf(w, hh); R.lay = l; const h = holes[R.k]; const full = ps.current.full; const t = Math.max(0, c.t()); g.save(); ps.current.jolt(g); drawHole(g, l, h, plan.cup, t, R.clock, R.pops, full); const b = R.ball; const d = Math.hypot(b.x - h.cup[0], b.y - h.cup[1]);
    const a = aim.current ?? (hand.current.on && R.mode === 'aim' ? handAim() : null);
    if (a && R.mode === 'aim') { if (R.clock - R.pathAt > 60) { R.path = peekPath(h, lv, b, a.x, a.y, a.pow, t); R.pathAt = R.clock; } drawAim(g, l, R.path, a.pow); }
    const m = R.clock - R.at; const z = R.mode === 'in' && R.shots[R.k] !== undefined && d < 0.5 ? Math.max(0, 1 - m / 260) : R.mode === 'wet' ? Math.max(0, 1 - m / 300) : R.mode === 'end' ? 0 : 1;
    drawBall(g, l, b.x, b.y, z, p.color ?? '#ff922b', R.roll, R.mode === 'aim' && !a && c.running(), R.clock); drawFlag(g, l, h, R.k + 1, R.clock, R.mode === 'in' || d < 16 ? Math.min(1, R.mode === 'in' ? 1 : (16 - d) / 8) : 0, full); ps.current.draw(g); g.restore();
    const u = pull.current; if (u && aim.current) { g.strokeStyle = 'rgba(255,224,102,.85)'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(u.x0, u.y0); g.lineTo(u.x, u.y); g.stroke(); g.fillStyle = '#ffe066'; g.beginPath(); g.arc(u.x, u.y, 13, 0, Math.PI * 2); g.fill(); label(g, u.x, u.y - 30, `${Math.round(aim.current.pow)}`, 19, '#ffe066'); }
    if (R.mode === 'end') { g.fillStyle = 'rgba(10,30,12,.72)'; g.fillRect(0, 0, w, hh); const total = golfTotal(R.shots, holes.length); const z2 = Math.min(34, w * 0.085); label(g, w / 2, hh / 2 - z2 * (holes.length * 0.5 + 1), `${total}타로 끝!`, z2, '#ffe066'); holes.forEach((q, i) => label(g, w / 2, hh / 2 + (i - holes.length / 2 + 0.7) * z2, `${i + 1}번 「${q.name}」 ${R.shots[i]}타`, z2 * 0.55, R.shots[i] <= q.par ? '#8ce99a' : '#fff')); }
    else if (R.note && R.clock - R.note.at < 1_500) { const k = (R.clock - R.note.at) / 1_500; g.globalAlpha = Math.min(1, k / 0.08) * Math.min(1, (1 - k) / 0.25); let size = Math.max(20, Math.min(38, w * 0.09)); g.font = `900 ${size}px system-ui, sans-serif`; size *= Math.min(1, (w - 20) / g.measureText(R.note.text).width); label(g, w / 2, hh * 0.42, R.note.text, size, R.note.c); g.globalAlpha = 1; }
  };
  const handAim = () => { const r = (hand.current.a * Math.PI) / 180; return { x: Math.cos(r), y: Math.sin(r), pow: hand.current.pow }; };

  const point = (q: Pointer, w: number, h: number) => {
    if (q.type === 'down') { if (!c.running() || R.mode !== 'aim') return; hand.current.on = false; pull.current = { x0: q.x, y0: q.y, x: q.x, y: q.y, tick: 0 }; redraw(); return; }
    const u = pull.current; if (!u || !R.lay) return;
    if (q.type === 'up') { const a = aim.current; pull.current = null; aim.current = null; if (a) hit(a.x, a.y, a.pow); redraw(); return; }
    u.x = q.x; u.y = q.y; const dx = u.x0 - q.x; const dy = u.y0 - q.y; const d = Math.hypot(dx, dy);
    // 처음 자리로 돌아오면 안 친다
    if (d < 14 || R.mode !== 'aim') { aim.current = null; return; } const f = toField(R.lay, (mirrored() ? -dx : dx) / d, dy / d); const pow = Math.max(POW_MIN, Math.min(100, ((d - 10) / Math.max(100, Math.min(190, Math.max(w, h) * 0.4))) * 100)); aim.current = { ...f, pow };
    if (Math.floor(pow / 10) !== u.tick) { u.tick = Math.floor(pow / 10); S.stretch(pow / 100); buzz(6); }
  };
  // 키보드: 왼쪽 · 오른쪽으로 돌리고, 위 · 아래로 힘, 스페이스로 친다
  const keys = useRef<(e: KeyboardEvent) => void>(() => {}); keys.current = (e) => {
    if (isStopped() || !c.running() || R.mode !== 'aim') return; const H = hand.current; const d = e.shiftKey ? 8 : 2; const way = keyOf(e.key);
    if (way === 'ArrowLeft') H.a -= d; else if (way === 'ArrowRight') H.a += d; else if (e.key === 'ArrowUp') H.pow = Math.min(100, H.pow + d); else if (e.key === 'ArrowDown') H.pow = Math.max(POW_MIN, H.pow - d); else if (e.key === ' ' || e.key === 'Enter') { if (!H.on) { H.on = true; e.preventDefault(); return; } if (!e.repeat) { const a = handAim(); H.on = false; hit(a.x, a.y, a.pow); } e.preventDefault(); return; } else return; H.on = true; e.preventDefault();
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  const h = holes[R.k]; const sum = R.shots.reduce((a, b) => a + b, 0);
  return (
    <div class="mini-box full gf">
      <Hud c={c} total={plan.ms}>⛳ {R.k + 1}/{holes.length}홀 <small>{R.mode === 'end' ? '다 끝냈어요' : `파 ${h.par} · ${Math.min(SHOT_MAX, R.n)}타${sum ? ` · 모두 ${sum + (R.mode === 'in' ? 0 : R.n)}타` : ''}`}</small></Hud>
      <Stage label={`${R.k + 1}번 홀 ${h.name}. 뒤로 당겼다 놓아서 공 치기`} class="golf" own step={step} draw={paint} onPointer={point}>
        {c.running() && R.k === 0 && R.n === 0 && !pull.current && <span class="mst-tip gf-tip">👆 아무 데나 누르고 뒤로 당겼다 놓아요. 처음 자리로 돌아오면 안 쳐요</span>}
      </Stage>
    </div>
  );
}

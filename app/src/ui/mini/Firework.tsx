// 🎆 새해 불꽃놀이 화면. 셈은 engine/mini/firework.ts, 그림은 fireArt.ts · blaze.ts, 소리는 sound/fireSound.ts.
// 아래 대포를 꾹 눌렀다 떼면 올라가고, 하늘을 톡 누르면 꼭대기에 가장 가까운 것이 터진다. 두 손으로 여럿을 한꺼번에 해도 된다.
// 누른 때는 손가락이 닿은 시각(e.timeStamp)으로 잰다: 화면이 잠깐 버벅여도 「딱」은 안 밀린다.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { RAINBOW, TUBES, aimed, fwPack, fwPlan, lampAt, lampOn, offOf, powerOf, press, release, rocketAt, skipFirework, startFirework, stepFirework, tap, topOf, windAt, type FwEvent, type FwRun } from '../../engine/mini/firework';
import { fireworkOf } from '../../engine/miniCourse';
import * as F from '../../sound/fireSound';
import { buzz } from '../../sound/sfx';
import { Gauge, type Lv } from '../gfx';
import { fullFx } from '../Moments';
import { Blaze, shapeOf } from './blaze';
import { Hud, useCourse, type GameProps } from './common';
import { Backdrop, X, Y, drawAim, drawCrowd, drawFlag, drawLamp, drawMirror, drawRocket, drawTube, frameFire, label, tubeAt, type Frame } from './fireArt';
import { Particles } from './particles';
import { isStopped, sinceTouch } from './playClock';
import { Stage, keyOf, type Pointer } from './Stage';

/** 단계마다: 조각의 수 · 꼬리 그림판의 촘촘함 */
export const CAPS: Record<Lv, number> = { 3: 1_400, 2: 850, 1: 420, 0: 220 };
export const DOTS: Record<Lv, number> = { 3: 1, 2: 0.85, 1: 0.65, 0: 0.5 };
/** 이 폰이 버벅이면 불꽃 조각을 스스로 줄인다. 3D 게임이 재 둔 단계에서 시작하고, 여기서 잰 것은 적어 두지 않는다 */
export const fireGauge = () => new Gauge(undefined, () => {});

interface Fx { run: FwRun; blaze: Blaze; back: Backdrop; f: Frame | null; ps: Particles; gauge: Gauge; clock: number; hop: number; sky: number; skyC: number; lit: number[]; kick: number[]; since: number[]; note: { text: string; c: string; at: number } | null; ding: number[]; loose: number; last: number }
const GRADE = ['', '좋아!', '딱!'];

export function FireworkGame(p: GameProps & { color?: string }) {
  const lv = p.st.s.level; const plan = fwPlan(lv); const tw = p.st.tw; const course = useMemo(() => fireworkOf(p.st.seed, lv, p.st.span), [p.st.seed, lv, p.st.span.ms]);
  const R = useRef<Fx>(null as never); if (!R.current) { const gauge = fireGauge(); R.current = { run: startFirework(course, tw === 'twin'), blaze: new Blaze(CAPS[gauge.lv], gauge.lv >= 2, tw === 'gray'), back: new Backdrop(), f: null, ps: new Particles(fullFx()), gauge, clock: 0, hop: 0, sky: 0, skyC: 5, lit: course.lamps.map(() => -1), kick: TUBES.map(() => 0), since: TUBES.map(() => 9e9), note: null, ding: TUBES.map(() => 0), loose: 0, last: 0 }; }
  const q = R.current; const c = useCourse(p, () => { if (c.t() >= 0) stepFirework(course, q.run, Math.min(c.ms, c.t()), lv); return fwPack(q.run.score, q.run.best, q.run.bestColor); });
  const [hud, setHud] = useState({ score: 0, chain: 0 }); const hands = useRef(new Map<number | string, number>()).current;
  const sync = () => setHud((o) => (o.score === q.run.score && o.chain === q.run.chain ? o : { score: q.run.score, chain: q.run.chain }));

  const show = (e: FwEvent) => {
    const f = q.f; const { blaze, ps } = q;
    switch (e.type) {
      case 'launch': if (e.r.id % (q.run.twin ? 2 : 1) === 0) F.launch(e.p, e.r.T / 1000); q.kick[e.tube] = 1; q.since[e.tube] = -1; buzz(16); if (f) blaze.glitter(X(f, TUBES[e.tube]), Y(f, 118), f.k * 7, 6, 12); break;
      case 'load': q.since[e.tube] = 0; if (!q.run.hot) F.load(); break;
      case 'burst': {
        F.boom(e.size / 30, e.grade, Math.max(1, e.chain)); buzz(e.grade === 2 ? [18, 24, Math.min(70, 14 + e.chain * 7)] : 14); q.hop = Math.max(q.hop, Math.min(1, e.size / 22)); q.sky = Math.max(q.sky, e.size / 30); q.skyC = e.c === RAINBOW ? 5 : e.c; if (e.chain >= 5 && e.grade) ps.quake(Math.min(5, e.chain * 0.55));
        if (e.grade && e.chain >= 2 && e.chain <= 7) F.grow(e.chain);
        if (f) {
          const x = X(f, e.x); const y = Y(f, e.y); const r = f.z * e.size; if (e.grade === 0) blaze.puff(x, y, r * 2, e.c); blaze.burst(x, y, r, e.c, e.grade === 0 ? 'peony' : shapeOf(e.chain), { share: e.grade === 0 ? 0.35 : 1 });
          const z = Math.max(15, f.k * (e.grade === 2 ? 6 : 5)); ps.text(x, y - f.k * 3, e.grade ? `${GRADE[e.grade]} +${e.gain}` : e.off < 0 ? '빨라요' : '늦어요', e.grade === 2 ? '#ffe066' : e.grade ? '#d3f9d8' : '#ced4da', z, 760);
        }
        if (e.broke) q.note = { text: '이어지기 끝!', c: '#ced4da', at: q.clock }; else if (e.grade && e.chain >= 3) q.note = { text: `${e.chain}번 이음!${e.chain >= 7 ? ' 점수 네 배' : ''}`, c: e.chain >= 7 ? '#ff922b' : '#ffe066', at: q.clock };
        sync(); break;
      }
      case 'lamp': q.lit[e.i] = 0; F.lamp(q.run.lit, e.gold); if (f) { blaze.glitter(X(f, e.x), Y(f, e.y), f.k * 7, 6, 16); ps.text(X(f, e.x), Y(f, e.y) + f.k * 4, `🏮 +${e.gain}`, '#ffd8a8', Math.max(13, f.k * 4.2), 800); } sync(); break;
      case 'fizz': F.fizz(); if (f) { blaze.puff(X(f, e.x), Y(f, e.y), f.k * 9, e.c); ps.text(X(f, e.x), Y(f, e.y), '피식…', '#adb5bd', Math.max(14, f.k * 4.6), 700); } sync(); break;
      case 'hot': F.hot(); buzz([60, 40, 60, 40, 120]); q.note = { text: '🎇 마무리 불꽃! 마구 쏴요', c: '#ff8787', at: q.clock }; break;
    }
  };
  const now = (at?: number) => Math.max(q.run.t, Math.min(c.ms, c.t() - sinceTouch(at)));
  const push = (hand: number | string, tube: number, at?: number) => { if (press(q.run, tube, now(at))) { hands.set(hand, tube); q.ding[tube] = 0; buzz(8); } else { F.empty(); } };
  const lift = (hand: number | string, at?: number) => { const tube = hands.get(hand); if (tube === undefined) return; hands.delete(hand); if (!c.running()) { q.run.tubes[tube].held = -1; return; } for (const e of release(course, q.run, tube, Math.max(q.run.tubes[tube].held, now(at)), lv)) show(e); };
  const poke = (at?: number) => { const out = tap(course, q.run, now(at), lv); for (const e of out) show(e); if (!out.length && q.run.rockets.length) F.empty(); };

  const step = (dt: number) => {
    q.clock += dt; q.blaze.step(dt); q.ps.step(dt); q.hop = Math.max(0, q.hop - dt / 900); q.sky = Math.max(0, q.sky - dt / 380); q.last = dt; q.lit.forEach((v, i) => { if (v >= 0) q.lit[i] = v + dt; }); q.kick.forEach((v, i) => { q.kick[i] = Math.max(0, v - dt / 160); }); q.since.forEach((v, i) => { if (v >= 0) q.since[i] = v + dt; });
    const t = c.t(); if (!c.running() || t < 0) return; const r = q.run;
    if (t - r.t > 1_500) { skipFirework(r, t); hands.clear(); } // 하다가 다시 들어왔거나 화면이 오래 멈췄으면 지금부터
    for (const e of stepFirework(course, r, Math.min(t, c.ms), lv)) show(e);
    for (const [, tube] of hands) { const held = r.tubes[tube].held; if (held < 0) continue; const pw = powerOf(lv, t - held, t); const n = Math.floor(pw * 6); if (n !== q.ding[tube]) { if (n > q.ding[tube] || plan.swing) { if (n >= 6) { F.full(); buzz(14); } else F.charge(pw); } q.ding[tube] = n; } }
    const f = q.f; if (!f) return; q.loose += dt; if (q.loose > (q.gauge.lv >= 2 ? 26 : 60)) { q.loose = 0; for (const o of r.rockets) { const m = rocketAt(o, t); if (m.u < 1.05) q.blaze.spark(X(f, m.x), Y(f, m.y) + f.k * 3, o.c, f.k); } }
  };
  const paint = (g: CanvasRenderingContext2D, w: number, h: number) => {
    // 이 폰이 느리면 스스로 가볍게
    if (q.gauge.beat(isStopped())) { q.blaze.cap = CAPS[q.gauge.lv]; q.blaze.heads = q.gauge.lv >= 2; } const look = q.gauge.lv;
    const f = frameFire(w, h); q.f = f; const { k } = f; const r = q.run; const t = Math.max(0, r.t); const { blaze } = q; const wind = windAt(course, t);
    g.save(); q.ps.jolt(g); g.drawImage(q.back.get(f, course.board, Math.min(2, (window.devicePixelRatio || 1)) * (look >= 2 ? 1 : 0.7)), 0, 0, w, h);
    if (q.sky > 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.2 * q.sky; g.fillStyle = blaze.tint(q.skyC); g.fillRect(0, 0, w, h); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    course.lamps.forEach((l, i) => { const on = q.lit[i] >= 0; if (!lampOn(l, t) && !(on && q.lit[i] < 1_600)) return; const m = lampAt(l, t); const a = on ? Math.max(0, 1 - q.lit[i] / 1_600) : Math.min(1, (t - l.at) / 500, (l.at + l.life - t) / 900); if (a > 0) drawLamp(g, blaze, X(f, m.x), Y(f, m.y) - (on ? (q.lit[i] / 1_600) * k * 9 : 0), k, l.gold, a, Math.sin(q.clock / 600 + i) * 0.12, q.lit[i]); });
    blaze.paint(w, h, DOTS[look], q.last); if (look > 0) drawMirror(g, f, blaze); blaze.draw(g, w, h);
    const aim = aimed(r, t, lv); for (const o of r.rockets) { const m = rocketAt(o, t); drawRocket(g, f, blaze, o.c, m.x, m.y, m.u, offOf(o, t), plan.just, plan.ok, q.clock, !aim || aim === o); }
    if (course.winds.length) { const last = course.winds.filter(([a]) => a <= t).at(-1); drawFlag(g, f, wind, q.clock, !!last && t - last[0] < 1_500); }
    drawCrowd(g, f, q.hop, q.clock);
    r.tubes.forEach((o, i) => { const pw = o.held >= 0 ? powerOf(lv, t - o.held, t) : -1; drawTube(g, f, blaze, i, { c: o.c, since: q.since[i], p: pw, kick: q.kick[i], good: r.chain > 0 && r.color >= 0 && (o.c === r.color || o.c === RAINBOW), hot: r.hot }, q.clock); if (pw >= 0) drawAim(g, f, TUBES[i], TUBES[i] + wind * (0.5 + 0.5 * pw), topOf(pw), q.clock, lv !== 'hard'); });
    q.ps.draw(g); g.restore();
    if (q.note && q.clock - q.note.at < 1_300) { const m = (q.clock - q.note.at) / 1_300; g.globalAlpha = Math.min(1, m / 0.08) * Math.min(1, (1 - m) / 0.25); let z = Math.max(20, Math.min(34, w * 0.08)); g.font = `900 ${z}px system-ui, sans-serif`; z *= Math.min(1, (w - 24) / g.measureText(q.note.text).width); label(g, w / 2, Math.max(z, h * 0.07), q.note.text, z * (m < 0.1 ? 0.7 + m * 3 : 1), q.note.c); g.globalAlpha = 1; }
  };
  const point = (e: Pointer, w: number, h: number) => {
    if (e.type === 'move') return; if (e.type === 'up') { lift(e.id ?? 0, e.at); return; } if (!c.running() || c.t() < 0) return; const f = q.f ?? frameFire(w, h); const tube = tubeAt(f, e.x, e.y); if (tube >= 0) push(e.id ?? 0, tube, e.at); else poke(e.at);
  };
  // 키보드: ← ↓ → 는 대포 셋 (꾹 눌렀다 떼기), 스페이스나 ↑ 는 터뜨리기
  const keys = useRef<(e: KeyboardEvent, on: boolean) => void>(() => {}); keys.current = (e, on) => {
    const key = keyOf(e.key); const tube = ['ArrowLeft', 'ArrowDown', 'ArrowRight'].indexOf(key); if (tube < 0 && key !== ' ' && key !== 'ArrowUp') return; e.preventDefault(); if (!on) { if (tube >= 0) lift(`k${tube}`, e.timeStamp); return; }
    if (e.repeat || isStopped() || !c.running()) return; if (tube >= 0) push(`k${tube}`, tube, e.timeStamp); else poke(e.timeStamp);
  };
  useEffect(() => { const d = (e: KeyboardEvent) => keys.current(e, true); const u = (e: KeyboardEvent) => keys.current(e, false); window.addEventListener('keydown', d); window.addEventListener('keyup', u); return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', u); }; }, []);

  const r = q.run; const run = c.running();
  const tip = !run ? (c.done ? '' : '대포를 꾹 눌렀다 떼고, 제일 높을 때 하늘을 톡!') : r.ids === 0 ? '👇 대포를 꾹 눌렀다 떼요' : r.bursts === 0 && r.rockets.length ? '👆 고리가 딱 모이면 하늘을 톡!' : '';
  return (
    <div class="mini-box full fw">
      <Hud c={c} total={c.ms}>🎆 {hud.score.toLocaleString()}점{hud.chain > 1 && <small class="fw-chain"> {hud.chain}번 이음</small>}</Hud>
      <Stage label={`불꽃놀이. 아래 대포를 꾹 눌렀다 떼서 쏘고, 제일 높을 때 하늘을 눌러 터뜨리기. 지금 ${hud.score}점`} class="fire" step={step} draw={paint} onPointer={point}>
        {tip && <span class="mst-tip fw-tip">{tip}</span>}
      </Stage>
    </div>
  );
}

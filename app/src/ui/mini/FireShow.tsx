// 🎆 합동 불꽃: 새해 불꽃놀이가 끝나면 온 가족의 불꽃이 한 하늘에 같이 터진다 (결과를 보여 주기 전 SHOW_MS 동안).
// 새로 보내는 것은 없다: 모두의 결과 숫자(점수 · 가장 길게 이은 수 · 그 색)와 시드만으로 그리고, 심판 시계에 맞춰서 모든 폰이 같은 때 같은 불꽃을 본다.
//   ① 한 사람씩 이름과 함께 (등수는 안 알려 준다: 앉은 순서) → ② 다 같이 세 번 → ③ 큰 불꽃 그림과 한마디
// 새해 무렵(12월 31일 ~ 2월 20일)에는 그해의 숫자가, 다른 때는 하트가 뜬다. 하늘을 누르면 내 폰에만 작은 불꽃이 핀다.
import { useMemo, useRef } from 'preact/hooks';
import { fwOpen, RAINBOW } from '../../engine/mini/firework';
import { boardOf } from '../../engine/mini/boards';
import { SHOW_MS } from '../../engine/minigames';
import { PICTURE_MS, picture, planShow, yearOf, type Shot } from '../../engine/mini/fireShow';
import * as F from '../../sound/fireSound';
import { buzz } from '../../sound/sfx';
import { Blaze, shapeOf } from './blaze';
import { clockNow, type View } from './common';
import { Backdrop, SHORE, X, Y, drawCrowd, drawMirror, drawShell, frameFire, label, type Frame } from './fireArt';
import { CAPS, DOTS, fireGauge } from './Firework';
import { isStopped } from './playClock';
import { Stage, type Pointer } from './Stage';

/** 큰 그림은 옆으로 넓은 화면에서도 납작해지지 않게 */
const PX = (f: Frame, x: number) => X(f, 50) + (x - 50) * Math.min(f.kx, f.k * 1.2);

export function FireShow(p: { st: View; names: Record<string, string>; colors: Record<string, string | undefined> }) {
  const { st } = p; const seats = st.participants; const shots = useMemo(() => planShow(st.seed, seats.map((x) => fwOpen(st.res[x] ?? 0))), [st.round]); const year = useMemo(() => yearOf(), []); const dots = useMemo(() => picture(year), [year]);
  const R = useRef<{ blaze: Blaze; back: Backdrop; gauge: ReturnType<typeof fireGauge>; f: Frame | null; t: number; clock: number; done: number; hop: number; big: boolean; glitter: number; last: number; loose: number } | null>(null);
  if (!R.current) { const gauge = fireGauge(); R.current = { blaze: new Blaze(CAPS[gauge.lv], gauge.lv >= 2), back: new Backdrop(), gauge, f: null, t: -1, clock: 0, done: 0, hop: 0, big: false, glitter: 0, last: 0, loose: 0 }; }
  const q = R.current;
  const order = useMemo(() => [...shots].sort((a, b) => a.at + a.rise - b.at - b.rise), [shots]);
  const step = (dt: number) => {
    q.clock += dt; q.last = dt; q.blaze.step(dt); q.hop = Math.max(0, q.hop - dt / 900);
    // 심판 시계를 따라가되, 폰 하나 모드처럼 시계가 띄엄띄엄 가도 매끄럽게
    const want = clockNow() - st.phaseAt; q.t = q.t < 0 || Math.abs(want - q.t) > 450 ? want : isStopped() ? q.t : q.t + dt + (want - q.t) * Math.min(1, dt / 1_200); const f = q.f; if (!f) return;
    while (q.done < order.length && order[q.done].at + order[q.done].rise <= q.t) { const s = order[q.done++]; if (q.t - s.at - s.rise > 500) continue; q.blaze.burst(X(f, s.x), Y(f, s.y), f.z * s.r * (s.solo ? 1.15 : 1), s.c, shapeOf(s.chain), { share: s.solo ? 1 : Math.min(0.8, 3.2 / seats.length) }); F.boom(s.r / 30, s.solo ? 2 : 1, s.solo ? s.who + 1 : 1); q.hop = 1; if (s.solo) buzz(18); }
    if (!q.big && q.t >= PICTURE_MS) { q.big = true; if (q.t < PICTURE_MS + 900) { const x = X(f, 50); const y = Y(f, 46); F.grand(); F.cheer(); buzz([80, 50, 160]); q.blaze.flash.push({ x, y, r: f.k * 70, c: 6, left: 1 }); } }
    // 뜬 그림에서 불똥이 흘러내린다
    if (q.big && q.t < SHOW_MS - 700) { q.glitter += dt; if (q.glitter > (q.gauge.lv >= 2 ? 45 : 130)) { q.glitter = 0; const d = dots[Math.floor(Math.random() * dots.length)]; q.blaze.glitter(PX(f, d.x), Y(f, d.y), f.k * 2, d.c, 3); } }
    q.loose += dt; if (q.loose > 34) { q.loose = 0; for (const s of shots) if (q.t >= s.at && q.t < s.at + s.rise) { const m = at(s, q.t); q.blaze.spark(X(f, m.x), Y(f, m.y), s.c, f.k); } if (q.big && q.t < SHOW_MS - 1_200 && Math.random() < 0.09) q.blaze.burst(Math.random() * f.w, Y(f, 14 + Math.random() * 60), f.k * (8 + Math.random() * 7), Math.floor(Math.random() * 5), 'mum', { share: 0.4, flash: false }); }
  };
  const start = (s: Shot) => 50 + (s.who - (seats.length - 1) / 2) * Math.min(24, 84 / Math.max(1, seats.length));
  const at = (s: Shot, t: number) => { const u = Math.max(0, Math.min(1, (t - s.at) / s.rise)); return { x: start(s) + (s.x - start(s)) * u, y: s.y + (SHORE + 12 - s.y) * (1 - u) ** 2 }; };
  const paint = (g: CanvasRenderingContext2D, w: number, h: number) => {
    if (q.gauge.beat(isStopped())) { q.blaze.cap = CAPS[q.gauge.lv]; q.blaze.heads = q.gauge.lv >= 2; } const look = q.gauge.lv;
    const f = frameFire(w, h); q.f = f; const { k } = f; const { blaze } = q; g.drawImage(q.back.get(f, boardOf('firework', st.seed), Math.min(2, window.devicePixelRatio || 1) * (look >= 2 ? 1 : 0.7)), 0, 0, w, h);
    blaze.paint(w, h, DOTS[look], q.last); if (look > 0) drawMirror(g, f, blaze); blaze.draw(g, w, h); drawCrowd(g, f, Math.max(q.hop, q.big ? 0.7 : 0), q.clock);
    for (const s of shots) if (q.t >= s.at && q.t < s.at + s.rise) { const m = at(s, q.t); drawShell(g, blaze, s.c === RAINBOW ? RAINBOW : s.c, X(f, m.x), Y(f, m.y), k * 2.6, q.clock); }
    // 부두에 선 가족: 쏘는 사람의 이름이 커진다
    const n = seats.length; const wide = Math.min(24, 84 / n) * f.kx; seats.forEach((x, i) => { const s = shots[i]; const on = q.t >= s.at - 150 && q.t < s.at + s.rise + 500; const cx = X(f, 50 + (i - (n - 1) / 2) * Math.min(24, 84 / n)); const cy = Y(f, 131) + (n > 3 && i % 2 ? k * 8.5 : 0); let z = Math.max(12, Math.min(22, k * 5)) * (on ? 1.35 : 1); const text = p.names[x] ?? '?'; g.font = `900 ${z}px system-ui, sans-serif`; z *= Math.min(1, (wide * (n > 3 ? 1.85 : 0.96)) / g.measureText(text).width); label(g, cx, cy - (on ? k * 1.5 : 0), text, z, on ? '#ffe066' : p.colors[x] ?? '#fff'); });
    if (q.big) { // 큰 그림: 가운데부터 차례로 켜지고 반짝인다
      const age = q.t - PICTURE_MS; const r = Math.max(1.6, k * (year ? 0.95 : 0.85)); g.save(); g.globalCompositeOperation = 'lighter';
      dots.forEach((d, i) => { const on = Math.min(1, (age - Math.abs(d.x - 50) * 9) / 160); if (on <= 0) return; const tw = 0.72 + 0.28 * Math.sin(q.clock / 90 + i * 2.4); const x = PX(f, d.x); const y = Y(f, d.y); const z = r * 4.4 * (2 - on); g.globalAlpha = 0.75 * on * tw; g.drawImage(blaze.halo(d.c), x - z, y - z, z * 2, z * 2); });
      g.globalCompositeOperation = 'source-over'; dots.forEach((d, i) => { const on = Math.min(1, (age - Math.abs(d.x - 50) * 9) / 160); if (on <= 0) return; g.globalAlpha = on; g.fillStyle = (i + Math.floor(q.clock / 120)) % 5 ? blaze.tint(d.c) : '#ffffff'; g.beginPath(); g.arc(PX(f, d.x), Y(f, d.y), r, 0, Math.PI * 2); g.fill(); }); g.restore();
    }
    const title = !q.big ? (q.t < 3_900 ? '🎆 우리 가족 불꽃' : '다 같이!') : year ? '새해 복 많이 받아요!' : '우리 가족 최고!'; const age = q.big ? q.t - PICTURE_MS : q.t < 3_900 ? q.t : q.t - 3_900; const pop = Math.min(1, Math.max(0, age) / 260); let z = Math.max(20, Math.min(q.big ? 44 : 32, w * (q.big ? 0.095 : 0.075))); g.font = `900 ${z}px system-ui, sans-serif`; z *= Math.min(1, (w - 30) / g.measureText(title).width); g.globalAlpha = pop; label(g, w / 2, q.big ? Y(f, 82) : Math.max(z * 0.9, h * 0.07), title, z * (0.75 + 0.25 * pop + 0.1 * Math.sin(pop * Math.PI)), q.big ? '#fff3bf' : '#fff'); g.globalAlpha = 1;
    if (q.t > SHOW_MS - 450) { g.globalAlpha = Math.min(1, (q.t - SHOW_MS + 450) / 450) * 0.85; g.fillStyle = '#0b1030'; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
  };
  const point = (e: Pointer) => { const f = q.f; if (!f || e.type !== 'down' || q.t > SHOW_MS - 300) return; q.blaze.glitter(e.x, e.y, f.k * 9, Math.floor(Math.random() * 5), 26); q.blaze.burst(e.x, e.y, f.k * 7, Math.floor(Math.random() * 5), 'mum', { share: 0.3, flash: false }); F.load(); buzz(8); };
  return <div class="mini-box full fw fw-show"><Stage label="온 가족의 불꽃이 한 하늘에 터지고 있어요" class="fire" step={step} draw={paint} onPointer={point} /></div>;
}

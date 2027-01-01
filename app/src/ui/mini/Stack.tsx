// 🍰 시루떡 쌓기 화면: 떡이 한 층씩 올라가고, 잘린 조각은 떨어진다. 세 번 이어서 딱 맞추면 떡이 커진다.
import { useRef, useState } from 'preact/hooks';
import { boardInfo, boardOf } from '../../engine/mini/boards';
import { STACK_COMBO, STACK_REST_MS, cakeSeen, cakeSway, cakeX, cakesOf, stackDrop, stackGrow, stackL0, stackSnap, stackW0 } from '../../engine/miniCourse';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { fullFx } from '../Moments';
import { Particles } from './particles';
import { Stage, type Pointer } from './Stage';
import { Hud, useCourse, type GameProps } from './common';

type G = CanvasRenderingContext2D;
/** 떡 색: [윗면, 옆면, 고물] */
const TASTE: [string, string, string][] = [['#fff4e0', '#ecd3a6', '#a5673f'], ['#f7c6d0', '#e694a7', '#8f3d54'], ['#cfe8b0', '#9cc46f', '#4f7a34'], ['#e5d4f5', '#bd9ddf', '#6b4596'], ['#ffe3a1', '#f2bd4b', '#a86a12']];
/** 판마다 떡 색 (boards.ts 의 stack 순서). 없으면 시루떡 */
const TASTES: Record<number, [string, string, string][]> = {
  1: [['#ff8787', '#f03e3e', '#c92a2a'], ['#ffc078', '#fd7e14', '#d9480f'], ['#ffec99', '#fcc419', '#e67700'], ['#8ce99a', '#40c057', '#2b8a3e'], ['#74c0fc', '#228be6', '#1864ab'], ['#b197fc', '#7048e8', '#5f3dc4']],
  2: [['#f8e3b8', '#e0b878', '#c2934d'], ['#f3d6a0', '#d6a862', '#b3823f']],
  3: [['#ffffff', '#ffdeeb', '#f783ac'], ['#fff0f6', '#fcc2d7', '#e64980'], ['#fff9db', '#ffe8cc', '#ff922b']],
  4: [['#e5dbff', '#9775fa', '#5f3dc4'], ['#c5f6fa', '#3bc9db', '#0b7285']],
  5: [['#ffffff', '#f1e9dd', '#d8c7ae'], ['#ffe3ec', '#f8bfd2', '#e599b8'], ['#e6fcf5', '#b2f2dd', '#74d3b4']],
};
const LAYER = 11; // 한 층 높이 (판 너비 100)

interface Cake { L: number; w: number; c: number }
/** 떡 한 조각: 앞면 · 윗면 · 팥고물 점 */
export function drawCake(g: G, L: number, y: number, w: number, c: number, glow = 0, bd = 0) {
  const T = TASTES[bd] ?? TASTE; const [top, side, bean] = T[c % T.length]; const d = Math.min(3.2, w * 0.4);
  if (glow > 0) { g.save(); g.shadowColor = '#ffe066'; g.shadowBlur = 24 * glow; }
  g.fillStyle = side; g.beginPath(); g.roundRect(L, y, w, LAYER, 1.6); g.fill();
  if (glow > 0) g.restore();
  g.fillStyle = bean; g.globalAlpha = 0.85; g.fillRect(L + 0.6, y + LAYER * 0.62, Math.max(0, w - 1.2), LAYER * 0.2); g.globalAlpha = 1;
  g.fillStyle = top; g.beginPath(); g.moveTo(L, y + 1); g.lineTo(L + d * 0.7, y - d); g.lineTo(L + w - d * 0.7, y - d); g.lineTo(L + w, y + 1); g.closePath(); g.fill();
  g.fillStyle = bean; for (let x = L + 4; x < L + w - 3; x += 7.5) { g.beginPath(); g.ellipse(x, y - d * 0.35, 1.1, 0.6, 0, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(L + 1.4, y + 2, 1.4, LAYER * 0.45);
}

export function Stack(p: GameProps) {
  const lv = p.st.s.level; const cakes = cakesOf(p.st.seed, lv); const bd = boardOf('stack', p.st.seed); const icon = boardInfo('stack', bd)?.emoji ?? '🍰';
  const s = useRef<{ tower: Cake[]; from: number; cam: number; combo: number; fell: { L: number; w: number; c: number; y: number; vy: number; vx: number; a: number }[]; over: boolean; glow: number; /** 새 접시가 나오는 때 */ wait: number }>({ tower: [{ L: stackL0(lv), w: stackW0(lv), c: 0 }], from: -1, cam: 0, combo: 0, fell: [], over: false, glow: 0, wait: 0 }).current;
  const ps = useRef(new Particles(fullFx())).current;
  const [n, setN] = useState(0);
  const c = useCourse(p, () => { S.clear(); return s.tower.length - 1; });
  const count = () => s.tower.length - 1;
  const yOf = (i: number) => -i * LAYER; // 층 i 의 윗변 (0층 = 0, 위로 갈수록 작다)
  /** 접시가 흔들리는 판: 쌓은 것이 옆으로 간 만큼 */
  const sway = () => cakeSway(bd, Math.max(0, c.t()), count());
  /** 움직이는 떡의 자리 (쌓은 떡에서 본) */
  const slide = () => { const top = s.tower[s.tower.length - 1]; return s.from < 0 ? top.L - top.w : cakeX(bd, top.L, top.w, cakes[count() % cakes.length], c.t() - s.from, count()) - sway(); };
  const step = (dt: number) => {
    ps.step(dt); s.glow = Math.max(0, s.glow - dt / 500);
    if (s.from < 0 && c.t() >= 0) s.from = c.t();
    s.cam += (Math.max(0, count() - 4) * LAYER - s.cam) * Math.min(1, dt / 160);
    for (const f of s.fell) { f.vy += (260 * dt) / 1000; f.y += (f.vy * dt) / 1000; f.L += (f.vx * dt) / 1000; f.a += dt / 500; }
    s.fell = s.fell.filter((f) => f.y < s.cam + 120);
  };
  const drop = (q: Pointer) => {
    if (q.type !== 'down' || !c.running() || s.over || c.t() < s.wait) return;
    const top = s.tower[s.tower.length - 1]; const i = count() + 1; const x = slide(); const y = yOf(i);
    const r = stackDrop(top.L, top.w, x, stackSnap(lv));
    if (!r && p.st.span.ms) { // 목숨제 · 긴 시간제: 하트를 잃거나 잠깐 쉬고, 새 접시에서 이어 쌓는다
      s.combo = 0; s.fell.push({ L: x, w: top.w, c: i, y, vy: 0, vx: x > top.L ? 14 : -14, a: 0 }); S.fall(); buzz([60, 40, 60]); ps.quake(2); s.tower[s.tower.length - 1] = { ...top, L: stackL0(lv), w: stackW0(lv) };
      ps.text(50, y - 10, c.life ? '앗! 하트 하나' : '와르르… 잠깐만요', c.life ? '#ff8787' : '#ffffff', 10, 1300); s.from = c.t() + (c.life ? 700 : STACK_REST_MS); s.wait = s.from; c.hurt(); return;
    }
    if (!r) { s.over = true; s.fell.push({ L: x, w: top.w, c: i, y, vy: 0, vx: x > top.L ? 14 : -14, a: 0 }); S.fall(); buzz([60, 40, 60]); ps.text(50, y - 10, '와르르…', '#ffffff', 12, 1600); c.send(count()); return; }
    let next: Cake = { L: r.L, w: r.w, c: i };
    const cx = r.L + r.w / 2;
    if (r.perfect) {
      s.combo++; s.glow = 1; S.perfect(s.combo - 1); buzz(30); ps.ring(cx, y + 4, '#ffe066', r.w * 0.62, 360); ps.burst(cx, y, ['#ffe066', '#ffffff'], 12, 44, { size: 1.1 });
      ps.text(cx, y - 9, s.combo > 1 ? `딱! ×${s.combo}` : '딱!', '#ffe066', 9);
      if (s.combo % STACK_COMBO === 0) { const w = stackGrow(next.L, next.w, lv); if (w.w > next.w + 0.5) { next = { ...next, ...w }; S.grow(); ps.text(cx, y - 19, '떡이 커졌다!', '#8ce99a', 9, 1200); } }
    } else {
      s.combo = 0; S.plop(top.w - r.w);
      const right = x > top.L; const cut = top.w - r.w; const L = right ? r.L + r.w : x;
      s.fell.push({ L, w: cut, c: i, y, vy: -20, vx: right ? 22 : -22, a: 0 }); ps.burst(right ? L : L + cut, y + 5, ['#fff4e0', '#a5673f'], 8, 30, { size: 0.9, gravity: 80 });
    }
    s.tower.push(next); s.from = c.t(); setN(count());
    if (count() % 10 === 0) { ps.text(50, y - 26, `${count()}층!`, '#ff922b', 15, 1300); ps.quake(1); }
    if (count() >= cakes.length) c.send(count());
  };
  const draw = (g: G, w: number, h: number) => {
    const k = Math.min(w / 124, h / 96); const bg = g.createLinearGradient(0, 0, 0, h); const up = Math.min(1, count() / 26);
    bg.addColorStop(0, `hsl(${215 + 40 * up} 60% ${62 - 46 * up}%)`); bg.addColorStop(1, `hsl(${35 - 20 * up} ${80 - 20 * up}% ${80 - 48 * up}%)`); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    ps.jolt(g); g.translate(w / 2, h - 12 * k); g.scale(k, k); g.translate(-50, s.cam); const lean = sway();
    // 구름과 별 (높이 오를수록)
    for (let i = 0; i < 9; i++) { const y = -30 - i * 38; g.fillStyle = i > 5 ? '#fff3bf' : 'rgba(255,255,255,.45)'; g.beginPath(); if (i > 5) g.arc((i * 47) % 110, y, 1.2, 0, 7); else g.ellipse(((i * 61) % 120) - 8, y, 13, 3.6, 0, 0, 7); g.fill(); }
    // 상 (흔들흔들 케이크는 상부터 다 같이 흔들린다)
    g.translate(lean, 0);
    g.fillStyle = '#8a5a36'; g.beginPath(); g.roundRect(6, LAYER, 88, 4.5, 2); g.fill(); g.fillStyle = '#6b4226'; g.fillRect(18, LAYER + 4.5, 5, 12); g.fillRect(77, LAYER + 4.5, 5, 12);
    const from = Math.max(0, Math.floor(s.cam / LAYER) - 2);
    for (let i = from; i < s.tower.length; i++) { const t = s.tower[i]; drawCake(g, t.L, yOf(i), t.w, t.c, i === s.tower.length - 1 ? s.glow : 0, bd); }
    for (const f of s.fell) { g.save(); g.translate(f.L + f.w / 2, f.y + 5); g.rotate(f.a * Math.sign(f.vx)); drawCake(g, -f.w / 2, -5, f.w, f.c, 0, bd); g.restore(); }
    if (c.running() && !s.over && c.t() >= s.wait) { const top = s.tower[s.tower.length - 1]; const x = slide(); const y = yOf(count() + 1); g.globalAlpha = 0.16; g.fillStyle = '#fff'; g.fillRect(top.L, y - 60, top.w, 60 + LAYER); g.globalAlpha = Math.max(0.05, cakeSeen(bd, c.t() - s.from)); drawCake(g, x, y - 1.5, top.w, count() + 1, 0, bd); g.globalAlpha = 1; if (bd === 4 && cakeSeen(bd, c.t() - s.from) < 0.4) { g.fillStyle = '#e5dbff'; g.font = '9px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('👻', 50, y - 14); } }
    ps.draw(g);
  };
  return (
    <div class="mini-box full">
      <Hud c={c} total={c.ms}>{icon} {n}층</Hud>
      <Stage label="떡 떨어뜨리기" class="cake" step={step} draw={draw} onPointer={drop}>
        {n === 0 && !c.done && <span class="mst-tip">👆 {bd === 3 ? '케이크와 딱 맞을 때 눌러요' : bd === 4 ? '안 보여도 가고 있어요! 때를 맞춰 눌러요' : '떡이 위에 올 때 눌러요'}</span>}
      </Stage>
    </div>
  );
}

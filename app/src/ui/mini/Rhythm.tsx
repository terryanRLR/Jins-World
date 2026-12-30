// 🥁 리듬 장단 화면. 셈은 engine/mini/rhythm.ts, 소리는 sound/rhythmSound.ts, 그림은 rhythmArt.ts.
// 판정은 손가락이 닿은 시각(e.timeStamp)으로 한다: 화면이 잠깐 버벅여도 박자는 안 밀린다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { rhPack, songOf, startRhythm, stepRhythm, tapRhythm, wheelAt, type RhEvent, type RhRun, type Side } from '../../engine/mini/rhythm';
import { courseMs, rhythmOf } from '../../engine/miniCourse';
import { buzz } from '../../sound/sfx';
import { TOO_LATE, cheer, conduct, rattle, rim, strike, type Conductor } from '../../sound/rhythmSound';
import { fullFx } from '../Moments';
import { Hud, useCourse, type GameProps } from './common';
import { Particles } from './particles';
import { isStopped, sinceTouch } from './playClock';
import { BLUE, GOLD, RED, drawBear, drawNote, drawPads, drawRoll, drawTail, drawWheel, drawYard, frameRhythm, label, seen, spot, type Frame } from './rhythmArt';
import { Stage, mirrored, type Pointer } from './Stage';

const COUNT = ['하나', '둘', '셋', '넷'];
const CHEER = ['얼쑤!', '좋다!', '잘한다!', '지화자!', '얼씨구!'];
/** 이 폰에서 배운 늦음. 다음 판은 여기서 시작한다 */
let known = 0;
interface Fx { run: RhRun; con: Conductor; press: Record<Side, number>; say: { text: string; c: string; at: number } | null; sad: number; hot: number; f: Frame | null; t: number }

export function RhythmGame(p: GameProps) {
  const lv = p.st.s.level; const one = lv === 'easy'; const song = rhythmOf(p.st.seed, lv);
  const R = useRef<Fx>(null as never); R.current ??= { run: startRhythm(song, known), con: conduct(songOf(song)), press: { L: 0, R: 0 }, say: null, sad: -9e9, hot: 0, f: null, t: 0 };
  const q = R.current; const ps = useRef<Particles>(null as never); ps.current ??= new Particles(fullFx()); const [, draw] = useState(0); const redraw = () => draw((x) => x + 1);
  const c = useCourse(p, () => { for (const e of stepRhythm(song, q.run, 9e9, lv)) void e; known = q.run.bias; return rhPack(q.run.score, q.run.just); }, true);

  const show = (e: RhEvent, s?: Side) => {
    const f = q.f; const own = q.con.lag() < TOO_LATE;
    if (e.type === 'hit') {
      const n = song.notes[e.i]; if (own) strike(n.k === 'T' ? 'R' : 'L', e.just, e.combo); buzz(e.just ? 14 : 8);
      if (f) { const m = spot(f, n.u, f.R * 0.94); const col = n.k === 'T' ? BLUE : n.k === 'D' ? GOLD : RED; ps.current.ring(m.x, m.y, e.just ? '#ffd43b' : '#8ce99a', f.n * (e.just ? 2.2 : 1.5), 340); ps.current.burst(m.x, m.y, [col, '#ffffff', '#ffe066'], e.just ? 12 : 5, 150, { size: f.n * 0.2, ms: 420, gravity: 200 }); ps.current.text(m.x, m.y, e.just ? '딱!' : e.off < 0 ? '빨라요' : '늦어요', e.just ? '#ffe066' : '#c3fae8', f.n * (e.just ? 1.2 : 0.9), 480); }
      if (n.warm && e.i === song.notes.filter((x) => x.warm).length - 1) q.say = { text: '좋아, 시작!', c: '#ffe066', at: q.t }; else if (e.combo > 0 && e.combo % 25 === 0) q.say = { text: `${e.combo}번 연속!`, c: '#ff922b', at: q.t };
      redraw();
    } else if (e.type === 'both') { if (own) strike('R', true, 2); if (f) { const m = spot(f, song.notes[e.i].u, f.R * 0.94); ps.current.ring(m.x, m.y, '#ffffff', f.n * 2.8, 380); } redraw(); }
    else if (e.type === 'roll') { if (own) rattle(); buzz(6); if (f) { const r = song.rolls[e.i]; const m = spot(f, r.u + Math.random() * (r.v - r.u), f.R * 0.94); ps.current.burst(m.x, m.y, [GOLD, '#ffffff'], 4, 130, { size: f.n * 0.16, ms: 320 }); } redraw(); }
    else if (e.type === 'miss') { if (!song.notes[e.i].warm) { q.sad = q.t; if (f) { const m = spot(f, song.notes[e.i].u, f.R * 0.94); ps.current.text(m.x, m.y, '놓침', '#ced4da', f.n * 0.8, 420); } redraw(); } }
    else if (e.type === 'stray') { rim(); q.sad = q.t; if (f && e.lost) { const i = s === 'R' && !one ? 1 : 0; const b = f.pad[i]; ps.current.text(b.x + b.w / 2, b.y, `−${e.lost}`, '#ffa8a8', 20, 500); } redraw(); }
    else if (e.type === 'free') { if (own) strike(s ?? 'L', false, 0); }
    else if (e.type === 'wheel') { cheer(); q.say = { text: `${CHEER[e.w % CHEER.length]} +${e.gain}`, c: '#ffe066', at: q.t }; redraw(); }
  };
  const hit = (s: Side, at?: number) => {
    if (!c.running()) return; const t = c.t() - sinceTouch(at); q.press[s] = 1; if (one) q.press.L = 1;
    for (const e of tapRhythm(song, q.run, t, s, lv)) show(e, s);
  };
  const step = (dt: number) => {
    ps.current.step(dt); for (const s of ['L', 'R'] as const) q.press[s] = Math.max(0, q.press[s] - dt / 170); q.hot += ((q.run.combo >= 20 ? 1 : 0) - q.hot) * Math.min(1, dt / 400);
    if (!c.running()) return; const t = c.t(); const jump = t - q.t > 600; q.t = t; q.con.pump(t);
    for (const e of stepRhythm(song, q.run, t, lv)) if (!jump) show(e); // 늦게 들어왔으면 지나간 것은 조용히
  };
  const paint = (g: CanvasRenderingContext2D, w: number, h: number) => {
    const f = frameRhythm(w, h, one); q.f = f; const t = Math.max(0, q.t); const at = wheelAt(song, t); const W = song.wheels[at.w]; const u = Math.max(0, at.u); const full = ps.current.full; const phase = at.u < 0 ? 0 : (u * W.beats) % 1; const pulse = at.u < 0 ? 0 : (1 - phase) ** 3;
    drawYard(g, f, t, q.hot, full); drawWheel(g, f, song, at.w, u, pulse);
    const r = q.run; song.rolls.forEach((x, i) => { const a = x.w === at.w && u < x.v ? 1 : seen(at.w, u, x.w, x.v); if (a > 0) drawRoll(g, f, x, a * (x.w === at.w ? 1 : 0.6), x.w === at.w ? u : 0, r.rolls[i], one); });
    let soon = r.next; while (r.got[soon] > 0) soon++;
    // 멀리 있는 것부터 그려서 곧 칠 점이 맨 위에 온다
    for (let i = song.notes.length - 1; i >= 0; i--) { const n = song.notes[i]; if (n.w > at.w + 1 || n.w < at.w || r.got[i] !== 0) continue; const a = n.w === at.w ? (n.u >= u ? 1 : Math.max(0, 1 - (u - n.u) / 0.05)) : seen(at.w, u, n.w, n.u); if (a > 0) drawNote(g, f, n, a, i === soon ? n.t - t : null, 1 - Math.max(0, Math.min(1, ((n.t - t) / W.ms - 0.3) / 0.45))); }
    drawTail(g, f, u, q.hot, -f.R * 0.36);
    drawBear(g, f, { bob: pulse, l: q.press.L, r: one ? 0 : q.press.R, happy: r.combo >= 20 && t - q.sad > 500, blink: t % 3_300 < 130, sad: t - q.sad < 420 });
    // 바퀴 안쪽 위: 장단 이름 · 세기 / 아래: 이어 친 수
    const top = f.cy - f.R * 0.62; const beat = Math.floor(u * W.beats); const z = Math.max(15, f.R * 0.13);
    if (W.mode === 'warm') label(g, f.cx, top, at.u < 0 ? '준비…' : beat < 4 ? COUNT[beat] : '쳐 봐요!', z * 1.35, beat < 4 ? '#fff' : '#ffe066');
    else if (W.mode === 'rest') label(g, f.cx, top, `${W.jd}! 빨라져요`, z * 1.15, '#ffe066'); else if (W.mode === 'roll') label(g, f.cx, top, '마구 두드려!', z * 1.3, '#ffe066'); else if (!q.say || t - q.say.at > 900) { g.font = `800 ${z * 0.82}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#7a4a21'; g.fillText(`${W.jd}장단`, f.cx, top); }
    if (q.say && t - q.say.at <= 900 && W.mode !== 'roll') { const m = (t - q.say.at) / 900; g.globalAlpha = Math.min(1, m / 0.08) * Math.min(1, (1 - m) / 0.25); label(g, f.cx, W.mode === 'play' ? top : f.cy + f.R * 0.66, q.say.text, z * 1.3 * (m < 0.12 ? 0.7 + m * 2.5 : 1), q.say.c); g.globalAlpha = 1; }
    if (r.combo >= 5 && W.mode === 'play') label(g, f.cx, f.cy + f.R * 0.67, `${r.combo}연속`, z, r.combo >= 20 ? '#ff922b' : '#fff');
    drawPads(g, f, one, q.press); ps.current.draw(g);
  };
  const point = (e: Pointer, w: number) => { if (e.type === 'down') hit(e.x < w / 2 ? 'L' : 'R', e.at); };
  // 키보드: ← F 는 쿵, → J 는 덕, 스페이스는 덩(둘 다)
  const keys = useRef<(e: KeyboardEvent) => void>(() => {}); keys.current = (e) => {
    if (e.repeat || isStopped() || !c.running()) return; const L = ['ArrowLeft', 'KeyF', 'KeyD'].includes(e.code); const Rr = ['ArrowRight', 'KeyJ', 'KeyK'].includes(e.code); const both = e.code === 'Space' || e.code === 'ArrowDown'; if (!L && !Rr && !both) return; e.preventDefault(); const turn = mirrored(); if ((turn ? Rr : L) || both) hit('L', e.timeStamp); if ((turn ? L : Rr) || (both && !one)) hit('R', e.timeStamp);
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  const r = q.run; const run = c.running();
  return (
    <div class="mini-box full rh">
      <Hud c={c} total={courseMs('rhythm', p.st.seed, lv)} calm>🥁 {r.score.toLocaleString()}점 <small>딱 {r.just}{r.combo > 1 ? ` · ${r.combo}연속` : ''}</small></Hud>
      <Stage label={`${one ? '꼬리 끝이 점에 닿는 순간 아무 데나 누르기' : '꼬리 끝이 점에 닿는 순간 누르기. 쿵은 왼쪽, 덕은 오른쪽, 덩은 둘 다'}. 지금 ${r.score}점`} class="rhythm" step={step} draw={paint} onPointer={point}>
        {!run && !c.done && <span class="mst-tip rh-tip">{one ? '꼬리 끝이 닿는 순간 톡!' : p.st.tw === 'mirror' ? '거꾸로! 쿵은 오른쪽 · 덕은 왼쪽 · 덩은 둘 다' : '쿵은 왼쪽 · 덕은 오른쪽 · 덩은 둘 다'}</span>}
      </Stage>
    </div>
  );
}

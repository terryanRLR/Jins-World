// ☄️ 운석 피하기 화면. 셈은 engine/mini/meteor.ts, 그림은 meteorArt.ts.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { FIELD_H, FIELD_W, SAFE_MS, SHIP_START, meteorCourse, meteorScore, startMeteor, stepMeteor, type MeteorEvent, type MeteorRun as MeteorState } from '../../engine/mini/meteor';
import { boardInfo } from '../../engine/mini/boards';
import { meteorPack } from '../../engine/miniCourse';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { fullFx } from '../Moments';
import { Particles } from './particles';
import { Stage, keyOf, type Pointer } from './Stage';
import { Hud, useCourse, type GameProps } from './common';
import { SPARK, drawMeteor, type MeteorFx } from './meteorArt';
import { playLater } from './playClock';

const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
/** 손가락에 우주선이 가려지지 않게 이만큼 위에 뜬다 */
const LIFT = 13;

/** 일어난 일마다 소리와 불똥 (운석 전쟁도 같이 쓴다) */
export function paintMeteor(e: MeteorEvent, run: MeteorState, f: MeteorFx) {
  const { ps } = f;
  if (e.type === 'star') { S.starUp(run.stars - 1); ps.burst(e.x, e.y, ['#ffe066', '#fff3bf', '#ffffff'], 12, 34, { size: 1.1, ms: 520 }); ps.text(e.x, e.y - 3, '+30', '#ffe066', 6.5); buzz(12); }
  else if (e.type === 'near') { S.near(); ps.text(run.x, run.y - 9, '아슬! +5', '#8ce99a', 5.2, 650); ps.ring(run.x, run.y, '#8ce99a', 8, 260); }
  else if (e.type === 'shield') { S.shieldOn(); ps.ring(e.x, e.y, '#63e6be', 14); ps.text(e.x, e.y - 4, '보호막!', '#63e6be', 6.5); }
  else if (e.type === 'block') { S.shieldPop(); ps.ring(run.x, run.y, '#63e6be', 20); ps.burst(run.x, run.y, ['#63e6be', '#ffffff'], 18, 60, { size: 1.6, shard: true }); ps.quake(1); buzz(30); }
  else if (e.type === 'crack' && e.c !== undefined) { S.firework(); ps.burst(e.x, e.y, [SPARK[e.c], '#ffffff', '#fff3bf'], 26, 52, { size: 1.3, ms: 800 }); ps.ring(e.x, e.y, SPARK[e.c], 16); }
  else if (e.type === 'crack') { S.crumble(); ps.burst(e.x, e.y, ['#ff922b', '#ffd43b', '#e8590c', '#5c1a1a'], 34, 72, { size: 2.6, shard: true, ms: 800 }); ps.ring(e.x, e.y, '#ffd43b', 24); ps.quake(1.6); }
  else if (e.type === 'hit') { S.blast(e.r); f.flash = 0.6; ps.burst(e.x, e.y, ['#ff6b35', '#ffd43b', '#ffffff', '#adb5bd'], 30, 66, { size: 1.8, ms: 700 }); ps.burst(e.x, e.y, ['#868e96', '#495057'], 10, 44, { size: 2, shard: true }); ps.ring(e.x, e.y, '#ffffff', 18); ps.quake(2.6); buzz([60, 40, 60]); }
  else if (e.type === 'down') { S.giveUp(); ps.text(50, 60, '3초 쉬고 다시!', '#ffffff', 9, 1800); }
  else if (run.hp > 0) { S.clear(); for (let i = 0; i < 5; i++) ps.burst(15 + i * 17, 40 + (i % 2) * 18, ['#ffe066', '#ff8787', '#74c0fc', '#8ce99a'], 16, 46, { size: 1.4, ms: 1100, gravity: 30 }); ps.text(50, 60, '끝까지 버텼다!', '#ffe066', 10, 2200); }
  else { S.giveUp(); ps.text(50, 60, '쾅! 여기까지', '#ffffff', 9, 2200); }
}

export function MeteorRun(p: GameProps & { color?: string }) {
  const lv = p.st.s.level; const seed = p.st.seed;
  const course = useMemo(() => meteorCourse(seed, lv, p.st.span), [seed, lv, p.st.span.ms, p.st.span.life]);
  const run = useRef(startMeteor(course)).current;
  const c = useCourse(p, () => meteorPack(meteorScore(run), run.over ?? course.ms));
  const goal = useRef({ ...SHIP_START }).current;
  const keys = useRef(new Set<string>()).current;
  const fx = useRef<MeteorFx | null>(null);
  fx.current ??= { ps: new Particles(fullFx()), tilt: 0, flash: 0, banner: null, color: p.color };
  const [hud, setHud] = useState({ score: 0, hp: course.hearts, shield: false });
  const warned = useRef(0); const wave = useRef(0); const shown = useRef(0);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.key.startsWith('Arrow')) { keys.add(keyOf(e.key)); e.preventDefault(); } };
    const up = (e: KeyboardEvent) => { if (keys.delete(keyOf(e.key)) && keys.size === 0) { goal.x = run.x; goal.y = run.y; } };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  // 들어오자마자 어느 판인지
  const info = boardInfo('meteor', course.board ?? 0); const hello = useRef(false);
  const paint = (e: MeteorEvent) => paintMeteor(e, run, fx.current!);

  const step = (dt: number) => {
    const f = fx.current!; f.ps.step(dt); f.flash = Math.max(0, f.flash - dt / 500);
    const t = c.t();
    if (t < 0) return;
    if (!hello.current) { hello.current = true; if (info && t < 1_500) f.banner = { text: `${info.emoji} ${info.title}!`, at: t }; }
    if (keys.size) { goal.x = run.x + (keys.has('ArrowRight') ? 30 : 0) - (keys.has('ArrowLeft') ? 30 : 0); goal.y = run.y + (keys.has('ArrowDown') ? 30 : 0) - (keys.has('ArrowUp') ? 30 : 0); }
    if (run.over === null && p.st.res[p.me] === undefined) {
      // 하다가 다시 들어온 폰: 지난 운석을 한꺼번에 맞지 않게 지금부터
      if (run.t === 0 && t > 700) { run.t = t; run.safe = t + SAFE_MS; }
      const x0 = run.x;
      for (const e of stepMeteor(run, course, goal, Math.min(t, course.ms))) paint(e);
      const v = dt > 0 ? (run.x - x0) / dt : 0; f.tilt += (Math.max(-1, Math.min(1, v * 9)) - f.tilt) * Math.min(1, dt / 90);
      if (f.ps.full && run.hp > 0 && Math.random() < 0.5) f.ps.trail(run.x, run.y + 6, '#ff922b', 1.1, 0, 26, 300);
      while (warned.current < course.rocks.length && course.rocks[warned.current].t <= t + 900) { if (course.rocks[warned.current].k === 'comet') { S.siren(); playLater(S.zoom, 850); } warned.current++; }
      while (wave.current < course.waves.length && course.waves[wave.current].t <= t) { f.banner = { text: course.waves[wave.current].name, at: t }; S.wave(); buzz(40); wave.current++; }
      c.hold(run.hp); if (run.over !== null) c.send(meteorPack(meteorScore(run), run.over));
    }
    // 점수판은 0.1초에 한 번만 다시 그린다
    if (t - shown.current > 100 || run.over !== null) { shown.current = t; const s = meteorScore(run); setHud((h) => (h.score === s && h.hp === run.hp && h.shield === run.shield ? h : { score: s, hp: run.hp, shield: run.shield })); }
  };
  const point = (q: Pointer, w: number, h: number) => {
    if (q.type === 'up') return;
    const k = Math.min(w / FIELD_W, h / FIELD_H);
    goal.x = Math.max(0, Math.min(FIELD_W, (q.x - (w - FIELD_W * k) / 2) / k));
    goal.y = (q.y - (h - FIELD_H * k) / 2) / k - (q.touch ? LIFT : 0);
  };
  return (
    <div class="mini-box full">
      <Hud c={c} total={course.ms} right={<span class="mh-hearts" aria-label={`하트 ${hud.hp}`}>{'❤️'.repeat(Math.max(0, hud.hp))}{'🖤'.repeat(Math.max(0, course.hearts - hud.hp))}{hud.shield ? '🛡️' : ''}</span>}>
        ⭐ {hud.score}
      </Hud>
      <Stage label="우주선으로 운석 피하기" class="space" step={step} draw={(g, w, h) => drawMeteor(g, w, h, course, run, Math.max(0, run.over ?? c.t()), fx.current!, mk)} onPointer={point}>
        {c.t() < 0 && <span class="mst-tip">👆 누르고 움직여요 (컴퓨터는 마우스나 화살표 키)</span>}
      </Stage>
    </div>
  );
}

// 🛩️ 종이비행기 대작전 화면. 셈은 engine/mini/sky.ts, 그림은 skyArt.ts. 총알은 저절로 나가고 손가락은 움직이기만 한다.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { BOSSES, PLANE_START, bossOf, SKY_H, SKY_W, chainMult, skipSky, skyCourse, skyPack, skyPlan, startSky, stepSky, type SkyEvent } from '../../engine/mini/sky';
import { eul } from '../../engine/josa';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { fullFx } from '../Moments';
import { Particles } from './particles';
import { Stage, keyOf, type Pointer } from './Stage';
import { Hud, useCourse, type GameProps } from './common';
import { PAPER, drawSky, itemColor, itemName, type SkyFx } from './skyArt';

const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
/** 손가락에 비행기가 가려지지 않게 이만큼 위에 뜬다 */
const LIFT = 14;
const PARTY = ['#ffe066', '#ff8787', '#74c0fc', '#8ce99a', '#e599f7', '#ffffff'];

export function SkyGame(p: GameProps & { color?: string }) {
  const lv = p.st.s.level; const seed = p.st.seed;
  const course = useMemo(() => skyCourse(seed, lv, p.st.span), [seed, lv, p.st.span.ms, p.st.span.life]);
  const run = useRef(startSky(lv)).current;
  const c = useCourse(p, () => skyPack(run));
  const goal = useRef({ ...PLANE_START }).current; const keys = useRef(new Set<string>()).current; const want = useRef(false);
  const fx = useRef<SkyFx | null>(null); fx.current ??= { ps: new Particles(fullFx()), tilt: 0, flash: 0, banner: null, color: p.color ?? '#ff6b6b', clock: 0 };
  const [hud, setHud] = useState({ score: 0, hp: skyPlan(lv).hearts, bombs: run.bombs, mult: 1, shield: false });
  const wave = useRef(0); const shown = useRef(0); const tick = useRef(0); const leaps = useRef(0);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.key === ' ') { want.current = true; e.preventDefault(); } else if (e.key.startsWith('Arrow')) { keys.add(keyOf(e.key)); e.preventDefault(); } };
    const up = (e: KeyboardEvent) => { if (keys.delete(keyOf(e.key)) && keys.size === 0) { goal.x = run.x; goal.y = run.y; } };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  const paint = (e: SkyEvent) => {
    const f = fx.current!; const { ps } = f; const col = PAPER[(e.c ?? 0) % 6];
    switch (e.type) {
      case 'shot': S.pew(); break;
      case 'tick': if (run.t - tick.current > 45) { tick.current = run.t; ps.burst(e.x, e.y, ['#fff3bf', '#ffffff'], 2, 26, { size: 0.7, ms: 200 }); } break;
      case 'kill': S.rip(run.chain, e.k === 'wheel'); ps.burst(e.x, e.y, [...col, '#ffffff'], e.k === 'wheel' ? 34 : e.k === 'moth' ? 7 : 13, e.k === 'wheel' ? 66 : 40, { size: e.k === 'wheel' ? 2.4 : 1.7, shard: true, ms: 720, gravity: 34 }); if (e.k !== 'moth') ps.text(e.x, e.y, `+${e.n}`, '#ffffff', e.k === 'wheel' ? 7 : 4.6, 620); if (e.k === 'wheel') { ps.quake(1.4); ps.ring(e.x, e.y, '#ffffff', 20); buzz(25); } break;
      case 'up': S.fever(); ps.text(run.x, run.y - 13, `점수 ${e.n}배!`, '#ffe066', 7.5, 1_000); ps.ring(run.x, run.y, '#ffe066', 16); buzz(20); break;
      case 'star': S.starUp(run.chain); ps.burst(e.x, e.y, ['#ffe066'], 3, 22, { size: 0.8, ms: 260 }); break;
      case 'item': S.power(); buzz(25); ps.burst(e.x, e.y, [itemColor(e.item!), '#ffffff'], 16, 48, { size: 1.3 }); ps.text(run.x, run.y - 12, e.n ? `+${e.n}` : e.item === 'power' ? '힘이 세졌다!' : `${itemName(e.item!)}!`, '#ffffff', 7, 950); break;
      case 'graze': S.near(); ps.text(run.x, run.y - 8, '아슬!', '#8ce99a', 4.6, 420); break;
      case 'block': S.shieldPop(); ps.ring(run.x, run.y, '#63e6be', 22); ps.burst(run.x, run.y, ['#63e6be', '#ffffff'], 18, 60, { size: 1.6, shard: true }); buzz(30); break;
      case 'hurt': S.blast(8); f.flash = 0.6; ps.burst(e.x, e.y, ['#ffffff', '#dee2e6', f.color], 22, 56, { size: 1.8, shard: true, ms: 700, gravity: 40 }); ps.quake(2.2); buzz([50, 30, 50]); break;
      case 'crash': S.fall(); if (c.life) ps.text(50, 60, '여기까지!', '#ffffff', 9, 2_200); f.flash = 0.8; ps.burst(e.x, e.y, ['#ffffff', '#dee2e6', f.color], 34, 70, { size: 2.2, shard: true, ms: 900, gravity: 40 }); ps.quake(3); buzz([80, 40, 80]); break;
      case 'back': S.hurl(); break;
      case 'boom': S.firework(); buzz(70); ps.quake(2); for (let i = 0; i < 6; i++) ps.burst(14 + (i % 3) * 36, 26 + Math.floor(i / 3) * 40, PARTY, 20, 58, { size: 1.6, ms: 900, gravity: 26 }); break;
      case 'boss': S.siren(); buzz([60, 40, 60]); break;
      case 'rage': S.roar(); ps.quake(2.4); ps.ring(e.x, e.y, '#ff6b6b', 34, 520); f.banner = { text: '대장이 화났다!', at: run.t, hot: true }; buzz(60); break;
      case 'growl': S.roar(); buzz(40); if (leaps.current++ === 0) f.banner = { text: '뛰어내린다! 옆으로 피해요', at: run.t, hot: true }; else ps.text(e.x, e.y - 17, '피해요!', '#ffffff', 6, 800); break;
      case 'stomp': S.blast(10); ps.quake(3); ps.ring(e.x, e.y, '#ffffff', 26, 420); ps.burst(e.x, e.y + 6, ['#ffffff', '#ffe8cc', '#ffd8a8'], 18, 60, { size: 1.8, ms: 520 }); buzz(60); break;
      case 'split': S.popAir(); ps.ring(e.x, e.y, '#e599f7', 12, 300); break;
      case 'bossDown': S.clear(); ps.quake(4); buzz([90, 50, 90, 50, 140]); for (let i = 0; i < 7; i++) ps.burst(e.x + (i - 3) * 9, e.y + (i % 2) * 12, [...col, ...PARTY], 26, 78, { size: 2.4, shard: i % 2 === 0, ms: 1_300, gravity: 26 }); ps.text(50, 58, `${eul(BOSSES[bossOf(seed + Math.floor(run.t / 60_000))].name)} 물리쳤다! +${e.n}`, '#ffe066', 7.6, 2_200); break;
      case 'over': S.clear(); ps.text(50, 60, '착륙!', '#ffffff', 12, 2_200); for (let i = 0; i < 4; i++) ps.burst(18 + i * 21, 44, PARTY, 14, 46, { size: 1.4, ms: 1_000, gravity: 30 }); break;
    }
  };
  const step = (dt: number) => {
    const f = fx.current!; f.clock += dt; f.ps.step(dt); f.flash = Math.max(0, f.flash - dt / 500);
    const t = c.t(); if (t < 0) return;
    if (keys.size) { goal.x = run.x + (keys.has('ArrowRight') ? 30 : 0) - (keys.has('ArrowLeft') ? 30 : 0); goal.y = run.y + (keys.has('ArrowDown') ? 30 : 0) - (keys.has('ArrowUp') ? 30 : 0); }
    if (p.st.res[p.me] !== undefined || c.sent.current || run.over) return;
    if (run.t === 0) f.clock = t;
    // 하다가 다시 들어왔거나 화면이 오래 멈췄으면 지금부터 (한꺼번에 몰아서 맞지 않게)
    if (t - run.t > 1_500) { skipSky(run, course, t); f.clock = t; }
    const x0 = run.x; for (const e of stepSky(run, course, lv, goal, Math.min(t, c.ms), want.current)) paint(e); want.current = false;
    c.hold(run.hp); if (c.life && run.over && t < c.ms - 100) c.send(skyPack(run));
    const v = dt > 0 ? (run.x - x0) / dt : 0; f.tilt += (Math.max(-1, Math.min(1, v * 9)) - f.tilt) * Math.min(1, dt / 90);
    if (!run.down && f.ps.full && Math.random() < 0.35) f.ps.trail(run.x, run.y + 6, '#ffffff', 0.9, 0, 30, 260);
    while (wave.current < course.waves.length && course.waves[wave.current].t <= t) { f.banner = { text: course.waves[wave.current].name, at: t, hot: course.waves[wave.current].name.startsWith('대장') }; S.wave(); buzz(40); wave.current++; }
    // 점수판은 0.1초에 한 번만 다시 그린다
    if (t - shown.current > 100) { shown.current = t; const m = chainMult(run.chain); setHud((o) => (o.score === run.score && o.hp === run.hp && o.bombs === run.bombs && o.mult === m && o.shield === run.shield ? o : { score: run.score, hp: run.hp, bombs: run.bombs, mult: m, shield: run.shield })); }
  };
  const point = (q: Pointer, w: number, h: number) => {
    if (q.type === 'up') return;
    const k = Math.min(w / SKY_W, h / SKY_H);
    goal.x = Math.max(0, Math.min(SKY_W, (q.x - (w - SKY_W * k) / 2) / k)); goal.y = (q.y - (h - SKY_H * k) / 2) / k - (q.touch ? LIFT : 0);
  };
  return (
    <div class="mini-box full sy">
      <Hud c={c} total={c.ms} right={<span class="mh-hearts" aria-label={`하트 ${hud.hp}`}>{'❤️'.repeat(Math.max(0, hud.hp))}{'🖤'.repeat(Math.max(0, skyPlan(lv).hearts - hud.hp))}{hud.shield ? '🛡️' : ''}</span>}>
        🛩️ {hud.score}{hud.mult > 1 && <small> ×{hud.mult}</small>}
      </Hud>
      <Stage label="종이비행기로 종이접기 친구들 물리치기" class="sky" step={step} draw={(g, w, h) => drawSky(g, w, h, course, run, lv, fx.current!, mk)} onPointer={point}>
        {c.t() < 0 && <span class="mst-tip">👆 누르고 움직이면 따라와요. 총알은 저절로! (컴퓨터는 마우스나 화살표 키, 스페이스는 폭죽)</span>}
        <button class="sy-boom" disabled={!c.running() || hud.bombs <= 0} aria-label={`폭죽 ${hud.bombs}개`} onPointerDown={(e) => { e.preventDefault(); want.current = true; }}>🎆<b>{hud.bombs}</b></button>
      </Stage>
    </div>
  );
}

// 🐸 방울방울 개구리 화면. 판의 셈은 engine/mini/bubble.ts, 그림은 bubbleArt.ts, 누가 누구에게 방해를 보냈나는 심판(minigames.ts 의 tickPin).
// 내 방울은 이 폰에서만 날고, 「점수 · 방해를 보냈다」만 보낸다 (달나라 핀볼과 같은 길). 손가락으로 겨누고 떼면 쏜다. 개구리나 다음 방울을 톡 누르면 바꾼다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { boxesOf } from '../../engine/mini/battle';
import { AIM_MAX, BU_W, JAMS, LINE_Y, MOUTH, ROW, canShoot, catchJam, fixAim, isSun, multOf, shoot, startBubble, stepBubble, swap, type BuEvent, type BuRun } from '../../engine/mini/bubble';
import { buzz, play } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { fullFx } from '../Moments';
import type { BattleProps } from './Battle';
import { HUES, X, Y, drawPond, frameBu, loosen, type BuView, type Frame } from './bubbleArt';
import { LifeTime, useLives } from './lives';
import { untilServer } from './common';
import { box } from './dishArt';
import { Particles } from './particles';
import { isStopped, playNow } from './playClock';
import { label } from './siegeArt';
import { Stage, type Pointer } from './Stage';

/** 이만큼 넘게 멈췄던 폰은 새 판으로 이어 한다 */
const LOST_MS = 4_000;
const BEAT_MS = 2_000;

export function BubbleGame(p: BattleProps) {
  const { st, me, players, names } = p; const { bt, seed } = st; const lv = st.s.level; const P = st.participants; const calm = st.s.hinder === 'off'; const now = useRef(p); now.current = p;
  const t0 = useRef(playNow() + untilServer(st.goAt)).current; const t = () => playNow() - t0;
  const run = useRef<BuRun>(null as never); run.current ??= startBubble(seed, lv, bt.score[me] ?? 0, Math.max(0, t()), st.tw === 'rainbow', st.span); const R = run.current; const MS = R.end; const life = useLives(p);
  const ps = useRef<Particles>(null as never); ps.current ??= new Particles(fullFx());
  const V = useRef({ slide: 0, aim: 0, clock: 0, aiming: false, loose: [], shotAt: -9e9, diveAt: -9e9, popAt: -9e9, f: null as Frame | null, got: 0, sent: { at: 0, score: 0 }, last: false, shown: 0, banner: null as { text: string; at: number; bad: boolean } | null, queue: null as number | null, turn: 0, down: false, shots: 0 } as BuView & { f: Frame | null; got: number; sent: { at: number; score: number }; last: boolean; shown: number; banner: { text: string; at: number; bad: boolean } | null; queue: number | null; turn: number; down: boolean; shots: number }).current;
  const [hud, setHud] = useState({ score: R.score, mult: 1, sec: Math.ceil(MS / 1000), jam: 0, sun: false, combo: 0 }); const done = bt.step === 'show'; const resting = !!players[me]?.brb; const away = useRef(false); if (resting) away.current = true;
  const act: BattleProps['onAction'] = (a) => now.current.onAction(a); const say = (text: string, bad = false) => { V.banner = { text, at: V.clock, bad }; };
  const can = () => !isStopped() && !done && !resting && !life.gone() && t() >= 0 && t() < MS;
  const tell = (n = 0) => { act({ type: n ? 'send' : 'beat', ...(n ? { n } : {}), load: 0, score: R.score } as Parameters<typeof act>[0]); V.sent = { at: t(), score: R.score }; };

  // 나에게 온 방해 · 내가 보낸 방해
  useEffect(() => {
    for (const b of boxesOf(P, bt.box)) {
      if (b.id < V.got) continue; const j = JAMS[(((b.n - 1) % 3) + 1) as 1 | 2 | 3]; if (!j) continue;
      if (b.to === me && t() - b.at < 8_000 && !resting) { if (catchJam(R, b.n)) say(`${names[b.by] ?? '누군가'}의 ${j.title} ${j.emoji}`, true); }
      else if (b.by === me) say(`${names[b.to] ?? '?'}에게 ${j.title} ${j.emoji}`);
    }
    V.got = bt.nbox;
  }, [bt.nbox]);
  useEffect(() => { play('beep'); }, []);

  const fire = () => { if (!can()) return; if (!canShoot(R)) { V.queue = V.aim; return; } V.queue = null; if (shoot(R, lv, V.aim)) { V.shotAt = V.clock; V.shots += 1; S.popAir(); buzz(10); } };
  const change = () => { if (can() && swap(R)) { S.pickUp(); buzz(8); V.shotAt = V.clock; } };
  const show = (list: BuEvent[]) => {
    const f = V.f; const q = ps.current; const k = f?.k ?? 3;
    for (const e of list) switch (e.type) {
      case 'stick': S.land(); break;
      case 'pop': {
        V.popAt = V.clock; S.brick(Math.min(12, e.combo * 2)); buzz(15); const [m] = e.cells; for (const c of e.cells) if (f) q.burst(X(f, c.x), Y(f, c.y), c.c === 9 ? ['#868e96', '#495057'] : [HUES[c.c]?.[0] ?? '#fff', '#fff'], 7, k * 34, { size: k * 0.8, ms: 420, gravity: k * 40 });
        if (f) q.text(X(f, m.x), Y(f, m.y), `+${e.n.toLocaleString()}`, '#fff', k * 5, 700); if (e.combo >= 2 && f) q.text(X(f, BU_W / 2), Y(f, LINE_Y - 12), `${e.combo}번 이어서!`, '#ffe066', k * 7, 850); break;
      }
      case 'fall': S.starUp(Math.min(9, e.cells.length)); buzz([20, 20, 30]); V.loose.push(...loosen(e.cells)); if (e.cells.length >= 4 && f) { q.quake(3); q.text(X(f, BU_W / 2), Y(f, 52), `우수수 ${e.cells.length}개! +${e.n.toLocaleString()}`, '#8ce99a', k * 6.4, 1_100); } break;
      case 'row': V.slide += ROW; S.thud(); break;
      case 'clear': S.clear(); buzz([40, 30, 80]); if (f) { q.ring(X(f, BU_W / 2), Y(f, 40), '#ffe066', k * 40, 700); q.text(X(f, BU_W / 2), Y(f, 40), `싹 비웠다! +${e.n.toLocaleString()}`, '#ffe066', k * 7.4, 1_300); } break;
      case 'dive': V.diveAt = V.clock; V.queue = null; S.plunge(); buzz([60, 40, 60]); say(life.on ? '풍덩! 하트 하나를 잃었어요' : '풍덩! 방울이 넘쳐서 조금 쉬어요', true); if (life.on) { tell(); life.hurt(R.t); } break;
      case 'sun': S.rushBell(); say(e.n === 1 ? '🌅 노을이 져요! 10초 동안 두 배' : '🌅 노을이 져요! 이제부터 두 배'); break;
      case 'jam': S.incoming(); buzz([40, 30, 40]); if (e.k === 3) V.slide += ROW; say(`${JAMS[e.k].emoji} ${JAMS[e.k].text}! 점수는 1.5배`, true); break;
      case 'free': S.shieldOn(); break;
      case 'send': S.hurl(); tell(e.k); break;
    }
  };
  const step = (dt: number) => {
    V.clock += dt; ps.current.step(dt); const s = dt / 1000; V.slide = V.slide < 0.05 ? 0 : V.slide * Math.exp(-13 * s);
    for (const b of V.loose) { b.age += dt; if (b.age < 0) continue; b.vy += 210 * s; b.x += b.vx * s; b.y += b.vy * s; } if (V.loose.length) V.loose = V.loose.filter((b) => b.y < LINE_Y + 40);
    const T = Math.min(MS, t()); if (T < 0) return; const q = now.current; const rest = !!q.players[me]?.brb;
    if (!rest && q.st.bt.step !== 'show' && !life.gone()) {
      if (away.current || T - R.t > LOST_MS) { const was = away.current; away.current = false; Object.assign(R, startBubble(seed + Math.round(T), lv, Math.max(R.score, q.st.bt.score[me] ?? 0), T, R.often, st.span)); if (was) say('다시 이어서 해요'); }
      else if (R.t < MS) { if (V.turn) V.aim = fixAim(V.aim + V.turn * s * 1.5); if (V.queue !== null && canShoot(R)) { const a = V.aim; V.aim = V.queue; fire(); V.aim = a; } show(stepBubble(R, lv, T, calm)); }
      if (T - V.sent.at > BEAT_MS && R.score !== V.sent.score) tell();
    }
    if (T >= MS && !V.last && !rest && !life.gone()) { V.last = true; tell(); S.whistle(); }
    if (V.clock - V.shown > 120) { V.shown = V.clock; const h = { score: R.score, mult: multOf(R), sec: Math.max(0, Math.ceil((MS - T) / 1000)), jam: R.jam?.k ?? 0, sun: isSun(T, MS), combo: R.combo }; setHud((o) => ((Object.keys(h) as (keyof typeof h)[]).every((x) => o[x] === h[x]) ? o : h)); }
  };
  const draw = (g: CanvasRenderingContext2D, w: number, h: number) => {
    const f = frameBu(w, h); V.f = f; g.save(); ps.current.jolt(g); drawPond(g, f, R, lv, V, { color: players[me]?.color ?? '#ff6b6b', full: ps.current.full, sun: isSun(R.t, MS), can: !done && !resting && !life.gone() && R.t < MS }); ps.current.draw(g); g.restore();
    const b = V.banner; if (b && V.clock - b.at < 1_900) { const q = (V.clock - b.at) / 1_900; g.globalAlpha = Math.max(0, Math.min(1, q * 9, (1 - q) * 5)); const z = Math.max(15, Math.min(20, f.k * 5)); g.font = `800 ${z}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const bw = Math.min(w - 8, g.measureText(b.text).width + 26); const y = Y(f, LINE_Y + 1); g.fillStyle = b.bad ? '#c92a2a' : '#2b8a3e'; box(g, w / 2 - bw / 2, y - z, bw, z * 2, z); g.fill(); g.fillStyle = '#fff'; g.fillText(b.text, w / 2, y + 1, bw - 14); g.globalAlpha = 1; }
    if (R.t >= MS || life.gone()) { g.fillStyle = 'rgba(6,30,50,.6)'; g.fillRect(0, 0, w, h); label(g, w / 2, h / 2 - 22, '끝!', Math.min(44, w * 0.11), '#ffe066'); label(g, w / 2, h / 2 + 22, `${R.score.toLocaleString()}점`, Math.min(38, w * 0.09), '#fff'); }
  };
  const point = (e: Pointer) => {
    const f = V.f; if (!f) return; const x = (e.x - f.ox) / f.k; const y = (e.y - f.oy) / f.k; const low = y > MOUTH[1] - 4;
    if (e.type === 'down') V.down = true; if (!low) V.aim = fixAim(Math.atan2(x - MOUTH[0], MOUTH[1] - y));
    if (e.type !== 'up' || !V.down) return; V.down = false; if (low) { if (y < MOUTH[1] + 20 && x > -4 && x < MOUTH[0] + 14) change(); } else fire();
  };
  const keys = useRef<(e: KeyboardEvent, on: boolean) => void>(() => {}); keys.current = (e, on) => {
    if ((e.target as HTMLElement | null)?.closest?.('input,textarea')) return; const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (d) { e.preventDefault(); V.turn = on ? d : V.turn === d ? 0 : V.turn; return; } if (!on || e.repeat) return;
    if ((e.key === ' ' || e.key === 'ArrowUp') && !(e.target as HTMLElement | null)?.closest?.('button')) { e.preventDefault(); fire(); } else if (e.key === 'ArrowDown') { e.preventDefault(); change(); }
  };
  useEffect(() => { const a = (e: KeyboardEvent) => keys.current(e, true); const b = (e: KeyboardEvent) => keys.current(e, false); const off = () => { V.turn = 0; V.down = false; }; window.addEventListener('keydown', a); window.addEventListener('keyup', b); window.addEventListener('blur', off); return () => { window.removeEventListener('keydown', a); window.removeEventListener('keyup', b); window.removeEventListener('blur', off); }; }, []);

  const rank = 1 + P.filter((x) => x !== me && (bt.score[x] ?? 0) > hud.score).length; const jam = hud.jam ? JAMS[hud.jam as 1 | 2 | 3] : null; const tip = !done && !resting && hud.sec * 1000 > MS - 12_000 && V.shots < 3;
  return (
    <div class="mini-box full bu">
      <div class={`mh pk-hud${hud.sun ? ' hurry' : ''}`}><div class="mh-row"><b class="mh-main">⭐ {hud.score.toLocaleString()} <small>{hud.mult > 1 ? `×${hud.mult}` : ''} {P.length > 1 ? `지금 ${rank}등` : ''}</small></b><span class="mh-right">{jam ? `${jam.emoji} ` : hud.sun ? '🌅 ' : ''}<LifeTime life={life} sec={hud.sec} /></span></div><i class="mh-bar" style={{ transform: `scaleX(${Math.min(1, (hud.sec * 1000) / MS)})` }} /></div>
      <Stage label={`방울 판. 겨누고 떼면 쏘아요. 겨눌 수 있는 각도는 좌우 ${Math.round((AIM_MAX * 180) / Math.PI)}도`} class="bub" step={step} draw={draw} onPointer={point}>
        {tip && <span class="mst-tip pk-tip bu-tip">👆 손가락으로 겨누고 떼면 쏴요<br /><small>같은 색 셋이면 톡! 개구리를 누르면 방울이 바뀌어요</small></span>}
        {(done || resting) && <span class="mst-tip pk-tip">{resting ? '🚽 쉬는 동안 대리가 하고 있어요' : '⏱ 끝! 점수를 모으고 있어요'}</span>}
      </Stage>
    </div>
  );
}

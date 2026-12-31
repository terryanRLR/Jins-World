// 🌕 달나라 핀볼 화면. 판의 셈은 engine/mini/pinball.ts, 그림은 pinballArt.ts, 누가 누구에게 방해를 보냈나는 심판(minigames.ts).
// 내 공은 이 폰에서만 구르고, 「점수 · 방해를 보냈다」만 보낸다 (동물 톡톡 대결과 같은 길). 화면 왼쪽을 누르면 왼쪽 방망이, 오른쪽을 누르면 오른쪽 방망이.
import { useEffect, useRef, useState } from 'preact/hooks';
import { boxesOf } from '../../engine/mini/battle';
import { BOARDS, JAMS, canDrop, catchJam, dropBall, isFull, multOf, press, startPinball, stepPinball, type PbEvent, type PbRun } from '../../engine/mini/pinball';
import { buzz, play } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { fullFx } from '../Moments';
import type { BattleProps } from './Battle';
import { untilServer } from './common';
import { LifeTime, useLives } from './lives';
import { box } from './dishArt';
import { Particles } from './particles';
import { isStopped, playNow } from './playClock';
import { X, Y, drawJam, drawTable, framePin, newGlow, type Frame } from './pinballArt';
import { label } from './siegeArt';
import { Stage, mirrored, type Pointer } from './Stage';

/** 이만큼 넘게 멈췄던 폰은 그동안의 공을 굴리지 않고 새로 시작한다 */
const LOST_MS = 1_800;
const BEAT_MS = 2_000;
const RICE = [['#fff6e6', '#f0cfa0'], ['#ffd9e8', '#f08fb8'], ['#d8f3c4', '#86c56a']];

export function PinballGame(p: BattleProps) {
  const { st, me, players, names } = p; const { bt, seed } = st; const lv = st.s.level; const P = st.participants; const calm = st.s.hinder === 'off'; const now = useRef(p); now.current = p;
  const t0 = useRef(playNow() + untilServer(st.goAt)).current; const t = () => playNow() - t0;
  const run = useRef<PbRun>(null as never); run.current ??= startPinball(seed, bt.score[me] ?? 0, Math.max(0, t()), undefined, st.tw === 'balls', st.span); const R = run.current; const MS = R.end; const life = useLives(p); const B = BOARDS[R.board];
  const ps = useRef<Particles>(null as never); ps.current ??= new Particles(fullFx()); const V = useRef({ clock: 0, glow: newGlow(), f: null as Frame | null, got: 0, sent: { at: 0, score: 0 }, last: false, met: false, shown: 0, snd: 0, chain: 0, chainAt: 0, banner: null as { text: string; at: number; bad: boolean } | null, hands: new Map<number, 0 | 1>(), keys: [false, false], flips: 0 }).current;
  const [hud, setHud] = useState({ score: R.score, mult: 1, sec: Math.ceil(MS / 1000), hold: true, jam: 0, moon: false }); const done = bt.step === 'show'; const resting = !!players[me]?.brb; const away = useRef(false); if (resting) away.current = true;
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

  const flip = (i: 0 | 1, on: boolean) => { if (press(R, i, on && can())) { V.flips += 1; S.clack(46); buzz(8); } };
  const hands = () => { const h = [...V.hands.values()]; for (const i of [0, 1] as const) flip(i, h.includes(i) || V.keys[i]); };
  const drop = () => { if (!can() || !canDrop(R)) return; show(dropBall(R)); };
  const show = (list: PbEvent[]) => {
    const f = V.f; const q = ps.current; const k = f?.k ?? 3; const quiet = V.clock - V.snd < 45;
    for (const e of list) {
      if (e.type === 'jam') { S.incoming(); buzz([40, 30, 40]); say(`${JAMS[e.k].emoji} ${JAMS[e.k].text}! 점수는 1.5배`, true); continue; } if (e.type === 'free') { S.shieldOn(); continue; } if (e.type === 'send') { S.hurl(); tell(e.k); continue; }
      if (!('x' in e)) continue;
      const x = f ? X(f, e.x) : 0; const y = f ? Y(f, e.y) : 0; const plus = `+${e.n.toLocaleString()}`;
      switch (e.type) {
        case 'bump': V.glow.bump[e.i] = V.clock; V.chain = V.clock - V.chainAt < 1_100 ? V.chain + 1 : 0; V.chainAt = V.clock; S.brick(V.chain + 1); buzz(12); q.burst(x, y, RICE[e.i], 7, k * 36, { size: k * 0.6, ms: 420, gravity: k * 60 }); q.text(x, y - k * 5, plus, '#fff', k * 4, 520); if (V.chain === 6) q.text(f ? X(f, 50) : 0, f ? Y(f, 78) : 0, '쿵덕쿵덕!', '#ffe066', k * 9, 900); break;
        case 'kick': V.glow.kick[e.i] = V.clock; if (!quiet) { S.boing(); V.snd = V.clock; } buzz(10); q.burst(x, y, ['#ff8fc0', '#fff'], 5, k * 30, { size: k * 0.5, ms: 300 }); break;
        case 'star': V.glow.star[e.i] = V.clock; S.starUp(R.stars.filter(Boolean).length); buzz(15); q.burst(x, y, ['#ffd43b', '#fff3bf'], 9, k * 40, { size: k * 0.7, ms: 520 }); q.text(x + (e.x < 50 ? k * 9 : e.x > 60 ? -k * 9 : 0), y, plus, '#ffe066', k * 4.2, 620); break;
        case 'stars': S.zap(); buzz([30, 20, 50]); q.quake(4); q.ring(x, y, '#ffd43b', k * 40, 650); q.text(x, y, `별 다섯! ${plus}`, '#ffd43b', k * 8, 1_100); break;
        case 'lane': S.starUp(3 + e.i); q.text(x, y - k * 7, plus, '#ffe066', k * 4, 600); break;
        case 'mill': if (!quiet) { S.clack(40); V.snd = V.clock; } buzz(10); q.burst(x, y, ['#ffd8a8', '#7ce7ff'], 5, k * 34, { size: k * 0.5, ms: 320 }); break;
        case 'dal': V.glow.dal = V.clock; S.good(6); buzz([20, 20, 40]); q.ring(x, y, '#ffe066', k * 26, 520); q.text(x, y + k * 6, `${B.said}! ×${R.mult} ${plus}`, '#ffe066', k * 8, 1_100); break;
        case 'hole': V.glow.hole = V.clock; S.plunge(); buzz(30); q.text(x - k * 10, y - k * 8, plus, '#ffd43b', k * 5, 800); break;
        case 'out': S.cork(); q.burst(x, y, ['#c9a26b', '#fff'], 10, k * 40, { size: k * 0.7, ms: 420, from: Math.PI * 0.75, to: Math.PI * 1.25 }); break;
        case 'two': S.fever(); say(`${B.den} 세 번! 공이 하나 더`); break;
        case 'spin': if (!quiet) { S.tock(Math.round(R.spun * 9)); V.snd = V.clock; } break;
        case 'wall': if (!quiet && e.n > 34) { S.cushion(Math.min(90, e.n * 0.5)); V.snd = V.clock; } break;
        case 'drop': S.dropBall(); buzz(15); break;
        case 'save': S.shieldOn(); say('🌙 방금 떨어진 공은 다시 줄게요'); break;
        case 'drain': S.fall(); buzz([60, 40, 60]); q.quake(4); q.text(f ? X(f, 50) : 0, f ? Y(f, 118) : 0, life.on ? '앗! 하트 하나' : '앗, 놓쳤다!', '#ff8787', k * 7, 1_100); tell(); life.hurt(R.t); break;
        case 'moon': S.rushBell(); say(e.n === 1 ? '🌕 보름달! 10초 동안 두 배' : '🌕 보름달! 이제부터 두 배'); break;
      }
    }
  };
  const step = (dt: number) => {
    V.clock += dt; ps.current.step(dt); const T = Math.min(MS, t()); if (T < 0) return; if (!V.met) { V.met = true; say(`${B.emoji} ${B.name}`); } const q = now.current; const rest = !!q.players[me]?.brb;
    if (!rest && q.st.bt.step !== 'show' && !life.gone()) {
      if (away.current || T - R.t > LOST_MS) { const was = away.current; away.current = false; const score = Math.max(R.score, q.st.bt.score[me] ?? 0); Object.assign(R, startPinball(seed + Math.round(T), score, T, R.board, R.many, st.span), { stars: R.stars, lanes: R.lanes, mult: R.mult }); if (was) say('다시 이어서 해요'); } else if (R.t < MS) show(stepPinball(R, lv, T, calm));
      if (T - V.sent.at > BEAT_MS && R.score !== V.sent.score) tell();
    }
    if (T >= MS && !V.last && !rest && !life.gone()) { V.last = true; tell(); S.whistle(); }
    if (ps.current.full && V.f) for (const b of R.balls) if (b.hole < 0 && Math.hypot(b.vx, b.vy) > 90) ps.current.trail(X(V.f, b.x), Y(V.f, b.y), 'rgba(200,220,255,.5)', V.f.k * 1.3, 0, 0, 240);
    if (V.clock - V.shown > 120) { V.shown = V.clock; const h = { score: R.score, mult: multOf(R), sec: Math.max(0, Math.ceil((MS - T) / 1000)), hold: canDrop(R), jam: R.jam?.k ?? 0, moon: isFull(T, MS) }; setHud((o) => ((Object.keys(h) as (keyof typeof h)[]).every((x) => o[x] === h[x]) ? o : h)); }
  };
  const draw = (g: CanvasRenderingContext2D, w: number, h: number) => {
    const f = framePin(w, h); V.f = f; g.save(); ps.current.jolt(g); drawTable(g, f, R, lv, V.glow, V.clock, players[me]?.color ?? '#ff6b6b', ps.current.full, isFull(R.t, MS)); drawJam(g, f, R, V.clock); ps.current.draw(g); g.restore();
    const b = V.banner; if (b && V.clock - b.at < 1_900) { const q = (V.clock - b.at) / 1_900; g.globalAlpha = Math.min(1, q * 9, (1 - q) * 5); const z = Math.max(15, Math.min(20, f.k * 5)); g.font = `800 ${z}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const bw = Math.min(w - 8, g.measureText(b.text).width + 26); const y = Y(f, 40); g.fillStyle = b.bad ? '#c92a2a' : '#2b8a3e'; box(g, w / 2 - bw / 2, y - z, bw, z * 2, z); g.fill(); g.fillStyle = '#fff'; g.fillText(b.text, w / 2, y + 1, bw - 14); g.globalAlpha = 1; }
    if (R.t >= MS || life.gone()) { g.fillStyle = 'rgba(10,14,40,.6)'; g.fillRect(0, 0, w, h); label(g, w / 2, h / 2 - 22, '끝!', Math.min(44, w * 0.11), '#ffe066'); label(g, w / 2, h / 2 + 22, `${R.score.toLocaleString()}점`, Math.min(38, w * 0.09), '#fff'); }
  };
  const point = (e: Pointer, w: number) => { const id = e.id ?? 0; if (e.type === 'down') { if (canDrop(R)) drop(); V.hands.set(id, e.x < w / 2 ? 0 : 1); } else if (e.type === 'up') V.hands.delete(id); else return; hands(); };
  const keys = useRef<(e: KeyboardEvent, on: boolean) => void>(() => {}); keys.current = (e, on) => {
    const i = ['ArrowLeft', 'z', 'Z', 'ㅋ'].includes(e.key) ? 0 : ['ArrowRight', '/', '?'].includes(e.key) ? 1 : -1; if (i >= 0) { e.preventDefault(); if (e.repeat) return; V.keys[mirrored() ? 1 - i : i] = on; hands(); } else if (on && !e.repeat && [' ', 'ArrowDown', 'Enter'].includes(e.key) && !(e.target as HTMLElement | null)?.closest?.('input,textarea,button')) { e.preventDefault(); drop(); }
  };
  useEffect(() => { const a = (e: KeyboardEvent) => keys.current(e, true); const b = (e: KeyboardEvent) => keys.current(e, false); const off = () => { V.hands.clear(); V.keys = [false, false]; hands(); }; window.addEventListener('keydown', a); window.addEventListener('keyup', b); window.addEventListener('blur', off); return () => { window.removeEventListener('keydown', a); window.removeEventListener('keyup', b); window.removeEventListener('blur', off); }; }, []);

  const rank = 1 + P.filter((x) => x !== me && (bt.score[x] ?? 0) > hud.score).length; const jam = hud.jam ? JAMS[hud.jam as 1 | 2 | 3] : null; const tip = !done && !resting && hud.sec * 1000 > MS - 10_000 && V.flips < 4;
  return (
    <div class="mini-box full pb">
      <div class={`mh pk-hud${hud.moon ? ' hurry' : ''}`}><div class="mh-row"><b class="mh-main">⭐ {hud.score.toLocaleString()} <small>{hud.mult > 1 ? `×${hud.mult}` : ''} {P.length > 1 ? `지금 ${rank}등` : ''}</small></b><span class="mh-right">{jam ? `${jam.emoji} ` : hud.moon ? '🌕 ' : ''}<LifeTime life={life} sec={hud.sec} /></span></div><i class="mh-bar" style={{ transform: `scaleX(${Math.min(1, (hud.sec * 1000) / MS)})` }} /></div>
      <Stage label="핀볼 판. 왼쪽을 누르면 왼쪽 방망이, 오른쪽을 누르면 오른쪽 방망이" class="pin" step={step} draw={draw} onPointer={point}>
        {tip && <span class="mst-tip pk-tip pb-tip">{hud.hold ? '👆 누르면 달이 공을 떨어뜨려요' : '👈 왼쪽 · 오른쪽 👉 눌러서 방망이로 쳐요'}<br /><small>{calm ? `${B.tip}. 별 다섯과 ${B.word} 길도 노려요` : `${B.tip}. 별 다섯이나 ${B.word} 길을 채우면 방해가 날아가요`}</small></span>}
        {(done || resting) && <span class="mst-tip pk-tip">{resting ? '🚽 쉬는 동안 대리가 하고 있어요' : (life.gone() ? '💔 하트를 다 썼어요' : '⏱ 끝! 점수를 모으고 있어요')}</span>}
      </Stage>
    </div>
  );
}

// 🎈 물풍선 포격 대결 화면. 셈은 engine/mini/siege.ts, 그림은 siegeArt.ts, 차례를 넘기는 것은 심판(minigames.ts 의 tickTurn).
// 조준은 이 폰에만 있다가 「준비 완료」 때 심판에게만 간다. 펼칠 때는 심판이 적어 준 길을 모두의 폰이 똑같이 튼다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { alive, isOut, maxHp } from '../../engine/mini/battle';
import {
  AIM_GRACE_MS, BODY, POW_MIN, SPLASH, STEP, TOYS, WALK_MS, aimMs, aimText, dig, flyAt, flyOf, groundAt, heightsOf, launch, peekSec, rainText, readAim, readRain, riseTurn, scars, walkTo, type Aim, type Fly, type Toy,
} from '../../engine/mini/siege';
import { buzz, play } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { fullFx } from '../Moments';
import { Hearts, type BattleProps } from './Battle';
import { untilServer, useTick } from './common';
import { Particles } from './particles';
import { TOY_LOOK, X, Y, drawBrolly, drawCloud, drawFace, drawGift, drawLand, drawPath, drawPond, drawSky, drawSling, drawToy, drawWind, frameOf, label, lookOf, splashFx, type Frame } from './siegeArt';
import { Stage, type Pointer } from './Stage';
import { isStopped, playLater, stopLater, type Later } from './playClock';

interface Ev { ms: number; go: () => void }
interface Film {
  key: string; clock: number; h: number[]; old: number[] | null; flies: Fly[]; ev: Ev[]; next: number; hp: Record<string, number>; wet: Record<string, number>; feet: Record<string, number>; pond: number; gift: number;
  /** 지난번에 내가 쏜 길 */
  trace: { x: number; y: number }[]; banner: { text: string; at: number; c: string } | null; frame: Frame | null; puffed: Set<string>;
}
const WAS: Record<string, string> = { b: '왕풍선', t: '세 갈래', u: '우산', h: '하트' };
const clampDeg = (v: number) => Math.max(0, Math.min(180, Math.round(v)));

export function SiegeGame(p: BattleProps) {
  const { st, me, players, names } = p; const { bt } = st; const lv = st.s.level; const P = st.participants; const now = useRef(p); now.current = p;
  const show = bt.step === 'show'; const dead = isOut(bt, me); const cloud = dead && !(show && bt.out[me] === bt.turn); const resting = !!players[me]?.brb;
  const ps = useRef<Particles>(null as never); ps.current ??= new Particles(fullFx());
  const film = useRef<Film>(null as never); film.current ??= { key: '', clock: 0, h: heightsOf(bt.land), old: null, flies: [], ev: [], next: 0, hp: bt.hp, wet: {}, feet: {}, pond: bt.pond, gift: bt.gift, trace: [], banner: null, frame: null, puffed: new Set() };
  const mine = readAim(p.myVote); const start = (): Aim => mine ?? { toy: 'n', deg: (bt.on[me] ?? 0) <= bt.wide / 2 ? 55 : 125, pow: 60, step: 0 };
  const [aim, setAimState] = useState<Aim>(start); const aimRef = useRef(aim); const [rain, setRainState] = useState<number | null>(readRain(p.myVote, bt.wide)); const rainRef = useRef(rain);
  const sent = useRef({ turn: p.myVote ? bt.turn : 0, v: p.myVote ?? '' }); const [, redraw] = useState(0); const ready = !show && sent.current.turn === bt.turn;
  const pull = useRef<{ x0: number; y0: number; x: number; y: number; on: boolean; tick: number } | null>(null);
  const setAim = (o: Partial<Aim>) => { aimRef.current = { ...aimRef.current, ...o }; setAimState(aimRef.current); };
  const send = (v: string) => { const q = now.current.st.bt; if (q.step !== 'pick' || (sent.current.turn === q.turn && sent.current.v === v)) return; sent.current = { turn: q.turn, v }; now.current.onAction({ type: 'move', v }); redraw((x) => x + 1); };
  /** 벌써 준비했으면 바꾼 것을 바로 다시 알린다 (모두 준비되면 곧장 쏘기 때문에) */
  const again = () => { if (sent.current.turn === now.current.st.bt.turn && now.current.st.bt.step === 'pick') send(aimText(aimRef.current)); };
  // 새 차례: 특별한 풍선과 걸음은 처음으로, 각도와 힘은 지난번 그대로
  const seenTurn = useRef(bt.turn); useEffect(() => { if (seenTurn.current === bt.turn) return; seenTurn.current = bt.turn; setAim({ toy: 'n', step: 0 }); rainRef.current = null; setRainState(null); }, [bt.turn]);
  // 준비한 뒤 새로고침한 폰: 심판이 나에게만 알려 준 것(조금 늦게 온다)으로 겨눈 것을 되살린다
  useEffect(() => { if (show || !p.myVote || sent.current.turn === bt.turn) return; sent.current = { turn: bt.turn, v: p.myVote }; if (mine) setAim(mine); const x = readRain(p.myVote, bt.wide); rainRef.current = x; setRainState(x); }, [p.myVote]);
  useEffect(() => { play('beep'); }, []);

  const say = (text: string, c = '#ffe066') => { film.current.banner = { text, at: film.current.clock, c }; };

  // ── 펼치기: 심판이 적어 준 길로 할 일을 차례대로 적는다 ──
  const plan = () => {
    const F = film.current; const q = now.current.st.bt; const list: Ev[] = []; const at = (s: number) => WALK_MS + s * 1000; F.flies = q.fly.map((s) => flyOf(P, s)); F.h = heightsOf(q.land); F.hp = Object.fromEntries(P.map((x) => [x, (q.hp[x] ?? 0) - (q.fx[x] ?? 0)])); F.wet = {}; F.puffed = new Set(); F.pond = q.pond; F.gift = q.gift;
    const shots = F.flies.filter((f) => f.t0 === 0); if (Object.values(q.moves).some((v) => /:-?1$/.test(v))) list.push({ ms: 60, go: () => S.hop() });
    if (shots.length) list.push({ ms: WALK_MS, go: () => { S.twang(); if (F.frame) for (const f of shots) ps.current.burst(X(F.frame, f.x), Y(F.frame, f.y), ['#ffffff', '#ffe066'], 6, 90, { size: 2.4, ms: 260 }); if (q.moves[me] && !cloud) buzz(35); } });
    if (F.flies.some((f) => f.k === 'c')) list.push({ ms: at(0.5), go: () => S.drizzle() });
    for (const f of F.flies) { const e = flyAt(f, q.wind, f.t1); if (f.end === 's') list.push({ ms: at(f.t1), go: () => { S.pickUp(); if (F.frame) ps.current.ring(X(F.frame, e.x), Y(F.frame, e.y), '#ffffff', F.frame.k * 6, 260); } }); else if (f.end === 'u') list.push({ ms: at(f.t1), go: () => { S.brolly(); } }); }
    for (const c of scars(P, q)) list.push({ ms: at(c.t), go: () => {
      const f = F.frame; F.h = dig(F.h, c.x, c.y, c.r); if (f) { splashFx(ps.current, X(f, c.x), Y(f, c.y), f.k, c.r, players[c.f.by]?.color ?? '#74c0fc', c.f.end === 'x'); if (c.f.end === 'x') ps.current.text(X(f, c.x), Y(f, c.y) - 14, '공중 충돌!', '#ffe066', Math.max(16, f.k * 7), 900); }
      if (c.f.end === 'x') S.popAir(); else if (c.k !== 'c') S.splat(c.r); ps.current.quake(c.k === 'c' ? 0.6 : 1.2 + c.r * 0.22);
    } });
    for (const s of q.hits) { const [t, i, n] = s.split(':').map(Number); const x = P[i]; const end = Math.max(0, ...F.flies.map((f) => f.t1)); const soaked = t / 100 > end + 0.3; list.push({ ms: at(t / 100) + 40, go: () => {
      F.hp = { ...F.hp, [x]: Math.max(0, (F.hp[x] ?? 0) - n) }; F.wet[x] = F.clock; const f = F.frame; const w = where(x, at(t / 100) + 40); if (f) ps.current.text(X(f, w.x), Y(f, w.y + BODY * 4.4), soaked ? `풍덩 −${n}` : n > 1 ? `흠뻑! −${n}` : `앗! −${n}`, x === me ? '#ff8787' : '#ffffff', Math.max(18, f.k * (n > 1 ? 9 : 7)), 1_050);
      if (soaked) S.glug(); if (x === me) buzz(n > 1 ? [70, 40, 90] : 60);
    } }); }
    const fin = q.len - 1_000; const won = Object.entries(q.won); const fell = P.filter((x) => q.out[x] === q.turn);
    list.push({ ms: fin, go: () => {
      F.hp = q.hp; const f = F.frame; for (const [x, g] of won) { const w = where(x, fin); if (f) { ps.current.text(X(f, w.x), Y(f, w.y + BODY * 3.6), g === 'h' ? '🎁 하트 +1' : `🎁 ${WAS[g]}`, '#ffe066', Math.max(16, f.k * 6.5), 1_000); ps.current.burst(X(f, w.x), Y(f, w.y + BODY), ['#ffe066', '#ff8787', '#74c0fc', '#8ce99a'], 16, 150, { size: 3.4, ms: 800, gravity: 160 }); } } if (won.length) S.power(); if (won.length) F.gift = -1;
      for (const x of fell) { F.puffed.add(x); const w = where(x, fin); if (f) ps.current.burst(X(f, w.x), Y(f, w.y + BODY), ['#adb5bd', '#dee2e6', '#74c0fc'], 22, 120, { size: 6, ms: 700 }); } if (fell.length) { S.poof(); say(fell.includes(me) ? '먹구름이 됐어요!' : `${fell.map((x) => names[x] ?? '?').join(', ')} 먹구름으로!`, '#d0ebff'); }
    } });
    F.ev = list.sort((a, b) => a.ms - b.ms); F.next = 0; const f0 = F.flies.find((f) => f.by === me && f.t0 === 0 && f.k !== 'c'); F.trace = [];
    if (f0) for (let s = 0.1; s <= f0.t1; s += 0.1) F.trace.push(flyAt(f0, q.wind, s)); if (f0) F.trace.push(flyAt(f0, q.wind, f0.t1));
  };
  /** 펼치는 동안의 자리. y 는 발 (물에 뜨면 물 위) */
  const where = (x: string, ms: number): { x: number; y: number; hop: number; air: Fly | null; tilt: number } => {
    const F = film.current; const q = now.current.st.bt; const x0 = q.on[x] ?? 0; const feet = (v: number) => Math.max(groundAt(F.h, v), F.pond - BODY); if (q.step !== 'show') return { x: x0, y: feet(x0), hop: 0, air: null, tilt: 0 };
    const a = readAim(q.moves[x]); const x1 = a ? walkTo(q.wide, x0, a.step) : x0; const s = (ms - WALK_MS) / 1000;
    if (s < 0) { const m = Math.max(0, Math.min(1, (ms - 60) / 560)); const v = x0 + (x1 - x0) * m; return { x: v, y: feet(v), hop: x1 !== x0 ? Math.abs(Math.sin(m * Math.PI * 2)) * 4 : 0, air: null, tilt: x1 !== x0 && m < 1 ? Math.sin(m * Math.PI * 4) * 0.2 : 0 }; }
    const u = F.flies.find((f) => f.k === 'u' && f.by === x); if (u) { if (s < u.t1) { const e = flyAt(u, q.wind, s); return { x: e.x, y: e.y - BODY, hop: 0, air: u, tilt: 0 }; } const v = q.to[x] ?? x1; return { x: v, y: feet(v), hop: 0, air: null, tilt: 0 }; }
    return { x: x1, y: feet(x1), hop: 0, air: null, tilt: 0 };
  };

  const step = (dt: number) => {
    const F = film.current; F.clock += dt; ps.current.step(dt); const q = now.current; const b = q.st.bt; const key = `${b.turn}:${b.step}`; const ms = -untilServer(q.st.phaseAt);
    if (F.key !== key) {
      const first = !F.key; F.key = key; F.old ??= heightsOf(b.land);
      if (b.step === 'show') { plan(); while (F.next < F.ev.length && F.ev[F.next].ms < ms - 700) { const e = F.ev[F.next++]; if (e.ms < ms - 700) mute(e); } }
      else {
        F.h = heightsOf(b.land); F.hp = b.hp; F.flies = []; F.ev = []; F.wet = {}; F.puffed = new Set();
        if (!first && b.pond > F.pond) { S.glug(); say('🌊 연못이 차올라요! 높은 곳으로', '#a5d8ff'); } else if (!first && b.gift >= 0 && b.gift !== F.gift) { S.yum(); say('🎁 선물이 내려왔어요!'); } if (first) F.pond = b.pond; F.gift = b.gift;
      }
    }
    if (b.step === 'show') while (F.next < F.ev.length && F.ev[F.next].ms <= ms) F.ev[F.next++].go(); else F.pond += (b.pond - F.pond) * Math.min(1, dt / 420);
    // 시간이 다 되면 겨누던 그대로 쏜다
    if (b.step === 'pick' && sent.current.turn !== b.turn && !isOut(b, me) && !q.players[me]?.brb && P.includes(me) && untilServer(q.st.deadline) - AIM_GRACE_MS <= 60) { pull.current = null; send(aimText(aimRef.current)); S.thud(); }
    if (F.frame && ps.current.full && b.step === 'show') { const s = (ms - WALK_MS) / 1000; for (const f of F.flies) if (s > f.t0 && s < f.t1 && f.k !== 'u') { const e = flyAt(f, b.wind, s); ps.current.trail(X(F.frame, e.x), Y(F.frame, e.y), f.k === 'c' ? '#a5d8ff' : '#d0ebff', Math.max(2, F.frame.k * 1.1), 0, 24, 420); } }
  };
  /** 늦게 들어온 폰: 지나간 일은 소리 없이 땅과 하트만 맞춘다 */
  const mute = (e: Ev) => { const F = film.current; const b = now.current.st.bt; const s = (e.ms - WALK_MS) / 1000; for (const c of scars(P, b)) if (Math.abs(c.t - s) < 0.0005) { F.h = dig(F.h, c.x, c.y, c.r); return; } };

  const draw = (g: CanvasRenderingContext2D, w: number, h: number) => {
    const F = film.current; const q = now.current.st; const b = q.bt; const full = ps.current.full; const t = F.clock; const f = frameOf(w, h, b.wide); F.frame = f; const look = lookOf(q.goAt || q.phaseAt); const ms = -untilServer(q.phaseAt); const showing = b.step === 'show'; const old = F.old ?? F.h; const s = (ms - WALK_MS) / 1000;
    g.save(); ps.current.jolt(g); drawSky(g, f, look, t, b.wind, b.turn >= riseTurn(q.s.level) ? 1 : 0, full); drawPond(g, f, look, F.pond, t, true, full); drawLand(g, f, look, F.h, old, t, full); if (F.gift >= 0) drawGift(g, f, F.h, F.gift, t, full);
    const aimNow = aimRef.current; const live = P.filter((x) => !isOut(b, x) || (showing && b.out[x] === b.turn)).sort((x, y) => Number(x === me) - Number(y === me)); // 나는 맨 앞에
    // 겨누는 중: 지난번 길 · 미리 보이는 길
    if (!showing && live.includes(me)) {
      if (F.trace.length) { drawPath(g, F.trace.filter((_, i) => i % 2 === 0).map((e) => ({ x: X(f, e.x), y: Y(f, e.y) })), Math.max(1.8, f.k * 0.9), '#ffffff', 0.7); const e = F.trace[F.trace.length - 1]; label(g, X(f, e.x), Y(f, e.y), '✕', Math.max(13, f.k * 5), '#ffc9c9'); }
      const from = walkTo(b.wide, b.on[me], aimNow.step); const L = launch(b.wide, F.h, from, aimNow.toy, aimNow.deg, aimNow.pow); const list: { x: number; y: number }[] = []; for (let v = 0.06; v <= peekSec(q.s.level); v += 0.06) { const e = flyAt(L, b.wind, v); if (e.y < Math.max(F.pond, groundAt(F.h, e.x))) break; list.push({ x: X(f, e.x), y: Y(f, e.y) }); }
      drawPath(g, list, Math.max(2.6, f.k * 1.35), '#ffe066');
    }
    // 새총과 사람
    for (const x of live) {
      const at = where(x, ms); const self = x === me; const a = showing ? readAim(b.moves[x]) : self ? aimNow : null; const walk = !showing && self ? walkTo(b.wide, at.x, aimNow.step) : at.x; const floor = Math.max(groundAt(F.h, walk), F.pond - BODY);
      // 땅이 꺼지면 툭 떨어진다
      const had = F.feet[x]; const y = at.air ? at.y : had === undefined || Math.abs(had - floor) > 30 ? floor : had + (floor - had) * 0.28; F.feet[x] = y;
      if (!showing && self && aimNow.step) { g.globalAlpha = 0.35; drawFace(g, f, players[x], '', { x: at.x, y: Math.max(groundAt(F.h, at.x), F.pond - BODY), tilt: 0, wet: 0, hop: 0, me: false, hp: 0, ready: false, sink: false, gone: true }, t, full); g.globalAlpha = 1; }
      if (F.puffed.has(x)) { const m = Math.min(1, (ms - (b.len - 1_000)) / 900); drawCloud(g, X(f, at.x), Y(f, y + BODY) - m * m * h * 0.4, Math.max(15, f.k * 7), players[x], x === me, false); continue; }
      const loaded = a && (!showing || s < 0) ? a.toy : null; const rad = a ? (a.deg * Math.PI) / 180 : 0; const far = a ? (a.pow / 100) * 5 : 0; const drawn = a && loaded ? { x: -Math.cos(rad) * far, y: -Math.sin(rad) * far } : null;
      const sling = (back: boolean) => drawSling(g, f, walk, y, back, drawn, players[x]?.color ?? '#fff', loaded && loaded !== 'u' ? loaded : null); if (!at.air) sling(true); else drawBrolly(g, X(f, at.x), Y(f, y + BODY), Math.max(BODY * f.k, 10.5), players[x]?.color ?? '#fff', Math.sin(t / 200) * 0.12);
      const wet = F.wet[x] === undefined ? 0 : 1.6 - (t - F.wet[x]) / 1_400; const hurt = F.wet[x] !== undefined && t - F.wet[x] < 420;
      drawFace(g, f, players[x], names[x] ?? '', { x: walk, y, tilt: at.tilt + (hurt && full ? Math.sin(t / 28) * 0.28 : 0), wet: Math.max(0, wet), hop: at.hop, me: self, hp: F.hp[x] ?? 0, ready: !showing && (self ? sent.current.turn === b.turn : !!q.voted[x]), sink: !at.air && groundAt(F.h, walk) < F.pond, air: !!at.air }, t, full); if (!at.air) sling(false);
      if (loaded === 'u' && !at.air) { g.font = `${Math.max(13, f.k * 6)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText('☂️', X(f, walk) + Math.max(BODY * f.k, 10.5) * 1.45, Y(f, y + BODY)); }
    }
    drawPond(g, f, look, F.pond, t, false, full);
    // 날아가는 것들
    if (showing && s > 0) for (const v of F.flies) if (v.k !== 'u' && s >= v.t0 && s < v.t1) {
      const e = flyAt(v, b.wind, s); const c = players[v.by]?.color ?? '#74c0fc'; const vx = v.vx; const vy = v.vy - 76 * (s - v.t0); const px = X(f, e.x); const py = Y(f, e.y);
      if (py < -4) { g.fillStyle = c; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(px, 5); g.lineTo(px + 8, 19); g.lineTo(px - 8, 19); g.closePath(); g.fill(); g.stroke(); continue; }
      drawToy(g, px, py, Math.max(f.k * 2.9, 6.5), v.k, c, v.k === 'c' ? 0 : Math.atan2(-vy, vx));
    }
    // 먹구름이 된 사람들
    const ghosts = P.filter((x) => isOut(b, x) && !live.includes(x)); ghosts.forEach((x, i) => {
      const home = w * ((i + 0.5) / ghosts.length); let gx = home; const v = showing ? readRain(b.moves[x], b.wide) : x === me ? rainRef.current : null; if (v !== null) gx = showing ? home + (X(f, v) - home) * Math.min(1, ms / 700) : X(f, v); const y = h * 0.2 + (i % 2) * 14 + (full ? Math.sin(t / 700 + i) * 3 : 0);
      if (!showing && x === me && v !== null) { const y1 = Y(f, Math.max(F.pond, groundAt(F.h, v))); g.strokeStyle = 'rgba(208,235,255,.85)'; g.lineWidth = 2.5; g.setLineDash([4, 7]); g.beginPath(); for (const o of [-1, 0, 1]) { g.moveTo(gx + o * SPLASH.c.r * f.k * 0.8, y + 16); g.lineTo(gx + o * SPLASH.c.r * f.k * 0.8, y1); } g.stroke(); g.setLineDash([]); g.strokeStyle = '#ffe066'; g.beginPath(); g.ellipse(gx, y1, SPLASH.c.wet * f.k, SPLASH.c.wet * f.k * 0.3, 0, 0, Math.PI * 2); g.stroke(); }
      drawCloud(g, gx, y, Math.max(15, Math.min(26, w / 18)), players[x], x === me, !showing && !!b.tired[x]);
    });
    ps.current.draw(g); g.restore();
    // 손가락으로 당기는 고무줄
    const u = pull.current; if (u?.on) { g.strokeStyle = 'rgba(255,224,102,.85)'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(u.x0, u.y0); g.lineTo(u.x, u.y); g.stroke(); g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(u.x0, u.y0, 7, 0, Math.PI * 2); g.fill(); g.fillStyle = '#ffe066'; g.beginPath(); g.arc(u.x, u.y, 13, 0, Math.PI * 2); g.fill(); }
    const z = Math.max(14, Math.min(20, w * 0.046)); drawWind(g, w / 2, z * 1.35, z, b.wind, t, full);
    if (F.banner && t - F.banner.at < 1_900) { const m = (t - F.banner.at) / 1_900; g.globalAlpha = Math.min(1, m / 0.08) * Math.min(1, (1 - m) / 0.25); let size = Math.max(17, Math.min(28, w * 0.062)); g.font = `900 ${size}px system-ui, sans-serif`; size *= Math.min(1, (w - 20) / g.measureText(F.banner.text).width); label(g, w / 2, z * 3.6, F.banner.text, size, F.banner.c); g.globalAlpha = 1; }
  };

  // ── 조작 ── 아무 데나 누르고 뒤로 당긴다 (새총). 먹구름은 비를 뿌릴 곳을 누른다
  const canAim = !show && !dead && !resting; const calm = st.s.hinder === 'off'; const canRain = !show && cloud && !bt.tired[me] && !calm;
  const setRain = (x: number, done: boolean) => { const v = Math.max(0, Math.min(bt.wide, Math.round(x))); rainRef.current = v; setRainState(v); if (done) { send(rainText(v)); S.drizzle(); buzz(20); } };
  const point = (q: Pointer, _w: number, h: number) => {
    if (canRain) { const f = film.current.frame; if (f && (q.type !== 'move' || pull.current)) { pull.current = q.type === 'up' ? null : { x0: q.x, y0: q.y, x: q.x, y: q.y, on: false, tick: 0 }; setRain((q.x - f.ox) / f.k, q.type === 'up'); } return; }
    if (!canAim) { pull.current = null; return; }
    if (q.type === 'down') { pull.current = { x0: q.x, y0: q.y, x: q.x, y: q.y, on: false, tick: 0 }; return; }
    const u = pull.current; if (!u) return;
    if (q.type === 'up') { pull.current = null; if (u.on) { S.pickUp(); again(); } return; }
    u.x = q.x; u.y = q.y; const dx = u.x0 - q.x; const dy = q.y - u.y0; const d = Math.sqrt(dx * dx + dy * dy); if (d < 12) return; u.on = true;
    const raw = (Math.atan2(dy, dx) * 180) / Math.PI; const deg = raw < 0 ? (raw < -90 ? 180 : 0) : clampDeg(raw); const pow = Math.max(POW_MIN, Math.min(100, Math.round(((d - 8) / Math.max(90, Math.min(170, h * 0.46))) * 100)));
    if (Math.floor(pow / 10) !== u.tick) { u.tick = Math.floor(pow / 10); S.stretch(pow / 100); buzz(6); } if (deg !== aimRef.current.deg || pow !== aimRef.current.pow) setAim({ deg, pow });
  };
  const nudge = (k: 'deg' | 'pow', d: number) => { if (!canAimRef.current) return; const a = aimRef.current; const v = k === 'deg' ? clampDeg(a.deg + d) : Math.max(POW_MIN, Math.min(100, a.pow + d)); if (v !== a[k]) { setAim({ [k]: v }); S.nudge(); } };
  const canAimRef = useRef(canAim); canAimRef.current = canAim;
  const rep = useRef<Later | null>(null); const release = () => { if (!rep.current) return; stopLater(rep.current); rep.current = null; againRef.current(); }; const againRef = useRef(again); againRef.current = again; useEffect(() => () => { if (rep.current) stopLater(rep.current); }, []);
  const hold = (k: 'deg' | 'pow', d: number) => ({ onPointerDown: (e: PointerEvent) => { e.preventDefault(); if (rep.current) stopLater(rep.current); nudge(k, d); const go = () => { nudge(k, d); rep.current = playLater(go, 55); }; rep.current = playLater(go, 280); }, onPointerUp: release, onPointerLeave: release, onPointerCancel: release, onContextMenu: (e: Event) => e.preventDefault() });
  const walk = (d: -1 | 1) => { if (!canAim) return; const to = aimRef.current.step === d ? 0 : d; if (to && walkTo(bt.wide, bt.on[me], to) === bt.on[me]) return; setAim({ step: to as Aim['step'] }); S.hop(); buzz(12); again(); };
  const choose = (k: Toy) => { if (!canAim || (k !== 'n' && !(bt.bag[me] ?? '').includes(k))) return; setAim({ toy: k }); S.pickUp(); buzz(12); again(); };
  const fire = () => { if (!canAim) return; send(aimText(aimRef.current)); S.shieldOn(); buzz([20, 30, 20]); };
  const keys = useRef({ nudge, walk, fire, choose, setRain }); keys.current = { nudge, walk, fire, choose, setRain };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isStopped() || (e.target as HTMLElement | null)?.closest?.('input, textarea')) return; const k = keys.current; const b = now.current.st.bt; const d = e.shiftKey ? 5 : 1;
      if (isOut(b, me)) { if (b.step !== 'pick' || b.tired[me] || now.current.st.s.hinder === 'off') return; const x = rainRef.current ?? b.wide / 2; if (e.key === 'ArrowLeft') k.setRain(x - 3, false); else if (e.key === 'ArrowRight') k.setRain(x + 3, false); else if (e.key === ' ' || e.key === 'Enter') k.setRain(x, true); else return; e.preventDefault(); return; }
      if (e.key === 'ArrowLeft') k.nudge('deg', d); else if (e.key === 'ArrowRight') k.nudge('deg', -d); else if (e.key === 'ArrowUp') k.nudge('pow', d); else if (e.key === 'ArrowDown') k.nudge('pow', -d); else if (e.key === 'a') k.walk(-1); else if (e.key === 'd') k.walk(1); else if (/^[1-4]$/.test(e.key)) k.choose(TOYS[Number(e.key) - 1]); else if (e.key === ' ' || e.key === 'Enter') { if (!e.repeat) k.fire(); } else return; e.preventDefault();
    };
    const up = (e: KeyboardEvent) => { if (e.key.startsWith('Arrow')) againRef.current(); }; window.addEventListener('keydown', down); window.addEventListener('keyup', up); return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  useTick(200, true); const left = Math.max(0, untilServer(st.deadline) - AIM_GRACE_MS); const sec = Math.ceil(left / 1000); useEffect(() => { if (!show && !ready && !cloud && sec <= 3 && sec > 0) S.hurry(sec); }, [sec, show]);
  const L = alive(bt, P); const n = L.filter((x) => st.voted[x]).length; const told = show && -untilServer(st.phaseAt) > bt.len - 1_000; const hp = show && !told ? (bt.hp[me] ?? 0) - (bt.fx[me] ?? 0) : bt.hp[me] ?? 0; const got = bt.won[me];
  const line = show ? (!told ? (Object.keys(bt.moves).length ? '모두 한꺼번에 발사!' : '아무도 안 쐈어요') : cloud ? `남은 사람 ${L.length}명` : dead ? (calm ? '이제 구경해요 👀' : '이제 먹구름이에요. 비를 뿌려요') : got ? `🎁 선물! ${got === 'h' ? '하트 하나' : `${WAS[got]} 하나`}` : (bt.fx[me] ?? 0) < 0 ? `하트 ${-(bt.fx[me] ?? 0)}개를 잃었어요` : '휴, 하나도 안 젖었어요!')
    : resting ? '🚽 쉬는 동안 대신 쏘고 있어요' : cloud ? (calm ? '누가 이길까요? 구경해요 👀' : bt.tired[me] ? '비를 모으는 중. 다음 차례에 뿌려요' : rain === null ? '비를 뿌릴 곳을 눌러요!' : '여기에 쏴아! 바꿔도 돼요') : ready ? `준비 완료! ${n}/${L.length}명` : `${n}/${L.length}명 준비`;
  const count = (k: Toy) => (k === 'n' ? '∞' : String([...(bt.bag[me] ?? '')].filter((c) => c === k).length));
  return (
    <div class={`mini-box full sg${cloud ? ' out' : ''}`}>
      <div class={`mh sg-hud${!show && !ready && sec <= 3 ? ' hurry' : ''}`}><div class="mh-row"><b class="mh-main">{cloud ? '☁️' : '🎈'} {bt.turn}번째 {!cloud && <Hearts n={hp} max={maxHp('siege', lv)} />} <small>{line}</small></b><span class="mh-right">{show ? '발사!' : `${sec}초`}</span></div><i class="mh-bar" style={{ transform: `scaleX(${show ? 0 : Math.min(1, left / aimMs(lv))})` }} /></div>
      <Stage label={cloud ? (calm ? '구경하기' : '비를 뿌릴 곳 고르기') : '당겨서 조준하기'} class="siege" step={step} draw={draw} onPointer={point}>
        {canAim && !ready && bt.turn === 1 && !pull.current?.on && <span class="mst-tip sg-tip">👆 아무 데나 누르고 뒤로 당겨요 (새총처럼)</span>}
      </Stage>
      {!cloud && <>
        <div class="sg-toys" role="group" aria-label="풍선 고르기">{TOYS.map((k) => <button key={k} class={`btn sg-toy${aim.toy === k ? ' on' : ''}`} aria-pressed={aim.toy === k} disabled={!canAim || count(k) === '0'} title={TOY_LOOK[k].tip} onPointerDown={(e) => { e.preventDefault(); choose(k); }}><span>{TOY_LOOK[k].icon}</span><b>{TOY_LOOK[k].name}</b><i>{count(k)}</i></button>)}</div>
        <div class="sg-fine">
          <div role="group" aria-label={`각도 ${aim.deg}도`}><button class="btn" aria-label="왼쪽으로 기울이기" disabled={!canAim} {...hold('deg', 1)}>↺</button><b>{aim.deg}°<small>각도</small></b><button class="btn" aria-label="오른쪽으로 기울이기" disabled={!canAim} {...hold('deg', -1)}>↻</button></div>
          <div role="group" aria-label={`힘 ${aim.pow}`}><button class="btn" aria-label="힘 줄이기" disabled={!canAim} {...hold('pow', -1)}>−</button><b>{aim.pow}<small>힘</small></b><button class="btn" aria-label="힘 늘리기" disabled={!canAim} {...hold('pow', 1)}>+</button></div>
        </div>
        <div class="sg-walk" role="group" aria-label={`한 걸음 옮기기 (${STEP}칸)`}><button class={`btn${aim.step === -1 ? ' on' : ''}`} aria-pressed={aim.step === -1} aria-label="왼쪽으로 한 걸음" disabled={!canAim} onPointerDown={(e) => { e.preventDefault(); walk(-1); }}>◀<small>걸음</small></button><button class={`btn${aim.step === 1 ? ' on' : ''}`} aria-pressed={aim.step === 1} aria-label="오른쪽으로 한 걸음" disabled={!canAim} onPointerDown={(e) => { e.preventDefault(); walk(1); }}>▶<small>걸음</small></button></div>
        <button class={`btn primary sg-go${ready ? ' done' : ''}`} disabled={!canAim} onPointerDown={(e) => { e.preventDefault(); fire(); }}>{show ? '🎈 날아간다!' : ready ? '✔ 준비 완료' : '준비 완료!'}</button>
      </>}
    </div>
  );
}

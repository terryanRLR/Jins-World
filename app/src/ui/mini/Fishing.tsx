// 🎣 얼음낚시 화면. 셈은 engine/mini/fishing.ts, 그림은 fishingArt.ts, 소리는 sound/fishingSound.ts.
// 손가락 하나: 톡 = 채기, 꾹 = 감기, 떼기 = 풀기 (키보드는 스페이스). 줄 막대는 손가락에 안 가리게 위에 둔다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { FAKE_MS, FISH, FI_DT, FI_MS, GIANT_MS, LAND_MS, LOST_MS, fishEnd, fishPack, inRun, inWarn, isGiant, isUnder, makeLake, startFishing, stepFishing, tapFishing, type Bite, type FiEvent, type FiRun, type FishId, type Lake, type Lost } from '../../engine/mini/fishing';
import { lakeOf } from '../../engine/miniCourse';
import * as F from '../../sound/fishingSound';
import * as S from '../../sound/miniSound';
import { buzz } from '../../sound/sfx';
import { fullFx } from '../Moments';
import { Hud, useCourse, type GameProps } from './common';
import { LONG, LOOKS, drawAngler, drawAurora, drawBack, drawCracks, drawFish, drawFloat, drawGauge, drawPail, drawRays, drawSnow, frameFishing, type Frame } from './fishingArt';
import { Particles } from './particles';
import { isStopped } from './playClock';
import { label } from './siegeArt';
import { Stage, type Pointer } from './Stage';

type G = CanvasRenderingContext2D;
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const ease = (x: number) => { const m = Math.max(0, Math.min(1, x)); return m * m * (3 - 2 * m); };
const WHY: Record<Lost, string> = { scare: '앗! 놀라서 도망갔어요', late: '미끼만 먹고 갔어요', snap: '툭! 줄이 끊어졌어요', slip: '줄이 늘어져서 빠졌어요' };
const ICE = ['#ffffff', '#d9f3ff', '#9fdcf5', '#6fc1e8']; const WET = ['#e6f8ff', '#a9e0f7', '#5fb8e0']; const PARTY = ['#ffe066', '#ff8787', '#74c0fc', '#8ce99a', '#e599f7'];
interface View {
  lake: Lake; run: FiRun; on: boolean; clock: number; owe: number; held: boolean; finger: number | null; f: Frame | null;
  /** 물고기가 헤엄친 만큼 · 찌가 내려간 만큼(칸) · 낚시꾼이 젖힌 만큼 */
  swim: number; dip: number; lean: number; back: HTMLCanvasElement | null; key: string;
  earlyAt: number; reelAt: number; creakAt: number; partyAt: number; cracks: number; note: { text: string; c: string; at: number } | null; got: { b: Bite; gain: number } | null; hooked: number;
}

export function FishingGame(p: GameProps & { color?: string }) {
  const lv = p.st.s.level; const seed = p.st.seed; const R = useRef<View>(null as never);
  if (!R.current) { const lake = p.st.tw === 'huge' ? makeLake(seed, lv, true) : lakeOf(seed, lv); R.current = { lake, run: startFishing(lake), on: false, clock: 0, owe: 0, held: false, finger: null, f: null, swim: 0, dip: 0, lean: 0, back: null, key: '', earlyAt: -9e9, reelAt: 0, creakAt: 0, partyAt: 0, cracks: 0, note: null, got: null, hooked: 0 }; }
  const q = R.current; const ps = useRef<Particles>(null as never); ps.current ??= new Particles(fullFx()); const [, draw] = useState(0); const redraw = () => draw((x) => x + 1);
  const c = useCourse(p, () => fishPack(fishEnd(q.run), q.run.best)); const bd = q.lake.bd;
  const say = (text: string, col = '#ffe066') => { q.note = { text, c: col, at: q.clock }; };

  const show = (e: FiEvent) => {
    const f = q.f; const u = f?.u ?? 4; const x = f?.hx ?? 0; const y = f ? f.top + f.ice * 0.4 : 0; const P = ps.current;
    switch (e.type) {
      case 'cast': q.cracks = 0; q.got = null; q.note = null; F.cast(); if (f) P.ring(x, y, '#d9f3ff', u * 6, 420); redraw(); break;
      case 'omen': q.got = null; F.omen(); buzz([80, 60, 80, 60, 160]); P.quake(5); q.note = null; redraw(); break;
      case 'fake': F.nibble(); if (f) P.ring(x, y, 'rgba(255,255,255,.7)', u * 5, 320); break;
      case 'dive': F.dive(); buzz([30, 30, 60]); if (f) { P.burst(x, y, WET, 14, u * 32, { size: u * 0.8, ms: 460, gravity: u * 90, from: Math.PI * 1.1, to: Math.PI * 1.9 }); P.ring(x, y, '#ffffff', u * 12, 480); } break;
      case 'strike': F.strike(e.just); buzz(e.just ? [20, 20, 50] : 25); q.hooked++; if (f) { if (e.just) { P.text(x, f.top + f.ice + u * 9, '딱!', '#ffe066', u * 9); P.burst(x, y, PARTY, 16, u * 40, { size: u * 0.9, ms: 520 }); } P.ring(x, y, '#ffe066', u * 12, 360); } redraw(); break;
      case 'early': q.earlyAt = q.clock; S.bad(); say('아직이에요! 쑥 들어갈 때 톡', '#fff'); break;
      case 'lure': F.nibble(); break;
      case 'warn': S.near(); buzz(14); break;
      case 'burst': F.thrash(isGiant(q.run.b.id)); buzz(isGiant(q.run.b.id) ? [40, 20, 40, 20, 60] : 35); if (isGiant(q.run.b.id)) P.quake(7); break;
      case 'calm': break;
      case 'crack': q.cracks = e.n; F.crack(); buzz([50, 30, 70]); P.quake(10); if (f) for (const s of [-1, 1]) P.burst(x + s * f.hw, y, ICE, 10, u * 46, { size: u * 1.4, shard: true, ms: 700, gravity: u * 110 }); break;
      case 'lost': if (e.why === 'snap') F.snap(); else F.away(); buzz(e.why === 'snap' ? [70, 30, 70] : 30); say(e.gain ? `아까워요! 비늘만 +${e.gain}` : WHY[e.why], '#ffd8d8'); q.held = q.held && e.why !== 'snap'; redraw(); break;
      case 'land': {
        q.got = { b: e.b, gain: e.gain }; if (isGiant(e.b.id)) { q.cracks = 3; F.leap(); buzz([120, 40, 120, 40, 240]); P.quake(16); if (f) { P.burst(x, y, ICE, 40, u * 95, { size: u * 2.4, shard: true, ms: 1_300, gravity: u * 120, from: Math.PI * 1.05, to: Math.PI * 1.95 }); P.burst(x, y, WET, 40, u * 80, { size: u * 1.3, ms: 1_100, gravity: u * 120, from: Math.PI * 1.15, to: Math.PI * 1.85 }); P.ring(x, y, '#ffffff', u * 30, 620); } }
        else { if (e.b.id === 'boot') F.junk(); else F.landed(e.chain); buzz([25, 20, 40]); if (f) { P.burst(x, y, WET, 18, u * 46, { size: u * 0.9, ms: 620, gravity: u * 110, from: Math.PI * 1.1, to: Math.PI * 1.9 }); if (e.b.id === 'chest' || e.b.id === 'gold') P.burst(x, y - u * 8, ['#ffe066', '#ffd43b', '#fff3bf'], 20, u * 44, { size: u * 1.1, ms: 800, gravity: u * 40 }); } }
        redraw(); break;
      }
      case 'end': S.fever(); redraw(); break;
    }
  };
  const press = () => { if (!c.running() || q.held) return; q.held = true; const e = tapFishing(q.run, lv); if (e) show(e); };
  const release = () => { q.held = false; q.finger = null; };
  const step = (dt: number) => {
    q.clock += dt; const P = ps.current; P.step(dt); if (!c.running()) { if (q.held) release(); return; }
    // 늦게 들어온 폰은 지난 시간만큼 뒤에서 시작한다
    if (!q.on) { q.on = true; const t = c.t(); if (t > 1_500) q.run = startFishing(q.lake, t); show({ type: 'cast' }); }
    q.owe = Math.min(150, q.owe + dt); while (q.owe >= FI_DT) { q.owe -= FI_DT; for (const e of stepFishing(q.lake, q.run, q.held, lv)) show(e); }
    const r = q.run; const wild = inRun(r); q.swim += (dt / 1000) * (wild ? 4.2 : 1.1); const goal = isUnder(r) ? 13 : 0; q.dip += (goal - q.dip) * Math.min(1, dt / (goal ? 60 : 110)); q.lean += ((r.mode === 'fight' && q.held ? 0.35 + r.pull * 0.65 : 0) - q.lean) * Math.min(1, dt / 120);
    if (r.mode === 'fight') {
      if (q.held && q.clock - q.reelAt > 150 - 70 * r.pull) { q.reelAt = q.clock; F.reel(r.pull); } if (r.pull > 0.86 && q.clock - q.creakAt > 210) { q.creakAt = q.clock; F.creak(); buzz(12); }
      if (wild && P.full && q.f && Math.random() < 0.3) { const m = fishAt(q.f, r); P.trail(m.x, m.y, 'rgba(255,255,255,.7)', q.f.u * 0.8, 0, -q.f.u * 14, 520); }
    }
    if (r.mode === 'land' && isGiant(r.b.id) && q.f && r.ms > 500 && r.ms < GIANT_MS - 500 && q.clock - q.partyAt > (P.full ? 230 : 600)) { q.partyAt = q.clock; const f = q.f; const col = PARTY[Math.floor(Math.random() * PARTY.length)]; const bx = f.w * (0.12 + 0.76 * Math.random()); const by = f.h * (0.08 + 0.4 * Math.random()); P.burst(bx, by, [col, '#ffffff'], 22, f.u * 46, { size: f.u * 0.9, ms: 800, gravity: f.u * 26 }); P.ring(bx, by, col, f.u * 12, 480); }
  };
  /** 물고기 주둥이가 있는 곳과 보는 쪽 */
  const fishAt = (f: Frame, r: FiRun): { x: number; y: number; left: boolean; tilt: number } => {
    const b = r.b; const big = isGiant(b.id); const u = f.u;
    if (r.mode === 'fight') {
      const wild = inRun(r); const amp = (big ? 13 : f.wide ? 30 : 25) * u * (0.3 + 0.7 * r.far); const s = Math.sin(q.swim * 1.5 + (b.side > 0 ? 0 : Math.PI)); const x = f.hx + s * amp; const y = f.y0 + r.far * (f.y1 - f.y0) * (big ? 0.72 : 0.92); const left = Math.cos(q.swim * 1.5 + (b.side > 0 ? 0 : Math.PI)) < 0;
      return { x, y, left, tilt: (wild ? Math.sin(q.clock / 34) * 0.3 : 0) - (big ? 0.16 : 0.45) * (q.held ? 1 : 0.35) };
    }
    // 기다리는 동안: 옆에서 와서 바늘을 건드린다
    const k = ease(r.ms / b.come); let off = (1 - k) * (f.w * 0.62) + (k >= 1 ? 2.5 * u * (1 + Math.sin(q.clock / 420)) : 0); for (const t of b.fakes) { const m = (r.ms - t) / FAKE_MS; if (m > -0.6 && m < 1.4) off *= Math.min(1, Math.abs(m - 0.4)); } const late = q.clock - q.earlyAt; if (late < 900) off += Math.sin((late / 900) * Math.PI) * 26 * u;
    if (isUnder(r)) off = 0; return { x: f.hx + b.side * off, y: f.bait + (big ? 6 * u * (1 - k) : 0) + q.dip * u * 0.9 + Math.sin(q.clock / 300) * u * 0.5, left: b.side > 0, tilt: isUnder(r) ? 0.35 : 0 };
  };
  const put = (g: G, id: FishId, x: number, y: number, L: number, left: boolean, tilt: number, flat = '') => { g.save(); g.translate(x, y); if (left) g.scale(-1, 1); g.rotate(tilt); drawFish(g, id, L, q.clock * (inRun(q.run) ? 2.2 : 1), flat); g.restore(); };
  /** 글이 넘치면 줄여서 */
  const words = (g: G, x: number, y: number, s: string, z: number, col: string, most: number) => { g.font = `900 ${z}px system-ui, sans-serif`; label(g, x, y, s, z * Math.min(1, most / Math.max(1, g.measureText(s).width)), col); };

  const paint = (g: G, w: number, h: number) => {
    const f = frameFishing(w, h); q.f = f; const r = q.run; const b = r.b; const u = f.u; const P = ps.current; const full = P.full; const t = q.clock; const big = isGiant(b.id); const id = b.id; const S1 = Math.max(1, Math.min(1.8, w / 480)); const L = LOOKS[bd]; const wy = f.top + f.ice * 0.42;
    const k = Math.min(window.devicePixelRatio || 1, full ? 2 : 1); const key = `${w}/${h}/${k}`; if (q.key !== key) { q.key = key; q.back = mk(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))); const z = q.back.getContext('2d'); if (z) { z.scale(k, k); drawBack(z, f, bd); } }
    g.save(); P.jolt(g); if (q.back) g.drawImage(q.back, 0, 0, w, h); if (bd === 1) drawAurora(g, f, full ? t : 0); drawSnow(g, f, t, bd, full);
    // 멀리 지나가는 작은 물고기 떼
    if (full) for (let i = 0; i < 3; i++) { const x = (((i * 0.37 * w + t * (0.012 + i * 0.005)) % (w + 30 * u)) + w) % (w + 30 * u) - 15 * u; for (let n = 0; n < 3; n++) put(g, 'smelt', x - n * 6 * u, f.y1 - (i * 9 + 4 + (n % 2) * 2.5) * u, 5 * u, false, 0, 'rgba(6,30,58,.28)'); }
    // 큰 놈이 오면 어두워지고, 엄청난 그림자가 뒤로 지나간다
    const dark = big && (r.mode === 'wait' || r.mode === 'fight') ? (r.mode === 'wait' ? ease(r.ms / 700) : 1) : 0; if (dark) { g.fillStyle = `rgba(3,8,26,${0.42 * dark})`; g.fillRect(-20, -20, w + 40, h + 40); }
    if (big && r.mode === 'wait' && r.ms < b.come) { const m = r.ms / b.come; const Z = LONG[id] * u * 1.35; put(g, id, b.side > 0 ? w + Z - m * (w + Z * 2.1) : -Z + m * (w + Z * 2.1), f.y1 - 9 * u, Z, b.side > 0, 0, 'rgba(2,8,24,.75)'); }
    drawCracks(g, f, q.cracks);
    // 물 위: 물결과 찌
    g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.ellipse(f.hx, wy, f.hw * 0.98, u * (1.1 + 0.25 * Math.sin(t / 500)), 0, 0, Math.PI * 2); g.fill();
    const wild = inRun(r); const tip = drawAngler(g, f, p.color ?? '#ff6b6b', { lean: q.lean, joy: r.mode === 'land' && r.b.id !== 'boot', wow: isUnder(r) || (big && r.mode === 'wait') || wild, clock: t, pull: r.mode === 'fight' ? r.pull : 0, to: f.tip }); drawPail(g, f, r.bag);
    const fakeNow = r.mode === 'wait' && b.fakes.some((x) => r.ms >= x && r.ms < x + FAKE_MS); const sway = bd === 2 ? 0.28 * Math.sin(t / 210) : 0.07 * Math.sin(t / 600); const bob = fakeNow ? 2.6 * Math.abs(Math.sin(t / 45)) : 0.5 * Math.sin(t / 430) + (bd === 2 ? 0.9 * Math.sin(t / 170) : 0);
    g.strokeStyle = L.line; g.lineWidth = Math.max(1, u * 0.35); g.lineCap = 'round';
    if (r.mode === 'wait' || r.mode === 'lost') {
      const fy = wy + (bob + q.dip) * u; g.beginPath(); g.moveTo(tip[0], tip[1]); if (r.mode === 'lost' && r.why === 'snap') g.quadraticCurveTo(tip[0] + 5 * u, tip[1] + 6 * u, tip[0] + 2 * u, tip[1] + 11 * u); else g.lineTo(f.hx, fy - 8 * u); g.stroke();
      if (r.mode === 'wait') { const by = f.bait + q.dip * u * 0.9; g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1, u * 0.25); g.beginPath(); g.moveTo(f.hx, fy + 3 * u); g.lineTo(f.hx, by); g.stroke(); g.fillStyle = '#ff9f43'; g.strokeStyle = '#5a2a00'; g.beginPath(); g.ellipse(f.hx, by + u, u * 1.1, u * 1.7, 0.3, 0, Math.PI * 2); g.fill(); g.stroke(); }
      if (r.mode === 'lost') { const m = r.ms / LOST_MS; if (r.why !== 'late' || m < 1) { const a = 1 - m; g.globalAlpha = Math.max(0, a); const dir = b.side; put(g, id, f.hx + dir * (6 + 60 * m) * u, f.bait + (6 + 16 * m) * u, LONG[id] * u, dir < 0, 0.25, big ? 'rgba(2,8,24,.8)' : 'rgba(5,24,48,.7)'); g.globalAlpha = 1; } }
      else if (r.ms > (big ? b.come * 0.75 : 0)) { const m = fishAt(f, r); const near = big ? Math.min(1, (r.ms - b.come * 0.75) / 400) : 1; g.globalAlpha = near * (lv === 'hard' ? 0.62 : 0.85); put(g, id, m.x, m.y, LONG[id] * u, m.left, m.tilt, big ? 'rgba(2,8,24,.9)' : bd === 1 && id === 'gold' ? '#ffd76b' : 'rgba(5,24,48,.9)'); g.globalAlpha = 1; }
      if (r.mode === 'wait') drawFloat(g, f.hx, fy, u, sway + (isUnder(r) ? 0.35 : 0), bd === 1);
    } else if (r.mode === 'fight') {
      const m = fishAt(f, r); const lx = f.hx + (m.x - f.hx) * 0.12; g.strokeStyle = r.pull > 0.85 ? '#ff6b6b' : r.pull > 0.55 ? '#ffe066' : '#ffffff'; g.lineWidth = Math.max(1.2, u * 0.45); const slack = r.pull < 0.12 ? 7 * u : 0; const buzzed = r.pull > 0.8 ? Math.sin(t / 9) * u * 0.5 : 0;
      g.beginPath(); g.moveTo(tip[0], tip[1]); g.quadraticCurveTo(f.hx + slack + buzzed, wy - 6 * u, lx, wy); g.quadraticCurveTo(lx + slack - buzzed, (wy + m.y) / 2, m.x, m.y); g.stroke(); put(g, id, m.x, m.y, LONG[id] * u, m.left, m.tilt);
      if (wild) { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = u * 0.7; for (let i = 0; i < 3; i++) { const a = -0.9 + i * 0.9 + (m.left ? 0 : Math.PI); const R0 = (7 + 2 * Math.sin(t / 50 + i)) * u; g.beginPath(); g.moveTo(m.x - Math.cos(a) * R0, m.y + Math.sin(a) * R0); g.lineTo(m.x - Math.cos(a) * (R0 + 4 * u), m.y + Math.sin(a) * (R0 + 4 * u)); g.stroke(); } }
    }
    const grand = r.mode === 'land' && big; if (!grand) P.draw(g); g.restore();

    // ── 낚아 올린 것 ──
    if (r.mode === 'land' && q.got) {
      const G0 = q.got; const F0 = FISH[G0.b.id]; const size = `${F0.name}${id === 'boot' || id === 'chest' ? '' : ` ${G0.b.cm}cm`}`;
      if (big) {
        const m = r.ms / GIANT_MS; const out = 1 - ease((m - 0.86) / 0.14); g.save(); g.globalAlpha = out; g.fillStyle = 'rgba(6,12,38,.6)'; g.fillRect(0, 0, w, h); const cx = w / 2; const cy = h * (f.wide ? 0.44 : 0.4); if (full) drawRays(g, cx, cy, Math.max(w, h) * 0.8, t, out * 0.55 * ease((m - 0.08) / 0.12)); else { g.fillStyle = 'rgba(255,240,170,.2)'; g.fillRect(0, 0, w, h); }
        // 솟구쳐서 하늘에 걸렸다가 몸을 튼다
        const up = 1 - (1 - Math.min(1, m / 0.3)) ** 3; const Z = Math.min(w * (f.wide ? 0.62 : 0.94), LONG[id] * u * 1.5, h * 1.5); const ang = -1.15 * (1 - ease((m - 0.1) / 0.32)) - 0.12 + Math.sin(t / 300) * 0.05; const px = cx + (f.hx - cx) * (1 - up); const py = h + Z * 0.4 + (cy - h - Z * 0.4) * up + Math.sin(t / 420) * u * 1.5; g.translate(px, py); g.rotate(ang); g.translate(Z * 0.5, 0); drawFish(g, id, Z, t * 1.4); g.restore(); P.draw(g);
        const pop = ease((m - 0.24) / 0.08); if (pop > 0) { g.globalAlpha = out * pop; const z = Math.min(58 * S1, w * 0.15, h * 0.17) * (1 + 0.5 * (1 - pop)) * (1 + 0.03 * Math.sin(t / 90)); words(g, cx, h * (f.wide ? 0.13 : 0.12), '월척이다!!', z, '#ffe066', w - 24); words(g, cx, h * (f.wide ? 0.8 : 0.7), size, Math.min(34 * S1, w * 0.085, h * 0.12), '#ffffff', w - 24); words(g, cx, h * (f.wide ? 0.93 : 0.79), `+${G0.gain}점`, Math.min(40 * S1, w * 0.1, h * 0.13), '#8ce99a', w - 24); g.globalAlpha = 1; }
      } else {
        const m = Math.min(1, r.ms / (LAND_MS * 0.8)); const x = f.hx + (f.pail - f.hx) * m; const y = wy - Math.sin(m * Math.PI) * Math.min(27 * u, wy - 9 * u) - m * 7 * u; if (m < 1) { g.save(); g.translate(x, y); g.rotate(-1.2 + m * 3); g.translate(LONG[id] * u * 0.4, 0); drawFish(g, id, LONG[id] * u, t * 2); g.restore(); }
        const a = Math.min(1, r.ms / 120) * Math.min(1, (LAND_MS - r.ms) / 160); g.globalAlpha = Math.max(0, a); const ny = f.wide ? h * 0.62 : f.top + f.ice + 15 * u; words(g, w / 2, ny, size, Math.min(30 * S1, 8 * u), '#ffffff', w - 20); words(g, w / 2, ny + Math.min(34 * S1, 9 * u), `+${G0.gain}${r.chain >= 2 ? `  ${r.chain}번 이어서!` : ''}`, Math.min(30 * S1, 8 * u), id === 'boot' ? '#ced4da' : '#ffe066', w - 20); g.globalAlpha = 1;
      }
    }
    // ── 줄 막대와 지금 할 일 ──
    if (r.mode === 'fight') {
      const bw = f.wide ? w - f.pail - 14 * u : w - 30; const bx = f.wide ? f.pail + 10 * u - 8 : 15; const bh = f.wide ? Math.max(15, 4.4 * u) : 24 * S1; const by = 14; drawGauge(g, bx, by, bw, bh, r.pull, wild, r.hot, t);
      const [text, col] = wild ? (q.held ? ['손 떼요!!', '#ff8787'] : ['힘쓴다! 기다려요', '#ffc9c9']) : inWarn(r) ? ['온다…!', '#ffc078'] : r.pull > 0.88 && q.held ? ['끊어져요! 살짝 떼요', '#ff8787'] : q.held ? [big ? '올라온다…!' : '쭉쭉 감아요', '#d8f5a2'] : ['꾹! 감아요', '#8ce99a'];
      const z = Math.min((f.wide ? 20 : 27) * S1, Math.max(15, 6.6 * u)); words(g, bx + bw / 2, by + bh + z * 0.85, text, z * (wild || r.pull > 0.88 ? 1 + 0.08 * Math.sin(t / 60) : 1), col, bw);
      // 얼마나 남았나
      if (big) { const n = Math.max(1, Math.ceil(r.far * 20)); words(g, f.wide ? bx + bw / 2 : w / 2, f.wide ? by + bh + z * 2.1 : h - 10 * u, `${FISH[id].name} · 앞으로 ${n}m`, Math.min(22 * S1, 6 * u), '#fff', f.wide ? bw : w - 20); }
    } else if (r.mode === 'wait') {
      if (isUnder(r)) { const z = Math.min(46 * S1, 13 * u) * (1 + 0.1 * Math.sin(t / 45)); words(g, f.hx, f.top - 11 * u, lv === 'hard' ? '!!' : '지금!!', z, '#ffe066', w * 0.6); } else if (big && r.ms < b.at) { g.globalAlpha = 0.6 + 0.4 * Math.sin(t / 120); words(g, f.wide ? w * 0.72 : w / 2, f.wide ? 24 : 30 * S1, '얼음 밑에 뭔가 온다…!', Math.min(f.wide ? 24 : 30 * S1, w * 0.075), '#ff8787', f.wide ? w * 0.5 : w - 24); g.globalAlpha = 1; }
    }
    if (q.note && t - q.note.at < 1_100 && (r.mode === 'lost' || r.mode === 'wait') && !isUnder(r)) { const m = (t - q.note.at) / 1_100; g.globalAlpha = Math.min(1, m / 0.08) * Math.min(1, (1 - m) / 0.25); words(g, w / 2, f.wide ? h * 0.66 : f.top + f.ice + 16 * u, q.note.text, Math.min(27 * S1, 7.2 * u), q.note.c, w - 20); g.globalAlpha = 1; }
    if (c.done) { g.fillStyle = 'rgba(8,16,44,.62)'; g.fillRect(0, 0, w, h); words(g, w / 2, h / 2, `다 낚았다! ${r.score.toLocaleString()}점`, Math.min(34, w * 0.09), '#ffe066', w - 24); }
  };
  const point = (e: Pointer) => { if (e.type === 'down') { if (q.finger === null) { q.finger = e.id ?? 0; press(); } } else if (e.type === 'up' && (e.id ?? 0) === q.finger) release(); };
  const keys = useRef<(e: KeyboardEvent, on: boolean) => void>(() => {}); keys.current = (e, on) => { if (e.key !== ' ' && e.key !== 'Enter' && e.key !== 'ArrowUp') return; e.preventDefault(); if (e.repeat) return; if (on) { if (!isStopped()) press(); } else release(); };
  useEffect(() => {
    const dn = (e: KeyboardEvent) => keys.current(e, true); const up = (e: KeyboardEvent) => keys.current(e, false); const off = () => release(); window.addEventListener('keydown', dn); window.addEventListener('keyup', up); window.addEventListener('blur', off);
    return () => { window.removeEventListener('keydown', dn); window.removeEventListener('keyup', up); window.removeEventListener('blur', off); };
  }, []);

  const r = q.run;
  return (
    <div class="mini-box full fi">
      <Hud c={c} total={FI_MS}>🎣 {r.score.toLocaleString()}점 <small>{r.n}마리{r.chain >= 2 ? ` · ${r.chain}번 이어서` : ''}{r.best ? ` · 가장 큰 놈 ${r.best}cm` : ''}</small></Hud>
      <Stage label={`얼음낚시. 찌가 쑥 들어가면 누르고, 꾹 눌러서 감아요. ${r.n}마리 낚음`} class="fishing" step={step} draw={paint} onPointer={point}>
        {c.running() && r.mode === 'wait' && q.hooked === 0 && <span class="mst-tip gf-tip">👆 찌가 물속으로 쑥! 들어가면 톡 눌러요</span>}
        {c.running() && r.mode === 'fight' && q.hooked === 1 && <span class="mst-tip gf-tip">꾹 누르면 감고, 힘쓸 때는 손을 떼요</span>}
      </Stage>
    </div>
  );
}

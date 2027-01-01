// 🥔 새총 와르르 화면. 셈은 engine/mini/sling.ts · phys.ts, 그림은 slingArt.ts. 아무 데나 누르고 뒤로 당겼다 놓으면 날아간다.
// 셈은 1/120초씩 끊어서 돌린다. 느린 폰에서도 같은 만큼 무너진다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { AMMO, BANG_R, MOON_G, SX, SY, impsLeft, poppable, pop, shoot, slingEnd, slingPeek, startSling, stepSling, type SlEvent, type SlRun } from '../../engine/mini/sling';
import { DT } from '../../engine/mini/phys';
import { slingOf } from '../../engine/miniCourse';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { fullFx } from '../Moments';
import { Hud, useCourse, type GameProps } from './common';
import { Particles } from './particles';
import { isStopped } from './playClock';
import { label } from './siegeArt';
import { X, Y, drawAmmo, drawBack, drawBang, drawImp, drawPiece, drawSling, frameSling, impR, type Frame } from './slingArt';
import { Stage, type Pointer } from './Stage';

const DUST: Record<string, string[]> = { w: ['#e0a458', '#b9742f', '#7b4517'], t: ['#e8745a', '#c04a36'], s: ['#b9c0ca', '#8b95a3'], g: ['#d9f6ff', '#8fdcf5', '#ffffff'], ground: ['#d9c08a', '#a9703c'], imp: ['#ffffff', '#ffd43b'] };
interface Fx { run: SlRun; clock: number; owe: number; sound: number; bangs: { x: number; y: number; at: number }[]; note: { text: string; c: string; at: number } | null; snap: number; from: [number, number]; f: Frame | null; chain: number; chainAt: number }

export function SlingGame(p: GameProps & { color?: string }) {
  const lv = p.st.s.level; const set = slingOf(p.st.seed, lv, p.st.span); const R = useRef<Fx>(null as never); R.current ??= { run: startSling(set, lv, p.st.tw === 'moon' ? MOON_G : undefined), clock: 0, owe: 0, sound: 0, bangs: [], note: null, snap: -9e9, from: [SX, SY], f: null, chain: 0, chainAt: -9e9 };
  const q = R.current; const ps = useRef<Particles>(null as never); ps.current ??= new Particles(fullFx()); const [, draw] = useState(0); const redraw = () => draw((x) => x + 1);
  const c = useCourse(p, () => q.run.score);
  const pull = useRef<{ x0: number; y0: number; x: number; y: number; tick: number } | null>(null); const aim = useRef<{ x: number; y: number; pow: number } | null>(null); const hand = useRef({ a: 28, pow: 80, on: false });
  const say = (text: string, col = '#ffe066') => { q.note = { text, c: col, at: q.clock }; };

  const fire = (x: number, y: number, pow: number) => { if (!c.running()) return; const back = 11 * pow; q.from = [SX - x * back, SY - y * back]; if (!shoot(q.run, x, y, pow)) return; q.snap = q.clock; q.chain = 0; S.twang(); buzz(24); redraw(); };
  const show = (e: SlEvent) => {
    const f = q.f; const at = (x: number, y: number) => (f ? { x: X(f, x), y: Y(f, y) } : { x: 0, y: 0 }); const k = f?.k ?? 3; const quiet = q.clock - q.sound < 55;
    if (e.type === 'knock') { const m = at(e.x, e.y); if (e.v > 22) ps.current.burst(m.x, m.y, DUST[e.mat], Math.min(9, 2 + e.v / 14), 60 + e.v, { size: k * 0.8, ms: 380, gravity: 260 }); if (!quiet) { q.sound = q.clock; if (e.mat === 'g') S.steel(); else if (e.mat === 's') S.clack(e.v * 1.3); else if (e.mat === 'ground') S.land(); else S.putBox(e.v > 34); if (e.v > 45) { buzz(10); ps.current.quake(Math.min(7, e.v / 14)); } } } else if (e.type === 'break') { const m = at(e.x, e.y); ps.current.burst(m.x, m.y, DUST[e.mat], 14, 190, { size: k * 1.5, shard: true, ms: 720, gravity: 420 }); if (e.mat === 'g') S.iceBreak(); else S.crumble(); } else if (e.type === 'down') { const m = at(e.x, e.y); q.chain = q.clock - q.chainAt < 900 ? q.chain + 1 : 1; q.chainAt = q.clock; ps.current.text(m.x, m.y - 8, '+10', '#fff', Math.max(13, k * 4)); if (q.chain === 5) say('와르르!'); else if (q.chain === 9) say('와장창!!', '#ff922b'); redraw(); } else if (e.type === 'imp') { const m = at(e.x, Math.max(3, e.y)); S.popAir(); buzz([20, 20, 40]); ps.current.burst(m.x, m.y, ['#ffffff', '#ffe3f1', '#ffd43b', '#d0bfff'], 24, 210, { size: k * 1.5, ms: 700 }); ps.current.ring(m.x, m.y, '#ffe066', k * 9, 420); ps.current.text(m.x, m.y - k * 5, `+${e.n}`, '#ffe066', Math.max(20, k * 7)); redraw(); } else if (e.type === 'bang') { q.bangs.push({ x: e.x, y: e.y, at: q.clock }); const m = at(e.x, e.y); S.blast(12); buzz(50); ps.current.quake(9); ps.current.burst(m.x, m.y, ['#fff8e2', '#fff3bf', '#ffd8a8'], 26, 330, { size: k * 1.5, ms: 650, gravity: 200 }); } else if (e.type === 'gone') { const m = at(e.x, Math.max(2, e.y)); ps.current.burst(m.x, m.y, ['#ffffff', '#e9ecef'], 6, 70, { size: k, ms: 300 }); } else if (e.type === 'load') { S.pickUp(); redraw(); } else if (e.type === 'clear') { S.clear(); buzz([40, 30, 80]); say(e.left ? `다 쫓아냈다! 남은 ${e.left}개 +${e.left * 50}` : '다 쫓아냈다!'); redraw(); } else if (e.type === 'miss') { S.giveUp(); say(c.life ? '도깨비가 남았다! 하트 하나' : '다음 탑으로!', '#ffc9c9'); c.hurt(); redraw(); } else if (e.type === 'tower') { S.unfold(); say(`${q.run.k + 1}번째 「${set[q.run.k].name}」`, '#fff'); redraw(); } else if (e.type === 'end') { S.fever(); if (!c.sent.current) c.send(slingEnd(q.run.score, c.life ? 0 : c.left())); redraw(); }
  };
  const step = (dt: number) => {
    q.clock += dt; ps.current.step(dt); q.bangs = q.bangs.filter((b) => q.clock - b.at < 380); if (!c.running()) { if (c.done) pull.current = aim.current = null; return; }
    q.owe = Math.min(150, q.owe + dt); while (q.owe >= DT * 1000) { q.owe -= DT * 1000; for (const e of stepSling(set, q.run, lv)) show(e); }
    if (ps.current.full && q.f) for (const b of q.run.w.list) { const t = q.run.tag.get(b.id); if (t?.k === 'shot' && t.hitAt < 0) ps.current.trail(X(q.f, b.x), Y(q.f, b.y), t.kind === 'b' ? 'rgba(255,214,140,.8)' : 'rgba(255,255,255,.65)', q.f.k * 0.9, 0, 0, 340); }
  };
  const handAim = () => { const r = (hand.current.a * Math.PI) / 180; return { x: Math.cos(r), y: Math.sin(r), pow: hand.current.pow / 100 }; };
  const paint = (g: CanvasRenderingContext2D, w: number, h: number) => {
    const f = frameSling(w, h); q.f = f; const r = q.run; const full = ps.current.full; const col = p.color ?? '#ff6b6b'; g.save(); ps.current.jolt(g); drawBack(g, f, r.k, q.clock, full);
    const a = aim.current ?? (hand.current.on ? handAim() : null); const on = a && r.ready && r.mode === 'play'; const since = q.clock - q.snap;
    // 고무줄: 당기면 따라오고, 놓으면 앞으로 튕겼다가 부르르
    const back = 11 * (on ? a.pow : 0); let bx = SX - (on ? a.x * back : 0); let by = SY - (on ? a.y * back : 0); if (!on && since < 420) { const m = Math.exp(-since / 90) * Math.cos(since / 26); bx = SX + (q.from[0] - SX) * m; by = SY + (q.from[1] - SY) * m; }
    drawSling(g, f, bx, by, col, 'back'); const fly = r.w.list.find((b) => { const t = r.tag.get(b.id); return t?.k === 'shot' && t.hitAt < 0; });
    for (const b of r.w.list) { const t = r.tag.get(b.id); if (t?.k === 'block') drawPiece(g, f, t.mat, b.x, b.y, b.a, t.w, t.h, b.id, 1 - t.hp / (t.mat === 'g' ? 12 : t.mat === 's' ? 400 : 46)); }
    for (const b of r.w.list) { const t = r.tag.get(b.id); if (t?.k !== 'imp') continue; const o = fly ?? { x: bx, y: by }; const d = Math.hypot(o.x - b.x, o.y - b.y) || 1; drawImp(g, X(f, b.x), Y(f, b.y), impR(f), b.a, b.id, q.clock, [(o.x - b.x) / d, -(o.y - b.y) / d], (!!fly && d < 55) || !r.w.zz); }
    for (const b of r.w.list) { const t = r.tag.get(b.id); if (t?.k === 'shot') drawAmmo(g, X(f, b.x), Y(f, b.y), f.k, t.kind, b.a, q.clock, t.kind === 'b'); }
    if (r.ready && r.ammo[0] && r.mode === 'play') drawAmmo(g, X(f, bx), Y(f, by), f.k, r.ammo[0], on ? 0 : full ? Math.sin(q.clock / 420) * 0.08 : 0, q.clock);
    drawSling(g, f, bx, by, col, 'front');
    // 기다리는 것들: 새총 밑에 줄을 선다
    r.ammo.slice(r.ready ? 1 : 0).slice(0, 6).forEach((m, i) => { const z = 0.62; drawAmmo(g, X(f, 5 + i * 5.4), f.oy + f.k * 4.6, f.k * z, m, 0); });
    if (on) { slingPeek(lv, a.x, a.y, a.pow, r.g).forEach(([x, y], i, l) => { const m = 1 - (i / l.length) * 0.6; g.globalAlpha = m; g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.arc(X(f, x), Y(f, y), f.k * 0.95 * m + 1, 0, Math.PI * 2); g.fill(); g.fillStyle = a.pow > 0.85 ? '#ff8787' : '#fff3bf'; g.beginPath(); g.arc(X(f, x), Y(f, y), f.k * 0.95 * m, 0, Math.PI * 2); g.fill(); }); g.globalAlpha = 1; label(g, X(f, SX), Y(f, SY + 11), `${Math.round(a.pow * 100)}`, Math.max(15, f.k * 5), '#ffe066'); }
    for (const b of q.bangs) drawBang(g, f, b.x, b.y, BANG_R, (q.clock - b.at) / 380); ps.current.draw(g); g.restore();
    const u = pull.current; if (u && aim.current && u.x0 > X(f, SX + 9)) { g.strokeStyle = 'rgba(255,224,102,.75)'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(u.x0, u.y0); g.lineTo(u.x, u.y); g.stroke(); g.fillStyle = 'rgba(255,224,102,.8)'; g.beginPath(); g.arc(u.x, u.y, 12, 0, Math.PI * 2); g.fill(); }
    if (r.mode === 'end' || (c.done && c.left() > 0 && c.hp() > 0)) { g.fillStyle = 'rgba(12,16,40,.68)'; g.fillRect(0, 0, w, h); label(g, w / 2, h / 2 - 20, '탑을 모두 무너뜨렸다!', Math.min(30, w * 0.075), '#ffe066'); label(g, w / 2, h / 2 + 22, `${q.run.score.toLocaleString()}점`, Math.min(38, w * 0.1), '#fff'); } else if (q.note && q.clock - q.note.at < 1_400) { const m = (q.clock - q.note.at) / 1_400; g.globalAlpha = Math.min(1, m / 0.08) * Math.min(1, (1 - m) / 0.25); let z = Math.max(20, Math.min(36, w * 0.08)); g.font = `900 ${z}px system-ui, sans-serif`; z *= Math.min(1, (w - 20) / g.measureText(q.note.text).width); label(g, w / 2, Math.max(z, f.oy - f.k * 58), q.note.text, z, q.note.c); g.globalAlpha = 1; }
  };
  const point = (e: Pointer, w: number, h: number) => {
    const r = q.run; if (e.type === 'down') { if (!c.running()) return; if (poppable(r)) { for (const v of pop(r)) show(v); return; } if (r.mode !== 'play') return; hand.current.on = false; pull.current = { x0: e.x, y0: e.y, x: e.x, y: e.y, tick: 0 }; redraw(); return; }
    const u = pull.current; if (!u) return; if (e.type === 'up') { const a = aim.current; pull.current = null; aim.current = null; if (a) fire(a.x, a.y, a.pow); redraw(); return; }
    u.x = e.x; u.y = e.y; const dx = u.x0 - e.x; const dy = e.y - u.y0; const d = Math.hypot(dx, dy); if (d < 14) { aim.current = null; return; } // 처음 자리로 돌아오면 안 쏜다
    const pow = Math.min(1, (d - 10) / Math.max(84, Math.min(170, Math.min(w, h) * 0.42))); aim.current = { x: dx / d, y: dy / d, pow }; if (Math.floor(pow * 10) !== u.tick) { u.tick = Math.floor(pow * 10); S.stretch(pow); buzz(6); }
  };
  // 키보드: 위 · 아래로 각도, 왼쪽 · 오른쪽으로 힘, 스페이스로 쏘고 터뜨린다
  const keys = useRef<(e: KeyboardEvent) => void>(() => {}); keys.current = (e) => {
    if (isStopped() || !c.running()) return; const H = hand.current; const d = e.shiftKey ? 6 : 2; if (e.key === 'ArrowUp') H.a = Math.min(88, H.a + d); else if (e.key === 'ArrowDown') H.a = Math.max(-20, H.a - d); else if (e.key === 'ArrowRight') H.pow = Math.min(100, H.pow + d); else if (e.key === 'ArrowLeft') H.pow = Math.max(5, H.pow - d); else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (e.repeat) return; if (poppable(q.run)) { for (const v of pop(q.run)) show(v); return; } if (!H.on) { H.on = true; return; } const a = handAim(); fire(a.x, a.y, a.pow); return; } else return; H.on = true; e.preventDefault();
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  const r = q.run; const now = r.ammo[0]; const first = r.k === 0 && r.shotAt < 0;
  return (
    <div class="mini-box full sl">
      <Hud c={c} total={c.ms}>🥔 {r.score.toLocaleString()}점 <small>{r.k + 1}번째 탑 · 도깨비 {impsLeft(r)} · {r.ammo.length ? `${now ? AMMO[now].name : ''} ${r.ammo.length}개 남음` : '다 쐈어요'}</small></Hud>
      <Stage label={`${r.k + 1}번째 탑 ${set[r.k].name}. 뒤로 당겼다 놓아서 쏘기. 도깨비 ${impsLeft(r)} 남음`} class="sling" step={step} draw={paint} onPointer={point}>
        {c.running() && first && !pull.current && <span class="mst-tip gf-tip">👆 아무 데나 누르고 뒤로 당겼다 놓아요</span>}
        {c.running() && poppable(r) && <span class="mst-tip gf-tip">화면을 누르면 뻥! 터져요</span>}
      </Stage>
    </div>
  );
}

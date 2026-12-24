// 🧩 칠교 겨루기 화면. 셈은 engine/mini/tangram.ts, 그림은 tangramArt.ts. 끌어서 놓으면 맞는 자리에 착 붙고, 톡 누르면 돌아간다.
// 놓은 조각 수와 「다 채웠다」만 보낸다. 그림마다 다 같이 시작해서, 먼저 채운 순서로 점수를 받는다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { HELP_MS, READY_MS, SEVEN, TG_PICS, filled, placed, startTiles, tgMs, tgSet, tileBits, tileHelp, tileSnap, type Tile } from '../../engine/mini/tangram';
import { sizeOf } from '../../engine/mini/patch';
import { loadDuel, saveDuel } from '../../profile/store';
import { buzz, play } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { fullFx } from '../Moments';
import type { TableProps } from './Bell';
import { clockNow, untilServer, useTick } from './common';
import { Particles } from './particles';
import { isStopped, playNow } from './playClock';
import { Stage, type Pointer } from './Stage';
import { PAINT, atBoard, drawRoom, drawShade, drawTile, layTan, tileAt, toCell, type TanLay } from './tangramArt';

const MOVE = 9;
export function TangramGame(p: TableProps) {
  const { st, me, players, names } = p; const { tg } = st; const lv = st.s.level; const set = tgSet(st.seed, lv); const q = set[Math.min(tg.n, set.length - 1)]; const flips = lv !== 'easy'; const act = useRef(p.onAction); act.current = p.onAction; const iPlay = st.participants.includes(me);
  const key = `tan:${st.goAt}:${tg.n}:${me}`; const V = useRef({ key: '', ts: [] as Tile[], sel: -1, drag: null as { i: number; x: number; y: number; snap: { x: number; y: number } | null } | null, hold: null as { i: number; x: number; y: number; moved: boolean; touch: boolean } | null, helps: 0, pop: [] as number[], spin: [] as number[], w: 0, h: 0, l: null as TanLay | null, fin: 0 }).current;
  if (V.key !== key) { const old = loadDuel(key) as { ts: Tile[]; helps: number } | null; Object.assign(V, { key, ts: old?.ts ?? startTiles(q), helps: old?.helps ?? 0, sel: -1, drag: null, hold: null, pop: SEVEN.map(() => -9e9), spin: SEVEN.map(() => -9e9), fin: 0 }); }
  const ps = useRef<Particles>(null as never); ps.current ??= new Particles(fullFx()); const [, draw] = useState(0); const redraw = () => draw((x) => x + 1); useTick(250, true);
  const mine = tg.got[me] !== undefined || filled(V.ts); const show = tg.step === 'show'; const live = () => iPlay && tg.step === 'play' && tg.got[me] === undefined && !filled(V.ts) && !isStopped() && !players[me]?.brb;
  const left = Math.max(0, untilServer(st.deadline)); const sec = Math.ceil(left / 1000); const nDone = Object.keys(tg.got).length; const nm = (x: string) => (x === me ? '나' : names[x] ?? '?');

  useEffect(() => { if (tg.step === 'ready') { S.unfold(); } if (tg.step === 'play') { play('beep'); buzz(20); } if (show) { if (Object.keys(tg.got).length) S.good(5); else S.giveUp(); V.drag = null; V.hold = null; } }, [tg.step, tg.n]);
  const seen = useRef(nDone); useEffect(() => { if (nDone > seen.current && tg.step === 'play' && !mine) { S.siren(); buzz([30, 40, 30]); } seen.current = nDone; }, [nDone, tg.n]);
  useEffect(() => { if (tg.step === 'play' && !mine && sec <= 5 && sec > 0) S.hurry(sec); }, [sec]);

  const tell = () => { const k = placed(V.ts); saveDuel(key, { ts: V.ts, helps: V.helps }); act.current({ type: 'tan', n: tg.n, k, ...(k === SEVEN.length ? { at: Math.round(clockNow()), h: V.helps } : {}) }); };
  const settle = (i: number) => {
    const l = V.l; V.pop[i] = playNow(); const t = V.ts[i]; if (l && t.at) { const [x, y] = atBoard(l, t, i, t.at.x, t.at.y); ps.current.burst(x, y, ['#fff', PAINT[i][0]], 9, 130, { size: 4, ms: 360 }); }
    if (filled(V.ts)) { V.fin = playNow(); V.sel = -1; S.quiltDone(); buzz([40, 30, 80]); if (l) { for (let k = 0; k < 4; k++) ps.current.burst(l.cx + (k - 1.5) * l.u, l.cy, PAINT.map((c) => c[k % 2]), 13, 260, { size: 7, ms: 1_200, gravity: 170, shard: k % 2 === 0 }); ps.current.text(l.cx, l.cy, `${q.shade.title}!`, '#ffe066', Math.min(46, l.u * 0.8), 1_300); } } else { S.stitch(placed(V.ts)); buzz(18); }
    tell(); redraw();
  };
  const change = (i: number, o: Partial<Tile>) => { V.ts = V.ts.map((t, k) => (k === i ? { ...t, ...o } : t)); };
  const aim = () => { const d = V.drag; const l = V.l; if (!d || !l) return; const z = sizeOf(tileBits(V.ts, d.i)); const [cx, cy] = toCell(l, d.x, d.y); d.snap = tileSnap(q, V.ts, d.i, cx - z.w / 2, cy - z.h / 2); };
  const free = (i: number) => live() && i >= 0 && !V.ts[i].lock && (!V.ts[i].at || V.drag?.i === i);
  const turn = (i: number) => { if (!free(i)) return; change(i, { rot: (V.ts[i].rot + 1) % 4 }); V.spin[i] = playNow(); S.flick(); buzz(10); aim(); redraw(); };
  const flip = () => { const i = SEVEN.indexOf('slant'); if (!free(i)) return; const t = V.ts[i]; change(i, { flip: !t.flip, rot: (4 - t.rot) % 4 }); V.pop[i] = playNow(); S.card(); buzz(10); aim(); redraw(); };
  const clear = () => { if (!live()) return; V.ts = V.ts.map((t) => (t.lock ? t : { ...t, at: null })); V.sel = -1; S.crumble(); tell(); redraw(); };
  const help = () => { if (!live()) return; const r = tileHelp(q, V.ts); if (!r) return; V.ts = r.tiles; V.helps += 1; V.drag = null; V.hold = null; V.sel = -1; settle(r.i); };

  const point = (e: Pointer, w: number, h: number) => {
    const l = layTan(w, h, q); V.l = l; const H = V.hold;
    if (e.type === 'down') { if (!live() || H) return; const i = tileAt(l, V.ts, e.x, e.y); if (i < 0) { V.sel = -1; redraw(); return; } if (V.ts[i].lock) { S.bad(); return; } V.hold = { i, x: e.x, y: e.y, moved: false, touch: e.touch }; V.sel = i; S.pickUp(); redraw(); return; }
    if (!H) return; if (e.type === 'move') { if (!live() || (!H.moved && Math.hypot(e.x - H.x, e.y - H.y) < MOVE)) return; if (!H.moved) { H.moved = true; if (V.ts[H.i].at) { change(H.i, { at: null }); tell(); } } V.drag = { i: H.i, x: e.x, y: e.y - (H.touch ? Math.min(60, l.u * 0.9) : 0), snap: null }; aim(); return; }
    V.hold = null; const d = V.drag; V.drag = null; if (!live()) { redraw(); return; }
    if (!H.moved) { if (V.ts[H.i].at) { change(H.i, { at: null }); S.flick(); tell(); } else turn(H.i); redraw(); return; }
    if (d?.snap) { change(H.i, { at: d.snap }); settle(H.i); } else { S.land(); redraw(); }
  };
  const keys = useRef<(k: string) => void>(() => {}); keys.current = (k) => { if (k === 'r' || k === ' ') turn(V.sel); else if (k === 'f') flip(); };
  useEffect(() => { const f = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if ((k === 'r' || k === 'f' || k === ' ') && !(e.target as HTMLElement | null)?.closest?.('input,textarea,button')) { keys.current(k); e.preventDefault(); } }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  const paint = (g: CanvasRenderingContext2D, w: number, h: number) => {
    const l = layTan(w, h, q); V.l = l; const now = playNow(); drawRoom(g, w, h, l); if (tg.step === 'ready') { drawShade(g, l, q, 0); return; }
    // 끝나면 못 채운 사람에게도 답을 보여 준다
    const all = show && !filled(V.ts); drawShade(g, l, q, filled(V.ts) ? Math.max(0, 1 - (now - V.fin) / 900) : V.drag?.snap ? 0.3 : 0);
    if (all) { q.answer.forEach((a, i) => { const [x, y] = atBoard(l, a, i, a.x, a.y); drawTile(g, i, a.rot, a.flip, x, y, l.u, l.a); }); ps.current.draw(g); return; }
    const size = (i: number) => { const k = (now - V.pop[i]) / 200; return k < 1 ? 1 + 0.12 * Math.sin(Math.max(0, k) * Math.PI) : 1; }; const lean = (i: number) => { const k = (now - V.spin[i]) / 150; return k < 1 ? (-Math.PI / 2) * (1 - Math.max(0, k)) : 0; };
    V.ts.forEach((t, i) => { if (!t.at || V.drag?.i === i) return; const [x, y] = atBoard(l, t, i, t.at.x, t.at.y); drawTile(g, i, t.rot, t.flip, x, y, l.u * size(i), l.a, { dim: t.lock && !filled(V.ts) }); });
    V.ts.forEach((t, i) => { if (t.at || V.drag?.i === i) return; const [x, y] = l.slots[i]; drawTile(g, i, t.rot, t.flip, x, y, l.ts * size(i), l.a + lean(i), { lift: 4, glow: V.sel === i }); });
    const d = V.drag; if (d) { const t = V.ts[d.i]; if (d.snap) { const [x, y] = atBoard(l, t, d.i, d.snap.x, d.snap.y); g.globalAlpha = 0.55; drawTile(g, d.i, t.rot, t.flip, x, y, l.u, l.a, { glow: true }); g.globalAlpha = 1; } drawTile(g, d.i, t.rot, t.flip, d.x, d.y, l.u, l.a + lean(d.i), { lift: 10 }); }
    ps.current.draw(g);
  };
  const tap = (f: () => void) => (e: Event) => { e.preventDefault(); f(); }; const run = live(); const slant = SEVEN.indexOf('slant'); const rank = [...Object.keys(tg.got)].sort((a, b) => tg.got[a] - tg.got[b]); const total = tg.step === 'ready' ? READY_MS : tgMs(lv);
  return (
    <div class="mini-box full tn">
      <div class={`mh tn-hud${!show && !mine && sec <= 10 && tg.step === 'play' ? ' hurry' : ''}`}><div class="mh-row"><b class="mh-main">🧩 {tg.score[me] ?? 0}점 <small>{tg.n + 1}/{TG_PICS}번째 그림</small></b><span class="mh-right">{show ? '끝!' : tg.step === 'ready' ? '준비…' : `${sec}초`}</span></div><i class="mh-bar" style={{ transform: `scaleX(${show ? 0 : Math.min(1, left / total)})` }} /></div>
      <Stage label={`칠교 조각으로 그림자 채우기. ${placed(V.ts)}조각 놓음`} class="tan" step={(dt) => ps.current.step(dt)} draw={paint} onPointer={point}>
        {tg.step === 'ready' && <span class="mst-tip tn-tip">무슨 그림일까요?</span>}
        {tg.step === 'play' && nDone > 0 && !mine && <span class="mst-tip tn-top">🏁 {nm(rank[0])} 완성! 서둘러요</span>}
        {tg.step === 'play' && mine && <span class="mst-tip tn-top">🎉 {rank.includes(me) ? `${rank.indexOf(me) + 1}등으로 완성!` : '완성!'} 다른 사람을 기다려요</span>}
        {show && <div class="dw-show tn-show" role="status"><b>{q.shade.emoji} <em>{q.shade.title}</em></b><ol>{st.participants.filter((x) => tg.gain[x]).sort((a, b) => (tg.got[a] ?? Infinity) - (tg.got[b] ?? Infinity)).slice(0, 5).map((x) => <li key={x}><span>{tg.got[x] !== undefined ? '✅' : '🧩'} {nm(x)} {tg.got[x] !== undefined && <small>{(tg.got[x] / 1000).toFixed(1)}초</small>}</span><i>+{tg.gain[x]}</i></li>)}</ol>{!nDone && <span>아무도 못 채웠어요</span>}</div>}
      </Stage>
      <div class="pt-row">
        <button class="btn" disabled={!run || V.sel < 0 || !!V.ts[V.sel]?.at} onPointerDown={tap(() => turn(V.sel))}>↻ 돌리기</button>
        {flips && <button class="btn" disabled={!run || V.ts[slant].lock || !!V.ts[slant].at} onPointerDown={tap(flip)}>⇋ 뒤집기</button>}
        <button class="btn" disabled={!run || !V.ts.some((t) => t.at && !t.lock)} onPointerDown={tap(clear)}>🧺 다시</button>
        <button class="btn pt-help" disabled={!run} onPointerDown={tap(help)}>💡 하나 <small>+{HELP_MS / 1000}초</small></button>
      </div>
    </div>
  );
}

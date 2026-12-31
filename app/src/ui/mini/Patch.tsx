// 🧵 조각보 맞추기 화면. 셈은 engine/mini/patch.ts, 그림은 patchArt.ts.
// 끌어서 놓으면 가까운 자리에 착 붙고, 톡 누르면 돌아간다. 판에 놓인 조각을 톡 누르면 바구니로 돌아온다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { PT_POINT, bitsOf, doneScore, helpOne, isDone, partScore, patchPack, patchPlan, sizeOf, snapTo, startPieces, type Piece } from '../../engine/mini/patch';
import { patchOf } from '../../engine/miniCourse';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { fullFx } from '../Moments';
import { Particles } from './particles';
import { Stage, type Pointer } from './Stage';
import { Hud, useCourse, type GameProps } from './common';
import { CLOTH, drawPatch, layPatch, pieceAt, type PatchView } from './patchArt';
import { playLater, playNow, stopLater, type Later } from './playClock';

const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const PETAL = ['#ffa8c5', '#ffe066', '#ffffff', '#b2f2bb', '#a5d8ff'];
/** 다 덮은 조각보를 보고 나서 다음 장으로 */
const NEXT_MS = 900;
/** 이만큼 움직이면 끄는 것, 아니면 톡 누른 것 */
const MOVE = 9;

export function PatchGame(p: GameProps) {
  const lv = p.st.s.level; const plan = patchPlan(lv); const list = patchOf(p.st.seed, lv, p.st.span);
  const score = useRef(0); const last = useRef(0); const at = useRef(0); const [, draw] = useState(0); const redraw = () => draw((x) => x + 1);
  const ps = useRef<Particles | null>(null); ps.current ??= new Particles(fullFx());
  const v = useRef<PatchView | null>(null);
  const open = (i: number, hung: PatchView['hung']): PatchView => ({ q: list[i], ps: startPieces(list[i]), sel: -1, drag: null, pop: list[i].cuts.map(() => -999), spin: list[i].cuts.map(() => -999), doneAt: 0, newAt: playNow(), hung, now: playNow() });
  v.current ??= open(0, []); const V = v.current;
  const c = useCourse(p, () => patchPack(score.current + (V.doneAt ? 0 : partScore(V.ps)), last.current, c.ms));
  const box = useRef({ w: 0, h: 0 }); const hold = useRef<{ i: number; x: number; y: number; moved: boolean; touch: boolean } | null>(null); const timer = useRef<Later | null>(null);
  useEffect(() => () => stopLater(timer.current), []);
  const live = () => c.running() && !V.doneAt;

  const set = (next: Piece[]) => { V.ps = next; };
  const change = (i: number, o: Partial<Piece>) => set(V.ps.map((s, k) => (k === i ? { ...s, ...o } : s)));
  const finish = () => {
    if (!isDone(V.q, V.ps)) return; const gain = doneScore(V.q, V.ps); score.current += gain; last.current = c.t(); V.doneAt = playNow(); V.sel = -1; V.drag = null; hold.current = null;
    S.quiltDone(); buzz([40, 30, 80]); const l = layPatch(box.current.w, box.current.h, V.q); const cx = l.bx + (V.q.w * l.u) / 2; const cy = l.by + (V.q.h * l.u) / 2;
    for (let i = 0; i < 4; i++) ps.current!.burst(cx + (i - 1.5) * l.u, cy, [...PETAL, ...V.q.cloth.map((k) => CLOTH[k][0])], 13, 250, { size: 7, ms: 1_200, gravity: 170, shard: i % 2 === 0 }); ps.current!.ring(cx, cy, '#ffe066', l.u * 2.6, 480); ps.current!.text(cx, cy, gain ? `한 장 완성! +${gain}` : '한 장 완성!', '#ffe066', 30, 1_100);
    redraw();
    timer.current = playLater(() => { const hung = [...V.hung, { q: V.q, ps: V.ps, at: playNow() }]; at.current++; if (at.current < list.length) { v.current = open(at.current, hung); S.unfold(); } else { V.hung = hung; V.ps = []; if (!c.sent.current) c.send(patchPack(score.current, last.current, c.ms)); } redraw(); }, NEXT_MS);
  };
  const turn = (i: number) => { if (!live() || i < 0 || !plan.turn || V.ps[i].lock || (V.ps[i].at && V.drag?.i !== i)) return; change(i, { rot: (V.ps[i].rot + 1) % 4 }); V.spin[i] = playNow(); S.flick(); buzz(10); aim(); redraw(); };
  const flip = (i: number) => { if (!live() || i < 0 || !plan.flip || V.ps[i].lock || (V.ps[i].at && V.drag?.i !== i)) return; const s = V.ps[i]; /* 보이는 모양을 그대로 좌우로 뒤집는다 */ change(i, { flip: !s.flip, rot: (4 - s.rot) % 4 }); S.flick(); buzz(10); aim(); redraw(); };
  const help = () => {
    if (!live()) return; const r = helpOne(V.q, V.ps); if (!r) return; set(r.pieces); V.pop[r.i] = playNow(); V.sel = -1; V.drag = null; hold.current = null; S.stitch(0); buzz(20);
    const l = layPatch(box.current.w, box.current.h, V.q); const s = r.pieces[r.i].at!; ps.current!.text(l.bx + (s.x + 0.6) * l.u, l.by + (s.y + 0.4) * l.u, '여기!', '#ffffff', 24, 700); finish(); redraw();
  };
  /** 끌고 있는 조각이 지금 붙을 자리 */
  const aim = () => { const d = V.drag; if (!d) return; const l = layPatch(box.current.w, box.current.h, V.q); const z = sizeOf(bitsOf(V.q, V.ps, d.i)); d.snap = snapTo(V.q, V.ps, d.i, (d.x - l.bx) / l.u - z.w / 2, (d.y - l.by) / l.u - z.h / 2); };

  const point = (e: Pointer, w: number, h: number) => {
    box.current = { w, h }; const l = layPatch(w, h, V.q); const H = hold.current;
    if (e.type === 'down') {
      if (!live() || H) return; const i = pieceAt(l, V.q, V.ps, e.x, e.y); if (i < 0) { V.sel = -1; redraw(); return; }
      if (V.ps[i].lock) { S.bad(); return; }
      hold.current = { i, x: e.x, y: e.y, moved: false, touch: e.touch }; V.sel = i; S.pickUp(); redraw(); return;
    }
    if (!H) return;
    if (e.type === 'move') {
      if (!live()) return; if (!H.moved && Math.hypot(e.x - H.x, e.y - H.y) < MOVE) return;
      if (!H.moved) { H.moved = true; if (V.ps[H.i].at) change(H.i, { at: null }); }
      // 손가락에 가려지지 않게 조금 위로
      V.drag = { i: H.i, x: e.x, y: e.y - (H.touch ? Math.min(64, l.u * 0.95) : 0), snap: null }; aim(); return;
    }
    hold.current = null; const d = V.drag; V.drag = null;
    if (!live()) { redraw(); return; }
    if (!H.moved) { if (V.ps[H.i].at) { change(H.i, { at: null }); S.flick(); } else turn(H.i); redraw(); return; }
    if (d?.snap) { change(H.i, { at: d.snap }); V.pop[H.i] = playNow(); const n = V.ps.filter((s) => s.at).length; S.stitch(n); buzz(18); const z = sizeOf(bitsOf(V.q, V.ps, H.i)); ps.current!.burst(l.bx + (d.snap.x + z.w / 2) * l.u, l.by + (d.snap.y + z.h / 2) * l.u, ['#ffffff', CLOTH[V.q.cloth[H.i]][1]], 9, 130, { size: 4, ms: 360 }); V.sel = -1; finish(); }
    else S.land();
    redraw();
  };
  const keys = useRef<(k: string) => void>(() => {}); keys.current = (k) => { if (k === 'r' || k === ' ') turn(V.sel); else if (k === 'f') flip(V.sel); };
  useEffect(() => { const f = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (k === 'r' || k === 'f' || k === ' ') { keys.current(k); e.preventDefault(); } }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  const run = c.running() && !V.doneAt; const can = run && V.sel >= 0 && !V.ps[V.sel]?.at;
  const tap = (f: () => void) => (e: Event) => { e.preventDefault(); f(); };
  return (
    <div class={`mini-box full pt${plan.flip ? ' flip' : ''}${plan.turn ? '' : ' plain'}`}>
      <Hud c={c} total={c.ms}>🧵 {score.current}점 <small>{V.hung.length}장</small></Hud>
      <Stage label="천 조각을 옮겨 빈 모양 덮기" class="patch" step={(dt) => { V.now = playNow(); ps.current!.step(dt); }} draw={(g, w, h) => { box.current = { w, h }; if (V.ps.length) drawPatch(g, w, h, V, ps.current!, mk); }} onPointer={point} />
      <div class="pt-row">
        {plan.turn && <button class="btn" disabled={!can} onPointerDown={tap(() => turn(V.sel))}>↻ 돌리기</button>}
        {plan.flip && <button class="btn" disabled={!can} onPointerDown={tap(() => flip(V.sel))}>⇋ 뒤집기</button>}
        <button class="btn pt-help" disabled={!run} onPointerDown={tap(help)}>💡 도와줘 <small>−{PT_POINT}</small></button>
      </div>
      <div class="hint pt-hint">{plan.turn ? '끌어서 놓고, 톡 누르면 돌아가요' : '끌어서 빈 곳에 놓아요. 돌릴 필요는 없어요'}</div>
    </div>
  );
}

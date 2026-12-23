// 🖍️ 그림 맞히기 화면. 그리는 사람은 새로 그은 만큼만 보내고(engine/mini/ink.ts), 보는 폰은 온 선을 부드럽게 이어 그린다.
// 낱말은 그리는 사람과 이미 맞힌 사람의 폰에만 온다 (priv.pic).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { CHOOSE_MS, GUESS_MAX, drawMs } from '../../engine/mini/draw';
import { COLORS, COLOR_NAMES, INK_MAX, LINES_MAX, LINE_MAX, inkPoints, ptsText, thin, type Line, type P } from '../../engine/mini/ink';
import { buzz, play } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { Avatar } from '../Avatar';
import { untilServer, useTick, type View } from './common';
import type { TableProps } from './Bell';
import { boxOf, drawLines, paper, type Box } from './drawArt';
import { isStopped } from './playClock';
import { Stage, fit, useFx, type Pointer } from './Stage';

export interface PicPriv { turn: number; words?: string[]; word?: string; near?: string }
/** 이번 판에 본 그림들 (이 폰에만). 결과 화면에서 다시 보여 준다 */
let album: { key: number; list: { seat: string; word: string; ink: string[] }[] } = { key: 0, list: [] };

/** 자판이 올라오면 화면을 남은 높이에 맞춘다: 그림과 답 쓰는 칸이 자판 위에 다 보이게 */
function useKeyboardRoom() {
  useEffect(() => {
    const v = window.visualViewport; const root = document.documentElement; if (!v) return; let full = Math.max(window.innerHeight, v.height); let wide = window.innerWidth;
    const fitIn = () => {
      if (window.innerWidth !== wide) { wide = window.innerWidth; full = 0; } full = Math.max(full, v.height);
      const typing = !!document.activeElement?.matches?.('.dw-ask input') && v.height < full - 110; root.classList.toggle('typing', typing);
      if (typing) { root.style.setProperty('--vvh', `${Math.round(v.height)}px`); root.style.setProperty('--vvt', `${Math.round(v.offsetTop)}px`); }
    };
    fitIn(); v.addEventListener('resize', fitIn); v.addEventListener('scroll', fitIn); document.addEventListener('focusin', fitIn); document.addEventListener('focusout', fitIn);
    return () => { v.removeEventListener('resize', fitIn); v.removeEventListener('scroll', fitIn); document.removeEventListener('focusin', fitIn); document.removeEventListener('focusout', fitIn); root.classList.remove('typing'); };
  }, []);
}

interface Mine extends Line { /** 보낸 점 수 (덜어 낸 뒤) */ sent: number; /** 아직 안 보낸 점 */ raw: P[] }
const COUNT = (l: Line[]) => l.reduce((n, x) => n + x.pts.length, 0);

export function DrawGame(p: TableProps & { priv?: PicPriv | null }) {
  const { st, me, players, names } = p; const { pic } = st; const fx = useFx(); useKeyboardRoom();
  const drawer = st.holder; const iDraw = drawer === me; const mine = iDraw && pic.step === 'draw' && !pic.auto; const pv = p.priv?.turn === pic.turn ? p.priv : null; const act = useRef(p.onAction); act.current = p.onAction;
  const ms = drawMs(st.s.level, pic.order.length); const total = pic.step === 'pick' ? CHOOSE_MS : ms; const left = Math.max(0, untilServer(st.deadline)); const sec = Math.ceil(left / 1000); useTick(250, true);
  const nm = (x: string) => (x === me ? '나' : names[x] ?? '?'); const iGot = pic.got[me] !== undefined; const stage = useRef<HTMLDivElement>(null);

  // ── 그리기 ──
  const lines = useRef<Mine[]>([]); const pen = useRef(false); const box = useRef<Box>({ x: 0, y: 0, s: 1 }); const since = useRef(0); const [tool, setTool] = useState({ c: 0, w: 0 }); const toolRef = useRef(tool); toolRef.current = tool; const [used, setUsed] = useState(0);
  // 내 차례가 열리면(새로고침했거나 대리에게서 돌려받았을 때도) 모두에게 보이는 그림에서 이어 그린다
  const start = useRef(pic.ink); start.current = pic.ink;
  useLayoutEffect(() => { if (!mine) { pen.current = false; return; } lines.current = inkPoints(start.current).map((l) => ({ ...l, sent: l.pts.length, raw: [] })); setUsed(start.current.join('').length); }, [mine, pic.turn]);
  const flush = () => {
    const l = lines.current[lines.current.length - 1]; if (!l || !l.raw.length) return; since.current = 0; const pts = thin(l.raw); l.raw = [];
    act.current({ type: 'ink', i: lines.current.length - 1, from: l.sent, h: `${l.c}${l.w}`, p: ptsText(pts) }); l.sent += pts.length; setUsed((v) => v + pts.length * 4 + (l.sent === pts.length ? 2 : 0));
  };
  const usedRef = useRef(used); usedRef.current = used; const full = used >= INK_MAX - 400;
  const mineRef = useRef(mine); mineRef.current = mine;
  const point = (q: Pointer) => {
    if (!mineRef.current || isStopped()) { pen.current = false; return; } const b = box.current; const v: P = [Math.max(0, Math.min(999, ((q.x - b.x) / b.s) * 1000)), Math.max(0, Math.min(999, ((q.y - b.y) / b.s) * 1000))];
    if (q.type === 'down') { if (pen.current) return; if (usedRef.current >= INK_MAX - 400 || lines.current.length >= LINES_MAX) { fx.say(stage.current, '잉크를 다 썼어요', '#ffe066', 24); return; } pen.current = true; lines.current.push({ ...toolRef.current, pts: [v], raw: [v], sent: 0 }); return; }
    if (!pen.current) return; const l = lines.current[lines.current.length - 1]; if (!l) return; const z = l.pts[l.pts.length - 1]; const far = Math.hypot(v[0] - z[0], v[1] - z[1]);
    if (q.type === 'move') { if (far < 7) return; l.pts.push(v); l.raw.push(v); if (l.sent * 4 + l.raw.length * 4 > LINE_MAX - 200) { flush(); pen.current = false; } return; }
    if (l.pts.length === 1) { const d: P = [Math.min(999, l.pts[0][0] + 3), l.pts[0][1]]; l.pts.push(d); l.raw.push(d); } pen.current = false; flush();
  };
  const cut = (i: number) => { if (!mine || !lines.current.length) return; pen.current = false; flush(); lines.current = lines.current.slice(0, i); act.current({ type: 'cut', i }); setUsed(lines.current.reduce((n, l) => n + 2 + l.sent * 4, 0)); S.flick(); buzz(10); };

  // ── 보기 ── 0.5초마다 뭉텅이로 오는 선을 손으로 긋는 것처럼 흘린다
  const seen = useMemo(() => inkPoints(pic.ink), [pic.ink.join('|')]); const seenRef = useRef(seen); seenRef.current = seen; const flow = useRef(COUNT(seen)); useEffect(() => { if (pic.step === 'pick') flow.current = 0; }, [pic.turn, pic.step]);
  const step = (dt: number) => { since.current += dt; if (mineRef.current) { if (since.current > 380) flush(); return; } const goal = COUNT(seenRef.current); flow.current = flow.current > goal ? goal : Math.min(goal, flow.current + Math.max(dt * 0.012, ((goal - flow.current) * dt) / 420)); };
  const draw = (g: CanvasRenderingContext2D, w: number, h: number) => {
    const b = boxOf(w, h); box.current = b; paper(g, b); g.save(); g.beginPath(); g.rect(b.x, b.y, b.s, b.s); g.clip();
    const tip = mineRef.current ? null : drawLines(g, b, seenRef.current, flow.current); if (mineRef.current) drawLines(g, b, lines.current); g.restore();
    if (tip && flow.current < COUNT(seenRef.current) - 0.5) { g.font = `${Math.max(18, b.s * 0.07)}px system-ui, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#000'; g.fillText('🖍️', tip[0], tip[1]); }
  };

  // ── 소리와 그림첩 ──
  const nGot = Object.keys(pic.got).length; const wasGot = useRef(nGot);
  useEffect(() => { if (nGot > wasGot.current && pic.step === 'draw') { if (iGot && !told.current) { told.current = true; S.clear(); buzz([30, 40, 60]); fx.say(stage.current, '정답!', '#8ce99a', 44); } else S.gotIt(); } wasGot.current = nGot; }, [nGot]);
  const told = useRef(iGot); useEffect(() => { told.current = iGot; if (pic.step === 'pick' && iDraw) { play('ding'); buzz([40, 30, 40]); } }, [pic.turn]);
  useEffect(() => { if (pic.step === 'draw') play('beep'); if (pic.step !== 'show') return; if (nGot) S.good(4); else S.giveUp(); if (album.key !== st.goAt) album = { key: st.goAt, list: [] }; album.list[pic.turn - 1] = { seat: drawer, word: pic.word, ink: pic.ink }; }, [pic.step, pic.turn]);
  useEffect(() => { if (pic.step === 'draw' && sec <= 5 && sec > 0 && !iGot) S.hurry(sec); }, [sec]);
  useEffect(() => { if (pv?.near) S.near(); }, [pv?.near]);

  // ── 답 ──
  const input = useRef<HTMLInputElement>(null);
  const submit = (e: Event) => { e.preventDefault(); const el = input.current; const text = el?.value.trim() ?? ''; if (!el || !text || isStopped()) return; act.current({ type: 'guess', text: text.slice(0, GUESS_MAX) }); play('tap'); el.value = ''; setTimeout(() => { if (el.value === text || text.endsWith(el.value)) el.value = ''; }, 0); };
  const said = pic.said.slice(-4); const canGuess = !iDraw && pic.step === 'draw' && !iGot; const word = pic.step === 'show' ? pic.word : pv?.word ?? ''; const face = players[drawer];
  return (
    <div class={`mini-box full dw${mine ? ' mine' : ''} ${pic.step}`}>
      <div class={`mh dw-hud${pic.step === 'draw' && sec <= 5 ? ' hurry' : ''}`}><div class="mh-row"><b class="mh-main">{face && <Avatar avatar={face.avatar} size={30} ring={face.color} />} {iDraw ? '내가 그려요' : nm(drawer)} <small>{pic.turn}/{pic.order.length}{pic.auto && st.proxy[drawer] ? ' 대리' : ''}</small></b><span class="mh-right">{pic.step === 'show' ? '정답!' : `${sec}초`}</span></div><i class="mh-bar" style={{ transform: `scaleX(${pic.step === 'show' ? 0 : Math.min(1, left / total)})` }} /></div>
      <div class="dw-top">
        {pic.step === 'pick' ? <div class="hint strong">{iDraw ? '무엇을 그릴까요?' : '낱말을 고르고 있어요…'}</div>
          : word ? <div class="dw-word know" aria-label={`낱말 ${word}`}>{word}</div>
            : <div class="dw-word" aria-label={`${[...pic.hint].filter((c) => c !== ' ').length}글자, 힌트 ${pic.hint}`}>{[...pic.hint].map((c, i) => <span key={i} class={c === '○' ? '' : 'on'}>{c === '○' ? '' : c}</span>)}</div>}
        {canGuess && <form class="mini-ask dw-ask" onSubmit={submit}><input ref={input} maxLength={GUESS_MAX} placeholder="무엇일까요?" aria-label="답 쓰기" autocomplete="off" autocapitalize="off" spellcheck={false} enterkeyhint="send" /><button class="btn primary" type="submit" onPointerDown={(e) => e.preventDefault()}>맞히기</button></form>}
        {canGuess && pv?.near && <div class="hint dw-near">「{pv.near}」 아까워요, 거의 맞았어요!</div>}
        {iDraw && pic.step === 'draw' && <div class="hint">{pic.auto ? '자리를 비워서 대신 그리고 있어요' : '글자와 숫자는 쓰지 않기!'}</div>}
      </div>
      <div class="dw-stage" ref={stage}>
        <Stage label={mine ? '그림 그리는 곳' : '그림'} class="draw" step={step} draw={draw} onPointer={point}>
          {pic.step === 'draw' && said.length > 0 && <ul class="dw-said" aria-live="polite">{said.map((s) => <li key={s.n}><b style={{ color: players[s.seat]?.color }}>{nm(s.seat)}</b> {s.text}</li>)}</ul>}
          {nGot > 0 && pic.step === 'draw' && <ul class="dw-got">{Object.keys(pic.got).map((x) => <li key={x}>✅ {nm(x)}</li>)}</ul>}
        </Stage>
        {pic.step === 'pick' && <div class="dw-over">{iDraw ? (pv?.words ?? []).map((w, i) => <button key={w} class="btn big primary" onClick={() => { play('tap'); act.current({ type: 'choose', i }); }}>{w}</button>) : face && <><Avatar avatar={face.avatar} size={84} ring={face.color} /><b>다음은 {nm(drawer)} 차례</b></>}</div>}
        {pic.step === 'show' && <div class="dw-show" role="status"><b>정답은 <em>{pic.word}</em></b><ol>{st.participants.filter((x) => pic.gain[x]).sort((a, b) => pic.gain[b] - pic.gain[a]).slice(0, 5).map((x) => <li key={x}><span>{x === drawer ? '🖍️' : '✅'} {nm(x)}</span><i>+{pic.gain[x]}</i></li>)}</ol>{!nGot && <span>아무도 못 맞혔어요</span>}</div>}
      </div>
      {mine && <div class="dw-tools">
        <div class="dw-colors" role="group" aria-label="색 고르기">{COLORS.map((c, i) => <button key={c} class={`dw-color${tool.c === i ? ' on' : ''}`} style={{ background: c }} aria-label={COLOR_NAMES[i]} aria-pressed={tool.c === i} onPointerDown={(e) => { e.preventDefault(); setTool((v) => ({ ...v, c: i })); S.pickUp(); }} />)}</div>
        <div class="dw-acts">
          <button class="btn" aria-label={tool.w ? '얇게' : '굵게'} aria-pressed={tool.w === 1} onPointerDown={(e) => { e.preventDefault(); setTool((v) => ({ ...v, w: v.w ? 0 : 1 })); S.pickUp(); }}><i class={`dw-dot w${tool.w}`} style={{ background: COLORS[tool.c] }} /> {tool.w ? '굵게' : '얇게'}</button>
          <button class="btn" onPointerDown={(e) => { e.preventDefault(); cut(lines.current.length - 1); }}>↩ 되돌리기</button>
          <button class="btn" onPointerDown={(e) => { e.preventDefault(); cut(0); }}>🗑 모두</button>
        </div>
        <i class={`dw-ink${full ? ' low' : ''}`} aria-label={`남은 잉크 ${Math.max(0, Math.round((1 - used / INK_MAX) * 100))}퍼센트`}><i style={{ transform: `scaleX(${Math.max(0, 1 - used / INK_MAX)})` }} /></i>
      </div>}
      {fx.layer}
    </div>
  );
}

function Thumb(props: { ink: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = ref.current; const g = c?.getContext?.('2d'); if (!c || !g) return; const { w, h, k } = fit(c); g.setTransform(k, 0, 0, k, 0, 0); const b = boxOf(w, h); paper(g, b); drawLines(g, b, inkPoints(props.ink)); }, []);
  return <canvas ref={ref} aria-hidden="true" />;
}
/** 결과 화면: 오늘의 그림들 (이 폰이 본 것만) */
export function DrawAlbum(p: { st: View; names: Record<string, string>; me: string }) {
  if (album.key !== p.st.goAt) return null; const list = album.list.filter(Boolean); if (!list.length) return null;
  return <div class={`dw-album n${Math.min(4, list.length)}`}>{list.map((x, i) => <figure key={i}><Thumb ink={x.ink} /><figcaption><b>{x.word}</b> <small>{x.seat === p.me ? '내' : p.names[x.seat] ?? '?'} 그림</small></figcaption></figure>)}</div>;
}

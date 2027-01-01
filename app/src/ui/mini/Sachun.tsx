// 🎴 화투 사천성 화면. 셈은 engine/mini/sachun.ts, 그림은 섯다 · 고스톱의 우리 화투(hwatuArt.ts)를 그대로 쓴다.
// 패는 저마다 하나뿐이라 번호로 알아본다: 자리가 바뀌면(내려오기 · 섞기) 미끄러져 간다.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { monthOf } from '../../engine/gostopMath';
import { SC_COMBO_MS, SC_HINT, SC_NEXT_MS, helpSachun, nextSachun, sachunPack, startSachun, tapTile, type ScRun } from '../../engine/mini/sachun';
import { sachunOf } from '../../engine/miniCourse';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { goFace } from '../hwatuArt';
import { Hud, useCourse, type GameProps } from './common';
import { playLater, stopLater, type Later } from './playClock';
import { useFx } from './Stage';

/** 사라지는 길과 두 장을 보여 주는 시간 */
const GHOST_MS = 460;
/** 판 둘레에 비워 두는 만큼 (칸): 바깥으로 돌아가는 길이 여기로 지나간다 */
const RIM = 0.42;
interface Size { tw: number; th: number }
/** 칸 크기. 화투보다 낮고 넓어질 수 있다 (가로로 눕힌 폰) */
export function tileSize(W: number, H: number, w: number, h: number): Size {
  const cw = W / (w + RIM * 2); const ch = H / (h + RIM * 2); const th = Math.min(ch, (cw * 94) / 60); return { tw: Math.floor(Math.min(cw, th * 1.35)), th: Math.floor(th) };
}
/** 화투 한 장. 조금 낮으면 아래를 자르고, 더 낮고 넓은 칸이면 달 숫자를 왼쪽에 크게 · 화투를 오른쪽에 통째로 */
function Tile(props: { card: number; ratio: number }) {
  const { card, ratio } = props; const W = Math.round(94 / ratio); const low = ratio < 0.9;
  const html = useMemo(() => {
    if (!low) return { __html: goFace(card, true) };
    const m = monthOf(card); const side = W - 60; const size = Math.min(58, Math.round(side * (m >= 10 ? 0.84 : 1.2)));
    return { __html: `<rect width="${W}" height="94" fill="#a5281e"/><text x="${side / 2 + 1}" y="${47 + size * 0.36}" font-size="${size}" font-weight="900" text-anchor="middle" fill="#fff">${m}</text><g transform="translate(${side} 0)">${goFace(card)}</g>` };
  }, [card, low, W]);
  return <svg viewBox={low ? `0 0 ${W} 94` : `0 0 60 ${Math.min(94, Math.round(60 * ratio * 10) / 10)}`} preserveAspectRatio={low ? 'xMidYMid meet' : 'xMidYMin slice'} aria-hidden="true" dangerouslySetInnerHTML={html} />;
}

export function SachunGame(p: GameProps) {
  const lv = p.st.s.level; const seed = p.st.seed; const set = sachunOf(seed, lv, p.st.span); const run = useRef<ScRun>(null as never); run.current ??= startSachun(set); const R = run.current;
  const [, draw] = useState(0); const redraw = () => draw((x) => x + 1); const fx = useFx(); const area = useRef<HTMLDivElement>(null); const later = useRef<Later[]>([]); const [size, setSize] = useState({ W: 340, H: 420 });
  /** 사라지는 중인 짝 · 도와줘가 알려 준 짝 · 막힌 짝 · 다 비우고 새 판을 기다리는 중 */
  const ghosts = useRef<{ id: number; a: number; b: number; cards: [number, number]; path: [number, number][] }[]>([]); const ids = useRef(0); const help = useRef<number[]>([]); const [blocked, setBlocked] = useState<number[]>([]); const busy = useRef(false); const [note, setNote] = useState('');
  const c = useCourse(p, () => sachunPack(R.score, R.last, c.ms)); const after = (ms: number, f: () => void) => { later.current.push(playLater(f, ms)); };
  useEffect(() => () => { later.current.forEach(stopLater); }, []);
  useLayoutEffect(() => {
    const el = area.current; if (!el) return; const look = () => { const b = el.getBoundingClientRect(); if (b.width > 0 && b.height > 0) setSize((o) => (Math.abs(o.W - b.width) < 1 && Math.abs(o.H - b.height) < 1 ? o : { W: b.width, H: b.height })); };
    look(); if (typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(look); ro.observe(el); return () => ro.disconnect();
  }, []);
  const B = set[Math.min(R.k, set.length - 1)]; const { w, h } = B; const { tw, th } = tileSize(size.W, size.H, w, h); const x0 = (size.W - tw * w) / 2; const y0 = (size.H - th * h) / 2;
  const left = (i: number) => x0 + (i % w) * tw; const top = (i: number) => y0 + Math.floor(i / w) * th;
  /** 길의 꺾이는 곳. 바깥 길은 가장자리에 붙인다 */
  const px = ([x, y]: [number, number]) => [x < 0 ? x0 - tw * RIM * 0.6 : x >= w ? x0 + tw * (w + RIM * 0.6) : x0 + (x + 0.5) * tw, y < 0 ? y0 - th * RIM * 0.5 : y >= h ? y0 + th * (h + RIM * 0.5) : y0 + (y + 0.5) * th];
  const at = (card: number) => area.current?.querySelector(`[data-card="${card}"]`);

  const press = (card: number) => {
    const i = R.tiles.indexOf(card); if (!c.running() || busy.current || i < 0) return; const other = R.up >= 0 ? R.tiles[R.up] : -1;
    for (const e of tapTile(set, R, seed, i, c.t())) {
      if (e.type === 'up') { S.card(); buzz(8); setBlocked([]); }
      else if (e.type === 'down') S.pickUp();
      else if (e.type === 'blocked') { S.bad(); buzz(25); setBlocked([other, card]); setNote('같은 달이지만 길이 막혔어요'); }
      else if (e.type === 'match') {
        const id = ++ids.current; ghosts.current.push({ id, a: e.a, b: e.b, cards: e.cards, path: e.path }); after(GHOST_MS, () => { ghosts.current = ghosts.current.filter((g) => g.id !== id); redraw(); });
        S.good(e.combo); S.clack(50); buzz(18); fx.ok(at(card), e.combo); fx.say(at(card), `+${e.gain}`, '#ffe066', 24); help.current = []; setBlocked([]); setNote(e.combo >= 2 ? `${e.combo}번 연속!` : '');
      } else if (e.type === 'mix') { busy.current = true; after(320, () => { S.toss(); setNote('막혀서 남은 패를 섞었어요!'); busy.current = false; redraw(); }); }
      else if (e.type === 'clear') { busy.current = true; after(260, () => { S.quiltDone(); buzz([40, 30, 80]); fx.say(area.current, '다 비웠다! +30', '#ffe066', 32); }); after(260 + SC_NEXT_MS, () => { busy.current = false; setNote(''); if (nextSachun(set, R)) S.unfold(); else if (!c.sent.current) c.send(sachunPack(R.score, R.last, c.ms)); redraw(); }); }
    }
    redraw();
  };
  const ask = () => { if (!c.running() || busy.current) return; const m = helpSachun(set, R); if (!m) return; help.current = m.map((i) => R.tiles[i]); S.shieldOn(); setBlocked([]); setNote(`반짝이는 두 장이에요 (−${SC_HINT}점)`); redraw(); };
  const over = c.done || R.k >= set.length; const rest = R.tiles.filter((x) => x >= 0).length; const warm = R.combo >= 1 && c.running() && c.t() - R.last < SC_COMBO_MS;
  const line = over ? `${R.found}쌍을 없앴어요` : note || (R.up >= 0 ? `${monthOf(R.tiles[R.up])}월은 또 어디 있을까요?` : '왼쪽 위 숫자가 같은 두 장을 이어요');
  // 번호 순서로 놓는다: 패가 자리를 옮겨도 화면 요소의 순서는 그대로라 매끄럽게 움직인다
  const onBoard = R.k < set.length ? R.tiles.flatMap((card, i) => (card >= 0 ? [{ card, i }] : [])).sort((a, b) => a.card - b.card) : [];
  const ratio = th / tw; const box = (i: number) => ({ left: `${left(i)}px`, top: `${top(i)}px`, width: `${tw}px`, height: `${th}px` });
  return (
    <div class="mini-box full sc">
      <Hud c={c} total={c.ms}>🎴 {R.score}점 <small>{Math.min(R.k + 1, set.length)}번째 판 · {rest}장</small></Hud>
      <div class={`sc-area${over ? ' over' : ''}`} ref={area}>
        {onBoard.map(({ card, i }) => (
          <button key={`${R.k}:${card}`} data-card={card} class={`sc-tile${R.up === i ? ' up' : ''}${help.current.includes(card) ? ' help' : ''}${blocked.includes(card) ? ' no' : ''}`} style={box(i)} disabled={over} aria-pressed={R.up === i} aria-label={`${monthOf(card)}월 화투`}
            onPointerDown={(e) => { e.preventDefault(); press(card); }} onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(card); } }}><Tile card={card} ratio={ratio} /></button>
        ))}
        {ghosts.current.map((g) => <div key={`g${g.id}`} class="sc-ghost" aria-hidden="true">{[g.a, g.b].map((i, k) => <span key={k} class="sc-tile" style={box(i)}><Tile card={g.cards[k]} ratio={ratio} /></span>)}<svg class="sc-path" width={size.W} height={size.H}><polyline points={g.path.map((q) => px(q).join(',')).join(' ')} /><polyline class="in" points={g.path.map((q) => px(q).join(',')).join(' ')} /></svg></div>)}
      </div>
      <div class="sc-foot"><div class={`hint strong sc-line${warm ? ' warm' : ''}`}>{line}</div><button class="btn sc-help" disabled={over || !c.running()} onClick={ask}>💡 도와줘<small>−{SC_HINT}점</small></button></div>
      {fx.layer}
    </div>
  );
}

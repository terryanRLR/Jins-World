// 🃏 같은 그림 찾기 화면. 셈은 engine/mini/pairs.ts. 그림은 「그림 맞히기」의 우리 그림(doodles.ts)을 카드에 얹는다.
// 틀린 둘은 잠깐 보였다 덮이지만, 다음 카드를 누르면 기다리지 않고 바로 덮인다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { DOODLES } from '../../engine/mini/doodles';
import { COLORS } from '../../engine/mini/ink';
import { PR_MISS_MS, PR_NEXT_MS, flipCard, nextBoard, pairPack, pairPlan, startPairs, type Card, type PairRun } from '../../engine/mini/pairs';
import { pairsOf } from '../../engine/miniCourse';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { Hud, useCourse, type GameProps } from './common';
import { playLater, stopLater, type Later } from './playClock';
import { useFx } from './Stage';

/** 색만 다른 쌍둥이 그림: 빨강 → 파랑, 초록 → 보라 … (빨강과 초록을 가려 보기 어려운 가족도 알아보게) */
const TWIN = [5, 5, 6, 6, 6, 2, 3, 5];
const PATHS = new Map<string, { c: number; d: string }[]>();
const pathsOf = (pic: string) => { let v = PATHS.get(pic); if (!v) { v = (DOODLES[pic] ?? []).map(([c, pts]) => ({ c, d: pts.map(([x, y], i) => `${i ? 'L' : 'M'}${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`).join('') })); PATHS.set(pic, v); } return v; };
export function PicCard(props: { card: Card }) {
  const { pic, hue } = props.card;
  return <svg viewBox="-4 -4 108 108" aria-hidden="true">{pathsOf(pic).map((s, i) => <path key={i} d={s.d} fill="none" stroke={COLORS[hue ? TWIN[s.c] : s.c]} stroke-width="6" stroke-linecap="round" stroke-linejoin="round" />)}</svg>;
}

export function PairsGame(p: GameProps) {
  const lv = p.st.s.level; const set = pairsOf(p.st.seed, lv, p.st.span); const plan = pairPlan(lv); const run = useRef<PairRun>(null as never); run.current ??= startPairs(set); const R = run.current;
  const [, draw] = useState(0); const redraw = () => draw((x) => x + 1); const fx = useFx(); const grid = useRef<HTMLDivElement>(null); const later = useRef<Later[]>([]); const all = useRef(false);
  /** 틀려서 잠깐 보이는 둘 · 판이 바뀌는 중 · 방금 틀렸나 */
  const miss = useRef<[number, number] | null>(null); const busy = useRef(true); const missLater = useRef<Later | null>(null); const [combo, setCombo] = useState(0);
  const c = useCourse(p, () => pairPack(R.score, R.last, c.ms)); const after = (ms: number, f: () => void) => { const h = playLater(f, ms); later.current.push(h); return h; };
  const at = (i: number) => grid.current?.children[i];
  /** 새 판: 잠깐 다 보여 주고 덮는다 */
  const open = () => {
    if (p.st.tw === 'blind') { busy.current = false; miss.current = null; S.unfold(); redraw(); return; } // 돌발 규칙 「안 보여 줘요」
    busy.current = true; all.current = true; miss.current = null; S.unfold(); redraw(); after(set[R.k].show, () => { all.current = false; S.flick(); redraw(); after(260, () => { busy.current = false; redraw(); }); }); };
  const began = useRef(false); const live = c.running(); useEffect(() => { if (live && !began.current) { began.current = true; open(); } }, [live]);
  useEffect(() => () => { later.current.forEach(stopLater); }, []);
  const cover = () => { if (missLater.current) stopLater(missLater.current); missLater.current = null; miss.current = null; };

  const press = (i: number) => {
    if (!c.running() || busy.current || R.gone[i] || miss.current?.includes(i)) return; if (miss.current) cover(); const ev = flipCard(set, R, i, c.t()); if (!ev.length) return; S.card(); buzz(8);
    for (const e of ev) {
      if (e.type === 'match') { const [a, b] = [e.a, e.b]; setCombo(e.combo); after(150, () => { S.good(e.combo); fx.ok(at(a), e.combo); fx.ok(at(b), 0); fx.say(at(b), `+${e.gain}`, '#ffe066', 24); buzz(20); }); }
      else if (e.type === 'miss') { miss.current = [e.a, e.b]; setCombo(0); after(220, () => S.land()); missLater.current = after(PR_MISS_MS, () => { missLater.current = null; miss.current = null; S.flick(); redraw(); }); }
      else if (e.type === 'swap') trade(e.a, e.b);
      else if (e.type === 'clear') { busy.current = true; after(280, () => { S.quiltDone(); buzz([40, 30, 80]); fx.say(grid.current, '다 찾았다! +20', '#ffe066', 32); }); after(280 + PR_NEXT_MS, () => { if (nextBoard(set, R)) open(); else { if (!c.sent.current) c.send(pairPack(R.score, R.last, c.ms)); redraw(); } }); }
    }
    redraw();
  };
  /** 어려움: 두 장이 자리를 바꾸는 것을 눈으로 따라갈 수 있게 천천히 */
  const trade = (a: number, b: number) => {
    busy.current = true; after(320, () => {
      const A = at(a) as HTMLElement | undefined; const B = at(b) as HTMLElement | undefined; const p0 = A?.getBoundingClientRect(); const p1 = B?.getBoundingClientRect(); S.hop();
      // 카드는 벌써 바뀌어 있다: 서로의 자리에서 제자리로 온다
      if (A && B && p0 && p1) { const dx = p1.left - p0.left; const dy = p1.top - p0.top; const o = { duration: 420, easing: 'ease-in-out' }; A.classList.add('move'); B.classList.add('move'); A.animate([{ transform: `translate(${dx}px, ${dy}px) scale(1.08)` }, { transform: 'none' }], o); B.animate([{ transform: `translate(${-dx}px, ${-dy}px) scale(1.08)` }, { transform: 'none' }], o); }
      after(440, () => { A?.classList.remove('move'); B?.classList.remove('move'); busy.current = false; });
    });
  };
  const b = set[Math.min(R.k, set.length - 1)]; const over = c.done || R.k >= set.length; const faceUp = (i: number) => all.current || R.gone[i] || R.up === i || !!miss.current?.includes(i);
  const line = over ? `${R.found}쌍을 찾았어요` : all.current ? '잘 외워요!' : miss.current ? '앗, 다른 그림이에요' : R.up >= 0 ? '짝은 어디 있을까요?' : combo >= 2 ? `${combo}번 이어서 맞혔어요!` : plan.swap ? '색까지 같아야 짝이에요' : '카드 둘을 뒤집어요';
  return (
    <div class="mini-box full pr">
      <Hud c={c} total={c.ms}>🃏 {R.score}점 <small>{R.found}쌍 · {Math.min(R.k + 1, set.length)}번째 판</small></Hud>
      <div class={`pr-grid${over ? ' over' : ''}`} ref={grid} key={R.k} style={{ '--w': b.w, '--h': b.h }}>
        {(R.k < set.length ? R.cards : []).map((card, i) => { const up = faceUp(i); return (
          <button key={i} class={`pr-card${up ? ' up' : ''}${R.gone[i] ? ' gone' : ''}${miss.current?.includes(i) ? ' miss' : ''}`} disabled={R.gone[i] || over} aria-label={up ? `${card.pic}${card.hue ? ' (다른 색)' : ''}` : `${i + 1}번 카드`} onPointerDown={(e) => { e.preventDefault(); press(i); }} onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(i); } }}>
            <span class="pr-in"><span class="pr-back" /><span class="pr-face">{up && <PicCard card={card} />}</span></span>
          </button>); })}
      </div>
      <div class="hint strong pr-line">{line}</div>
      {fx.layer}
    </div>
  );
}

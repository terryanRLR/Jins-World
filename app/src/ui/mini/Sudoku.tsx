// 🔲 꼬마 스도쿠 화면: 빈칸을 고르고 아래 숫자를 누른다. 맞히면 다음 빈칸으로 저절로 간다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { SK_LOCK_MS, SK_MS, SK_POINT } from '../../engine/mini/sudoku';
import { sudokuOf } from '../../engine/miniCourse';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { useFx } from './Stage';
import { Hud, useCourse, type GameProps } from './common';
import { playLater, playNow, stopLater, type Later } from './playClock';

const NEXT_MS = 700;

export function SudokuGame(p: GameProps) {
  const lv = p.st.s.level; const list = sudokuOf(p.st.seed, lv);
  const score = useRef(0); const lock = useRef(0); const combo = useRef(0);
  const c = useCourse(p, () => score.current);
  const [k, setK] = useState(0); const q = list[k];
  const [cells, setCells] = useState<number[]>(() => [...(q?.given ?? [])]);
  const [sel, setSel] = useState(() => (q ? q.given.indexOf(0) : -1));
  const [wrong, setWrong] = useState<{ i: number; v: number } | null>(null); const [won, setWon] = useState(false);
  const fx = useFx(); const board = useRef<HTMLDivElement>(null); const timers = useRef<Later[]>([]);
  useEffect(() => () => timers.current.forEach(stopLater), []);
  const run = c.running() && !!q && !won;

  const put = (v: number) => {
    if (!c.running() || !q || won || sel < 0 || cells[sel] || playNow() < lock.current) return;
    const at = board.current?.children[sel];
    if (q.answer[sel] !== v) {
      score.current = Math.max(0, score.current - SK_POINT.wrong); combo.current = 0; lock.current = playNow() + SK_LOCK_MS;
      setWrong({ i: sel, v }); S.bad(); buzz(40); fx.bad(at); timers.current.push(playLater(() => setWrong(null), SK_LOCK_MS)); return;
    }
    const next = [...cells]; next[sel] = v; score.current += SK_POINT.cell; combo.current++; S.good(combo.current - 1); fx.ok(at, combo.current % 5 === 0 ? combo.current : 0); setCells(next);
    const left = next.flatMap((x, i) => (x ? [] : [i]));
    if (left.length) { setSel(left.find((i) => i > sel) ?? left[0]); return; }
    score.current += SK_POINT.clear; setWon(true); setSel(-1); S.clear(); buzz(60); fx.say(board.current, `한 판 완성! +${SK_POINT.clear}`, '#ffe066', 34);
    timers.current.push(playLater(() => { const n = list[k + 1]; setK(k + 1); setWon(false); if (n) { setCells([...n.given]); setSel(n.given.indexOf(0)); } }, NEXT_MS));
  };
  const putNow = useRef(put); putNow.current = put;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (/^[1-6]$/.test(e.key)) { putNow.current(Number(e.key)); return; }
      const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -(q?.n ?? 4), ArrowDown: q?.n ?? 4 }[e.key]; if (!d || !q) return;
      e.preventDefault(); setSel((s) => { const t = p.st.tw === 'flip' ? s - d : s + d; return t < 0 || t >= q.n * q.n ? s : t; });
    };
    window.addEventListener('keydown', down); return () => window.removeEventListener('keydown', down);
  }, [q]);

  if (!q) return <div class="mini-box full"><Hud c={c} total={SK_MS[lv]}>🔲 {score.current}점</Hud><div class="mt-board">다 풀었어요! 대단해요</div>{fx.layer}</div>;
  const { n, bw, bh } = q; const near = (i: number) => sel >= 0 && (Math.floor(i / n) === Math.floor(sel / n) || i % n === sel % n || (Math.floor(i / n / bh) === Math.floor(sel / n / bh) && Math.floor((i % n) / bw) === Math.floor((sel % n) / bw)));
  const same = sel >= 0 ? cells[sel] : 0;
  return (
    <div class="mini-box full sk">
      <Hud c={c} total={SK_MS[lv]}>🔲 {score.current}점 <small>{k + 1}판째</small></Hud>
      <div class="sk-wrap"><div ref={board} class={`sk-board n${n}${won ? ' won' : ''}`} style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
        {q.given.map((g, i) => {
          const v = wrong?.i === i ? wrong.v : cells[i]; const row = Math.floor(i / n); const col = i % n;
          return (
            <button key={`${k}:${i}`} class={`sk-cell${g ? ' given' : ''}${v ? ` d${v}` : ''}${i === sel ? ' sel' : near(i) ? ' near' : ''}${same && v === same ? ' same' : ''}${wrong?.i === i ? ' wrong' : ''}${col % bw === bw - 1 && col < n - 1 ? ' br' : ''}${row % bh === bh - 1 && row < n - 1 ? ' bb2' : ''}`}
              aria-label={`${row + 1}줄 ${col + 1}칸 ${v || '빈칸'}`} onPointerDown={(e) => { e.preventDefault(); if (run) { setSel(i); S.pickUp(); } }}>{c.t() >= 0 && v ? v : ''}</button>
          );
        })}
      </div></div>
      <div class={`sk-pad n${n}`} style={{ '--n': n }}>{Array.from({ length: n }, (_, i) => i + 1).map((v) => <button key={v} class={`btn sk-num d${v}`} disabled={!run || cells.filter((x) => x === v).length === n} onPointerDown={(e) => { e.preventDefault(); put(v); }}>{v}</button>)}</div>
      <div class="hint">{wrong ? '❌ 그 숫자가 아니에요' : '빈칸을 누르고 아래 숫자를 눌러요'}</div>
      {fx.layer}
    </div>
  );
}

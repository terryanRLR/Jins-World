// 머리와 손이 빨라야 하는 버튼 게임들: ⏱ 스톱워치 · 🔢 숫자 터치 · 🎨 색깔 함정 · 🔍 다른 하나 찾기 · 🧮 암산 레이스
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  COLOR_HEX, COLOR_NAME, ODD_LOCK_MS, STOP_NONE, askMs, TOUCH_UNFINISHED, colorAnswer, colorScore, colorsOf,
  layoutOf, oddColor, oddOf, quizzesOf, stopShow, targetOf, touchFaces, touchMs, touchN, touchSide, type OddItem,
} from '../../engine/miniCourse';
import { quizAnswer, quizText } from '../../engine/miniMath';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { useFx } from './Stage';
import { Hud, useCourse, useTick, type Course, type GameProps } from './common';
import { playLater, playNow, stopLater } from './playClock';

const el = (e: Event) => e.currentTarget as HTMLElement;
const secs = (ms: number, d = 2) => (ms / 1000).toFixed(d);

// ── ⏱ 스톱워치 ──
function Dial(props: { ms: number; hide: boolean; target: number; stopped: boolean }) {
  const a = ((props.ms % 10_000) / 10_000) * 360; const ta = ((props.target % 10_000) / 10_000) * 360;
  return (
    <svg class={`sw-dial${props.hide ? ' hide' : ''}`} viewBox="0 0 200 214" aria-hidden="true">
      <rect x="88" y="2" width="24" height="16" rx="5" fill="#ced4da" /><rect x="152" y="26" width="18" height="12" rx="4" fill="#adb5bd" transform="rotate(42 161 32)" />
      <circle cx="100" cy="114" r="96" fill="#495057" /><circle cx="100" cy="114" r="88" fill="#f8f9fa" />
      {Array.from({ length: 50 }, (_, i) => <line key={i} x1="100" y1={i % 5 ? 34 : 31} x2="100" y2={i % 5 ? 39 : 45} stroke={i % 5 ? '#adb5bd' : '#343a40'} stroke-width={i % 5 ? 1.6 : 4} transform={`rotate(${i * 7.2} 100 114)`} />)}
      {Array.from({ length: 10 }, (_, i) => { const q = (i * 36 * Math.PI) / 180; return <text key={i} x={100 + Math.sin(q) * 55} y={121 - Math.cos(q) * 55} text-anchor="middle" font-size="19" font-weight="800" fill="#343a40">{i}</text>; })}
      <path d="M100 24 l-9 -13 h18z" fill="#f08c00" transform={`rotate(${ta} 100 114)`} />
      <g class="sw-hand" transform={`rotate(${a} 100 114)`}><line x1="100" y1="132" x2="100" y2="38" stroke="#e03131" stroke-width="5" stroke-linecap="round" /></g>
      <circle cx="100" cy="114" r="9" fill="#e03131" />
      <g class="sw-fog"><circle cx="100" cy="114" r="88" fill="#343a40" /><text x="100" y="142" text-anchor="middle" font-size="84" font-weight="900" fill="#ffe066">?</text></g>
      {props.stopped && <circle cx="100" cy="114" r="92" fill="none" stroke="#ffe066" stroke-width="6" />}
    </svg>
  );
}
export function Stopwatch(p: GameProps) {
  const target = targetOf(p.st.seed, p.st.s.level); const show = p.st.tw === 'blind' ? 0 : stopShow(p.st.s.level);
  const c = useCourse(p, () => STOP_NONE);
  const [at, setAt] = useState<number | null>(null);
  const fx = useFx(); const face = useRef<HTMLDivElement>(null);
  useTick(33, at === null && !c.done);
  const t = at ?? Math.max(0, c.t());
  const hide = at === null && t >= show;
  const beat = Math.floor(t / 500);
  // 숫자가 보이는 동안만 똑딱 (가려진 뒤에는 소리로 셀 수 없게)
  useEffect(() => { if (c.running() && at === null && !hide && beat > 0) S.tock(beat); }, [beat]);
  const stop = (e: Event) => {
    e.preventDefault();
    if (!c.running()) return;
    const v = c.t(); const off = Math.abs(v - target);
    setAt(v); buzz(30); S.stopped(off); c.send(off);
    if (off < 500) fx.ok(face.current, off < 150 ? 12 : 0);
    fx.say(face.current, off < 60 ? '소름!' : off < 150 ? '완벽해!' : off < 500 ? '아깝다!' : v < target ? '빨랐어요' : '늦었어요', off < 500 ? '#ffe066' : '#ffffff', 42);
  };
  return (
    <div class="mini-box full">
      <div class="sw-target">목표 <b class="mini-target">{secs(target, 1)}초</b></div>
      <div class="sw-face" ref={face}><Dial ms={t} hide={hide} target={target} stopped={at !== null} /><b class="sw-num">{hide ? '?.??' : secs(t)}</b></div>
      <div class="hint">{at !== null ? `${secs(Math.abs(at - target))}초 차이!` : c.done ? '끝! 결과를 기다려요' : t === 0 ? '곧 시작!' : hide ? '마음속으로 세어요…' : `${secs(show, 1)}초 뒤에 가려져요`}</div>
      <button class="btn primary huge mini-tap" onPointerDown={stop} disabled={!c.running()}>✋ 멈춰!</button>
      {fx.layer}
    </div>
  );
}

// ── 🔢 숫자 터치 ──
export function Touch(p: GameProps) {
  const lv = p.st.s.level; const N = touchN(lv); const list = layoutOf(p.st.seed, lv);
  const faces = touchFaces(p.st.seed, lv); const color = (n: number) => { const { c } = faces[n - 1]; return c === undefined ? '' : c ? ' blue' : ' red'; };
  const next = useRef(1); const [, draw] = useState(0); const [miss, setMiss] = useState(0); const [time, setTime] = useState<number | null>(null);
  const c = useCourse(p, () => TOUCH_UNFINISHED + (N - (next.current - 1)));
  const fx = useFx(); const run = c.running();
  const tap = (n: number) => (e: Event) => {
    e.preventDefault();
    if (!c.running()) return;
    if (n !== next.current) { setMiss(n); S.bad(); fx.bad(el(e)); buzz(20); return; }
    setMiss(0); S.good(Math.floor((n * 15) / N)); fx.ok(el(e), n % 5 === 0 ? n / 5 : 0); next.current = n + 1; draw((x) => x + 1);
    if (n === N) { const ms = c.t(); setTime(ms); S.clear(); fx.say(el(e).parentElement, '다 눌렀다!', '#ffe066', 44); c.send(ms); }
  };
  return (
    <div class="mini-box full">
      <Hud c={c} total={touchMs(lv)}>{time !== null ? `${secs(time, 1)}초 만에!` : c.done ? `${next.current - 1}칸까지` : <>다음 <em class={`tc${color(next.current)}`}>{faces[next.current - 1]?.text}</em></>}</Hud>
      <div class={`mini-grid5 side${touchSide(lv)}`} style={{ gridTemplateColumns: `repeat(${touchSide(lv)}, 1fr)` }}>
        {list.map((n) => (
          <button key={n} class={`mini-num${color(n)}${n < next.current ? ' done' : ''}${miss === n ? ' miss' : ''}`} style={{ '--h': (n * 360) / N }} onPointerDown={tap(n)} disabled={!run || n < next.current}
            aria-label={`${faces[n - 1].c === undefined ? '' : faces[n - 1].c ? '파랑 ' : '빨강 '}${faces[n - 1].text}`}>
            {run || c.done ? (faces[n - 1].size ? <span class="wild" style={{ fontSize: `${faces[n - 1].size}em`, transform: `rotate(${faces[n - 1].turn}deg)` }}>{faces[n - 1].text}</span> : faces[n - 1].text) : ''}</button>
        ))}
      </div>
      {fx.layer}
    </div>
  );
}

/** 목숨제에서는 틀리면 점수 대신 하트를 잃는다 */
const tally = (l: boolean[], life: boolean) => (life ? l.filter(Boolean).length : colorScore(l));
/** 목숨제: 문제마다 시간이 있다. 다 지나면 out (문제가 바뀌면 다시 센다). 남은 시간은 줄어드는 띠로 보인다 */
function AskBar(props: { c: Course; kind: 'mathrace' | 'colors' | 'oddcolor'; i: number; out: () => void }) {
  const { c, kind, i } = props; const on = c.life && c.running(); const ms = askMs(kind, c.lv, i); const out = useRef(props.out); out.current = props.out;
  useEffect(() => { if (!on) return; const h = playLater(() => out.current(), ms); return () => stopLater(h); }, [on, i]);
  return c.life ? <div class="ask-bar"><i key={i} style={on ? { animationDuration: `${ms}ms` } : { animation: 'none' }} /></div> : null;
}
/** 맞히면 +1 · 틀리면 −1 게임의 콤보와 점수 */
function useStreak(life: boolean) {
  const list = useRef<boolean[]>([]); const [i, setI] = useState(0); const [flash, setFlash] = useState<'ok' | 'no' | ''>('');
  const run = useRef(0);
  return { list, i, flash, run, score: tally(list.current, life), now: () => tally(list.current, life), hit(ok: boolean) { list.current.push(ok); run.current = ok ? run.current + 1 : 0; setFlash(ok ? 'ok' : 'no'); setI((x) => x + 1); return run.current; } };
}
const Combo = (props: { n: number }) => (props.n >= 2 ? <small class="mh-combo"> 🔥{props.n}연속</small> : null);

// ── 🎨 색깔 함정 ──
export function Colors(p: GameProps) {
  const list = colorsOf(p.st.seed, p.st.s.level, p.st.span); const k = useStreak(p.st.span.life); const fx = useFx();
  const c = useCourse(p, () => k.now());
  const run = c.running() && k.i < list.length; const q = list[k.i];
  const pick = (v: number) => (e: Event) => {
    e.preventDefault();
    if (!c.running() || !q) return;
    const ok = v === colorAnswer(q); const n = k.hit(ok);
    if (ok) { S.good(n - 1); fx.ok(el(e), n, [COLOR_HEX[v], '#ffffff', '#ffe066']); } else { S.bad(); fx.bad(el(e)); buzz(20); c.hurt(); }
  };
  return (
    <div class="mini-box full">
      <Hud c={c} total={c.ms}>{k.score}점<Combo n={k.run.current} /></Hud>
      <AskBar c={c} kind="colors" i={k.i} out={() => { k.hit(false); S.bad(); c.hurt(); }} />
      {p.st.s.level === 'hard' && <div class={`cl-ask ${run && q ? q.ask : ''}`}>{run && q ? (q.ask === 'ink' ? '🎨 색을 눌러요' : '🔤 글자를 눌러요') : ' '}</div>}
      <div class={`mini-color-word ${k.flash}`} key={k.i} style={run && q ? { color: COLOR_HEX[q.ink] } : undefined}>{run && q ? COLOR_NAME[q.word] : '🎨'}</div>
      {p.st.s.level !== 'hard' && <div class="hint">글자 말고 글자 「색」을 눌러요</div>}
      <div class="mini-choices">{COLOR_NAME.map((name, v) => <button key={v} class="btn big mini-color-btn" style={{ background: COLOR_HEX[v] }} onPointerDown={pick(v)} disabled={!run}>{name}</button>)}</div>
      {fx.layer}
    </div>
  );
}

// ── 🔍 다른 하나 찾기 ──
const ODD_HINT = { color: '색이 살짝 다른 칸 하나를 찾아요', pic: '다른 그림 하나를 찾아요', glyph: '다른 글자 하나를 찾아요', tilt: '다른 쪽을 보는 화살표를 찾아요', size: '크기가 다른 동그라미를 찾아요' } as const;
/** 칸 하나 (색이 다른 문제는 바탕색으로만) */
function OddMark(props: { q: OddItem; odd: boolean }) {
  const { q, odd } = props;
  if (q.k === 'pic' || q.k === 'glyph') return <span class={`od-${q.k}`} aria-hidden="true">{q.mark![odd ? 1 : 0]}</span>;
  if (q.k === 'tilt') return <svg viewBox="0 0 40 40" aria-hidden="true" style={{ transform: `rotate(${q.base! + (odd ? q.d : 0)}deg)` }}><path d="M20 4 L32 19 H24 V36 H16 V19 H8 Z" fill="#fff" /></svg>;
  if (q.k === 'size') return <i class="od-dot" style={{ width: `${q.base! + (odd ? q.d : 0)}%` }} aria-hidden="true" />;
  return null;
}
export function OddColor(p: GameProps) {
  const list = oddOf(p.st.seed, p.st.s.level, p.st.span); const found = useRef(0); const combo = useRef(0); const [i, setI] = useState(0); const [lock, setLock] = useState(0);
  const c = useCourse(p, () => found.current); const fx = useFx();
  const run = c.running() && i < list.length; const locked = playNow() < lock; const q = list[i];
  const tap = (k: number) => (e: Event) => {
    e.preventDefault();
    if (!c.running() || playNow() < lock || !q) return;
    if (k !== q.at) { setLock(playNow() + ODD_LOCK_MS); combo.current = 0; S.bad(); fx.bad(el(e)); buzz(40); c.hurt(); return; }
    found.current++; combo.current++; S.good(combo.current - 1); fx.ok(el(e), combo.current, [oddColor(q, true), '#ffffff', '#ffe066']); setI(i + 1);
  };
  return (
    <div class="mini-box full">
      <Hud c={c} total={c.ms}>🔍 {found.current}개<Combo n={combo.current} /></Hud>
      <AskBar c={c} kind="oddcolor" i={i} out={() => { combo.current = 0; S.bad(); setI(i + 1); c.hurt(); }} />
      <div class={`mini-odd n${q?.n ?? 2}${locked ? ' locked' : ''}`} key={i} style={{ gridTemplateColumns: `repeat(${q?.n ?? 2}, 1fr)`, gap: (q?.n ?? 2) > 5 ? 3 : 5 }}>
        {run && q ? Array.from({ length: q.n * q.n }, (_, k) => <button key={k} class={`mini-odd-cell${q.k === 'pic' || q.k === 'glyph' ? ' paper' : ''}`} aria-label={`${k + 1}번 칸`} style={{ background: q.k === 'color' ? oddColor(q, k === q.at) : q.k === 'pic' || q.k === 'glyph' ? undefined : `hsl(${q.h} 55% 42%)` }} onPointerDown={tap(k)}><OddMark q={q} odd={k === q.at} /></button>) : <div class="mini-odd-wait">🔍</div>}
      </div>
      <div class="hint">{locked ? '❌ 아니에요! 1초 쉬어요' : ODD_HINT[q?.k ?? 'color']}</div>
      {fx.layer}
    </div>
  );
}

// ── 🧮 암산 레이스 ──
export function MathRace(p: GameProps) {
  const list = quizzesOf(p.st.seed, p.st.s.level, p.st.span); const k = useStreak(p.st.span.life); const fx = useFx();
  const c = useCourse(p, () => k.now());
  const run = c.running() && k.i < list.length; const q = list[k.i];
  const pick = (v: number) => (e: Event) => {
    e.preventDefault();
    if (!c.running() || !q) return;
    const ok = v === quizAnswer(q); const n = k.hit(ok);
    if (ok) { S.good(n - 1); fx.ok(el(e), n); } else { S.bad(); fx.bad(el(e)); buzz(20); c.hurt(); }
  };
  return (
    <div class="mini-box full">
      <Hud c={c} total={c.ms}>{k.score}점<Combo n={k.run.current} /></Hud>
      <AskBar c={c} kind="mathrace" i={k.i} out={() => { k.hit(false); S.bad(); c.hurt(); }} />
      <div class={`mt-board ${k.flash}`} key={k.i}>{run && q ? quizText(q) : c.done || k.i >= list.length ? '수고했어요!' : '🧮'}</div>
      <div class="mini-choices">{run && q ? q.choices.map((v) => <button key={`${k.i}:${v}`} class="btn big" onPointerDown={pick(v)}>{v}</button>) : [0, 1, 2, 3].map((v) => <button key={v} class="btn big" disabled>{' '}</button>)}</div>
      {fx.layer}
    </div>
  );
}

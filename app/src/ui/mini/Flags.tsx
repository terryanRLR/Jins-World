// 🚩 청기 백기 화면: 깃발 도우미가 두 깃발을 들고 있다. 명령마다 제자리(가운데)에서 시작하고, 한 번 하면 둘 다 제자리로 돌아온다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { flagPoints, flagStep, type FlagPos } from '../../engine/mini/flags';
import { flagPack, flagsOf } from '../../engine/miniCourse';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { useFx } from './Stage';
import { Hud, useCourse, useTick, type GameProps } from './common';
import { playLater, stopLater } from './playClock';

const NAME = ['청기', '백기'];
const WORD: Record<FlagPos, string> = { 1: '올림', 0: '제자리', [-1]: '내림' } as Record<FlagPos, string>;

/** 깃발 도우미 (직접 그린 그림). 팔은 어깨를 축으로 돌아간다 */
function Helper(props: { pos: [FlagPos, FlagPos]; mood: 'calm' | 'ok' | 'no' }) {
  const arm = (k: 0 | 1) => {
    const s = k === 0 ? -1 : 1; const x = (d: number) => 100 + s * d;
    return (
      <g class="fl-arm" style={{ transform: `rotate(${props.pos[k] * -64 * s}deg)`, transformOrigin: `${x(24)}px 94px` }}>
        <path d={`M${x(74)} 94 H${x(126)} V130 q${-s * 13} -8 ${-s * 26} 0 t${-s * 26} 0 z`} fill={k === 0 ? '#1c7ed6' : '#ffffff'} stroke={k === 0 ? '#74c0fc' : '#ced4da'} stroke-width="2.5" stroke-linejoin="round" />
        <path d={`M${x(80)} 104 h${s * 38}`} stroke={k === 0 ? '#74c0fc' : '#e9ecef'} stroke-width="5" stroke-linecap="round" opacity=".7" />
        <line x1={x(50)} y1="94" x2={x(131)} y2="94" stroke="#e8c48a" stroke-width="5" stroke-linecap="round" />
        <line x1={x(24)} y1="94" x2={x(56)} y2="94" stroke="#ff922b" stroke-width="15" stroke-linecap="round" />
        <circle cx={x(62)} cy="94" r="9" fill="#ffc48c" />
      </g>
    );
  };
  return (
    <svg class={`fl-man ${props.mood}`} viewBox="-36 -6 272 186" role="img" aria-label={`청기 ${WORD[props.pos[0]]}, 백기 ${WORD[props.pos[1]]}`}>
      <ellipse cx="100" cy="171" rx="46" ry="6" fill="rgba(0,0,0,.28)" />
      <path d="M84 140 v26 M116 140 v26" stroke="#364fc7" stroke-width="15" stroke-linecap="round" />
      <path d="M74 92 q0 -16 26 -16 t26 16 l4 52 q-30 9 -60 0 z" fill="#ff922b" />
      <path d="M90 78 l10 13 l10 -13" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round" />
      {arm(0)}{arm(1)}
      <circle cx="100" cy="50" r="27" fill="#ffd8b1" />
      <path d="M71 46 a29 29 0 0 1 58 0 l7 3 q-36 -9 -72 0 z" fill="#2f9e44" />
      <circle cx="100" cy="15" r="5" fill="#ffe066" />
      {props.mood === 'no'
        ? <><path d="M86 49 l8 7 m0 -7 l-8 7 M106 49 l8 7 m0 -7 l-8 7" stroke="#343a40" stroke-width="3.4" stroke-linecap="round" /><path d="M92 68 q8 -7 16 0" fill="none" stroke="#343a40" stroke-width="3.4" stroke-linecap="round" /></>
        : <><circle cx="90" cy="53" r="3.7" fill="#343a40" /><circle cx="110" cy="53" r="3.7" fill="#343a40" /><path d={props.mood === 'ok' ? 'M89 62 q11 14 22 0 z' : 'M92 65 q8 5 16 0'} fill={props.mood === 'ok' ? '#c92a2a' : 'none'} stroke="#343a40" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" /></>}
      <circle cx="81" cy="60" r="4.5" fill="#ffa8a8" opacity=".8" /><circle cx="119" cy="60" r="4.5" fill="#ffa8a8" opacity=".8" />
    </svg>
  );
}

export function Flags(p: GameProps) {
  const cmds = flagsOf(p.st.seed, p.st.s.level, p.st.span);
  const got = useRef<number[]>([]);
  const up = useRef<[FlagPos, FlagPos]>([0, 0]);
  const last = useRef<number | null>(null);
  const [, redraw] = useState(0);
  const fx = useFx();
  const man = useRef<HTMLDivElement>(null);
  const total = () => got.current.reduce((a, b) => a + (b ?? 0), 0);
  const right = () => got.current.filter((x) => x > 0).length;
  const c = useCourse(p, () => flagPack(total(), right()));
  useTick(50, !c.done);
  const t = c.t();
  const { i, phase } = flagStep(cmds, t);
  // 명령이 끝난 순간의 깃발로 채점하고, 둘 다 제자리로
  useEffect(() => {
    if (phase !== 'rest' || got.current[i] !== undefined || c.done) return;
    const pts = flagPoints(cmds[i], up.current, last.current);
    got.current[i] = pts;
    let run = 0; for (let k = i; k >= 0 && got.current[k] > 0; k--) run++;
    if (pts > 0) { S.good(run - 1); fx.ok(man.current, run); fx.say(man.current, `+${pts}`, '#8ce99a', 34); } else { S.bad(); fx.bad(man.current); buzz(40); c.hurt(); }
    redraw((x) => x + 1);
    const id = playLater(() => { up.current = [0, 0]; last.current = null; S.flagBack(); redraw((x) => x + 1); }, 330);
    return () => stopLater(id);
  }, [i, phase]);
  useEffect(() => { if (phase === 'ask') { up.current = [0, 0]; last.current = null; S.whistle(); redraw((x) => x + 1); } }, [i, phase]);
  const press = (k: 0 | 1, d: 1 | -1) => (e: Event) => {
    e.preventDefault();
    if (phase !== 'ask' || !c.running()) return;
    const next: [FlagPos, FlagPos] = [...up.current];
    next[k] = next[k] === d ? 0 : d; // 같은 단추를 또 누르면 제자리로
    up.current = next; last.current = c.t();
    S.flagUp(d > 0); buzz(12); redraw((x) => x + 1);
  };
  const cmd = cmds[i];
  const judged = phase === 'rest' ? got.current[i] : undefined;
  const mood = judged === undefined ? 'calm' : judged > 0 ? 'ok' : 'no';
  const ask = !c.done && phase === 'ask';
  return (
    <div class="mini-box full fl">
      <Hud c={c} total={c.ms} right={p.st.span.ms ? undefined : `${Math.min(i + (phase === 'ready' ? 0 : 1), cmds.length)}/${cmds.length}`}>🚩 {total()}점</Hud>
      <div class={`fl-say ${mood}`} aria-live="assertive">
        {c.done ? `끝! ${right()}개 맞혔어요` : phase === 'ready' ? '준비…' : phase === 'ask' ? <span key={i}>{cmd.text}</span> : judged ? '⭕ 맞았어요!' : `❌ 「${cmd.text}」`}
        {ask && <i key={`b${i}`} style={{ animationDuration: `${(cmd.to - cmd.from) / c.pace}ms` }} />}
      </div>
      <div class="fl-stage" ref={man}><Helper pos={up.current} mood={mood} /></div>
      <div class="fl-keys">
        {([1, -1] as const).map((d) => ([0, 1] as const).map((k) => (
          <button key={`${k}${d}`} class={`fl-key ${k === 0 ? 'blue' : 'white'}${up.current[k] === d ? ' on' : ''}`} aria-pressed={up.current[k] === d} onPointerDown={press(k, d)} disabled={!ask}>
            <span>{d > 0 ? '▲' : '▼'}</span>{NAME[k]} {d > 0 ? '올려' : '내려'}
          </button>
        )))}
      </div>
      {fx.layer}
    </div>
  );
}

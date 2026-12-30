// 🎪 돌발 규칙의 화면 쪽: 크게 알려 주기 · 하는 동안의 이름표 · 좌우 반대 · 깜깜한 밤. 규칙은 engine/mini/twist.ts.
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { TWISTS, TWIST_IDS, isTwist, paceOf, twistText } from '../../engine/mini/twist';
import type { MiniKind } from '../../engine/miniMath';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { clockNow, useTick } from './common';
import { setPace } from './playClock';
import { setMirror, useFx } from './Stage';

/** 룰렛이 도는 동안 (ms). 그 뒤로는 무엇인지 크게 보여 준다 */
const ROLL_MS = 1_300;

/** 하는 동안만: 놀이 시계의 빠르기와 좌우 반대를 맞춘다. 판이 끝나거나 화면을 떠나면 제자리로 */
export function useTwist(tw: string | undefined, on: boolean) {
  const now = on ? tw ?? '' : '';
  useLayoutEffect(() => { setPace(paceOf(now)); setMirror(now === 'mirror'); return () => { setPace(1); setMirror(false); }; }, [now]);
}

/** 「🪞 좌우 반대」 이름표. 하는 동안 늘 위에 있다 */
export function TwistBar(props: { tw: string; kind: MiniKind | ''; full?: boolean }) {
  if (!isTwist(props.tw)) return null; const T = TWISTS[props.tw];
  return <div class={`tw-bar${props.full ? ' full' : ''}`}><b>{T.emoji} {T.title}</b><span>{twistText(props.tw, props.kind)}</span></div>;
}

/** 판이 시작되기 전: 그림이 도로로록 돌다가 쾅! 하고 멈춘다 */
export function TwistReveal(props: { tw: string; kind: MiniKind; at: number }) {
  const fx = useFx(); const face = useRef<HTMLDivElement>(null); const ms = Math.max(0, clockNow() - props.at); const done = ms >= ROLL_MS;
  useTick(60, !done);
  // 갈수록 천천히 도는 룰렛
  const step = Math.floor(14 * (1 - (1 - Math.min(1, ms / ROLL_MS)) ** 2));
  useEffect(() => { if (!done) S.tock(step); }, [step, done]);
  useEffect(() => { if (!done || ms > ROLL_MS + 900) return; S.rushBell(); S.power(); buzz([60, 40, 120]); fx.ok(face.current, 12, ['#ffe066', '#ff8787', '#74c0fc', '#8ce99a', '#e599f7']); }, [done]);
  if (!isTwist(props.tw)) return null; const T = TWISTS[props.tw]; const id = done ? props.tw : TWIST_IDS[(step * 5 + 3) % TWIST_IDS.length];
  return (
    <div class={`tw-show${done ? ' done' : ''}`} role="status">
      <div class="tw-head">🎪 돌발 규칙!</div>
      <div class="tw-face" ref={face}>{done && <i class="tw-rays" aria-hidden="true" />}<span key={done ? 'end' : step}>{TWISTS[id].emoji}</span></div>
      <h2>{done ? T.title : '두구두구…'}</h2>
      <p>{done ? twistText(props.tw, props.kind) : '\u00a0'}</p>
      <small>{done ? '이번 판에만! 모두에게 똑같아요' : '\u00a0'}</small>
      {fx.layer}
    </div>
  );
}

/** 🔦 깜깜한 밤: 판 위에 덮는 어둠. 손전등은 모든 폰에서 같은 때 같은 곳을 비춘다 (심판 시계로 움직인다). 만질 수 없다 */
export function Night() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0; const loop = () => {
      const e = ref.current; const b = e?.parentElement;
      if (e && b) { const t = clockNow() / 1000; const x = 0.5 + 0.36 * Math.sin(t * 0.9) + 0.06 * Math.sin(t * 2.3); const y = 0.52 + 0.34 * Math.sin(t * 0.61 + 1.1) + 0.06 * Math.cos(t * 1.9); e.style.transform = `translate3d(${(x * b.clientWidth).toFixed(1)}px, ${(y * b.clientHeight).toFixed(1)}px, 0)`; }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop); return () => cancelAnimationFrame(id);
  }, []);
  return <div class="tw-night" aria-hidden="true"><div ref={ref} /></div>;
}

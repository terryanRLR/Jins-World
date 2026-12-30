// 미니게임 화면들이 같이 쓰는 것: 시계 · 시작과 끝 · 한 번만 내기 · 위쪽 점수줄.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { MiniAction, MiniMarks, MiniState } from '../../engine/minigames';
import type { MiniLevel } from '../../engine/miniMath';
import { serverNow } from '../../net/time';
import { play } from '../../sound/sfx';
import { hurry } from '../../sound/miniSound';
import { isStopped, pace, playNow } from './playClock';
import { paceOf } from '../../engine/mini/twist';

export type View = Omit<MiniState, 'rng' | 'explodeAt' | 'votes' | 'npcDue' | 'bots' | 'zoos' | 'bellX' | 'picX' | 'tugX'> & MiniMarks;
export type Act = (a: MiniAction) => void;
export interface GameProps { st: View; me: string; onAction: Act }

/** 화면이 쓰는 시계. 온라인은 서버 시각, 폰 하나 모드는 그 화면이 준 시계 (MiniGame 의 clock) */
let clock: () => number = serverNow;
export const setClock = (f: (() => number) | undefined) => { clock = f ?? serverNow; };
export const clockNow = () => clock();
/** 서버 시각 t 까지 남은 ms (이 폰 시계 기준) */
export const untilServer = (t: number) => t - clock();

/** 서버 시각 t 가 되면 한 번 부른다 */
export function useAtServer(t: number, fn: () => void, deps: unknown[]) {
  useEffect(() => {
    if (!t) return;
    // 쉬는 시간에는 게임 시계가 서 있으니 다시 본다
    let id: ReturnType<typeof setTimeout>;
    const go = () => { const left = untilServer(t); if (isStopped()) id = setTimeout(go, 100); else if (left > 4) id = setTimeout(go, left); else fn(); };
    id = setTimeout(go, Math.max(0, untilServer(t)));
    return () => clearTimeout(id);
  }, deps);
}

/** 화면을 자주 다시 그린다 (카운트다운 · 숫자) */
export function useTick(ms: number, on: boolean) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [on, ms]);
}

export interface Course {
  lv: MiniLevel;
  seed: number;
  /** go 부터 지난 ms. 시작 전이면 −1 */
  t(): number;
  /** 끝까지 남은 ms */
  left(): number;
  running(): boolean;
  sent: { current: boolean };
  /** 결과를 한 번만 낸다 */
  send(v: number): void;
  /** 돌발 규칙 「1.5배 빠르게」면 1.5 */
  pace: number;
  /** 이미 냈나 (다시 들어온 폰도) */
  done: boolean;
}

/** 한 명씩 하는 게임의 시계와 결과. onEnd 는 시간이 다 됐을 때 낼 숫자 */
export function useCourse(p: GameProps, onEnd: () => number, quiet = false): Course {
  const { st, me } = p;
  const t0 = useRef<number | null>(null);
  const sent = useRef(false);
  const end = useRef(onEnd);
  end.current = onEnd;
  const act = useRef(p.onAction);
  act.current = p.onAction;
  const [, redraw] = useState(0);
  // goAt 이 된 순간의 놀이 시각. 늦게 열려도 지난 만큼 뺀다
  useAtServer(st.goAt, () => {
    t0.current = playNow() + Math.min(0, untilServer(st.goAt)) * pace();
    if (!quiet) play('beep');
    redraw((x) => x + 1);
  }, [st.goAt]);
  const send = (v: number) => {
    if (sent.current) return;
    sent.current = true;
    act.current({ type: 'result', v: Math.round(v) });
    redraw((x) => x + 1);
  };
  useAtServer(st.endAt, () => { if (!sent.current) send(end.current()); }, [st.endAt]);
  const left = () => Math.max(0, untilServer(st.endAt));
  return {
    lv: st.s.level, seed: st.seed, pace: paceOf(st.tw), left, sent, send,
    t: () => (t0.current === null ? -1 : playNow() - t0.current),
    running: () => !isStopped() && t0.current !== null && !sent.current && left() > 0,
    done: sent.current || st.res[me] !== undefined,
  };
}

/** 점수줄: 왼쪽 큰 글자 · 오른쪽 남은 시간 · 아래 줄어드는 띠. 5초 남으면 똑딱 */
export function Hud(props: { c: Course; total: number; children: ComponentChildren; right?: ComponentChildren; /** 마지막 5초 똑딱을 안 낸다 (박자 게임) */ calm?: boolean }) {
  const { c } = props;
  const run = c.running();
  useTick(200, !c.done);
  const left = c.left();
  const sec = Math.ceil(left / 1000);
  useEffect(() => { if (run && sec <= 5 && sec > 0 && !props.calm) hurry(sec); }, [sec, run]);
  return (
    <div class={`mh${run && sec <= 5 && !props.calm ? ' hurry' : ''}`}>
      <div class="mh-row">
        <b class="mh-main">{props.children}</b>
        <span class="mh-right">{props.right ?? (c.done ? '끝!' : run ? `${sec}초` : '곧 시작!')}</span>
      </div>
      <i class="mh-bar" style={{ transform: `scaleX(${run ? Math.min(1, (left * c.pace) / props.total) : c.done ? 0 : 1})` }} />
    </div>
  );
}

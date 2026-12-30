// 🚦 신호등 반응속도 화면: 세 번. 초록이 실제로 그려진 때부터 누른 때까지를 이 폰에서 잰다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { FAKE_MS, signalsOf, trickSignals } from '../../engine/miniCourse';
import { REACTION_FALSE, REACTION_TRIES, reactionAvg, reactionResult } from '../../engine/miniMath';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { useFx } from './Stage';
import { useCourse, type GameProps } from './common';
import { playNow, toPlay } from './playClock';

type Light = 'red' | 'yellow' | 'blue' | 'green' | 'off';

export function Reaction(p: GameProps) {
  const trick = p.st.tw === 'trick'; const list = (trick ? trickSignals : signalsOf)(p.st.seed, p.st.s.level);
  const [tries, setTries] = useState<number[]>([]);
  const mine = useRef<number[]>([]);
  const c = useCourse(p, () => reactionAvg(mine.current), true);
  const [light, setLight] = useState<{ i: number; on: Light }>({ i: 0, on: 'red' });
  const paint = useRef<number | null>(null);
  const cur = useRef(light);
  const fx = useFx();
  const box = useRef<HTMLButtonElement>(null);
  // 장면마다 지금 어떤 불인지 본다 (타이머를 여러 개 걸지 않는다)
  useEffect(() => {
    let id = 0;
    const loop = () => {
      id = requestAnimationFrame(loop);
      const t = c.t();
      if (t < 0 || c.sent.current) return;
      let i = list.findIndex((s) => t < s.end);
      if (i < 0) i = REACTION_TRIES - 1;
      const s = list[i];
      const on: Light = t >= s.green ? 'green' : s.fakes.find((f) => t >= f.t && t < f.t + FAKE_MS)?.c ?? 'red';
      if (cur.current.i === i && cur.current.on === on) return;
      cur.current = { i, on }; paint.current = null;
      setLight(cur.current);
      if (on === 'green') {
        if (mine.current[i] === undefined) S.green();
        // 초록이 실제로 화면에 그려진 다음 장면부터 시계를 잰다
        requestAnimationFrame(() => requestAnimationFrame((x) => { if (cur.current.i === i) paint.current = toPlay(x); }));
      } else if (on !== 'red' && mine.current[i] === undefined) S.lamp();
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [p.st.seed]);
  const got = tries[light.i];
  const tap = (e: Event) => {
    e.preventDefault();
    const i = cur.current.i;
    if (c.t() < 0 || c.sent.current || mine.current[i] !== undefined) return;
    const now = playNow();
    const v = cur.current.on === 'green' ? reactionResult(paint.current ?? now, now) : REACTION_FALSE;
    mine.current[i] = v; setTries([...mine.current]); buzz(30);
    if (v === REACTION_FALSE) { S.bad(); fx.bad(box.current); } else { S.good(v < 250 ? 10 : v < 350 ? 6 : 2); fx.ok(box.current, 0, ['#8ce99a', '#ffffff', '#ffe066']); if (v < 250) fx.say(box.current, '번개!', '#ffe066', 44); }
  };
  const label = c.done ? `평균 ${p.st.res[p.me] ?? reactionAvg(mine.current)}ms` : got === REACTION_FALSE ? '너무 빨랐어요 😵' : got !== undefined ? `${got}ms` : light.on === 'green' ? '지금!' : light.on === 'red' ? '기다려…' : '속임수!';
  return (
    <div class="mini-box full">
      <div class="mr-tries">{Array.from({ length: REACTION_TRIES }, (_, i) => <span key={i} class={`${i === light.i && !c.done ? 'now' : ''}${tries[i] !== undefined ? (tries[i] < 0 ? ' no' : ' ok') : ''}`}>{i + 1}번 <b>{tries[i] === undefined ? '…' : tries[i] < 0 ? '땡' : `${tries[i]}ms`}</b></span>)}</div>
      <button ref={box} class={`mr-box ${c.done ? 'off' : light.on}${light.on === 'green' && !c.done && got === undefined ? ' mini-light green' : ''}`} onPointerDown={tap} aria-label={label}>
        <span class="mr-lamps" aria-hidden="true">{(p.st.s.level === 'hard' || trick ? ['red', 'yellow', 'blue', 'green'] : ['red', 'yellow', 'green']).map((x) => <i key={x} class={`${x}${light.on === x && !c.done ? ' on' : ''}`} />)}</span>
        <b>{label}</b>
        <small>{c.done ? '결과를 기다려요' : got === undefined && light.on !== 'green' ? '초록이 되면 아무 데나 눌러요' : ' '}</small>
      </button>
      {fx.layer}
    </div>
  );
}

// ❤️ 목숨제가 같이 쓰는 것 (규칙은 engine/mini/span.ts)
//   useLives   점수 내기 배틀(핀볼 · 방울)의 하트. 한 명씩 하는 게임의 하트는 common.tsx 의 useCourse 에 있다
//   LifeOut    하트를 다 쓴 사람이 보는 화면: 누가 아직 하고 있나 · 점수 안 들어가는 연습
import type { ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { heartsOf, clockText } from '../../engine/mini/span';
import { pinStart } from '../../engine/mini/battle';
import { isCourse } from '../../engine/miniCourse';
import { serverNow } from '../../net/time';
import { buzz } from '../../sound/sfx';
import { giveUp, shieldPop } from '../../sound/miniSound';
import type { BattleProps } from './Battle';
import { Hearts } from './common';

type View = BattleProps['st'];
export interface Lives { on: boolean; hp(): number; full: number; /** 다 썼나 */ gone(): boolean; /** 하트 하나를 잃는다. t 는 시작부터 지난 ms */ hurt(t: number): void }
export function useLives(p: BattleProps): Lives {
  const { st, me } = p; const on = st.span.life; const full = heartsOf(st.s.level); const act = useRef(p.onAction); act.current = p.onAction;
  const hp = useRef(-1); if (hp.current < 0) hp.current = st.bt.out[me] ? 0 : Math.max(1, Math.min(full, st.bt.hp[me] ?? full));
  if (on && st.bt.out[me] && hp.current > 0) hp.current = 0;
  return { on, full, hp: () => hp.current, gone: () => on && hp.current <= 0, hurt: (t) => {
    if (!on || hp.current <= 0) return; hp.current -= 1;
    if (hp.current > 0) { shieldPop(); buzz([40, 30, 40]); act.current({ type: 'hurt', v: hp.current }); } else { giveUp(); buzz([80, 40, 120]); act.current({ type: 'out', v: Math.max(1, Math.round(t)) }); }
  } };
}
export const timeText = (sec: number) => (sec > 99 ? clockText(sec * 1000) : `${sec}초`);
/** 점수줄 오른쪽: 목숨제면 하트와 작은 시간, 아니면 시간 */
export const LifeTime = (p: { life: Lives; sec: number }) => (p.life.on ? <><Hearts n={p.life.hp()} of={p.life.full} /><small class="mh-time"> {timeText(p.sec)}</small></> : <>{timeText(p.sec)}</>);

/** 이 게임에서 하트를 다 쓰고 나왔나 (하트가 남은 채 시간이 다 된 사람은 아니다) */
export const outOf = (st: View, seat: string): boolean => st.span.life && st.phase === 'go' && (isCourse(st.kind) ? st.hp[seat] === 0 : !!st.bt.out[seat] && st.bt.step !== 'show');
export const heartsNow = (st: View, seat: string): number => (outOf(st, seat) ? 0 : (isCourse(st.kind) ? st.hp[seat] : st.bt.hp[seat]) ?? heartsOf(st.s.level));

/** 연습 판: 같은 게임을 다른 씨앗으로, 아무것도 심판에게 보내지 않고 */
function drill(st: View, me: string, n: number): View {
  const goAt = serverNow() + 900; const ms = st.span.ms;
  return { ...st, seed: st.seed + 720_720 * n, goAt, endAt: goAt + ms, deadline: goAt + ms + 5_000, res: {}, hp: {}, lasted: {}, tw: st.tw, bt: { ...pinStart([me], heartsOf(st.s.level)), step: 'play' as View['bt']['step'] } };
}
export function LifeOut(p: BattleProps & { Game: ComponentType<BattleProps>; score: string }) {
  const { st, me, names, Game } = p; const [game, setGame] = useState<View | null>(null); const n = useRef(0); const [over, setOver] = useState(false);
  const left = st.participants.filter((x) => x !== me && !outOf(st, x));
  const start = () => { n.current += 1; setOver(false); setGame(drill(st, me, n.current)); };
  if (game) return (
    <div class="life-drill">
      <p class="life-note">🎈 연습 중 · 점수는 안 들어가요 {over ? <button class="btn small" onClick={start}>한 번 더</button> : <button class="btn small ghost" onClick={() => setGame(null)}>그만하기</button>}</p>
      <div class="mg-body"><Game key={n.current} {...p} st={game} onAction={(a: { type: string }) => { if (a.type === 'result' || a.type === 'out') setOver(true); }} /></div>
    </div>
  );
  return (
    <div class="mini-box full life-out">
      <b class="life-head">💔 하트를 다 썼어요</b>
      <p class="life-score">{p.score}</p>
      {left.length ? <><p class="life-sub">아직 하고 있는 사람</p><ul class="life-list">{left.map((x) => <li key={x}><span>{names[x]}{!isCourse(st.kind) && <small> {(st.bt.score[x] ?? 0).toLocaleString()}점</small>}</span><Hearts n={heartsNow(st, x)} of={heartsOf(st.s.level)} /></li>)}</ul></> : <p class="life-sub">모두 끝났어요. 점수를 모으고 있어요</p>}
      {left.length > 0 && <button class="btn primary" onClick={start}>🎈 기다리는 동안 연습하기</button>}
    </div>
  );
}
/** 하트를 다 쓰고 조금 뒤에 (쓰러지는 그림을 보고) 나가는 화면으로 바뀐다. 다시 들어온 폰은 바로 */
export function useOut(out: boolean, key: string): boolean {
  const [on, setOn] = useState(out); const first = useRef(key);
  useEffect(() => { if (first.current !== key) { first.current = key; setOn(out); return; } if (!out) { setOn(false); return; } const h = setTimeout(() => setOn(true), 1_800); return () => clearTimeout(h); }, [out, key]);
  return on && out;
}

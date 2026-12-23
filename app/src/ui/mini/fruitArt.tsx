// 🔔 열 만들기 종의 과일 카드. 네 과일은 색만이 아니라 모양도 다르게 직접 그렸다 (색을 가려 보기 어려운 가족도 셀 수 있게).
import { FRUIT_NAME, picOf, type Fruit } from '../../engine/mini/bell';

/** 가운데가 (0, 0) 이고 반지름 10 안에 들어가는 과일 하나 */
function One(props: { f: Fruit }) {
  switch (props.f) {
    case 'a': return <g><path d="M0 10 C-9 4 -10 -5 -5 -6 C-2 -7 2 -7 5 -6 C10 -5 9 4 0 10z" fill="#e03131" /><path d="M-5 -6 L-2 -4 L0 -7 L2 -4 L5 -6 L2 -9 L-2 -9z" fill="#2f9e44" />{[[-4, -1], [0, 1], [4, -1], [-2, 4], [2, 5]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r=".9" fill="#ffe066" />)}</g>;
    case 'b': return <g><circle r="9" cy="1" fill="#ff922b" /><path d="M-5 -2 A6 6 0 0 1 -1 -5" stroke="#ffd8a8" stroke-width="2" fill="none" stroke-linecap="round" /><path d="M0 -7 Q6 -12 8 -8 Q5 -5 0 -7z" fill="#2f9e44" /></g>;
    case 'c': return <g>{[[-6, -3], [0, -4], [6, -3], [-3, 2], [3, 2], [0, 7]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="3.7" fill="#7048e8" stroke="#4c2fb0" stroke-width=".6" />)}<path d="M0 -7 V-11" stroke="#8d5a2b" stroke-width="1.8" stroke-linecap="round" /></g>;
    default: return <g><path d="M-9 -7 C-7 5 2 10 10 5 C10 8 6 11 0 10 C-8 9 -12 1 -11 -7z" fill="#fcc419" stroke="#e67700" stroke-width=".8" transform="translate(1 -1)" /><path d="M-10.5 -8 l1 -2.4 l1.6 .6 l-.3 2.2z" fill="#8d5a2b" /></g>;
  }
}
/** 개수마다 놓는 자리 (주사위 눈처럼, 한눈에 세게) */
const SPOT: Record<number, [number, number][]> = {
  1: [[50, 65]], 2: [[32, 38], [68, 92]], 3: [[28, 32], [50, 65], [72, 98]], 4: [[30, 36], [70, 36], [30, 94], [70, 94]],
  5: [[28, 32], [72, 32], [50, 65], [28, 98], [72, 98]], 6: [[30, 28], [70, 28], [30, 65], [70, 65], [30, 102], [70, 102]],
};
export function FruitCard(props: { pic: string; glow?: Fruit | '' }) {
  const list = picOf(props.pic); const all = list.flatMap(([f, c]) => Array.from({ length: c }, () => f)); const spots = SPOT[Math.min(6, all.length)] ?? SPOT[1];
  return (
    <svg class="bl-card" viewBox="0 0 100 130" role="img" aria-label={list.map(([f, c]) => `${FRUIT_NAME[f]} ${c}개`).join(', ')}>
      <rect x="2" y="2" width="96" height="126" rx="12" fill="#fffdf7" stroke="#dee2e6" stroke-width="2" />
      {all.slice(0, 6).map((f, i) => <g key={i} transform={`translate(${spots[i][0]} ${spots[i][1]}) scale(1.62)`}>{props.glow === f && <circle r="12" fill="#ffe066" class="bl-glow" />}<One f={f} /></g>)}
    </svg>
  );
}
export const FruitIcon = (props: { f: Fruit; size?: number }) => <svg width={props.size ?? 26} height={props.size ?? 26} viewBox="-13 -13 26 26" aria-hidden="true"><One f={props.f} /></svg>;

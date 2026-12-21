// 꽉 찬 판 (스크롤 없음) 공통 조각: 어떤 게임이 이 모양을 쓰는지 · 상대 칸 나누기 · 부채꼴 손패 · 점 주사위.
// 판 모양은 styles.css 의 「꽉 찬 판」 (.screen.room.fit · .fit-game · .g-*) 이 그린다.
import type { ComponentChildren } from 'preact';

/** 꽉 찬 판으로 그리는 게임. 여기에 넣으면 방 화면이 화면 높이에 맞춰지고 아래 도구들이 위 줄로 접힌다. */
export const FIT_GAMES = new Set(['dice', 'onecard', 'holdem', 'sevenpoker']);

/** 상대 n 명을 줄마다 고르게 나눈 칸 수 (한 줄에 많아야 max 칸) */
export function oppCols(n: number, max = 4): number {
  if (n <= 0) return 1;
  const rows = Math.ceil(n / max);
  return Math.ceil(n / rows);
}

/** 상대 칸 줄 (class · 칸 수). narrow = 한 줄에 4칸 이상이라 칸이 좁다, crowd = 상대가 다섯 이상 */
export function oppGrid(n: number, max = 4): { class: string; style: Record<string, number> } {
  const cols = oppCols(n, max);
  return { class: `g-opps${cols >= 4 ? ' narrow' : ''}${n >= 5 ? ' crowd' : ''}`, style: { '--cols': cols } };
}

/** 손패를 화면 폭에 맞춰 겹쳐 놓는다. 넓으면 조금씩 띄우고, 좁으면 왼쪽 위 모서리 글자만 보이게 겹친다. */
export function Fan(props: { children: ComponentChildren[] }) {
  return (
    <span class="fan">
      {props.children.map((c, i) => <span key={i} class="fan-slot">{c}</span>)}
    </span>
  );
}

// 주사위 점 자리 (3 × 3 칸 중 어디에 점을 찍나)
const PIP_AT: Record<number, number[]> = {
  1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
};

/** 점으로 그린 주사위 한 개 (글자 ⚀ 는 폰마다 모양이 달라서) */
export function DieFace(props: { n: number; label?: boolean }) {
  const on = PIP_AT[props.n] ?? [];
  return (
    <span class={`die-face${props.n === 1 ? ' one' : ''}`} role="img" aria-label={props.label === false ? undefined : `주사위 ${props.n}`}>
      {Array.from({ length: 9 }, (_, i) => <span key={i} class={on.includes(i) ? 'on' : undefined} />)}
    </span>
  );
}

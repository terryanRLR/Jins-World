// 게임 고르기 (확장안 3-1 · 5-1): 위에 묶음 탭(🎲 주사위 · 🃏 카드 · ⚡ 미니게임 …), 밑에 큰 게임 칸.
// 게임이 늘어나도 한 줄 목록보다 찾기 쉽게. 대기실과 폰 하나 모드가 같이 쓴다.
import { useEffect, useState } from 'preact/hooks';
import { GAME_LIST, catOf, catsWithGames, type GameCat } from '../engine/registry';
import { play } from '../sound/sfx';

export function GamePicker(props: {
  value: string;
  onPick: (id: string) => void;
  /** 이 게임들만 (폰 하나 모드) */
  only?: string[];
  /** 칸을 누르면 (이미 고른 게임이어도) 부른다: 고르는 판 닫기 */
  onDone?: () => void;
}) {
  const cats = catsWithGames(props.only);
  const [cat, setCat] = useState<GameCat>(catOf(props.value));
  // 다른 곳에서 게임이 바뀌면 그 게임의 탭을 연다
  useEffect(() => { setCat(catOf(props.value)); }, [props.value]);
  const shown = cats.some((c) => c.id === cat) ? cat : cats[0]?.id;
  const games = GAME_LIST.filter((g) => g.cat === shown && (!props.only || props.only.includes(g.id)));
  return (
    <div class="game-picker" role="group" aria-label="게임 고르기">
      {cats.length > 1 && (
        <div class="game-tabs" role="tablist">
          {cats.map((c) => (
            <button key={c.id} role="tab" aria-selected={c.id === shown} data-cat={c.id}
              class={`game-tab${c.id === shown ? ' on' : ''}${c.id === catOf(props.value) ? ' has' : ''}`}
              onClick={() => { play('tap'); setCat(c.id); }}>
              <i>{c.emoji}</i> {c.title}
            </button>
          ))}
        </div>
      )}
      <div class="game-tiles">
        {games.map((g) => (
          <button key={g.id} data-game={g.id} disabled={!g.ready} aria-pressed={g.id === props.value}
            class={`game-tile${g.id === props.value ? ' on' : ''}`}
            onClick={() => { play('tap'); if (g.id !== props.value) props.onPick(g.id); props.onDone?.(); }}>
            <span class="game-emoji">{g.emoji}</span>
            <b>{g.title}</b>
            <small>{g.ready ? g.blurb : '곧 나와요'}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

// 게임 고르기 (확장안 3-1 · 5-1): 위에 묶음 탭(🎲 주사위 · 🃏 카드 · ⚡ 미니게임 …), 밑에 큰 게임 칸.
// 칸 위에 마우스를 올리거나(컴퓨터) ❔ 를 누르면(폰) 어떤 게임인지 설명이 나온다 (About.tsx).
// 게임이 늘어나도 한 줄 목록보다 찾기 쉽게. 대기실과 폰 하나 모드가 같이 쓴다.
import { useEffect, useState } from 'preact/hooks';
import { GAME_LIST, aboutOf, catOf, catsWithGames, type GameCat } from '../engine/registry';
import { play } from '../sound/sfx';
import { trialOn } from '../profile/store';
import { GameIcon } from './GameIcon';
import { AboutHint, AboutPane, AskButton, lookAt, useAbout } from './About';

export function GamePicker(props: {
  value: string;
  onPick: (id: string) => void;
  /** 이 게임들만 (폰 하나 모드) */
  only?: string[];
  /** 칸을 누르면 (이미 고른 게임이어도) 부른다: 고르는 판 닫기 */
  onDone?: () => void;
}) {
  // 시험 중인 게임은 ?try 로 연 폰에만. 이미 고른 게임이면 누구에게나 보인다
  const trial = trialOn(); const cats = catsWithGames(props.only, trial);
  const [cat, setCat] = useState<GameCat>(catOf(props.value));
  // 다른 곳에서 게임이 바뀌면 그 게임의 탭을 연다
  useEffect(() => { setCat(catOf(props.value)); }, [props.value]);
  const shown = cats.some((c) => c.id === cat) ? cat : cats[0]?.id;
  const games = GAME_LIST.filter((g) => g.cat === shown && (trial || !g.trial || g.id === props.value) && (!props.only || props.only.includes(g.id)));
  const ab = useAbout();
  const pick = (id: string) => { play('tap'); if (id !== props.value) props.onPick(id); props.onDone?.(); };
  const see = GAME_LIST.find((g) => g.id === lookAt(ab.over, ab.asked, props.value)) ?? GAME_LIST[0];
  return (
    <div class="game-picker ab-wrap" role="group" aria-label="게임 고르기">
      <div class="ab-list">
        {cats.length > 1 && (
          <div class="game-tabs" role="tablist">
            {cats.map((c) => (
              <button key={c.id} role="tab" aria-selected={c.id === shown} data-cat={c.id}
                class={`game-tab${c.id === shown ? ' on' : ''}${c.id === catOf(props.value) ? ' has' : ''}`}
                onClick={() => { play('tap'); ab.clear(); setCat(c.id); }}>
                <i>{c.emoji}</i> {c.title}
              </button>
            ))}
          </div>
        )}
        <AboutHint />
        <div class="game-tiles">
          {games.map((g) => (
            <div key={g.id} class={`ab-cell${g.id === see.id && g.id !== props.value ? ' see' : ''}`} {...ab.cell(g.id)}>
              <button data-game={g.id} disabled={!g.ready} aria-pressed={g.id === props.value}
                class={`game-tile${g.id === props.value ? ' on' : ''}`} onClick={() => pick(g.id)}>
                <span class="game-emoji"><GameIcon id={g.id} emoji={g.emoji} /></span>
                <b>{g.title}</b>
                <small>{g.ready ? g.blurb : '곧 나와요'}</small>
              </button>
              <AskButton title={g.title} open={ab.asked === g.id} onAsk={() => ab.ask(ab.asked === g.id ? null : g.id)} />
            </div>
          ))}
        </div>
      </div>
      <AboutPane emoji={<GameIcon id={see.id} emoji={see.emoji} />} title={see.title} about={aboutOf(see.id)} on={see.id === props.value}
        idle={ab.over === null && ab.asked === null}
        onClose={ab.asked !== null ? () => ab.ask(null) : undefined}
        onPick={ab.asked !== null && see.ready ? () => pick(see.id) : undefined} />
    </div>
  );
}

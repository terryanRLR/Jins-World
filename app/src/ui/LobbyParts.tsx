// 대기실 조각: 고른 게임 칸 · 규칙 한눈에 보기 · 아래에서 올라오는 판(게임 고르기 · 규칙 바꾸기).
// 모양은 styles.css 의 「대기실」 (.waiting · .lb-*) 이 그린다.
import { Fragment, type ComponentChildren } from 'preact';
import { GAME_LIST } from '../engine/registry';
import type { SettingDef } from '../engine/types';
import { play } from '../sound/sfx';
import { AboutTiles } from './About';
import { GameIcon, GameLabel } from './GameIcon';
import { picksGame, type RuleRow } from './lobbyRules';

/** 아래에서 올라오는 큰 판. 바깥을 누르거나 「다 됐어요」를 누르면 닫힌다 */
/** tall = 높이를 고정한다 (게임 고르기: 설명이 바뀌어도 칸이 안 움직이게) */
export function LobbySheet(props: { title: string; done?: string; tall?: boolean; onClose: () => void; children: ComponentChildren }) {
  const close = () => { play('tap'); props.onClose(); };
  return (
    <div class="sheet-backdrop" onClick={props.onClose}>
      <div class={`sheet lb-sheet${props.tall ? ' tall' : ''}`} role="dialog" aria-label={props.title} onClick={(e) => e.stopPropagation()}>
        <div class="sheet-head">
          <b><GameLabel text={props.title} /></b>
          <button class="chip ghost" aria-label="닫기" onClick={close}>✕</button>
        </div>
        <div class="lb-sheet-body">{props.children}</div>
        <button class="btn primary big" onClick={close}>{props.done ?? '다 됐어요'}</button>
      </div>
    </div>
  );
}

/** 지금 고른 게임. onChange 가 있으면(방장) 눌러서 바꾼다 */
export function GameCard(props: { game: string; onChange?: () => void }) {
  const g = GAME_LIST.find((x) => x.id === props.game) ?? GAME_LIST[0];
  const body = (
    <>
      <span class="lb-game-emoji"><GameIcon id={g.id} emoji={g.emoji} /></span>
      <span class="lb-game-text"><b>{g.title}</b><small>{g.blurb}</small></span>
    </>
  );
  if (!props.onChange) return <div class="lb-game">{body}</div>;
  return (
    <button class="lb-game" onClick={() => { play('tap'); props.onChange!(); }}>
      {body}
      <span class="lb-change">게임 바꾸기</span>
    </button>
  );
}

/** 규칙 한눈에: 기본과 다른 것은 금색. 누르면 큰 판이 열린다 */
export function RulesCard(props: { rows: RuleRow[]; extra?: string[]; canEdit: boolean; onOpen: () => void }) {
  // 바꾼 규칙이 먼저 보이게 (칸이 좁으면 뒤쪽은 굴려야 보인다)
  const rows = [...props.rows.filter((r) => r.changed), ...props.rows.filter((r) => !r.changed)];
  return (
    <section class="lb-rules">
      <div class="lb-rules-head">
        <b>규칙</b>
        <button class="chip lb-rules-btn" onClick={() => { play('tap'); props.onOpen(); }}>
          {props.canEdit ? '⚙ 규칙 바꾸기' : '🔍 크게 보기'}
        </button>
      </div>
      <div class="lb-facts">
        {(props.extra ?? []).map((t) => <span key={t} class="lb-fact changed">{t}</span>)}
        {rows.map((r) => (
          <span key={r.def.key} class={`lb-fact${r.changed ? ' changed' : ''}`}>{r.def.label} <b><GameLabel text={r.text} /></b></span>
        ))}
        {rows.length === 0 && !props.extra?.length && <span class="hint">바꿀 규칙이 없는 게임이에요</span>}
      </div>
    </section>
  );
}

/** 규칙 바꾸는 줄들 (큰 단추). onSet 이 없으면 값만 보인다 */
/** 칸이 많은 스위치(미니게임 고르기)는 갈래마다 나눠 보인다 */
function shelves(d: SettingDef): [string, SettingDef['options']][] {
  const out = new Map<string, SettingDef['options']>();
  for (const o of d.options) out.set(o.shelf ?? '', [...(out.get(o.shelf ?? '') ?? []), o]);
  return [...out];
}

export function RuleRows(props: { rows: RuleRow[]; onSet?: (key: string, value: unknown) => void }) {
  return (
    <>
      {props.rows.map(({ def: d, value, text }) => (
        <div key={d.key} class={`row lb-row${props.onSet ? ' edit' : ''}`}>
          {d.help ? <span class="setting-label"><b>{d.label}</b><small>{d.help}</small></span> : <b>{d.label}</b>}
          {props.onSet && picksGame(d) ? (
            <AboutTiles value={String(value)} shelves={shelves(d)} onPick={(v) => props.onSet!(d.key, v)} />
          ) : props.onSet ? (
            shelves(d).map(([shelf, list]) => (
              <Fragment key={shelf}>
                {shelf && <div class="chip-shelf">{shelf}</div>}
                <div class="chips seg">
                  {list.map((o) => (
                    <button key={String(o.value)} class={`chip${value === o.value ? ' on' : ''}`} aria-pressed={value === o.value}
                      onClick={() => { play('tap'); props.onSet!(d.key, o.value); }}>{o.label}</button>
                  ))}
                </div>
              </Fragment>
            ))
          ) : <span class="lb-value">{text}</span>}
        </div>
      ))}
    </>
  );
}

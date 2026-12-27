// 대기실 조각: 고른 게임 칸 · 규칙 한눈에 보기 · 아래에서 올라오는 판(게임 고르기 · 규칙 바꾸기).
// 모양은 styles.css 의 「대기실」 (.waiting · .lb-*) 이 그린다.
import { Fragment, type ComponentChildren } from 'preact';
import { GAME_LIST } from '../engine/registry';
import type { SettingDef } from '../engine/types';
import { play } from '../sound/sfx';
import { usePhone } from './useWide';
import { AboutTiles } from './About';
import { GameIcon, GameLabel } from './GameIcon';
import { picksGame, type RuleRow } from './lobbyRules';
import { EntryIcon } from './PhonePicker';
import type { Entry } from './catalog';

/** 아래에서 올라오는 큰 판. 바깥을 누르거나 「다 됐어요」를 누르면 닫힌다 */
/** tall = 높이를 고정한다 (게임 고르기: 설명이 바뀌어도 칸이 안 움직이게). grid = 눕힌 폰에서 줄들을 두 칸으로 */
export function LobbySheet(props: { title: string; done?: string; tall?: boolean; grid?: boolean; onClose: () => void; children: ComponentChildren }) {
  const close = () => { play('tap'); props.onClose(); };
  return (
    <div class="sheet-backdrop" onClick={props.onClose}>
      <div class={`sheet lb-sheet${props.tall ? ' tall' : ''}`} role="dialog" aria-label={props.title} onClick={(e) => e.stopPropagation()}>
        <div class="sheet-head">
          <b><GameLabel text={props.title} /></b>
          {/* 눕힌 폰은 아래 큰 단추 자리가 아까워서 여기서 닫는다 (styles.css) */}
          <button class="chip ghost lb-x" aria-label="닫기" onClick={close}><i>✕</i><span aria-hidden="true">{props.done ?? '다 됐어요'}</span></button>
        </div>
        <div class={`lb-sheet-body${props.grid ? ' grid2' : ''}`}>{props.children}</div>
        <button class="btn primary big lb-done" onClick={close}>{props.done ?? '다 됐어요'}</button>
      </div>
    </div>
  );
}

/** 지금 고른 게임. onChange 가 있으면(방장) 눌러서 바꾼다 */
/** entry = 폰에서는 「미니 골프」 처럼 안에서 고른 것까지 */
export function GameCard(props: { game: string; entry?: Entry; onChange?: () => void }) {
  const g = GAME_LIST.find((x) => x.id === props.game) ?? GAME_LIST[0];
  const body = (
    <>
      <span class="lb-game-emoji">{props.entry ? <EntryIcon e={props.entry} /> : <GameIcon id={g.id} emoji={g.emoji} />}</span>
      <span class="lb-game-text"><b>{props.entry?.title ?? g.title}</b><small>{props.entry?.blurb ?? g.blurb}</small></span>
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

/** 바꾼 규칙이 있을 때만: 처음 규칙으로 (게임을 고르는 줄은 그대로 둔다) */
export function RuleReset(props: { rows: RuleRow[]; onSet: (key: string, value: unknown) => void }) {
  const list = props.rows.filter((r) => r.changed && !picksGame(r.def));
  return list.length ? <button class="chip ghost lb-reset" onClick={() => { play('tap'); for (const r of list) props.onSet(r.def.key, r.basic); }}>↺ 바꾼 규칙 {list.length}개를 처음대로</button> : null;
}

export function RuleRows(props: { rows: RuleRow[]; onSet?: (key: string, value: unknown) => void; /** 폰: 게임을 고르는 줄은 게임 고르기 창으로 보낸다 */ onChoose?: () => void }) {
  const phone = usePhone();
  return (
    <>
      {props.rows.map(({ def: d, value, text }) => (
        <div key={d.key} class={`row lb-row${props.onSet ? ' edit' : ''}`}>
          {d.help && !phone ? <span class="setting-label"><b>{d.label}</b><small>{d.help}</small></span> : <b>{d.label}</b>}
          {props.onChoose && picksGame(d) ? (
            <button class="chip lb-choose" onClick={() => { play('tap'); props.onChoose!(); }}><b><GameLabel text={text} /></b> 바꾸기</button>
          ) : props.onSet && picksGame(d) ? (
            <AboutTiles value={String(value)} shelves={shelves(d)} onPick={(v) => props.onSet!(d.key, v)} />
          ) : props.onSet ? (
            shelves(d).map(([shelf, list]) => (
              <Fragment key={shelf}>
                {shelf && <div class="chip-shelf">{shelf}</div>}
                <div class={`chips seg${list.length > 4 || list.reduce((n, o) => n + o.label.length + 3, 0) > 26 ? ' many' : ''}`}>
                  {list.map((o) => (
                    <button key={String(o.value)} class={`chip${value === o.value ? ' on' : ''}`} aria-pressed={value === o.value}
                      onClick={() => { play('tap'); props.onSet!(d.key, o.value); }}>{o.label}</button>
                  ))}
                </div>
              </Fragment>
            ))
          ) : <span class="lb-value">{text}</span>}
          {/* 폰: 이름과 단추를 한 줄에 놓고 도움말은 그 아래 */}
          {d.help && phone && <small class="lb-help">{d.help}</small>}
        </div>
      ))}
    </>
  );
}

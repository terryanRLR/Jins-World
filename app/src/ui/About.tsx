// 게임 설명 칸 (가족 피드백 2026-12-24: 「제목만으로는 잘 모르겠다」). 게임을 고르는 모든 화면이 같이 쓴다.
// 컴퓨터: 칸 위에 마우스를 올리거나 Tab 으로 옮겨 가면 설명이 바뀐다.
// 폰: 칸마다 있는 ❔ 를 누르면 설명만 나온다 (게임은 안 바뀐다). 읽고 나서 「이걸로 하기」로 바로 고를 수도 있다.
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { AboutLine, About } from '../data/gameAbout';
import type { SettingDef } from '../engine/types';
import { play } from '../sound/sfx';
import { MiniIcon, miniOf } from './GameIcon';

/** 지금 보일 설명: 마우스 · 키보드가 있는 칸 → ❔ 로 물어본 칸 → 고른 칸 */
export const lookAt = (over: string | null, asked: string | null, value: string): string => over ?? asked ?? value;

/** Tab 으로 온 것만 (손가락 · 마우스로 눌러서 생긴 초점은 뺀다) */
function byKeyboard(el: EventTarget | null): boolean {
  try { return !!(el as Element | null)?.matches?.(':focus-visible'); } catch { return false; }
}

export function useAbout() {
  const [over, setOver] = useState<string | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  return {
    over, asked,
    clear: () => { setOver(null); setAsked(null); },
    ask: setAsked,
    /** 칸을 감싸는 자리에 단다 */
    cell: (id: string) => ({
      // 손가락도 pointerenter 를 내지만, 폰에서는 ❔ 로만 본다 (고르려고 누를 때마다 설명이 튀어나오지 않게)
      onPointerEnter: (e: PointerEvent) => { if (e.pointerType !== 'touch') setOver(id); },
      onPointerLeave: () => setOver(null),
      onFocusCapture: (e: FocusEvent) => { if (byKeyboard(e.target)) setOver(id); },
      onBlurCapture: () => setOver(null),
    }),
  };
}

/** ❔ 단추. 칸 위에 겹쳐 있지만 칸 단추 밖에 있어서, 눌러도 게임이 안 골라진다 */
export function AskButton(props: { title: string; open: boolean; onAsk: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <button ref={ref} type="button" class={`ab-ask${props.open ? ' on' : ''}`} tabIndex={-1}
      aria-label={`${props.title} 설명 보기`} aria-expanded={props.open}
      onClick={() => {
        play('tap');
        props.onAsk();
        // 아래에 뜬 설명이 방금 누른 칸을 가리지 않게
        const cell = ref.current?.parentElement;
        requestAnimationFrame(() => cell?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }));
      }}><i aria-hidden="true">?</i></button>
  );
}

/** 설명 칸. 폰에서는 물어봤을 때만 보인다 (idle 은 styles.css 가 숨긴다) */
export function AboutPane(props: {
  /** 이모지나 게임 그림 */
  emoji: ComponentChildren; title: string; about?: About;
  /** 아무것도 안 가리키고 있다 = 고른 게임의 설명 */
  idle: boolean;
  /** 지금 고른 게임인가 */
  on: boolean;
  /** ❔ 로 연 설명이면 닫기 · 바로 고르기 */
  onClose?: () => void;
  onPick?: () => void;
}) {
  if (!props.about) return null;
  const { play: how, win, note } = props.about;
  return (
    <div class={`ab-pane${props.idle ? ' idle' : ''}`} role="region" aria-label="게임 설명" aria-live="polite">
      <div class="ab-head">
        <span class="ab-emoji" aria-hidden="true">{props.emoji}</span>
        <b>{props.title}</b>
        {props.on && <span class="ab-on">✔ 고름</span>}
        {props.onPick && !props.on && <button type="button" class="btn primary ab-pick" onClick={props.onPick}>이걸로 하기</button>}
        {props.onClose && <button type="button" class="chip ghost ab-close" aria-label="설명 닫기" onClick={() => { play('tap'); props.onClose!(); }}>✕</button>}
      </div>
      <p>{how}</p>
      <p class="ab-win"><span aria-hidden="true">🏆</span> {win}</p>
      {note && <p class="ab-note"><span aria-hidden="true">👥</span> {note}</p>}
    </div>
  );
}

/** 폰에서만 보이는 한 줄 */
export const AboutHint = () => <p class="ab-hint"><i aria-hidden="true">?</i> 를 누르면 어떤 게임인지 알려 줘요</p>;

type Option = SettingDef['options'][number];
const split = (o: Option) => { const i = o.label.indexOf(' '), m = miniOf(o.label), e = o.label.slice(0, i); return { emoji: m ? <MiniIcon id={m.id} emoji={e} /> : e, title: o.label.slice(i + 1), about: o.about as AboutLine }; };

/** 게임을 고르는 스위치(미니게임 · 주사위 마당 모드): 단추마다 한 줄 설명, 자세한 것은 설명 칸에 */
export function AboutTiles(props: { value: string; shelves: [string, Option[]][]; onPick: (v: Option['value']) => void }) {
  const ab = useAbout();
  const all = props.shelves.flatMap(([, list]) => list);
  const see = all.find((o) => String(o.value) === lookAt(ab.over, ab.asked, props.value)) ?? all[0];
  const s = split(see);
  // 여기는 골라도 판이 안 닫힌다 → 고른 게임의 설명을 이어서 보여 준다
  const pick = (o: Option) => { play('tap'); ab.ask(String(o.value)); props.onPick(o.value); };
  return (
    <div class="ab-wrap">
      <div class="ab-list">
        <AboutHint />
        {props.shelves.map(([shelf, list]) => (
          <div key={shelf} role="group" aria-label={shelf || undefined}>
            {shelf && <div class="chip-shelf">{shelf}</div>}
            <div class="ab-rows">
              {list.map((o) => {
                const id = String(o.value);
                const { emoji, title, about } = split(o);
                const on = id === props.value;
                return (
                  <div key={id} class={`ab-cell${id === String(see.value) && !on ? ' see' : ''}`} {...ab.cell(id)}>
                    <button type="button" class={`ab-row${on ? ' on' : ''}`} data-pick={id} aria-pressed={on}
                      aria-label={o.label} aria-describedby={`ab-${id}`} onClick={() => pick(o)}>
                      <span class="ab-emoji">{emoji}</span>
                      <span class="ab-text"><b>{title}</b><small id={`ab-${id}`}>{about.blurb}</small></span>
                    </button>
                    <AskButton title={title} open={ab.asked === id} onAsk={() => ab.ask(ab.asked === id ? null : id)} />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <AboutPane {...s} on={String(see.value) === props.value} idle={ab.over === null && ab.asked === null}
        onClose={ab.asked !== null ? () => ab.ask(null) : undefined}
        onPick={ab.asked !== null ? () => pick(see) : undefined} />
    </div>
  );
}

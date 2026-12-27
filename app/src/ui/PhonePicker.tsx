// 폰의 게임 고르기 (0.85.0, 오빠 요청 2026-12-27: 「게임 고르는 것부터 설정하는 거 많이 힘드니까」).
// 미니게임과 주사위 놀이까지 한 창에 펼쳐서 누르면 바로 골라지고, 아래(눕히면 오른쪽) 칸에서 설명을 읽고 규칙을 바꾸거나 시작한다.
// 컴퓨터 · 태블릿은 GamePicker.tsx 그대로. 목록은 catalog.ts, 모양은 styles.css 「폰의 게임 고르기」.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { GAME_CATS, type GameCat } from '../engine/registry';
import { play } from '../sound/sfx';
import { search, type Entry } from './catalog';
import { GameIcon, pickIcon } from './GameIcon';

export const EntryIcon = (props: { e: Entry }) => (props.e.set ? <>{pickIcon(props.e.label) ?? props.e.emoji}</> : <GameIcon id={props.e.game} emoji={props.e.emoji} />);

export interface StartInfo { can: boolean; label: string; go: () => void }

export function PhonePicker(props: {
  list: Entry[];
  /** 지금 고른 것 (catalog.ts 의 key) */
  value: string;
  recent: string[];
  onPick: (e: Entry) => void;
  onRules: () => void;
  onClose: () => void;
  start: StartInfo;
}) {
  const { list } = props;
  const now = list.find((e) => e.key === props.value) ?? list[0];
  const recent = useMemo(() => props.recent.map((k) => list.find((e) => e.key === k)).filter((e): e is Entry => !!e), [props.recent.join(), list]);
  const cats = GAME_CATS.filter((c) => list.some((e) => e.cat === c.id));
  const [cat, setCat] = useState<GameCat | 'recent'>(now?.cat ?? 'dice');
  const [shelf, setShelf] = useState('');
  const [text, setText] = useState('');
  // 누르기 전에는 한 줄, 누르면 설명까지
  const [open, setOpen] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const found = search(list, text);
  const mine = cat === 'recent' ? recent : list.filter((e) => e.cat === cat);
  const shelves = cat === 'recent' ? [] : [...new Map(mine.map((e) => [e.shelf, e.shelfShort])).entries()].filter(([s]) => s);
  const chips = shelves.length > 2 ? shelves : [];
  const shown = text.trim() ? found : chips.length && shelf ? mine.filter((e) => e.shelf === shelf) : mine;
  const heads = !text.trim() && !shelf && shelves.length > 1;
  const top = () => { if (body.current) body.current.scrollTop = 0; };
  useEffect(top, [cat, shelf, text]);
  // 고른 것이 처음부터 보이게
  useEffect(() => { body.current?.querySelector('[aria-pressed=true]')?.scrollIntoView?.({ block: 'center' }); }, []);
  const pick = (e: Entry, el: HTMLElement) => {
    play('tap'); setOpen(true); if (e.key !== props.value) props.onPick(e);
    (document.activeElement as HTMLElement | null)?.blur?.(); requestAnimationFrame(() => el.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }));
  };
  const tile = (e: Entry) => (
    <button key={e.key} class={`gp-tile${e.key === props.value ? ' on' : ''}`} data-game={e.game} data-pick={e.key} disabled={!e.ready} aria-pressed={e.key === props.value}
      onClick={(ev) => pick(e, ev.currentTarget as HTMLElement)}>
      <span class="gp-icon" aria-hidden="true"><EntryIcon e={e} /></span>
      <b>{e.title}</b>
      <small>{e.ready ? e.blurb : '곧 나와요'}</small>
    </button>
  );
  return (
    <div class="sheet-backdrop gp-back" onClick={props.onClose}>
      <div class={`sheet gp${open ? ' open' : ''}`} role="dialog" aria-label="게임 고르기" onClick={(e) => e.stopPropagation()}>
        <form class="gp-head" role="search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur?.(); const one = text.trim() && found.length === 1 ? found[0] : null; if (one?.ready) { play('tap'); setOpen(true); if (one.key !== props.value) props.onPick(one); } }}>
          <label class="gp-find"><span aria-hidden="true">🔍</span>
            <input value={text} type="text" inputMode="search" enterKeyHint="search" maxLength={12} placeholder="게임 찾기 (ㅋㅌ 도 돼요)" aria-label="게임 이름으로 찾기"
              onInput={(e) => { setText((e.target as HTMLInputElement).value); setOpen(false); }} />
            {text && <button type="button" class="gp-wipe" aria-label="지우기" onClick={() => setText('')}>✕</button>}
          </label>
          <button type="button" class="chip ghost gp-x" aria-label="닫기" onClick={() => { play('tap'); props.onClose(); }}>✕</button>
        </form>
        <div class="gp-tabs" role="tablist">
          {recent.length > 0 && (
            <button type="button" role="tab" aria-selected={cat === 'recent' && !text} class={`gp-tab${cat === 'recent' && !text ? ' on' : ''}`} data-cat="recent"
              onClick={() => { play('tap'); setText(''); setShelf(''); setCat('recent'); }}><i>🕘</i>최근</button>
          )}
          {cats.map((c) => (
            <button key={c.id} type="button" role="tab" aria-selected={c.id === cat && !text} data-cat={c.id} class={`gp-tab${c.id === cat && !text ? ' on' : ''}`}
              onClick={() => { play('tap'); setText(''); setShelf(''); setCat(c.id); }}><i>{c.emoji}</i>{c.title}</button>
          ))}
        </div>
        <div class="gp-main">
          {/* 갈래만 보기. 한 번 더 누르면 다시 모두 */}
          {chips.length > 0 && !text.trim() && (
            <div class="gp-shelves" role="group" aria-label="미니게임 갈래">
              {chips.map(([s, short]) => <button key={s} type="button" class={`gp-chip${s === shelf ? ' on' : ''}`} aria-pressed={s === shelf} onClick={() => { play('tap'); setShelf(s === shelf ? '' : s); }}>{short}</button>)}
            </div>
          )}
          <div class="gp-list" ref={body}>
            {text.trim() && !found.length && <p class="gp-none">「{text.trim()}」 은 없어요. 이름의 한 글자나 첫소리만 써 봐요.</p>}
            {shown.map((e, i) => (heads && e.shelf !== shown[i - 1]?.shelf ? <><h3 key={`h${e.shelf}`} class="gp-shelf">{e.shelf}</h3>{tile(e)}</> : tile(e)))}
          </div>
        </div>
        {now && (
          <div class="gp-tray" role="region" aria-label="고른 게임" aria-live="polite">
            <div class="gp-now">
              <span class="gp-icon" aria-hidden="true"><EntryIcon e={now} /></span>
              <span class="gp-name"><b>{now.title}</b><small>{now.blurb}</small></span>
              {open && <button type="button" class="chip ghost gp-fold" aria-label="설명 접기" onClick={() => { play('tap'); setOpen(false); }}>▾</button>}
            </div>
            {now.about && (
              <div class="gp-about">
                <p>{now.about.play}</p>
                <p class="ab-win"><span aria-hidden="true">🏆</span> {now.about.win}</p>
                {now.about.note && <p class="ab-note"><span aria-hidden="true">👥</span> {now.about.note}</p>}
              </div>
            )}
            <div class="gp-acts">
              <button type="button" class="btn gp-rules" aria-label="규칙 바꾸기" onClick={() => { play('tap'); props.onRules(); }}>⚙<span class="gp-long"> 규칙</span></button>
              {props.start.can
                ? <button type="button" class="btn primary gp-go" onClick={() => { play('tap'); props.start.go(); }}><span>▶ <span class="gp-long">바로 </span>시작</span></button>
                : <button type="button" class="btn primary gp-go" onClick={() => { play('tap'); props.onClose(); }}><span>이걸로<span class="gp-long"> 할게요</span></span><small class="gp-long">{props.start.label}</small></button>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** 대기실의 「요즘 한 게임」 한 줄: 누르면 바로 골라진다 */
export function RecentRow(props: { list: Entry[]; recent: string[]; value: string; onPick: (e: Entry) => void }) {
  const got = props.recent.map((k) => props.list.find((e) => e.key === k)).filter((e): e is Entry => !!e && e.key !== props.value).slice(0, 4);
  if (!got.length) return null;
  return (
    <div class="gp-recent" role="group" aria-label="요즘 한 게임">
      {got.map((e) => (
        <button key={e.key} type="button" data-pick={e.key} aria-label={`${e.title} 고르기`} onClick={() => { play('tap'); props.onPick(e); }}>
          <span class="gp-icon" aria-hidden="true"><EntryIcon e={e} /></span><b>{e.title}</b>
        </button>
      ))}
    </div>
  );
}

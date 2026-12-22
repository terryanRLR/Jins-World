// 세로 화면의 사람 줄: 작은 칸을 한 줄로 놓고 옆으로 넘긴다 (대기실 · 폰 하나 준비 · 미니게임 · 라이어 찾기 · 연습 주사위).
// 줄이 옆으로 굴러가면 안의 말풍선이 잘리므로, 말풍선은 줄 밖(Says)에 이름을 붙여 따로 그린다.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ChatMsg, Player } from '../net/room';
import { LONG_PRESS_MS } from '../engine/throwing';
import { LEVELS, LEVEL_EMOJI, LEVEL_LABEL } from '../data/npcs';
import type { NpcLevel } from '../engine/types';
import { play } from '../sound/sfx';
import { LAYOUT_EVENT } from './layout';
import { seatBox } from './seatSpot';
import { Bubble } from './Social';
import { oppGrid } from './Table';

/** 지금 가로 화면인지 (화면을 돌리거나 설정을 바꾸면 다시 그린다) */
export function useWide(): boolean {
  const read = () => document.documentElement.classList.contains('wide');
  const [wide, setWide] = useState(read);
  useEffect(() => {
    const f = () => setWide(read());
    f();
    window.addEventListener(LAYOUT_EVENT, f);
    return () => window.removeEventListener(LAYOUT_EVENT, f);
  }, []);
  return wide;
}

interface SaysProps {
  seats: string[];
  bubbles: Record<string, ChatMsg>;
  names: Record<string, string>;
  players: Record<string, Player>;
}

/** 줄 위에 뜨는 말풍선들. 말한 사람 쪽에 붙되 화면 밖으로는 안 나가고, 옆으로 넘어가 안 보이는 사람 말도 나온다 */
function Says(props: SaysProps & { tick: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<Record<string, number>>({});
  const talking = props.seats.filter((s) => props.bubbles[s]);
  const key = talking.join();
  useLayoutEffect(() => {
    const w = box.current?.getBoundingClientRect();
    if (!w || !w.width) return;
    const next: Record<string, number> = {};
    for (const s of talking) {
      const b = seatBox(s);
      next[s] = b ? Math.min(1, Math.max(0, (b.left + b.width / 2 - w.left) / w.width)) : 0.5;
    }
    setAt(next);
  }, [key, props.tick]);
  return (
    <div class="strip-says" ref={box}>
      {talking.map((s) => (
        <div key={s} class="strip-say" style={{ '--f': at[s] ?? 0.5 }}>
          <Bubble msg={props.bubbles[s]} deco={props.players[s]?.deco} color={props.players[s]?.color} who={props.names[s]} />
        </div>
      ))}
    </div>
  );
}

/** 옆으로 넘기는 한 줄. focus 자리가 바뀌면 그 사람이 보이게 저절로 넘어간다 */
export function SeatStrip(props: { class: string; style?: Record<string, number>; scroll?: boolean; focus?: string; says?: SaysProps; children: ComponentChildren }) {
  const row = useRef<HTMLDivElement>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const el = props.focus ? document.getElementById(`seat-${props.focus}`) : null;
    const r = row.current;
    if (!props.scroll || !el || !r || !r.contains(el) || r.scrollWidth <= r.clientWidth) return;
    const a = el.getBoundingClientRect();
    const b = r.getBoundingClientRect();
    r.scrollTo?.({ left: r.scrollLeft + a.left - b.left - (b.width - a.width) / 2, behavior: 'smooth' });
  }, [props.focus, props.scroll]);
  return (
    <div class={`strip-wrap${props.scroll ? ' scroll' : ''}`}>
      <div class={`${props.class} seat-strip`} style={props.style} ref={row} onScroll={props.says ? () => setTick((n) => n + 1) : undefined}>
        {props.children}
      </div>
      {props.scroll && props.says && <Says {...props.says} tick={tick} />}
    </div>
  );
}

/** 게임 중 상대 칸 줄. 세로에서 상대가 다섯 이상이면 두 줄로 쌓지 않고 한 줄로 넘긴다 */
export function OppRow(props: { n: number; /** 이때는 다 보여야 하니 한 줄로 안 넘기고 쌓는다 */ all?: boolean; focus?: string; says: SaysProps; children: ComponentChildren }) {
  const wide = useWide();
  const g = oppGrid(props.n);
  return (
    <SeatStrip class={`${g.class} slim`} style={g.style} scroll={!wide && !props.all && props.n >= 5} focus={props.focus} says={props.says}>
      {props.children}
    </SeatStrip>
  );
}

/** 작은 칸에 쓰는 이름: 끝에 붙은 이모지는 뺀다 (좁은 칸에서 줄이 하나 더 생긴다. 누르면 다 보인다) */
export const shortName = (name: string) => name.replace(/[\s\p{Extended_Pictographic}\uFE0F\u200D]+$/u, '') || name;

/** 대기실의 작은 사람 칸. 누르면 그 사람 창이 열린다 (얼굴을 길게 누르면 던지기라서, 길게 눌렀다 뗀 것은 뺀다) */
export function MiniSeat(props: { label: string; ok: boolean; mark: string; onOpen: () => void; children: ComponentChildren }) {
  const down = useRef(0);
  const open = () => { play('tap'); props.onOpen(); };
  return (
    <div class={`lobby-seat mini${props.ok ? ' ok' : ' wait'}`} role="button" tabIndex={0} aria-label={props.label}
      onPointerDown={() => { down.current = Date.now(); }}
      onClick={() => { const held = down.current ? Date.now() - down.current : 0; down.current = 0; if (held < LONG_PRESS_MS) open(); }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }}>
      <span class="mini-state" aria-hidden="true">{props.mark}</span>
      {props.children}
    </div>
  );
}

/** 줄 위 한 줄: 몇 명 · 누구를 기다리는지 (옆으로 넘어가 안 보여도 알 수 있게) + 늘 보이는 더하기 단추 */
export function StripHead(props: { count: number; max: number; ready?: { ok: number; all: number; waiting: string[] }; addLabel?: string; onAdd?: () => void }) {
  const r = props.ready;
  return (
    <div class="strip-head">
      <b>{props.count}/{props.max}명</b>
      {r && (
        <span class={`strip-ready${r.waiting.length ? '' : ' yes'}`}>
          {r.waiting.length ? <>준비 {r.ok}/{r.all} <small>⏳ {r.waiting.join(', ')}</small></> : '✔ 모두 준비됐어요'}
        </span>
      )}
      {props.onAdd && <button class="chip add-npc" onClick={() => { play('tap'); props.onAdd!(); }}>{props.addLabel}</button>}
    </div>
  );
}

/** 사람 창: 작은 칸에서 뺀 것(긴 이름 · 칭호 · 빚 · 난이도 · 빼기 · 방장 주기)을 크게 */
export function PersonCard(props: {
  face: ComponentChildren; name: string; color: string; lines: string[];
  level?: NpcLevel; onLevel?: (l: NpcLevel) => void; onRemove?: () => void; onGive?: () => void;
}) {
  return (
    <div class="person">
      <div class="person-top">
        {props.face}
        <div class="person-text">
          <b style={{ color: props.color }}>{props.name}</b>
          {props.lines.map((l) => <span key={l}>{l}</span>)}
        </div>
      </div>
      {props.level && props.onLevel && (
        <div class="npc-level-row" role="group" aria-label="NPC 난이도">
          {LEVELS.map((l) => (
            <button key={l} class={`btn${props.level === l ? ' on' : ''}`} aria-pressed={props.level === l}
              onClick={() => { play('tap'); props.onLevel!(l); }}>{LEVEL_EMOJI[l]} {LEVEL_LABEL[l]}</button>
          ))}
        </div>
      )}
      {props.onGive && <button class="btn big" onClick={() => { play('tap'); props.onGive!(); }}>👑 방장 넘겨주기</button>}
      {props.onRemove && <button class="btn big ghost" onClick={() => { play('tap'); props.onRemove!(); }}>✕ 자리에서 빼기</button>}
    </div>
  );
}

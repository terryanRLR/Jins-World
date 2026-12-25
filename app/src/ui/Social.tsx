// 채팅 · 빠른 말 · 이모지 리액션 (설계안 5-1, 5-3)
import { seatBox } from './seatSpot';
import { useEffect, useRef, useState } from 'preact/hooks';
import { normalizeDeco, textColorOf } from '../profile/deco';
import type { ChatMsg, FxMsg } from '../net/room';
import { play } from '../sound/sfx';
import { emojiOnly as isEmojiOnly } from '../engine/ruleCards';

export const QUICK_COMMON = ['빨리 해~', 'ㅋㅋㅋㅋ', '봐줘~', '한 판 더!', '잘했어 👍', '억울해 😭', '잠깐만!', '화장실 🚽'];
export const REACTIONS = ['😂', '👏', '🎉', '😡', '😱', '💖'];

/** 이모지 하나만 보내면 크게 보인다 */
export function isSingleEmoji(text: string): boolean {
  const t = text.trim();
  return Array.from(t).length <= 2 && /\p{Extended_Pictographic}/u.test(t) && !/[\p{L}\p{N}]/u.test(t);
}

/** 자리마다 최근 3.5초 안에 보낸 말 하나 (아바타 위 말풍선) */
export function useBubbles(chat: (ChatMsg & { id: string })[], now: number): Record<string, ChatMsg & { id: string }> {
  const out: Record<string, ChatMsg & { id: string }> = {};
  for (const m of chat) {
    if (m.at && now - m.at < 3500) out[m.seat] = m;
  }
  return out;
}

/** 말풍선. deco · color 를 주면 꾸민 모양 (설계안 5-2) */
export function Bubble(props: { msg?: ChatMsg; deco?: unknown; color?: string; /** 말한 사람 이름을 앞에 붙인다 */ who?: string }) {
  if (!props.msg) return null;
  const big = isSingleEmoji(props.msg.text);
  const deco = normalizeDeco(props.deco);
  const c = textColorOf(deco, props.color ?? '#888');
  return (
    <div class={`bubble shape-${deco.bubble}${big ? ' big' : ''}`} style={{ '--bc': c.dark, '--bcl': c.light }}>
      <span class="bubble-in">{props.who && <small class="bubble-who">{props.who}</small>}{props.msg.text}</span>
    </div>
  );
}

export function ChatSheet(props: {
  open: boolean;
  chat: (ChatMsg & { id: string })[];
  names: Record<string, string>;
  colors: Record<string, string>;
  extraQuick?: string[];
  /** 룰 카드 「이모지로만 말하기」 */
  emojiOnly?: boolean;
  onSend: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (props.open && logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [props.open, props.chat.length]);
  if (!props.open) return null;
  const send = (t: string) => {
    const v = t.trim();
    if (!v) return;
    if (props.emojiOnly && !isEmojiOnly(v)) { play('error'); return; }
    props.onSend(v);
    setText('');
  };
  return (
    <div class="sheet-backdrop" onClick={props.onClose}>
      <div class="sheet lb-sheet chat-sheet" role="dialog" aria-label="채팅" onClick={(e) => e.stopPropagation()}>
        <div class="sheet-head">
          <b>💬 채팅</b>
          <button class="chip ghost" aria-label="닫기" onClick={props.onClose}>✕</button>
        </div>
        <div class="chat-log" ref={logRef}>
          {props.chat.length === 0 && <div class="hint">아직 조용해요</div>}
          {props.chat.map((m) => (
            <div key={m.id} class="chat-line">
              <b style={{ color: props.colors[m.seat] ?? '#ccc' }}>{props.names[m.seat] ?? '나간 사람'}</b>
              <span class={isSingleEmoji(m.text) ? 'big' : ''}>{m.text}</span>
            </div>
          ))}
        </div>
        <div class="chips quick">
          {props.emojiOnly && <span class="hint">😶 이번 판은 이모지만 쓸 수 있어요</span>}
          {(props.emojiOnly ? REACTIONS : [...(props.extraQuick ?? []), ...QUICK_COMMON]).map((q) => (
            <button key={q} class="chip" onClick={() => send(q)}>{q}</button>
          ))}
        </div>
        <form class="chat-input" onSubmit={(e) => { e.preventDefault(); send(text); }}>
          <input value={text} maxLength={30} placeholder="30글자까지"
            onInput={(e) => setText((e.target as HTMLInputElement).value)} aria-label="채팅 입력" />
          <button class="btn primary" disabled={!text.trim() || (props.emojiOnly && !isEmojiOnly(text))}>보내기</button>
        </form>
      </div>
    </div>
  );
}

const RATE_WINDOW = 1000;
const RATE_MAX = 3;

export function ReactionBar(props: { onReact: (emoji: string) => void; onChat: () => void; unread: boolean }) {
  const sent = useRef<number[]>([]);
  const react = (e: string) => {
    const now = Date.now();
    sent.current = sent.current.filter((t) => now - t < RATE_WINDOW);
    if (sent.current.length >= RATE_MAX) return; // 1초에 3개까지 (도배 막기)
    sent.current.push(now);
    play('react');
    props.onReact(e);
  };
  return (
    <div class="reaction-bar">
      {REACTIONS.map((e) => (
        <button key={e} class="react" onClick={() => react(e)} aria-label={`리액션 ${e}`}>{e}</button>
      ))}
      <button class={`react chat-btn${props.unread ? ' unread' : ''}`} onClick={props.onChat} aria-label="채팅">💬</button>
    </div>
  );
}

interface Floater { id: string; emoji: string; x: number; y: number; count: number }

/** 리액션이 보낸 사람 아바타에서 위로 떠오른다. 같은 이모지가 한꺼번에 오면 「🎉×4」로 합친다. */
export function FxLayer(props: { fx: (FxMsg & { id: string })[]; onIncoming: (m: FxMsg) => void }) {
  const [items, setItems] = useState<Floater[]>([]);
  const seen = useRef(new Set<string>());
  useEffect(() => {
    for (const f of props.fx) {
      if (seen.current.has(f.id)) continue;
      seen.current.add(f.id);
      if (f.to) continue; // 던지기는 ThrowLayer 가 그린다
      props.onIncoming(f);
      const box = seatBox(f.seat);
      const x = box ? box.left + box.width / 2 : window.innerWidth / 2;
      const y = box ? box.top : window.innerHeight - 80;
      setItems((prev) => {
        const recent = prev.find((p) => p.emoji === f.emoji && Math.abs(p.x - x) < 400 && p.count < 9 && Number(p.id.split(':')[1]) > Date.now() - 600);
        if (recent) return prev.map((p) => (p === recent ? { ...p, count: p.count + 1 } : p));
        return [...prev, { id: `${f.id}:${Date.now()}`, emoji: f.emoji, x, y, count: 1 }];
      });
      setTimeout(() => setItems((prev) => prev.filter((p) => !p.id.startsWith(f.id + ':'))), 2200);
    }
  }, [props.fx]);
  return (
    <div class="fx-layer" aria-hidden="true">
      {items.map((i) => (
        <span key={i.id} class={`floater${i.count > 1 ? ' combo' : ''}`} style={{ left: `${i.x}px`, top: `${i.y}px` }}>
          {i.emoji}{i.count > 1 ? `×${i.count}` : ''}
        </span>
      ))}
    </div>
  );
}

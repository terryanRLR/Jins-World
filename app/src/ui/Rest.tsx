// 쉬는 시간 화면 (규칙은 engine/pause.ts): ⏸ 단추를 누르면 나오는 판, 모두 쉬는 화면, 늦게 온 사람에게 묻는 창.
import { useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { COUNT_MS, LIMIT_MS, PER_GAME, WHY, WHY_LIST, isResting, type PauseField, type Why } from '../engine/pause';
import type { Player } from '../net/room';
import { buzz, play } from '../sound/sfx';
import { count } from '../sound/miniSound';
import { Avatar } from './Avatar';
import { LobbySheet } from './LobbyParts';

const MIN = Math.round(LIMIT_MS / 60_000);
export const clockText = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** 예약했을 때 모두에게 뜨는 한 줄 */
export const askText = (p: PauseField, names: Record<string, string>) => (p.now ? `${WHY[p.now.why].emoji} ${names[p.now.by] ?? '누군가'}님 ${WHY[p.now.why].title}! 이번 차례가 끝나면 멈춰요` : '');

/** ⏸ 를 누르면 나오는 판. 여기서 까닭을 한 번 더 눌러야 멈춘다 (실수로 안 눌리게) */
export function RestSheet(props: {
  p: PauseField; me: string; names: Record<string, string>;
  /** 나머지가 모두 NPC */
  alone: boolean;
  onRest: (why: Why) => void; onCancel: () => void;
  /** 「나만 다녀올게」 (NPC 가 대신) */
  onSolo?: () => void;
  onClose: () => void;
}) {
  const { p, me, alone } = props; const n = p.now;
  const spent = !alone && (p.used[me] ?? 0) >= PER_GAME;
  return (
    <LobbySheet title="⏸ 쉬는 시간" done="닫기" onClose={props.onClose}>
      <div class="rs-sheet">
        {n ? (
          <div class="rs-booked">
            <span class="rs-emoji">{WHY[n.why].emoji}</span>
            <b>{props.names[n.by] ?? '누군가'}님 {WHY[n.why].title}</b>
            <p>이번 차례(미니게임은 이번 판)가 끝나면 모두 멈춰요.</p>
            {n.by === me && <button class="btn" onClick={() => { play('tap'); props.onCancel(); props.onClose(); }}>쉬는 시간 취소</button>}
          </div>
        ) : (
          <>
            <p class="rs-lead">{alone ? '바로 멈춰요. 시간도 횟수도 마음껏!' : spent ? '이번 게임에서는 벌써 썼어요. 다른 사람은 쓸 수 있어요.' : `모두 같이 멈춰요. 이번 차례가 끝나면 시작하고, 길어야 ${MIN}분이에요.`}</p>
            <div class="rs-why">
              {WHY_LIST.map((w) => (
                <button key={w} class="btn" disabled={spent} onClick={() => { play('tap'); buzz(20); props.onRest(w); props.onClose(); }}>
                  <span class="rs-emoji">{WHY[w].emoji}</span>{WHY[w].title}
                </button>
              ))}
            </div>
            {!alone && !spent && <p class="hint">한 사람이 한 게임에 {PER_GAME}번만 쓸 수 있고, 쉬는 동안 판은 가려져요.</p>}
          </>
        )}
        {!alone && props.onSolo && (
          <button class="btn ghost rs-only" onClick={() => { play('tap'); props.onSolo!(); props.onClose(); }}>
            <span>🚽 급해요! 나만 다녀올게</span><small>게임은 이어지고 NPC가 대신 해요</small>
          </button>
        )}
      </div>
    </LobbySheet>
  );
}

/** 김이 나는 컵. 쉬는 까닭이 컵에 붙는다 */
function Mug(props: { emoji: string }) {
  return (
    <div class="rs-mug" aria-hidden="true">
      <svg viewBox="0 0 200 170">
        {[72, 98, 124].map((x, i) => <path key={x} class="rs-steam" style={{ animationDelay: `${i * 0.5}s` }} d={`M${x} 50 q-9 -11 0 -21 t0 -21`} fill="none" stroke="#f8f9fa" stroke-width="6" stroke-linecap="round" />)}
        <ellipse cx="98" cy="156" rx="78" ry="9" fill="rgba(0,0,0,.25)" />
        <path d="M140 80 h14 a23 23 0 0 1 0 46 h-16" fill="none" stroke="#e8590c" stroke-width="12" />
        <path d="M46 62 h104 v58 a32 32 0 0 1 -32 32 h-40 a32 32 0 0 1 -32 -32z" fill="#ff922b" />
        <ellipse cx="98" cy="62" rx="52" ry="11" fill="#ffc078" /><ellipse cx="98" cy="63" rx="43" ry="7.5" fill="#5c3a21" />
        <circle cx="98" cy="108" r="29" fill="#fff4e6" />
      </svg>
      <span>{props.emoji}</span>
    </div>
  );
}

/** 모두 쉬는 화면. 화면 전체를 덮는다 */
export function RestScreen(props: {
  p: PauseField; now: number; me: string; names: Record<string, string>; players: Record<string, Player>; away: Record<string, boolean>;
  onBack: () => void;
  /** 위 줄에 놓을 단추들 (나가기 · 채팅 …) */
  tools?: ComponentChildren;
}) {
  const { p, now, me, names, players } = props; const n = p.now!;
  const go = n.stage === 'go'; const left = go ? Math.max(1, Math.min(COUNT_MS / 1000, Math.ceil((n.goAt - now) / 1000))) : 0;
  const told = useRef(0);
  useEffect(() => { if (go && left !== told.current) { told.current = left; count(left); } }, [go, left]);
  const mine = n.wait.includes(me); const ok = !!n.ready[me]; const many = n.wait.length > 1;
  const w = WHY[n.why]; const last = n.until > 0 && n.until - now < 60_000;
  return (
    <div class={`rs${go ? ' go' : ''}`} role="dialog" aria-label="쉬는 시간">
      <div class="rs-top">{props.tools}</div>
      <div class="rs-main">
        <Mug emoji={w.emoji} />
        <h2>{names[n.by] ? `${names[n.by]}님, ` : ''}{w.title}</h2>
        {go ? <div class="rs-time" key={left} aria-live="assertive">{left}</div>
          : n.until > 0 ? <><div class={`rs-time${last ? ' last' : ''}`} aria-label="남은 쉬는 시간">{clockText(n.until - now)}</div><i class="rs-bar"><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, (n.until - now) / LIMIT_MS))})` }} /></i></>
            : <p class="rs-free">천천히 다녀와요. 게임은 그대로 멈춰 있어요.</p>}
      </div>
      <div class="rs-side">
        {many && (
          <div class="rs-who">
            {n.wait.map((x) => players[x] && (
              <span key={x} class={n.ready[x] ? 'ok' : ''}>
                <Avatar avatar={players[x].avatar} size={48} ring={n.ready[x] ? '#69db7c' : undefined} dim={!n.ready[x]} badge={n.ready[x] ? '✔' : props.away[x] ? '💤' : undefined} />
                <small>{names[x]}</small>
              </span>
            ))}
          </div>
        )}
        {go ? <p class="rs-note">곧 시작해요!</p>
          : mine && !ok ? <button class="btn primary huge" onClick={() => { play('ding'); buzz(30); props.onBack(); }}>{many ? '준비 됐어요 👋' : '이어 하기 ▶'}</button>
            : <p class="rs-note">{ok ? `${n.wait.filter((x) => n.ready[x]).length}/${n.wait.length}명 준비! 다 오면 바로 시작해요` : `${names[n.by] ?? '누군가'}님을 기다리고 있어요`}</p>}
        {!go && n.until > 0 && <p class="hint">시간이 다 되면 저절로 시작해요. 아직 안 온 사람 자리는 NPC가 맡아요.</p>}
      </div>
    </div>
  );
}

/** 쉬는 시간이 끝난 뒤에 온 사람 */
export function LateModal(props: { onBack: () => void }) {
  return (
    <div class="modal-backdrop">
      <div class="modal">
        <div class="big-emoji">👋</div>
        <p>쉬는 시간이 끝나서 먼저 시작했어요. 지금은 NPC가 대신 하고 있어요.</p>
        <button class="btn primary big" onClick={() => { play('ding'); props.onBack(); }}>나 왔어요!</button>
      </div>
    </div>
  );
}

/**
 * 쉬는 동안 폰마다 심판에게 서버 시각을 알린다: 1분마다, 그리고 시간이 다 됐는데 안 끝날 때.
 * 심판 폰의 시계가 틀렸거나 바뀌어도 쉬는 시간이 길어지지 않는다.
 */
export function useRestTick(p: PauseField, now: () => number, send: () => void) {
  const ref = useRef({ p, now, send }); ref.current = { p, now, send };
  const on = isResting(p) && (p.now?.until ?? 0) > 0;
  useEffect(() => {
    if (!on) return;
    let last = performance.now();
    const id = setInterval(() => {
      const r = ref.current; const over = r.now() > (r.p.now?.until ?? Infinity) + 1_500;
      if (performance.now() - last < (over ? 5_000 : 60_000)) return;
      last = performance.now(); r.send();
    }, 1_000);
    return () => clearInterval(id);
  }, [on]);
}

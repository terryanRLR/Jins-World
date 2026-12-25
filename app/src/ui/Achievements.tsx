// 업적 · 칭호 화면과 방 안의 「해낸 일 세기」 (설계안 7-1)
import { useEffect, useRef, useState } from 'preact/hooks';
import { ACHIEVEMENTS, ACH_SHELVES, achById, countOf, newTracker, scan, titleText, type AchDef } from '../engine/achievements';
import { chooseTitle, enterCode, record, syncNow, useProgress } from '../profile/myProgress';
import { formatCode } from '../profile/progress';
import { play } from '../sound/sfx';
import { Medal } from './GameIcon';
import { LobbySheet } from './LobbyParts';

/**
 * 방에서 게임 상태가 바뀔 때마다 내가 해낸 일을 센다.
 * 새로 얻은 업적이 있으면 onFresh 로 알린다.
 */
export function useAchievementTracker(
  st: { session?: number; game?: string } | null,
  mySeat: string | null,
  playing: boolean,
  onFresh: (ids: string[]) => void,
) {
  const tracker = useRef(newTracker());
  const key = useRef('');
  useEffect(() => {
    if (!st || !mySeat || !playing) return;
    // 판 묶음(session) · 게임이 바뀌면 새로 센다 (들어오기 전 기록은 세지 않는다)
    const k = `${st.session ?? ''}:${st.game ?? ''}:${mySeat}`;
    if (k !== key.current) { key.current = k; tracker.current = newTracker(); }
    const ids = scan(tracker.current, st, mySeat);
    const fresh = record(ids);
    if (fresh.length > 0) onFresh(fresh);
  }, [st, mySeat, playing]);
}

/** 새로 얻은 업적 알림 글 */
export function freshText(ids: string[]): string {
  return ids.map((id) => `🏅 새 칭호! ${titleText(id)}`).join(' · ');
}

const RESULT_TEXT: Record<string, string> = {
  bad: '코드는 영어 · 숫자 8자리예요 (예: K7QM-4X2B)',
  missing: '그 코드의 기록이 없어요. 다시 확인해 주세요',
  offline: '서버에 닿지 못했어요. 인터넷을 확인해 주세요',
  same: '지금 쓰고 있는 코드예요',
  ok: '기록을 가져왔어요',
};

export function AchievementScreen(props: { onBack: () => void; online: boolean }) {
  const { progress, code } = useProgress();
  const [input, setInput] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);

  // 화면을 열면 서버와 한 번 맞춘다 (다른 폰에서 얻은 것을 가져오려고)
  useEffect(() => { if (props.online) void syncNow(); }, []);

  const gotCount = ACHIEVEMENTS.filter((a) => progress.got[a.id] !== undefined).length;

  const copy = async () => {
    if (!code) return;
    try { await navigator.clipboard.writeText(formatCode(code)); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* 복사가 막힌 브라우저 */ }
  };

  const submit = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    const r = await enterCode(input);
    setBusy(false);
    setMsg(RESULT_TEXT[r]);
    play(r === 'ok' ? 'join' : 'error');
    if (r === 'ok') setInput('');
  };

  return (
    <div class="screen ach">
      <div class="ach-head">
        <h2>🏅 내 칭호 <small>{gotCount} / {ACHIEVEMENTS.length}</small></h2>
        <button class="btn" onClick={() => { play('tap'); setCodeOpen(true); }}>📱 다른 폰에서</button>
        <b class="ach-now">{titleText(progress.title) || '붙인 칭호 없음'}</b>
        <p class="hint">하나를 고르면 방에서 이름 아래에 붙어요</p>
      </div>

      <div class="ach-list">
        <button class={`ach-item${progress.title === '' ? ' picked' : ''}`} onClick={() => { play('tap'); chooseTitle(''); }}>
          <span class="ach-emoji">➖</span>
          <span class="ach-body"><b>칭호 안 붙이기</b></span>
        </button>
        {ACH_SHELVES.map((h) => {
          const list = ACHIEVEMENTS.filter((a) => a.shelf === h.id);
          const has = (a: AchDef) => progress.got[a.id] !== undefined;
          return (
            <section key={h.id} class="ach-shelf" aria-label={h.title}>
              <h3>{h.title} <small>{list.filter(has).length} / {list.length}</small></h3>
              {/* 얻은 것을 앞에 */}
              {[...list.filter(has), ...list.filter((a) => !has(a))].map((a) => {
                const got = has(a);
                const n = Math.min(a.need, countOf(a, progress));
                return (
                  <button key={a.id} data-ach={a.id} class={`ach-item${got ? ' got' : ''}${progress.title === a.id ? ' picked' : ''}`}
                    disabled={!got} onClick={() => { play('tap'); chooseTitle(a.id); }}>
                    <Medal a={a} got={got} />
                    <span class="ach-body">
                      <b>{a.title}</b>
                      <small>{a.how}</small>
                      {!got && a.need > 1 && (
                        <span class="ach-bar"><span style={{ width: `${(n / a.need) * 100}%` }} /></span>
                      )}
                    </span>
                    <span class="ach-count">{got ? (progress.title === a.id ? '붙임' : '고르기') : `${n}/${a.need}`}</span>
                  </button>
                );
              })}
            </section>
          );
        })}
      </div>

      <div class="ach-act">
        <button class="btn big ghost" onClick={() => { play('tap'); props.onBack(); }}>← 돌아가기</button>
      </div>

      {codeOpen && (
        <LobbySheet title="📱 내 코드" onClose={() => setCodeOpen(false)}>
          <div class="ach-code">
            {code ? (
              <>
                <button class="code-big" onClick={copy} aria-label="내 코드 복사">{formatCode(code)}</button>
                <p class="hint">{copied ? '복사했어요' : '다른 폰이나 카톡 안 브라우저에서 이 코드를 넣으면 기록이 이어져요. 적어 두세요. 비밀번호처럼 남에게는 알려 주지 마세요.'}</p>
              </>
            ) : (
              <p class="hint">업적을 처음 세면 코드가 생겨요. 다른 폰에서 쓰던 코드가 있으면 아래에 넣어 주세요.</p>
            )}
            {props.online ? (
              <form class="join" onSubmit={submit}>
                <input value={input} maxLength={9} placeholder="다른 폰의 코드 (예: K7QM-4X2B)" autocapitalize="characters"
                  onInput={(e) => setInput((e.target as HTMLInputElement).value.toUpperCase())} aria-label="다른 폰의 코드" />
                <button class="btn" disabled={busy || input.replace(/[\s-]/g, '').length !== 8}>가져오기</button>
              </form>
            ) : (
              <p class="hint">인터넷이 없어서 코드를 가져올 수 없어요. 기록은 이 폰에 저장돼요.</p>
            )}
            {msg && <p class="hint strong">{msg}</p>}
            {code && <p class="hint">코드를 넣으면 이 폰은 그 코드의 기록을 써요. 지금 코드의 기록은 서버에 그대로 남아요.</p>}
          </div>
        </LobbySheet>
      )}
    </div>
  );
}

/** 방 자리 이름 아래 작은 칭호 */
export function SeatTitle(props: { id?: string }) {
  const a = props.id ? achById(props.id) : undefined;
  if (!a) return null;
  return <div class="seat-title">{a.emoji} {a.title}</div>;
}

// 오늘의 기록 화면 (설계안 7-3): MVP · 오늘 한 게임 · 웃긴 통계 · 명장면
import { useEffect, useState } from 'preact/hooks';
import { onValue, ref } from 'firebase/database';
import { getDb } from '../net/firebase';
import { dayCard, fileName } from '../engine/shareCard';
import { SharePhoto } from './SharePhoto';
import { serverNow } from '../net/time';
import { GameLabel } from './GameIcon';
import { gameTitleOf as gameTitle } from '../engine/registry';
import {
  type DayRecord, funStats, mvpText, mvps, normalizeRecord, resultText, standingText, standings, topHighlights,
} from '../engine/record';

const clock = (at: number) => {
  const d = new Date(at);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;

/** 방이 열려 있는 동안 rooms/{방}/record 를 본다. 못 읽으면 null + 까닭 */
function useDayRecord(code: string, open: boolean): { rec: DayRecord | null; denied: boolean } {
  const [rec, setRec] = useState<DayRecord | null>(null);
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    if (!open) return;
    return onValue(ref(getDb(), `rooms/${code}/record`),
      (s) => { setDenied(false); setRec(s.exists() ? normalizeRecord(s.val(), serverNow()) : null); },
      () => setDenied(true));
  }, [code, open]);
  return { rec, denied };
}

export function DayRecordSheet(props: { code: string; names: Record<string, string>; mySeat: string; onClose: () => void }) {
  const { rec, denied } = useDayRecord(props.code, true);
  const [photo, setPhoto] = useState(false);
  const nameOf = (seat: string) => props.names[seat] ?? rec?.names[seat] ?? '나간 사람';

  let body;
  if (denied) {
    body = <p class="hint">아직 볼 수 없어요. 방장이 Firebase 보안 규칙을 다시 게시하면 보여요.</p>;
  } else if (!rec || (Object.keys(rec.games).length === 0 && rec.hl.length === 0 && Object.keys(rec.c).length === 0)) {
    body = <p class="hint">아직 기록이 없어요. 게임을 한 판 끝내면 여기에 쌓여요.</p>;
  } else {
    const best = mvps(rec);
    const table = standings(rec);
    const fun = funStats(rec);
    const hl = topHighlights(rec);
    const games = Object.values(rec.games).sort((a, b) => a.at - b.at);
    body = (
      <>
        {best.length > 0 && (
          <div class="rec-mvp">
            <div class="rec-mvp-crown">👑 오늘의 MVP</div>
            <div class="rec-mvp-name">{best.map((s) => nameOf(s.seat)).join(' · ')}</div>
            <div class="hint">{best.length > 1 ? '나란히 ' : ''}{mvpText(best[0])}</div>
          </div>
        )}

        {hl.length > 0 && (
          <section>
            <h3>🎬 명장면</h3>
            <ol class="rec-list">{hl.map((h, i) => <li key={i}><span class="rec-time">{clock(h.at)}</span> {h.t}</li>)}</ol>
          </section>
        )}

        {fun.length > 0 && (
          <section>
            <h3>😂 웃긴 통계</h3>
            <ul class="rec-list">
              {fun.map((f) => <li key={f.key}>{f.emoji} {f.label}: <b>{nameOf(f.seat)}</b> ({f.n})</li>)}
            </ul>
          </section>
        )}

        {table.length > 0 && (
          <section>
            <h3>🏅 오늘 성적</h3>
            <ul class="rec-list">
              {table.map((s) => (
                <li key={s.seat} class={`rec-row${s.seat === props.mySeat ? ' me' : ''}`}>
                  <b>{nameOf(s.seat)}</b> <span class="hint">{standingText(s)}</span> {s.chips > 0 && <b class="rec-net">{signed(s.net)} 🪙</b>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {games.length > 0 && (
          <section>
            <h3>🎲 오늘 한 게임 ({games.length})</h3>
            <ul class="rec-list">
              {games.map((g) => (
                <li key={g.at}>
                  <span class="rec-time">{clock(g.at)}</span> <GameLabel text={gameTitle(g.game)} />
                  {' · '}{resultText(g, nameOf)}
                </li>
              ))}
            </ul>
          </section>
        )}
      </>
    );
  }

  return (
    <>
      <div class="sheet-backdrop" onClick={props.onClose}>
        <div class="sheet lb-sheet rec-sheet" role="dialog" aria-label="오늘의 기록" onClick={(e) => e.stopPropagation()}>
          <div class="sheet-head">
            <b>📊 오늘의 기록</b>
            <button class="chip ghost" aria-label="닫기" onClick={props.onClose}>✕</button>
          </div>
          <div class="lb-sheet-body">{body}</div>
          {rec && !denied && (
            <button class="btn primary big" onClick={() => setPhoto(true)}>📸 사진으로 저장</button>
          )}
        </div>
      </div>
      {photo && rec && (
        <SharePhoto card={dayCard(rec, props.names, gameTitle, serverNow())} fileName={fileName('day', serverNow())}
          onClose={() => setPhoto(false)} />
      )}
    </>
  );
}

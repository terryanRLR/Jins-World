// 대기실 (설계안 3-1)
import type { Meta, Player, ChatMsg } from '../net/room';
import { GAME_LIST, RULES_VERSION } from '../engine/registry';
import { Seat } from './Seat';
import { MAX_PLAYERS } from '../net/room';
import { play } from '../sound/sfx';
import { GAMES } from '../engine/registry';
import type { Chips } from '../engine/types';
import { shownValue } from '../engine/types';
import { LEVEL_LABEL } from '../net/room';

export function Lobby(props: {
  meta: Meta;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  isHost: boolean;
  requested: boolean;
  onReady: (v: boolean) => void;
  onAddNpc: () => void;
  onRemoveSeat: (seat: string) => void;
  onPickGame: (id: string) => void;
  onStart: () => void;
  onSetting: (patch: Partial<Meta>) => void;
  onRequestSit: () => void;
  settings: Record<string, unknown>;
  chips: Record<string, Chips>;
  onGameSetting: (key: string, value: unknown) => void;
}) {
  const { meta, players, names, mySeat, isHost } = props;
  const entries = Object.entries(players).sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const seated = entries.filter(([, p]) => p.role === 'player');
  const watchers = entries.filter(([, p]) => p.role === 'spectator');
  const me = players[mySeat];
  const humans = seated.filter(([, p]) => !p.isNpc);
  const notReady = humans.filter(([seat, p]) => seat !== mySeat && !p.ready);
  const rulesMismatch = humans.some(([, p]) => p.rulesVersion !== undefined && p.rulesVersion !== RULES_VERSION);
  const game = GAME_LIST.find((g) => g.id === meta.game) ?? GAME_LIST[0];
  const canStart = isHost && seated.length >= 1 && notReady.length === 0 && !rulesMismatch && game.ready;

  return (
    <div class="lobby">
      <div class="table lobby-table">
        {seated.map(([seat, p]) => (
          <div key={seat} class="lobby-seat">
            <Seat id={seat} player={p} name={names[seat]} me={seat === mySeat} host={meta.host?.seat === seat}
              away={props.away[seat]} bubble={props.bubbles[seat]} />
            <div class={`ready ${p.ready || p.isNpc || meta.host?.seat === seat ? 'yes' : ''}`}>
              {p.isNpc ? `NPC · ${LEVEL_LABEL[p.npcLevel ?? 'normal']}` : meta.host?.seat === seat ? '방장' : p.ready ? '준비 ✔' : '기다리는 중'}
            </div>
            {props.chips[seat] && <div class="score">🪙 {props.chips[seat].n}{props.chips[seat].debt > 0 ? ` (빚 ${props.chips[seat].debt})` : ''}</div>}
            {isHost && p.isNpc && (
              <button class="chip ghost" onClick={() => props.onRemoveSeat(seat)}>빼기</button>
            )}
          </div>
        ))}
        {Array.from({ length: Math.max(0, Math.min(2, MAX_PLAYERS - seated.length)) }).map((_, i) => (
          <div key={`empty${i}`} class="lobby-seat empty">
            {isHost && i === 0 ? (
              <button class="add-npc" onClick={() => { play('tap'); props.onAddNpc(); }}>＋<br />NPC</button>
            ) : (
              <span class="empty-seat">빈자리</span>
            )}
          </div>
        ))}
      </div>

      {watchers.length > 0 && (
        <div class="watchers">
          <span class="hint">관전 중:</span>
          {watchers.map(([seat, p]) => (
            <span key={seat} class="watcher" id={`seat-${seat}`}>{p.avatar.face} {names[seat]}</span>
          ))}
        </div>
      )}

      <section class="panel">
        <div class="row">
          <b>게임</b>
          {isHost ? (
            <select value={meta.game} onChange={(e) => props.onPickGame((e.target as HTMLSelectElement).value)} aria-label="게임 고르기">
              {GAME_LIST.map((g) => (
                <option key={g.id} value={g.id} disabled={!g.ready}>
                  {g.emoji} {g.title}{g.ready ? '' : ' (곧 나와요)'}
                </option>
              ))}
            </select>
          ) : (
            <span>{game.emoji} {game.title}</span>
          )}
        </div>
        {(() => {
          const rules = GAMES[meta.game];
          const schema = rules?.settingsSchema ?? [];
          const cur = { ...(rules?.defaultSettings as Record<string, unknown> ?? {}), ...props.settings };
          return schema.filter((d) => !d.showIf || d.showIf(cur)).map((d) => (
            <div key={d.key} class="row">
              {d.help ? <span class="setting-label"><b>{d.label}</b><small>{d.help}</small></span> : <b>{d.label}</b>}
              {isHost ? (
                <div class="chips seg">
                  {d.options.map((o) => (
                    <button key={String(o.value)} class={`chip${shownValue(d, cur) === o.value ? ' on' : ''}`}
                      onClick={() => { play('tap'); props.onGameSetting(d.key, o.value); }}>{o.label}</button>
                  ))}
                </div>
              ) : (
                <span>{d.options.find((o) => o.value === shownValue(d, cur))?.label ?? String(cur[d.key])}</span>
              )}
            </div>
          ));
        })()}
        {isHost && (
          <>
            <label class="row switch">
              <span>
                <b>한자리 모드</b>
                <small>같은 방에 모였을 때: 남의 소리는 끄고 내 소리만</small>
              </span>
              <input type="checkbox" checked={(meta.soundMode ?? 'together') === 'together'}
                onChange={(e) => props.onSetting({ soundMode: (e.target as HTMLInputElement).checked ? 'together' : 'apart' })} />
            </label>
            <label class="row switch">
              <span>
                <b>들어올 때 승인</b>
                <small>켜면 대기실에서도 방장이 승인해야 자리에 앉아요</small>
              </span>
              <input type="checkbox" checked={!!meta.approvalInLobby}
                onChange={(e) => props.onSetting({ approvalInLobby: (e.target as HTMLInputElement).checked })} />
            </label>
          </>
        )}
        {rulesMismatch && <div class="notice">앱 버전이 다른 폰이 있어요. 모두 새로고침한 뒤 시작해요.</div>}
      </section>

      <div class="actions">
        {me?.role === 'spectator' ? (
          <button class="btn big" disabled={props.requested} onClick={props.onRequestSit}>
            {props.requested ? '방장 승인 기다리는 중…' : '자리에 앉기 요청'}
          </button>
        ) : isHost ? (
          <button class="btn primary big" disabled={!canStart} onClick={() => { play('tap'); props.onStart(); }}>
            {notReady.length > 0 ? `준비 기다리는 중 (${notReady.length}명)` : '▶ 시작'}
          </button>
        ) : (
          <button class={`btn big ${me?.ready ? '' : 'primary'}`} onClick={() => { play('tap'); props.onReady(!me?.ready); }}>
            {me?.ready ? '준비 취소' : '준비 완료'}
          </button>
        )}
      </div>
    </div>
  );
}

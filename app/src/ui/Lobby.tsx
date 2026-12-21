// 대기실 (설계안 3-1)
import type { Meta, Player, ChatMsg } from '../net/room';
import { GAME_LIST, RULES_VERSION } from '../engine/registry';
import { Seat } from './Seat';
import { MAX_PLAYERS } from '../net/room';
import { play } from '../sound/sfx';
import { GAMES } from '../engine/registry';
import type { Chips } from '../engine/types';
import { shownValue } from '../engine/types';
import { LEVELS, LEVEL_EMOJI, LEVEL_LABEL, nextLevel } from '../data/npcs';
import type { NpcLevel } from '../engine/types';
import { GamePicker } from './GamePicker';
import { useState } from 'preact/hooks';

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
  onAddNpc: (level: NpcLevel) => void;
  onNpcLevel: (seat: string, level: NpcLevel) => void;
  onRemoveSeat: (seat: string) => void;
  /** 방장 넘겨주기 (방장만) */
  onGiveHost: (seat: string) => void;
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
  // 「＋ NPC」를 누르면 난이도 고르기가 나온다
  const [picking, setPicking] = useState(false);
  // 「👑 방장 주기」는 두 번 눌러야 넘어간다 (잘못 누름 막기)
  const [giving, setGiving] = useState<string | null>(null);

  return (
    <div class="lobby">
      <div class="stage">
      <div class="table lobby-table">
        {seated.map(([seat, p]) => (
          <div key={seat} class="lobby-seat">
            <Seat id={seat} player={p} name={names[seat]} me={seat === mySeat} host={meta.host?.seat === seat}
              away={props.away[seat]} bubble={props.bubbles[seat]} />
            {isHost && p.isNpc ? (
              <button class={`chip npc-level lv-${p.npcLevel ?? 'normal'}`} aria-label={`${names[seat]} 난이도 ${LEVEL_LABEL[p.npcLevel ?? 'normal']}, 눌러서 바꾸기`}
                onClick={() => { play('tap'); props.onNpcLevel(seat, nextLevel(p.npcLevel)); }}>
                {LEVEL_EMOJI[p.npcLevel ?? 'normal']} {LEVEL_LABEL[p.npcLevel ?? 'normal']} 🔁
              </button>
            ) : (
              <div class={`ready ${p.ready || p.isNpc || meta.host?.seat === seat ? 'yes' : ''}`}>
                {p.isNpc ? `NPC · ${LEVEL_LABEL[p.npcLevel ?? 'normal']}` : meta.host?.seat === seat ? '방장' : p.ready ? '준비 ✔' : '기다리는 중'}
              </div>
            )}
            {props.chips[seat] && <div class="score">🪙 {props.chips[seat].n}{props.chips[seat].debt > 0 ? ` (빚 ${props.chips[seat].debt})` : ''}</div>}
            {isHost && p.isNpc && (
              <button class="chip ghost" onClick={() => props.onRemoveSeat(seat)}>빼기</button>
            )}
            {isHost && !p.isNpc && seat !== mySeat && (
              giving === seat ? (
                <span class="give-host">
                  <button class="chip on" onClick={() => { play('ding'); setGiving(null); props.onGiveHost(seat); }}>👑 정말 줄게요</button>
                  <button class="chip ghost" aria-label="방장 넘기기 그만" onClick={() => setGiving(null)}>✕</button>
                </span>
              ) : (
                <button class="chip ghost" aria-label={`${names[seat]} 에게 방장 넘겨주기`} onClick={() => { play('tap'); setGiving(seat); }}>👑 방장 주기</button>
              )
            )}
          </div>
        ))}
        {Array.from({ length: Math.max(0, Math.min(2, MAX_PLAYERS - seated.length)) }).map((_, i) => (
          <div key={`empty${i}`} class="lobby-seat empty">
            {isHost && i === 0 && picking ? (
              <div class="npc-level-pick" role="group" aria-label="NPC 난이도 고르기">
                {LEVELS.map((l) => (
                  <button key={l} class={`chip lv-${l}`} onClick={() => { play('tap'); setPicking(false); props.onAddNpc(l); }}>
                    {LEVEL_EMOJI[l]} {LEVEL_LABEL[l]}
                  </button>
                ))}
                <button class="chip ghost" aria-label="NPC 넣기 그만" onClick={() => setPicking(false)}>✕</button>
              </div>
            ) : isHost && i === 0 ? (
              <button class="add-npc" onClick={() => { play('tap'); setPicking(true); }}>＋<br />NPC</button>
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

      </div>
      <div class="side">
      <section class="panel">
        {isHost ? (
          <GamePicker value={meta.game} onPick={props.onPickGame} />
        ) : (
          <div class="row">
            <b>게임</b>
            <span>{game.emoji} {game.title}</span>
          </div>
        )}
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
    </div>
  );
}

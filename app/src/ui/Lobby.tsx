// 대기실 (설계안 3-1). 스크롤 없는 한 화면: 자리 · 고른 게임 · 규칙 한눈에 · 시작(준비) 버튼.
// 게임 고르기와 규칙 바꾸기는 아래에서 올라오는 큰 판(LobbySheet)에서 한다.
import type { Meta, Player, ChatMsg } from '../net/room';
import { GAME_LIST, RULES_VERSION } from '../engine/registry';
import { oldPhones } from '../version';
import { hostSeatOf } from '../net/takeover';
import { Seat } from './Seat';
import { MAX_PLAYERS } from '../net/room';
import { play } from '../sound/sfx';
import type { Chips } from '../engine/types';
import { LEVELS, LEVEL_EMOJI, LEVEL_LABEL, nextLevel } from '../data/npcs';
import type { NpcLevel } from '../engine/types';
import { GamePicker } from './GamePicker';
import { RuleCardPick } from './RuleCards';
import { cardById, cardFits, type CardOffer } from '../engine/ruleCards';
import { GameCard, LobbySheet, RuleReset, RuleRows, RulesCard } from './LobbyParts';
import { lobbyReady, picksGame, ruleRows } from './lobbyRules';
import { oppCols } from './Table';
import { useMemo, useState } from 'preact/hooks';
import { Avatar, Face } from './Avatar';
import { titleText } from '../engine/achievements';
import { MiniSeat, PersonCard, shortName, SeatStrip, StripHead } from './SeatStrip';
import { usePhone, useWide } from './useWide';
import { PhonePicker, RecentRow } from './PhonePicker';
import { gameEntries, keyOf, type Entry } from './catalog';
import { loadRecent, pushRecent, trialOn } from '../profile/store';
import type { FestLen, FestOpts } from '../engine/fest';
import { FestButton, FestSheet } from './Fest';
import { TripButton, TripSheet } from './TripGame';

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
  /** set = 게임 안에서 또 고르는 것(미니게임 · 주사위 놀이)까지 한 번에 */
  onPickGame: (id: string, set?: { key: string; value: string }) => void;
  onStart: () => void;
  /** 🏅 온 가족 운동회 (방장) */
  onFest?: (len: FestLen, opts: FestOpts) => void;
  /** 🗺️ 온 가족 말판 여행 (방장) · 이 방에 저장된 그 게임의 설정 */
  onTrip?: (set: Record<string, string>) => void; tripSet?: Record<string, unknown>;
  onSetting: (patch: Partial<Meta>) => void;
  onRequestSit: () => void;
  settings: Record<string, unknown>;
  chips: Record<string, Chips>;
  onGameSetting: (key: string, value: unknown) => void;
  /** 방금 끝난 판의 룰 카드 (다음 판을 시작하기 전까지 고르고 바꿀 수 있다) */
  card?: CardOffer | null;
  onCard?: (id: string) => void;
}) {
  const { meta, players, names, mySeat, isHost } = props;
  const entries = Object.entries(players).sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const seated = entries.filter(([, p]) => p.role === 'player');
  const watchers = entries.filter(([, p]) => p.role === 'spectator');
  const me = players[mySeat];
  const crown = hostSeatOf(meta.host, players);
  const humans = seated.filter(([, p]) => !p.isNpc);
  const called = (seats: string[]) => seats.map((seat) => shortName(names[seat] ?? '')).join(', ');
  const { here, gone, notReady, waiting } = lobbyReady(humans, props.away, mySeat, crown);
  const awake = humans.filter(([seat]) => here.includes(seat));
  const rulesMismatch = awake.some(([, p]) => p.rulesVersion !== undefined && p.rulesVersion !== RULES_VERSION);
  const old = rulesMismatch ? oldPhones(awake) : [];
  const mismatchText = old.length ? `${called(old)} 폰이 예전 버전이에요. 그 폰을 새로고침하면 시작할 수 있어요.` : '앱 버전이 다른 폰이 있어요. 모두 새로고침한 뒤 시작해요.';
  const game = GAME_LIST.find((g) => g.id === meta.game) ?? GAME_LIST[0];
  const canStart = isHost && seated.length >= 1 && notReady.length === 0 && !rulesMismatch && game.ready;
  // 「＋ NPC」를 누르면 난이도 고르기가 나온다
  const [picking, setPicking] = useState(false);
  // 「👑 방장 주기」는 한 번 더 물어본다 (잘못 누름 막기)
  const [giving, setGiving] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'game' | 'rules' | 'fest' | 'trip' | null>(null);
  // 세로: 작은 칸을 한 줄로, 누르면 그 사람 창. 가로: 예전처럼 칸마다 다 보인다
  const wide = useWide();
  const [person, setPerson] = useState<string | null>(null);
  const rows = ruleRows(meta.game, props.settings);
  // 폰: 미니게임까지 한 창에 펼친 고르기와, 이 폰에서 요즘 한 게임
  const phone = usePhone();
  const list = useMemo(() => gameEntries({ trial: trialOn(), keep: meta.game }), [meta.game]);
  const key = keyOf(meta.game, props.settings);
  const entry = list.find((e) => e.key === key);
  const [recent] = useState(loadRecent);
  const pickEntry = (e: Entry) => props.onPickGame(e.game, e.set);
  const start = () => { pushRecent(key); props.onStart(); };
  // 빈자리: 적어도 네 칸은 보이게, 넷이 넘으면 한 칸만 (첫 빈칸은 방장에게 「＋ NPC」)
  const empties = seated.length >= MAX_PLAYERS ? 0 : Math.max(1, 4 - seated.length);
  const slots = seated.length + empties;
  const card = cardById(props.card?.pick);
  const cardFacts = card ? (cardFits(card.id, meta.game) ? [`🃏 ${card.title}`] : []) : props.card?.picker === mySeat ? ['🃏 룰 카드를 골라요'] : [];

  return (
    <div class="lobby lb">
      <div class={`stage lb-stage${wide ? '' : ' strip'}`}>
        {!wide ? (
          <>
            <StripHead count={seated.length} max={MAX_PLAYERS}
              ready={{ ok: here.length - waiting.length, all: here.length, waiting: called(waiting), gone: called(gone) }}
              addLabel="＋ NPC 넣기" onAdd={isHost && seated.length < MAX_PLAYERS ? () => setPicking(true) : undefined} />
            <SeatStrip class={`lb-row${seated.length > 4 ? ' over' : ''}`} scroll
              says={{ seats: seated.map(([seat]) => seat), bubbles: props.bubbles, names, players }}>
              {[...seated].sort(([a], [b]) => Number(b === mySeat) - Number(a === mySeat)).map(([seat, p]) => {
                const hostSeat = seat === crown;
                const ok = p.isNpc || hostSeat || !!p.ready;
                const lv = p.npcLevel ?? 'normal';
                const chips = props.chips[seat];
                const state = p.isNpc ? `NPC ${LEVEL_LABEL[lv]}` : hostSeat ? '방장' : gone.includes(seat) ? '자리 비움' : p.ready ? '준비됨' : '아직 준비 안 함';
                return (
                  <MiniSeat key={seat} ok={ok} label={`${names[seat]}, ${state}`} onOpen={() => setPerson(seat)}
                    mark={p.isNpc ? LEVEL_EMOJI[lv] : hostSeat ? '👑' : gone.includes(seat) ? '💤' : p.ready ? '✔' : '⏳'}>
                    <Seat id={seat} player={p} name={shortName(names[seat] ?? '')} me={seat === mySeat} away={props.away[seat]} size={42} />
                    {chips && <div class={`score${chips.debt > 0 ? ' debt' : ''}`}>🪙 {chips.n}</div>}
                  </MiniSeat>
                );
              })}
            </SeatStrip>
          </>
        ) : (
          <div class={`lb-seats${slots > 4 ? ' many' : ''}`} style={{ '--cols': oppCols(slots) }}>
            {seated.map(([seat, p]) => {
              const hostSeat = seat === crown;
              const ok = p.isNpc || hostSeat || !!p.ready;
              const lv = p.npcLevel ?? 'normal';
              return (
                <div key={seat} class={`lobby-seat${ok ? ' ok' : ' wait'}${isHost && seat !== mySeat ? ' has-corner' : ''}`}>
                  <Seat id={seat} player={p} name={names[seat]} me={seat === mySeat} host={hostSeat}
                    away={props.away[seat]} bubble={props.bubbles[seat]} size={46} />
                  {props.chips[seat] && (
                    <div class="score">
                      <span>🪙 {props.chips[seat].n}</span>{' '}
                      {props.chips[seat].debt > 0 && <span>(빚 {props.chips[seat].debt})</span>}
                    </div>
                  )}
                  {isHost && p.isNpc ? (
                    <button class={`chip npc-level lv-${lv}`} aria-label={`${names[seat]} 난이도 ${LEVEL_LABEL[lv]}, 눌러서 바꾸기`}
                      onClick={() => { play('tap'); props.onNpcLevel(seat, nextLevel(p.npcLevel)); }}>
                      {LEVEL_EMOJI[lv]} {LEVEL_LABEL[lv]}
                    </button>
                  ) : (
                    <div class={`ready ${ok ? 'yes' : ''}`}>
                      {p.isNpc ? `${LEVEL_EMOJI[lv]} ${LEVEL_LABEL[lv]}` : hostSeat ? '방장' : gone.includes(seat) ? '💤 비움' : p.ready ? '✔ 준비' : '⏳ 아직'}
                    </div>
                  )}
                  {isHost && p.isNpc && (
                    <button class="lb-corner" aria-label={`${names[seat]} 빼기`} onClick={() => { play('tap'); props.onRemoveSeat(seat); }}>✕</button>
                  )}
                  {isHost && !p.isNpc && seat !== mySeat && (
                    <button class="lb-corner" aria-label={`${names[seat]} 에게 방장 넘겨주기`} onClick={() => { play('tap'); setGiving(seat); }}>⋯</button>
                  )}
                </div>
              );
            })}
            {Array.from({ length: empties }).map((_, i) => (
              <div key={`empty${i}`} class="lobby-seat empty">
                {isHost && i === 0
                  ? <button class="add-npc" onClick={() => { play('tap'); setPicking(true); }}><b>＋</b>NPC 넣기</button>
                  : <span class="empty-seat">빈자리</span>}
              </div>
            ))}
          </div>
        )}

        {watchers.length > 0 && (
          <div class="watchers">
            <span class="hint">👀 관전</span>
            {watchers.map(([seat, p]) => (
              <span key={seat} class="watcher" id={`seat-${seat}`}><Face face={p.avatar.face} /> {names[seat]}</span>
            ))}
          </div>
        )}
      </div>

      <div class="side lb-side">
        <GameCard game={game.id} entry={phone ? entry : undefined} onChange={isHost ? () => setSheet('game') : undefined} />
        {phone && isHost && <RecentRow list={list} recent={recent} value={key} onPick={pickEntry} />}
        {isHost && props.onFest && <div class="ft-duo"><FestButton onOpen={() => setSheet('fest')} />{props.onTrip && <TripButton onOpen={() => setSheet('trip')} />}</div>}
        <RulesCard rows={phone ? rows.filter((r) => !picksGame(r.def)) : rows} canEdit={isHost} onOpen={() => setSheet('rules')}
          extra={[...cardFacts, ...(isHost && meta.approvalInLobby ? ['들어올 때 승인'] : [])]} />
        {rulesMismatch ? <div class="notice">{mismatchText}</div>
          : isHost && gone.length > 0 && notReady.length === 0 && <div class="notice">💤 {called(gone)} 자리 비움. 먼저 시작해도 돼요. 돌아오면 제자리예요.</div>}
        <div class="actions">
          {me?.role === 'spectator' ? (
            <button class="btn big" disabled={props.requested} onClick={props.onRequestSit}>
              {props.requested ? '방장 승인 기다리는 중…' : isHost ? '🙋 자리에 앉기' : '🙋 자리에 앉기 요청'}
            </button>
          ) : isHost ? (
            <button class="btn primary huge" disabled={!canStart} onClick={() => { play('tap'); start(); }}>
              {notReady.length > 0 ? `준비 기다리는 중 (${notReady.length}명)` : '▶ 시작'}
            </button>
          ) : (
            <button class={`btn huge ${me?.ready ? '' : 'primary'}`} onClick={() => { play('tap'); props.onReady(!me?.ready); }}>
              {me?.ready ? '준비 취소' : '준비 완료'}
            </button>
          )}
        </div>
      </div>

      {person && players[person] && (() => {
        const p = players[person];
        const hostSeat = person === crown;
        const chips = props.chips[person];
        const other = isHost && person !== mySeat;
        return (
          <LobbySheet title={person === mySeat ? '나' : p.isNpc ? 'NPC' : '이 사람'} onClose={() => setPerson(null)}>
            <PersonCard name={names[person]} color={p.color}
              face={<Avatar avatar={p.avatar} size={84} ring={p.color} badge={p.brb ? '🚽' : props.away[person] ? '💤' : p.isNpc ? '🤖' : undefined} />}
              lines={[
                p.isNpc ? '' : titleText(p.title),
                chips ? `🪙 배틀칩 ${chips.n}${chips.debt > 0 ? ` (빚 ${chips.debt})` : ''}` : '',
                p.isNpc ? (isHost ? '' : `${LEVEL_EMOJI[p.npcLevel ?? 'normal']} ${LEVEL_LABEL[p.npcLevel ?? 'normal']}`) : hostSeat ? '👑 방장' : gone.includes(person) ? '' : p.ready ? '✔ 준비됐어요' : '⏳ 아직 준비 안 했어요',
                p.brb ? '🚽 잠깐 자리를 비웠어요' : props.away[person] ? '💤 연결이 끊겼어요' : '',
              ].filter(Boolean)}
              level={p.isNpc ? p.npcLevel ?? 'normal' : undefined}
              onLevel={other && p.isNpc ? (l) => props.onNpcLevel(person, l) : undefined}
              onRemove={other && p.isNpc ? () => { setPerson(null); props.onRemoveSeat(person); } : undefined}
              onGive={other && !p.isNpc ? () => { setPerson(null); setGiving(person); } : undefined} />
          </LobbySheet>
        );
      })()}
      {sheet === 'game' && isHost && phone && (
        <PhonePicker list={list} value={key} recent={recent} onPick={pickEntry} onRules={() => setSheet('rules')} onClose={() => setSheet(null)}
          start={{ can: canStart, label: notReady.length ? `${notReady.length}명 준비 기다리는 중` : '', go: () => { setSheet(null); start(); } }} />
      )}
      {sheet === 'game' && isHost && !phone && (
        <LobbySheet title="무슨 게임 할까요?" tall onClose={() => setSheet(null)}>
          <GamePicker value={meta.game} onPick={props.onPickGame} onDone={() => setSheet(null)} />
        </LobbySheet>
      )}
      {sheet === 'fest' && isHost && props.onFest && (
        <FestSheet can={seated.length >= 1 && notReady.length === 0 && !rulesMismatch} alone={seated.length - gone.length < 2}
          waiting={rulesMismatch ? mismatchText : seated.length ? `${called(notReady)} 준비를 기다리고 있어요` : '한 사람은 앉아야 해요'}
          onStart={(len, opts) => { setSheet(null); props.onFest!(len, opts); }} onClose={() => setSheet(null)} />
      )}
      {sheet === 'trip' && isHost && props.onTrip && (
        <TripSheet can={seated.length >= 1 && notReady.length === 0 && !rulesMismatch} alone={seated.length - gone.length < 2} saved={props.tripSet}
          waiting={rulesMismatch ? mismatchText : seated.length ? `${called(notReady)} 준비를 기다리고 있어요` : '한 사람은 앉아야 해요'}
          onStart={(set) => { setSheet(null); props.onTrip!(set); }} onClose={() => setSheet(null)} />
      )}
      {sheet === 'rules' && (
        <LobbySheet title={`${game.emoji} ${game.title} 규칙`} tall={isHost && !phone && rows.some((r) => picksGame(r.def))} grid={phone} onClose={() => setSheet(null)}>
          <RuleRows rows={rows} onSet={isHost ? props.onGameSetting : undefined} onChoose={phone && isHost ? () => setSheet('game') : undefined} />
          {isHost && <RuleReset rows={rows} onSet={props.onGameSetting} />}
          {props.card && props.onCard && <RuleCardPick offer={props.card} names={names} mySeat={mySeat} onPick={props.onCard} />}
          {isHost && (
            <>
              <h3>방 설정</h3>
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
        </LobbySheet>
      )}

      {picking && isHost && seated.length < MAX_PLAYERS && (
        <div class="modal-backdrop" onClick={() => setPicking(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <b class="lb-ask">얼마나 잘하는 NPC 를 넣을까요?</b>
            <div class="npc-level-pick" role="group" aria-label="NPC 난이도 고르기">
              {LEVELS.map((l) => (
                <button key={l} class={`btn big lv-${l}`} onClick={() => { play('tap'); setPicking(false); props.onAddNpc(l); }}>
                  {LEVEL_EMOJI[l]} {LEVEL_LABEL[l]}
                </button>
              ))}
            </div>
            <button class="btn ghost" onClick={() => setPicking(false)}>그만</button>
          </div>
        </div>
      )}
      {giving && isHost && players[giving] && (
        <div class="modal-backdrop" onClick={() => setGiving(null)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <b class="lb-ask">{names[giving]} 님에게 방장을 줄까요?</b>
            <p class="hint">게임 고르기와 시작을 그 사람이 하게 돼요.</p>
            <button class="btn primary big" onClick={() => { play('ding'); props.onGiveHost(giving); setGiving(null); }}>👑 정말 줄게요</button>
            <button class="btn ghost" onClick={() => setGiving(null)}>그만</button>
          </div>
        </div>
      )}
    </div>
  );
}

// 폰 하나 돌려 쓰기 화면 (설계안 2-6): 인터넷 없이 폰 한 대를 돌려 가며 논다.
// 차례가 바뀌면 가림 화면 「아빠 차례예요. 폰을 받고 눌러 주세요」 → 남의 손패를 못 보게.
import type { Span } from '../engine/mini/span';
import { MiniIcon } from './GameIcon';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { gameTitleOf } from '../engine/registry';
import { GamePicker } from './GamePicker';
import { GameCard, LobbySheet, RuleReset, RuleRows, RulesCard } from './LobbyParts';
import { localRuleRows, picksGame } from './lobbyRules';
import type { NpcLevel } from '../engine/types';
import { LEVELS, LEVEL_EMOJI, LEVEL_LABEL, NPCS, nextLevel, pickNpc } from '../data/npcs';
import { TITLES } from '../data/names';
import type { Player } from '../net/room';
import type { Profile } from '../profile/store';
import { composeName } from '../profile/name';
import {
  LOCAL_GAMES, REALTIME_GAMES, act, advance, pendingHumans, startLocal, viewOf, type LocalSeat, type LocalSession,
} from '../local/session';
import { newSeed } from '../engine/rng';
import { DiceGame } from './DiceGame';
import { ChuiniuGame } from './ChuiniuGame';
import { BlackjackGame } from './BlackjackGame';
import { OnecardGame } from './OnecardGame';
import { ThiefGame } from './ThiefGame';
import { LiarGame } from './LiarGame';
import { HulaGame } from './HulaGame';
import { SevenPokerGame } from './SevenPokerGame';
import { HoldemGame } from './HoldemGame';
import { LiarFindGame } from './LiarFindGame';
import { MafiaGame } from './MafiaGame';
import { TycoonGame } from './TycoonGame';
import { SevensGame } from './SevensGame';
import { YutGame } from './YutGame';
import { ChosungGame } from './ChosungGame';
import { JjiritGame } from './JjiritGame';
import { BingoGame } from './BingoGame';
import { SeotdaGame } from './SeotdaGame';
import { RelayGame } from './RelayGame';
import { GostopGame } from './GostopGame';
import { BodyTalkGame } from './BodyTalkGame';
import { DotsGame } from './DotsGame';
import { KartGame } from './KartGame';
import { BloomGame } from './BloomGame';
import { BunsikGame } from './BunsikGame';
import { KimjangGame } from './KimjangGame';
import { KongGame } from './KongGame';
import { CockpitGame } from './CockpitGame';
import { RaidGame } from './RaidGame';
import { RingGame } from './RingGame';
import { TankGame } from './TankGame';
import { YachtGame } from './YachtGame';
import { BoardTag, SpanTag, MiniGame, askSensor } from './MiniGame';
import { courseMs, type CourseKind } from '../engine/miniCourse';
import { KIND_INFO, howOf, type MiniKind, type MiniLevel } from '../engine/miniMath';
import { RuleBadge, RuleCardPick } from './RuleCards';
import type { CardFields } from '../engine/ruleCards';
import { Guard } from './Guard';
import { Avatar } from './Avatar';
import { FIT_GAMES, oppCols } from './Table';
import { FinalExtra } from './FinalBoard';
import { LayoutPicker } from './LayoutPicker';
import { MiniSeat, PersonCard, shortName, SeatStrip, StripHead } from './SeatStrip';
import { usePhone, useWide } from './useWide';
import { PhonePicker, RecentRow } from './PhonePicker';
import { gameEntries, keyOf, type Entry } from './catalog';
import { loadRecent, loadSeen, pushRecent, saveSeen } from '../profile/store';
import { WinCtx, WinLayer, useWinShow } from './WinShow';
import { MomentLayer, useMoments } from './Moments';
import { RestScreen, RestSheet } from './Rest';
import { stopPlay } from './mini/playClock';
import { TwistBar } from './mini/twist';
import { NO_PAUSE, type PauseField, type Why } from '../engine/pause';
import { buzz, play, unlockAudio } from '../sound/sfx';

const STORE = 'jw.local';
const FACES = ['🐻', '🦊', '🐰', '🐯', '🐼', '🐸', '🐱', '🐶', '🐧', '🦁', '🐨', '🐷'];
const BGS = ['#ffe8c2', '#d9f5c5', '#e3d7ff', '#ffd6f0', '#cfe8ff', '#fff3bf'];
const TICK_MS = 250;

interface Saved { seats: LocalSeat[]; game: string; settings: Record<string, Record<string, unknown>> }

function loadSaved(): Saved | null {
  try { return JSON.parse(localStorage.getItem(STORE) ?? 'null') as Saved | null; } catch { return null; }
}
function save(s: Saved) {
  try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* 저장 못 해도 논다 */ }
}

function meSeat(p: Profile): LocalSeat {
  const name = composeName(p.parts, p.avatar.face).text || '나';
  return { id: 'L0', name, face: p.avatar.face, bg: p.avatar.bg, color: p.color, isNpc: false };
}

function Setup(props: { profile: Profile; onStart: (s: Saved) => void; onExit: () => void }) {
  const saved = loadSaved();
  const [seats, setSeats] = useState<LocalSeat[]>(saved?.seats?.length ? saved.seats : [meSeat(props.profile)]);
  const [game, setGame] = useState(saved && LOCAL_GAMES.includes(saved.game) ? saved.game : 'onecard');
  const [settings, setSettings] = useState<Record<string, Record<string, unknown>>>(saved?.settings ?? {});
  const [text, setText] = useState('');
  // 방금 넣은 사람이 줄에서 보이게 넘긴다
  const [added, setAdded] = useState('');
  const nextId = () => `L${Math.max(0, ...seats.map((x) => Number(x.id.slice(1)) || 0)) + 1}`;
  const addHuman = (name: string) => {
    const n = name.trim().slice(0, 12);
    if (!n || seats.length >= 8) return;
    play('tap');
    const i = seats.length;
    setAdded(nextId());
    setSeats([...seats, { id: nextId(), name: n, face: FACES[i % FACES.length], bg: BGS[i % BGS.length], color: '#ffd43b', isNpc: false }]);
    setText('');
  };
  const addNpc = (level: NpcLevel) => {
    if (seats.length >= 8) return;
    play('tap');
    setAdded(nextId());
    const used = seats.filter((x) => x.isNpc).map((x) => NPCS.find((n) => n.face === x.face)?.npc);
    const n = pickNpc(used, level);
    setSeats([...seats, { id: nextId(), name: n.name, face: n.face, bg: '#e9ecef', color: '#adb5bd', isNpc: true, npcLevel: n.level }]);
  };
  const cycleLevel = (id: string) => {
    play('tap');
    setSeats(seats.map((x) => (x.id === id ? { ...x, npcLevel: nextLevel(x.npcLevel) } : x)));
  };
  const rows = localRuleRows(game, settings[game] ?? {});
  const [sheet, setSheet] = useState<'who' | 'game' | 'rules' | null>(null);
  const humans = seats.filter((x) => !x.isNpc).length;
  // 라이어 찾기는 사람끼리 이야기하는 게임이라 사람이 셋 있어야 한다 (NPC 는 쉰다)
  const needHumans = game === 'liarfind' ? 3 : game === 'bodytalk' ? 2 : 1;
  // 이어 그리기는 넘길 사람이 있어야 해서 NPC 까지 셋
  // 달밤 마피아는 NPC 까지 넷
  const needSeats = game === 'bunsik' || game === 'kimjang' || game === 'cockpit' || game === 'kong' || game === 'raid' ? 1 : game === 'mafia' ? 4 : game === 'relay' ? 3 : 2;
  // 장보기 카트와 펑펑 꽃밭은 저마다 폰으로 한다. 폰 하나로는 한 명과 NPC 만
  const alone = REALTIME_GAMES.includes(game) && humans > 1; const can = seats.length >= needSeats && humans >= needHumans && !alone;
  const full = seats.length >= 8;
  const empties = full ? 0 : Math.max(1, 4 - seats.length);
  const slots = seats.length + empties;
  const close = () => setSheet(null);
  const wide = useWide();
  const phone = usePhone();
  const list = useMemo(() => gameEntries({ only: LOCAL_GAMES, solo: true }), []);
  const key = keyOf(game, settings[game]); const entry = list.find((e) => e.key === key);
  const [recent] = useState(loadRecent);
  const setRule = (g: string, k: string, value: unknown) => setSettings((all) => ({ ...all, [g]: { ...(all[g] ?? {}), [k]: value } }));
  const pickEntry = (e: Entry) => { if (e.set) setRule(e.game, e.set.key, e.set.value); setGame(e.game); };
  const go = () => { unlockAudio(); play('join'); pushRecent(key); const s = { seats, game, settings }; save(s); props.onStart(s); };
  const why = can ? '' : alone ? '사람은 한 명만' : needHumans > 2 ? '사람 셋 이상' : needHumans > 1 ? '사람 둘 이상' : needSeats > 3 ? 'NPC까지 네 명 이상' : needSeats > 2 ? '세 명 이상' : '두 명 이상';
  const [person, setPerson] = useState<string | null>(null);
  const who = seats.find((x) => x.id === person);
  return (
    <div class="screen room waiting solo">
      <header class="room-head">
        <button class="chip ghost" onClick={props.onExit}>← 처음으로</button>
        <div class="room-code">📱 폰 하나 모드</div>
      </header>
      <main class="room-main">
        <div class="lobby lb">
          <div class={`stage lb-stage${wide ? '' : ' strip'}`}>
            {!wide ? (
              <>
                <StripHead count={seats.length} max={8} addLabel="＋ 사람 · NPC" onAdd={full ? undefined : () => setSheet('who')} />
                <SeatStrip class={`lb-row${seats.length > 4 ? ' over' : ''}`} scroll focus={added}>
                  {seats.map((x) => {
                    const lv = x.npcLevel ?? 'normal';
                    return (
                      <MiniSeat key={x.id} ok label={`${x.name}, ${x.isNpc ? `NPC ${LEVEL_LABEL[lv]}` : '사람'}`} mark={x.isNpc ? LEVEL_EMOJI[lv] : ''} onOpen={() => setPerson(x.id)}>
                        <div class="seat" id={`seat-${x.id}`}>
                          <div class="seat-avatar"><Avatar avatar={{ face: x.face, bg: x.bg, acc: '' }} size={42} ring={x.color} badge={x.isNpc ? '🤖' : undefined} /></div>
                          <div class="seat-name" style={{ color: x.color }}>{shortName(x.name)}</div>
                        </div>
                      </MiniSeat>
                    );
                  })}
                </SeatStrip>
              </>
            ) : (
              <div class={`lb-seats${slots > 4 ? ' many' : ''}`} style={{ '--cols': oppCols(slots) }}>
                {seats.map((x) => {
                  const lv = x.npcLevel ?? 'normal';
                  return (
                    <div key={x.id} class={`lobby-seat ok${seats.length > 1 ? ' has-corner' : ''}`}>
                      <div class="seat">
                        <div class="seat-avatar"><Avatar avatar={{ face: x.face, bg: x.bg, acc: '' }} size={46} ring={x.color} badge={x.isNpc ? '🤖' : undefined} /></div>
                        <div class="seat-name" style={{ color: x.color }}>{x.name}</div>
                      </div>
                      {x.isNpc ? (
                        <button class={`chip npc-level lv-${lv}`} aria-label={`${x.name} 난이도 ${LEVEL_LABEL[lv]}, 눌러서 바꾸기`}
                          onClick={() => cycleLevel(x.id)}>{LEVEL_EMOJI[lv]} {LEVEL_LABEL[lv]}</button>
                      ) : <div class="ready yes">사람</div>}
                      {seats.length > 1 && (
                        <button class="lb-corner" aria-label={`${x.name} 빼기`} onClick={() => { play('tap'); setSeats(seats.filter((y) => y.id !== x.id)); }}>✕</button>
                      )}
                    </div>
                  );
                })}
                {Array.from({ length: empties }).map((_, i) => (
                  <div key={`empty${i}`} class="lobby-seat empty">
                    {i === 0 ? <button class="add-npc" onClick={() => { play('tap'); setSheet('who'); }}><b>＋</b>사람 · NPC</button>
                      : <span class="empty-seat">빈자리</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div class="side lb-side">
            <GameCard game={game} entry={phone ? entry : undefined} onChange={() => setSheet('game')} />
            {phone && <RecentRow list={list} recent={recent} value={key} onPick={pickEntry} />}
            <RulesCard rows={phone ? rows.filter((r) => !picksGame(r.def)) : rows} canEdit onOpen={() => setSheet('rules')} />
            <p class="hint lb-note">{game === 'minigames'
              ? '한 명씩 할 수 있는 게임만 나와요. 차례가 오면 「시작」을 눌러요.'
              : game === 'chosung' ? '폰을 가운데 놓고, 아는 사람이 먼저 외쳐요!'
              : game === 'jjirit' ? '폰을 가운데 놓고, 짝끼리 「하나, 둘, 셋!」 하면 같이 외쳐요!'
              : game === 'relay' ? '한 명씩 몰래 그리거나 쓰고 다음 사람에게 건네요. 펼쳐 볼 때는 다 같이!'
              : game === 'kart' ? '폰 하나로는 한 명이 NPC와 달려요. 다 같이 하려면 방을 만들어요.'
              : game === 'bloom' ? '폰 하나로는 한 명이 NPC와 겨뤄요. 다 같이 하려면 방을 만들어요.'
              : game === 'bunsik' ? '폰 하나로는 한 명이 NPC와 가게를 열어요. 다 같이 하려면 방을 만들어요.'
              : game === 'kimjang' ? '폰 하나로는 한 명이 NPC와 지켜요. 다 같이 하려면 방을 만들어요.'
              : game === 'cockpit' ? '폰 하나로는 한 명이 NPC와 배를 몰아요. 다 같이 소리치려면 방을 만들어요.'
              : game === 'ring' ? '폰 하나로는 한 명이 NPC와 겨뤄요. 다 같이 하려면 방을 만들어요.'
              : game === 'tank' ? '폰 하나로는 한 명이 NPC와 겨뤄요. 다 같이 하려면 방을 만들어요.'
              : game === 'raid' ? '폰 하나로는 한 명이 NPC와 대장을 잡아요. 다 같이 하려면 방을 만들어요.'
              : game === 'kong' ? '폰 하나로는 한 명이 NPC와 콩밭을 지켜요. 다 같이 하려면 방을 만들어요.'
              : game === 'bodytalk' ? '차례인 사람만 낱말을 보고 몸짓해요. 넷부터는 두 편으로! NPC는 몸짓을 못 봐서 구경만 해요.'
              : game === 'dots' ? '폰을 가운데 놓고, 차례인 사람이 선을 그어요.'
              : '차례가 오면 「○○ 차례예요」가 나와요. 그 사람에게 폰을 건네주세요.'}</p>
            <div class="actions">
              <button class="btn primary huge" disabled={!can} onClick={go}>
                ▶ 시작 {why && `(${why})`}
              </button>
            </div>
          </div>
        </div>
      </main>

      {who && (
        <LobbySheet title={who.isNpc ? 'NPC' : '사람'} onClose={() => setPerson(null)}>
          <PersonCard name={who.name} color={who.color} lines={[]}
            face={<Avatar avatar={{ face: who.face, bg: who.bg, acc: '' }} size={84} ring={who.color} badge={who.isNpc ? '🤖' : undefined} />}
            level={who.isNpc ? who.npcLevel ?? 'normal' : undefined}
            onLevel={who.isNpc ? (l) => setSeats(seats.map((x) => (x.id === who.id ? { ...x, npcLevel: l } : x))) : undefined}
            onRemove={seats.length > 1 ? () => { setPerson(null); setSeats(seats.filter((x) => x.id !== who.id)); } : undefined} />
        </LobbySheet>
      )}
      {sheet === 'who' && (
        <LobbySheet title={`누가 하나요? (${seats.length}/8)`} onClose={close}>
          <h3>사람</h3>
          <div class="lb-pick">
            {TITLES.slice(0, 9).map((t) => <button key={t} class="btn" disabled={full} onClick={() => addHuman(t)}>+ {t}</button>)}
          </div>
          <form class="join" onSubmit={(e) => { e.preventDefault(); addHuman(text); }}>
            <input value={text} maxLength={12} placeholder="이름 직접 쓰기" aria-label="이름 직접 쓰기"
              onInput={(e) => setText((e.target as HTMLInputElement).value)} />
            <button class="btn" disabled={!text.trim() || full}>더하기</button>
          </form>
          <h3>NPC</h3>
          <div class="lb-pick">
            {LEVELS.map((l) => (
              <button key={l} class={`btn lv-${l}`} disabled={full} onClick={() => addNpc(l)}>+ {LEVEL_EMOJI[l]} {LEVEL_LABEL[l]}</button>
            ))}
          </div>
        </LobbySheet>
      )}
      {sheet === 'game' && phone && (
        <PhonePicker list={list} value={key} recent={recent} onPick={pickEntry} onRules={() => setSheet('rules')} onClose={close} start={{ can, label: why, go }} />
      )}
      {sheet === 'game' && !phone && (
        <LobbySheet title="무슨 게임 할까요?" tall onClose={close}>
          <GamePicker value={game} onPick={setGame} only={LOCAL_GAMES} onDone={close} />
        </LobbySheet>
      )}
      {sheet === 'rules' && (
        <LobbySheet title={`${gameTitleOf(game)} 규칙`} tall={!phone && rows.some((r) => picksGame(r.def))} grid={phone} onClose={close}>
          <RuleRows rows={rows} onSet={(k, value) => setRule(game, k, value)} onChoose={phone ? () => setSheet('game') : undefined} />
          <RuleReset rows={rows} onSet={(k, value) => setRule(game, k, value)} />
          <p class="hint">폰 하나로는 사람 차례에 시간이 멈춰요.</p>
          <LayoutPicker />
        </LobbySheet>
      )}
    </div>
  );
}

/** 가림 화면: 폰을 건네받은 사람이 눌러야 그 사람 화면이 보인다 */
function Cover(props: { seat: LocalSeat; onOk: () => void }) {
  return (
    <div class="local-cover">
      <Avatar avatar={{ face: props.seat.face, bg: props.seat.bg, acc: '' }} size={96} ring={props.seat.color} />
      <h2>{props.seat.name} 차례예요</h2>
      <p>폰을 받고 눌러 주세요. 다른 사람은 보지 마세요 🙈</p>
      <button class="btn primary huge" onClick={() => { unlockAudio(); play('ding'); buzz(30); props.onOk(); }}>내가 {props.seat.name}이에요 👋</button>
    </div>
  );
}

/** 폰 하나 모드의 쉬는 화면: 누가 멈췄는지 없이 「이어 하기」만 */
const restView = (why: Why): PauseField => ({ ...NO_PAUSE, now: { by: '', why, stage: 'rest', due: false, from: 0, until: 0, goAt: 0, hide: false, wait: [''], ready: {} } });

function Game(props: { saved: Saved; onSetup: () => void }) {
  const [sess, setSess] = useState<LocalSession>(() => startLocal(props.saved.game, props.saved.seats, props.saved.settings[props.saved.game] ?? {}, newSeed(), undefined, loadSeen()));
  const ref = useRef(sess);
  ref.current = sess;
  const seenKey = JSON.stringify(sess.seen); useEffect(() => saveSeen(ref.current.seen), [seenKey]);
  // 지금 폰을 든 사람 ('' 이면 아무도: 테이블만 보인다)
  const [viewer, setViewer] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  // ── 쉬는 시간: 폰이 하나라 숨어서 볼 사람이 없다. 바로 멈추고, 끝도 횟수도 없다 ──
  const [rest, setRest] = useState<Why | null>(null);
  const [restOpen, setRestOpen] = useState(false);
  const restAt = useRef<number | null>(null); const rested = useRef(0);
  /** 미니게임을 하는 사람의 시계. 쉬는 동안 선다 */
  const wall = () => (restAt.current ?? Date.now()) - rested.current;
  const stopFor = (why: Why) => { if (restAt.current === null) { stopPlay(true, wall()); restAt.current = Date.now(); } setRest(why); };
  const goOn = () => { if (restAt.current !== null) { rested.current += Date.now() - restAt.current; restAt.current = null; stopPlay(false, wall()); } setRest(null); };
  useEffect(() => () => stopPlay(false, 0), []);
  const beat = useRef(Date.now());
  useEffect(() => {
    if (rest) return;
    beat.current = Date.now();
    // 장보기 카트와 펑펑 꽃밭은 폰의 시계와 나란히 가야 한다: 정해진 박자가 아니라 진짜 지난 시간만큼
    const id = setInterval(() => { const t = Date.now(); const dt = Math.min(5_000, t - beat.current); beat.current = t; setSess((s) => advance(s, REALTIME_GAMES.includes(s.game) || s.game === 'bodytalk' ? dt : TICK_MS)); }, TICK_MS);
    return () => clearInterval(id);
  }, [rest]);

  const humans = props.saved.seats.filter((x) => !x.isNpc);
  const pending = pendingHumans(sess);
  // 기다리는 사람이 없으면 테이블만. 사람이 하나뿐이면 가림 화면 없이 바로
  const want = pending[0] ?? '';
  // 욕심 주사위는 숨길 것이 없다: 가림 화면 없이 차례인 사람 버튼만 바로 (확장안 2-2 폰 하나 모드)
  // 윷놀이도 모두 보이는 판이라 폰을 가운데 놓고 한다. 사람 차례가 아닐 때도 마지막 사람 자리를 그대로 둬서 판이 안 흔들리게
  // 초성 퀴즈는 폰을 가운데 놓고 다 같이 외친다. 땅따먹기도 숨길 것이 없다. 이어 그리기는 그림책을 펼쳐 볼 때만 다 같이 본다
  // 몸으로 말해요는 낱말을 고르는 화면이 「폰을 받아요」를 겸한다: 그때까지는 숨길 것이 없다
  const board = sess.game === 'yut' || sess.game === 'bodytalk' || sess.game === 'chosung' || sess.game === 'jjirit' || sess.game === 'dots' || REALTIME_GAMES.includes(sess.game) || (sess.game === 'relay' && ['show', 'final'].includes((sess.full as unknown as { phase: string }).phase)); const held = useRef('');
  if (want) held.current = want;
  const open = board || sess.game === 'dice' && (sess.full as unknown as { s?: { mode?: string } }).s?.mode === 'greed';
  const cover = !open && want !== '' && want !== viewer && humans.length > 1;
  useEffect(() => {
    if (want === '' && viewer !== '' && humans.length > 1) setViewer('');
    if (want !== '' && humans.length === 1 && viewer !== want) setViewer(want);
  }, [want]);

  const me = cover ? '' : board && !viewer ? want || held.current || (humans[0]?.id ?? '') : open && want ? want : viewer || (humans.length === 1 ? humans[0].id : '');
  const { state, priv } = viewOf(sess, me);
  const players: Record<string, Player> = {};
  const names: Record<string, string> = {};
  props.saved.seats.forEach((x, i) => {
    players[x.id] = {
      uid: x.id, name: x.name, avatar: { face: x.face, bg: x.bg, acc: '' }, color: x.color, role: 'player',
      isNpc: x.isNpc, npcLevel: x.npcLevel, joinedAt: i, ready: true,
    };
    names[x.id] = x.name;
  });
  // 승자 연출. 폰이 하나라 소리는 늘 이 폰에서 난다
  const winNow = useWinShow(cover ? null : state, sess.clock, { me, players, names, together: false });
  // 게임 중 연출. 사람 차례에는 시계가 멈추니 「남은 시간」 소리는 없다
  const moments = useMoments(state, sess.clock, { ready: true, fromStart: true, me, players, together: false, left: null });
  const onAction = (a: unknown) => {
    if (!me) return;
    const r = act(ref.current, me, a as Record<string, unknown>);
    if ('error' in r) { play('error'); setToast(r.error); setTimeout(() => setToast(null), 2500); return; }
    setSess(r);
  };
  const again = () => { setViewer(''); setSess((s) => startLocal(s.game, s.seats, props.saved.settings[s.game] ?? {}, newSeed(), s)); };

  // ── 미니게임 한 명씩: 그 사람이 「시작」을 누르면 폰 안 시계로 하고 결과만 낸다 ──
  const full = sess.full as unknown as { phase?: string; kind?: string; round?: number; seed?: number; bd?: number; s?: { level?: MiniLevel; life?: unknown; time?: unknown }; tw?: string; span?: Span };
  const soloTurn = sess.game === 'minigames' && full.phase === 'go' && !!me && pending.includes(me);
  const turnKey = `${full.round}:${me}`;
  const [turn, setTurn] = useState<{ key: string; goAt: number; endAt: number } | null>(null);
  const turnOn = soloTurn && turn?.key === turnKey;
  const startTurn = async () => {
    unlockAudio();
    play('tap');
    if (full.kind === 'shake') await askSensor();
    const t = wall();
    const kind = full.kind as CourseKind;
    setTurn({ key: turnKey, goAt: t + 3000, endAt: t + 3000 + courseMs(kind, full.seed ?? 0, full.s?.level ?? 'normal', full.tw, full.span) });
  };
  // 같은 그림 찾기와 화투 사천성은 앞사람이 하는 것을 보면 자리를 다 안다: 한 명마다 다른 판을 편다 (점수 규칙은 같다)
  const seedAt = full.kind === 'pairs' || full.kind === 'sachun' ? { seed: (full.seed ?? 0) + humans.findIndex((x) => x.id === me) * 104_729 } : {};
  const miniState = turnOn && turn ? { ...(state as object), goAt: turn.goAt, endAt: turn.endAt, ...seedAt } : state;
  const kindInfo = full.kind ? KIND_INFO[full.kind as MiniKind] : null;
  const common = {
    players, names, away: {}, bubbles: {}, mySeat: me, hostSeat: humans[0]?.id, isHost: true, now: sess.clock,
    onAction, onAgain: again, onLobby: props.onSetup,
  };
  const st = state as { phase?: string; ruleCard?: string } & Partial<CardFields>;
  const view = cover ? null
    : sess.game === 'dice' ? <DiceGame {...common} local state={state as never} priv={priv as never} />
      : sess.game === 'chuiniu' ? <ChuiniuGame {...common} state={state as never} priv={priv as never} />
        : sess.game === 'blackjack' ? <BlackjackGame {...common} state={state as never} />
          : sess.game === 'onecard' ? <OnecardGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'thief' ? <ThiefGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'liar' ? <LiarGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'hula' ? <HulaGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'sevenpoker' ? <SevenPokerGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'tycoon' ? <TycoonGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'mafia' ? <MafiaGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'liarfind' ? <LiarFindGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'holdem' ? <HoldemGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'sevens' ? <SevensGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'yut' ? <YutGame {...common} state={state as never} />
          : sess.game === 'chosung' ? <ChosungGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'jjirit' ? <JjiritGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'bingo' ? <BingoGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'seotda' ? <SeotdaGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'gostop' ? <GostopGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'relay' ? <RelayGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'kart' ? <KartGame {...common} state={state as never} clock={() => ref.current.clock + (rest ? 0 : Date.now() - beat.current)} />
          : sess.game === 'ring' ? <RingGame {...common} state={state as never} clock={() => ref.current.clock + (rest ? 0 : Date.now() - beat.current)} />
          : sess.game === 'tank' ? <TankGame {...common} state={state as never} clock={() => ref.current.clock + (rest ? 0 : Date.now() - beat.current)} />
          : sess.game === 'raid' ? <RaidGame {...common} state={state as never} clock={() => ref.current.clock + (rest ? 0 : Date.now() - beat.current)} />
          : sess.game === 'kong' ? <KongGame {...common} state={state as never} clock={() => ref.current.clock + (rest ? 0 : Date.now() - beat.current)} />
          : sess.game === 'cockpit' ? <CockpitGame {...common} state={state as never} clock={() => ref.current.clock + (rest ? 0 : Date.now() - beat.current)} />
          : sess.game === 'bunsik' ? <BunsikGame {...common} state={state as never} clock={() => ref.current.clock + (rest ? 0 : Date.now() - beat.current)} />
          : sess.game === 'kimjang' ? <KimjangGame {...common} state={state as never} clock={() => ref.current.clock + (rest ? 0 : Date.now() - beat.current)} />
          : sess.game === 'bloom' ? <BloomGame {...common} state={state as never} clock={() => ref.current.clock + (rest ? 0 : Date.now() - beat.current)} />
          : sess.game === 'bodytalk' ? <BodyTalkGame {...common} one state={state as never} priv={priv as never} />
          : sess.game === 'dots' ? <DotsGame {...common} state={state as never} />
          : sess.game === 'yacht' ? <YachtGame {...common} state={state as never} />
            : soloTurn && !turnOn && kindInfo ? (
              <div class="mini-intro">
                <div class="mini-emoji"><MiniIcon id={full.kind as string} emoji={kindInfo.emoji} /></div>
                <h2>{names[me]} 차례! {kindInfo.title}</h2>
                <p>{howOf(full.kind as MiniKind, full.s?.level ?? 'normal', full.s)}</p>
                <BoardTag kind={full.kind} bd={full.bd} />
                <SpanTag kind={full.kind} lv={full.s?.level} s={full.s} />
                <TwistBar tw={full.tw ?? ''} kind={full.kind as MiniKind} full />
                <button class="btn primary huge" onClick={() => { void startTurn(); }}>준비됐어요, 시작! ▶</button>
              </div>
            )
              : <MiniGame {...common} state={miniState as never} priv={priv as never} clock={turnOn ? wall : () => ref.current.clock} />;
  const seatOf = (id: string) => props.saved.seats.find((x) => x.id === id)!;
  const fit = !cover && FIT_GAMES.has(sess.game) && st.phase !== 'final';
  const ended = !cover && st.phase === 'final';
  return (
    <WinCtx.Provider value={winNow}>
    <div class={`screen room local${fit ? ' fit' : ''}${ended ? ' ended' : ''}${rest ? ' resting' : ''}`}>
      <div class="room-head">
        <b>📱 폰 하나 모드</b>
        {st.phase !== 'final' && <button class="chip ghost rest-chip" aria-label="쉬는 시간" onClick={() => { play('tap'); setRestOpen(true); }}>⏸ 쉬기</button>}
        <button class="chip ghost" onClick={() => { if (st.phase === 'final' || confirm('하던 게임을 그만둘까요?')) props.onSetup(); }}>그만하기</button>
      </div>
      {st.phase !== 'final' && <RuleBadge id={st.ruleCard} />}
      <Guard name={sess.game} on={`${st.phase}:${(state as { round?: number }).round}:${me}`}>{!ended ? view : (
        <main class="room-main">
          <FinalExtra.Provider value={(
            <RuleCardPick offer={st.cardOffer} names={names} mySeat={me}
              onPick={(id) => { const r = act(ref.current, st.cardOffer!.picker, { type: 'card', id }); if (!('error' in r)) setSess(r); }} />
          )}>{view}</FinalExtra.Provider>
        </main>
      )}</Guard>
      {!cover && !me && st.phase !== 'final' && !(sess.game === 'minigames' && st.phase === 'result') && <p class="hint center-line">NPC 가 하는 중이에요…</p>}
      {cover && <Cover seat={seatOf(want)} onOk={() => setViewer(want)} />}
      {!rest && <Guard name="연출" quiet on={`${(state as { round?: number }).round}`}><MomentLayer now={moments} players={players} names={names} me={me} /><WinLayer /></Guard>}
      {restOpen && !rest && <RestSheet p={NO_PAUSE} me="" names={names} alone onRest={stopFor} onCancel={() => {}} onClose={() => setRestOpen(false)} />}
      {rest && <RestScreen p={restView(rest)} now={0} me="" names={{}} players={{}} away={{}} onBack={goOn} />}
      {toast && <div class="toast">{toast}</div>}
    </div>
    </WinCtx.Provider>
  );
}

export function LocalApp(props: { profile: Profile; onExit: () => void }) {
  const [saved, setSaved] = useState<Saved | null>(null);
  if (!saved) return <Setup profile={props.profile} onExit={props.onExit} onStart={setSaved} />;
  return <Game key={JSON.stringify(saved)} saved={saved} onSetup={() => setSaved(null)} />;
}

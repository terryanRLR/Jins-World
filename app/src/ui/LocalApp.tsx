// 폰 하나 돌려 쓰기 화면 (설계안 2-6): 인터넷 없이 폰 한 대를 돌려 가며 논다.
// 차례가 바뀌면 가림 화면 「아빠 차례예요. 폰을 받고 눌러 주세요」 → 남의 손패를 못 보게.
import { useEffect, useRef, useState } from 'preact/hooks';
import { GAMES } from '../engine/registry';
import { GamePicker } from './GamePicker';
import type { NpcLevel } from '../engine/types';
import { shownValue } from '../engine/types';
import { LEVELS, LEVEL_EMOJI, LEVEL_LABEL, NPCS, nextLevel, pickNpc } from '../data/npcs';
import { TITLES } from '../data/names';
import type { Player } from '../net/room';
import type { Profile } from '../profile/store';
import { composeName } from '../profile/name';
import {
  LOCAL_GAMES, act, advance, pendingHumans, startLocal, viewOf, type LocalSeat, type LocalSession,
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
import { TycoonGame } from './TycoonGame';
import { SevensGame } from './SevensGame';
import { YachtGame } from './YachtGame';
import { MiniGame, askSensor } from './MiniGame';
import { GO_MS } from '../engine/minigames';
import { COURSE_KINDS, courseMs, type CourseKind } from '../engine/miniCourse';
import { KIND_INFO, REACTION_MAX_MS, SOLO_KINDS, type MiniKind } from '../engine/miniMath';
import { RuleBadge, RuleCardPick } from './RuleCards';
import type { CardFields } from '../engine/ruleCards';
import { Avatar } from './Avatar';
import { FIT_GAMES } from './Table';
import { LayoutPicker } from './LayoutPicker';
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
  const nextId = () => `L${Math.max(0, ...seats.map((x) => Number(x.id.slice(1)) || 0)) + 1}`;
  const addHuman = (name: string) => {
    const n = name.trim().slice(0, 12);
    if (!n || seats.length >= 8) return;
    play('tap');
    const i = seats.length;
    setSeats([...seats, { id: nextId(), name: n, face: FACES[i % FACES.length], bg: BGS[i % BGS.length], color: '#ffd43b', isNpc: false }]);
    setText('');
  };
  const addNpc = (level: NpcLevel) => {
    if (seats.length >= 8) return;
    play('tap');
    const used = seats.filter((x) => x.isNpc).map((x) => NPCS.find((n) => n.face === x.face)?.npc);
    const n = pickNpc(used, level);
    setSeats([...seats, { id: nextId(), name: n.name, face: n.face, bg: '#e9ecef', color: '#adb5bd', isNpc: true, npcLevel: n.level }]);
  };
  const cycleLevel = (id: string) => {
    play('tap');
    setSeats(seats.map((x) => (x.id === id ? { ...x, npcLevel: nextLevel(x.npcLevel) } : x)));
  };
  const rules = GAMES[game];
  const cur = { ...(rules.defaultSettings as Record<string, unknown>), ...(settings[game] ?? {}) };
  const humans = seats.filter((x) => !x.isNpc).length;
  // 라이어 찾기는 사람끼리 이야기하는 게임이라 사람이 셋 있어야 한다 (NPC 는 쉰다)
  const needHumans = game === 'liarfind' ? 3 : 1;
  const can = seats.length >= 2 && humans >= needHumans;
  return (
    <div class="screen lobby local">
      <div class="room-head">
        <b>📱 폰 하나 모드</b>
        <button class="chip ghost" onClick={props.onExit}>처음으로</button>
      </div>
      <p class="hint">인터넷 없이 폰 한 대를 돌려 가며 놀아요. 차례가 오면 「○○ 차례예요」 화면이 나오니 그 사람에게 폰을 건네주세요.</p>

      <section class="panel">
        <b>누가 하나요? ({seats.length}/8)</b>
        <div class="local-seats">
          {seats.map((x) => (
            <div key={x.id} class="lobby-seat">
              <Avatar avatar={{ face: x.face, bg: x.bg, acc: '' }} size={48} ring={x.color} />
              <small>{x.name}</small>
              {x.isNpc && (
                <button class={`chip npc-level lv-${x.npcLevel ?? 'normal'}`} aria-label={`${x.name} 난이도 ${LEVEL_LABEL[x.npcLevel ?? 'normal']}, 눌러서 바꾸기`}
                  onClick={() => cycleLevel(x.id)}>{LEVEL_EMOJI[x.npcLevel ?? 'normal']} {LEVEL_LABEL[x.npcLevel ?? 'normal']} 🔁</button>
              )}
              {seats.length > 1 && <button class="chip ghost" aria-label={`${x.name} 빼기`} onClick={() => setSeats(seats.filter((y) => y.id !== x.id))}>빼기</button>}
            </div>
          ))}
        </div>
        <div class="chips">
          {TITLES.slice(0, 9).map((t) => <button key={t} class="chip" disabled={seats.length >= 8} onClick={() => addHuman(t)}>+ {t}</button>)}
        </div>
        <form class="join" onSubmit={(e) => { e.preventDefault(); addHuman(text); }}>
          <input value={text} maxLength={12} placeholder="이름 직접 쓰기" aria-label="이름 직접 쓰기"
            onInput={(e) => setText((e.target as HTMLInputElement).value)} />
          <button class="btn" disabled={!text.trim() || seats.length >= 8}>더하기</button>
        </form>
        <div class="chips">
          {LEVELS.map((l) => (
            <button key={l} class={`chip lv-${l}`} disabled={seats.length >= 8} onClick={() => addNpc(l)}>+ NPC {LEVEL_EMOJI[l]} {LEVEL_LABEL[l]}</button>
          ))}
        </div>
      </section>

      <section class="panel">
        <GamePicker value={game} onPick={setGame} only={LOCAL_GAMES} />
        {(rules.settingsSchema ?? []).filter((d) => !d.showIf || d.showIf(cur)).filter((d) => !(game === 'onecard' && d.key === 'call') && !(game === 'thief' && d.key === 'peek') && !(game === 'liar' && d.key === 'callers') && !(game === 'hula' && d.key === 'thanks')).map((d) => (
          <div key={d.key} class="row">
            {d.help ? <span class="setting-label"><b>{d.label}</b><small>{d.help}</small></span> : <b>{d.label}</b>}
            <div class="chips seg">
              {d.options.filter((o) => !(game === 'minigames' && d.key === 'pick' && o.value !== 'series' && !SOLO_KINDS.includes(o.value as MiniKind))).map((o) => (
                <button key={String(o.value)} class={`chip${shownValue(d, cur) === o.value ? ' on' : ''}`}
                  onClick={() => { play('tap'); setSettings({ ...settings, [game]: { ...(settings[game] ?? {}), [d.key]: o.value } }); }}>{o.label}</button>
              ))}
            </div>
          </div>
        ))}
        <LayoutPicker />
        <p class="hint">{game === 'minigames' ? '미니게임 마당은 한 명씩 할 수 있는 게임만 해요 (눈치게임 · 폭탄 · 투표처럼 같이 하는 건 빠져요). 차례가 오면 「시작」을 눌러요.' : '폰 하나로는 사람 차례에 시간이 멈춰요.'}</p>
      </section>

      <div class="actions sticky">
        <button class="btn primary big" disabled={!can} onClick={() => { unlockAudio(); play('join'); const s = { seats, game, settings }; save(s); props.onStart(s); }}>
          ▶ 시작 {can ? '' : needHumans > 1 ? '(사람 셋 이상)' : '(두 명 이상)'}
        </button>
      </div>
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

function Game(props: { saved: Saved; onSetup: () => void }) {
  const [sess, setSess] = useState<LocalSession>(() => startLocal(props.saved.game, props.saved.seats, props.saved.settings[props.saved.game] ?? {}, newSeed()));
  // 지금 폰을 든 사람 ('' 이면 아무도: 테이블만 보인다)
  const [viewer, setViewer] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const ref = useRef(sess);
  ref.current = sess;
  useEffect(() => {
    const id = setInterval(() => setSess((s) => advance(s, TICK_MS)), TICK_MS);
    return () => clearInterval(id);
  }, []);

  const humans = props.saved.seats.filter((x) => !x.isNpc);
  const pending = pendingHumans(sess);
  // 기다리는 사람이 없으면 테이블만. 사람이 하나뿐이면 가림 화면 없이 바로
  const want = pending[0] ?? '';
  // 욕심 주사위는 숨길 것이 없다: 가림 화면 없이 차례인 사람 버튼만 바로 (확장안 2-2 폰 하나 모드)
  const open = sess.game === 'dice' && (sess.full as unknown as { s?: { mode?: string } }).s?.mode === 'greed';
  const cover = !open && want !== '' && want !== viewer && humans.length > 1;
  useEffect(() => {
    if (want === '' && viewer !== '' && humans.length > 1) setViewer('');
    if (want !== '' && humans.length === 1 && viewer !== want) setViewer(want);
  }, [want]);

  const me = cover ? '' : open && want ? want : viewer || (humans.length === 1 ? humans[0].id : '');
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
  const onAction = (a: unknown) => {
    if (!me) return;
    const r = act(ref.current, me, a as Record<string, unknown>);
    if ('error' in r) { play('error'); setToast(r.error); setTimeout(() => setToast(null), 2500); return; }
    setSess(r);
  };
  const again = () => { setViewer(''); setSess((s) => startLocal(s.game, s.seats, props.saved.settings[s.game] ?? {}, newSeed(), s)); };

  // ── 미니게임 한 명씩: 그 사람이 「시작」을 누르면 폰 안 시계로 하고 결과만 낸다 ──
  const full = sess.full as unknown as { phase?: string; kind?: string; round?: number; target?: number; flags?: unknown[] };
  const soloTurn = sess.game === 'minigames' && full.phase === 'go' && !!me && pending.includes(me);
  const turnKey = `${full.round}:${me}`;
  const [turn, setTurn] = useState<{ key: string; greenAt: number; goAt: number; endAt: number } | null>(null);
  const turnOn = soloTurn && turn?.key === turnKey;
  const startTurn = async () => {
    unlockAudio();
    play('tap');
    if (full.kind === 'shake') await askSensor();
    const t = Date.now();
    // 반응속도: 1.5~4초 뒤 초록 (화면에서만 쓰는 무작위라 규칙 코드의 공정성과 상관없다)
    const kind = full.kind as CourseKind;
    const ms = COURSE_KINDS.includes(kind) ? courseMs(kind, full.target ?? 0, full.flags?.length ?? 0) : GO_MS;
    setTurn({ key: turnKey, greenAt: t + 1500 + Math.random() * 2500, goAt: t + 3000, endAt: t + 3000 + ms });
  };
  // 반응속도에서 끝까지 안 누르면 가장 느린 값으로 낸다 (폰 하나 모드는 시계가 멈춰 있어서)
  useEffect(() => {
    if (!turnOn || full.kind !== 'reaction' || !turn) return;
    const id = setTimeout(() => {
      if (pendingHumans(ref.current).includes(me)) onAction({ type: 'result', v: REACTION_MAX_MS });
    }, Math.max(0, turn.greenAt - Date.now()) + REACTION_MAX_MS + 300);
    return () => clearTimeout(id);
  }, [turnOn, turn?.key]);
  const miniState = turnOn && turn ? { ...(state as object), greenAt: turn.greenAt, goAt: turn.goAt, endAt: turn.endAt } : state;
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
          : sess.game === 'liarfind' ? <LiarFindGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'holdem' ? <HoldemGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'sevens' ? <SevensGame {...common} state={state as never} priv={priv as never} />
          : sess.game === 'yacht' ? <YachtGame {...common} state={state as never} />
            : soloTurn && !turnOn && kindInfo ? (
              <div class="mini-intro">
                <div class="mini-emoji">{kindInfo.emoji}</div>
                <h2>{names[me]} 차례! {kindInfo.title}</h2>
                <p>{kindInfo.how}</p>
                <button class="btn primary huge" onClick={() => { void startTurn(); }}>준비됐어요, 시작! ▶</button>
              </div>
            )
              : <MiniGame {...common} state={miniState as never} priv={priv as never} clock={turnOn ? () => Date.now() : () => ref.current.clock} />;
  const seatOf = (id: string) => props.saved.seats.find((x) => x.id === id)!;
  const fit = !cover && FIT_GAMES.has(sess.game) && st.phase !== 'final';
  return (
    <div class={`screen room local${fit ? ' fit' : ''}`}>
      <div class="room-head">
        <b>📱 폰 하나 모드</b>
        <button class="chip ghost" onClick={props.onSetup}>그만하기</button>
      </div>
      {st.phase !== 'final' && <RuleBadge id={st.ruleCard} />}
      {view}
      {!cover && st.phase === 'final' && (
        <RuleCardPick offer={st.cardOffer} names={names} mySeat={me}
          onPick={(id) => { const r = act(ref.current, st.cardOffer!.picker, { type: 'card', id }); if (!('error' in r)) setSess(r); }} />
      )}
      {!cover && !me && st.phase !== 'final' && <p class="hint center-line">NPC 가 하는 중이에요…</p>}
      {cover && <Cover seat={seatOf(want)} onOk={() => setViewer(want)} />}
      {toast && <div class="toast">{toast}</div>}
    </div>
  );
}

export function LocalApp(props: { profile: Profile; onExit: () => void }) {
  const [saved, setSaved] = useState<Saved | null>(null);
  if (!saved) return <Setup profile={props.profile} onExit={props.onExit} onStart={setSaved} />;
  return <Game key={JSON.stringify(saved)} saved={saved} onSetup={() => setSaved(null)} />;
}

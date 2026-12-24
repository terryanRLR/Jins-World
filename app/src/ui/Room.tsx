// 방 화면: 대기실 / 게임 + 채팅 · 리액션 + 빠른 복귀 장치 (설계안 2-2, 2-5, 3장, 5장)
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useRoom } from '../net/useRoom';
import { startPresence } from '../net/presence';
import { Referee, seatInfos, type RoomView } from '../net/referee';
import { awayMs, decideTakeover } from '../net/takeover';
import { serverNow } from '../net/time';
import * as R from '../net/room';
import { displayNames } from '../profile/name';
import { loadLast, loadSettings, saveLast, saveSettings, type Profile } from '../profile/store';
import { SettingsSheet } from './SettingsSheet';
import { APP_VERSION, compareVersion } from '../version';
import { buzz, play } from '../sound/sfx';
import { Lobby } from './Lobby';
import { PracticeGame } from './PracticeGame';
import { ChatSheet, FxLayer, ReactionBar, useBubbles } from './Social';
import { missedSince } from './summary';
import type { PracticeState } from '../engine/practice';
import type { DiceState } from '../engine/dice';
import { DiceGame } from './DiceGame';
import type { ChuiniuState } from '../engine/chuiniu';
import { ChuiniuGame } from './ChuiniuGame';
import type { BlackjackState } from '../engine/blackjack';
import { BlackjackGame } from './BlackjackGame';
import type { OnecardState } from '../engine/onecard';
import { OnecardGame } from './OnecardGame';
import type { ThiefState } from '../engine/thief';
import { ThiefGame } from './ThiefGame';
import type { LiarState } from '../engine/liar';
import { LiarGame } from './LiarGame';
import type { HulaState } from '../engine/hula';
import { HulaGame } from './HulaGame';
import type { SevenState } from '../engine/sevenpoker';
import type { HoldemState } from '../engine/holdem';
import type { IndianState } from '../engine/indian';
import type { LiarFindState } from '../engine/liarfind';
import type { TycoonState } from '../engine/tycoon';
import { SevenPokerGame } from './SevenPokerGame';
import { HoldemGame } from './HoldemGame';
import { IndianGame } from './IndianGame';
import { LiarFindGame } from './LiarFindGame';
import { TycoonGame } from './TycoonGame';
import type { SevensState } from '../engine/sevens';
import type { YutState } from '../engine/yut';
import type { ChosungState } from '../engine/chosung';
import type { BingoState } from '../engine/bingo';
import type { SeotdaState } from '../engine/seotda';
import type { OpenBook, RelayState } from '../engine/relay';
import type { MywordsState } from '../engine/mywords';
import { MafiaGame, type MafiaView } from './MafiaGame';
import type { DotsState } from '../engine/dots';
import type { GostopState } from '../engine/gostop';
import { SevensGame } from './SevensGame';
import { YutGame } from './YutGame';
import { ChosungGame } from './ChosungGame';
import { BingoGame } from './BingoGame';
import { SeotdaGame } from './SeotdaGame';
import { RelayGame } from './RelayGame';
import { MyWordsGame } from './MyWordsGame';
import { DotsGame } from './DotsGame';
import { KartGame } from './KartGame';
import { openLive } from '../net/live';
import type { KartState } from '../engine/kart';
import { GostopGame } from './GostopGame';
import type { YachtState } from '../engine/yacht';
import { YachtGame } from './YachtGame';
import type { MiniMarks, MiniState } from '../engine/minigames';
import { MiniGame } from './MiniGame';
import { FIT_GAMES } from './Table';
import { FinalExtra } from './FinalBoard';
import { RuleBadge, RuleCardPick } from './RuleCards';
import type { CardOffer } from '../engine/ruleCards';
import { freshText, useAchievementTracker } from './Achievements';
import { record, useProgress } from '../profile/myProgress';
import { ThrowLayer, ThrowMenu, ThrowProvider } from './Throw';
import { EntranceLayer } from './Entrance';
import { DayRecordSheet } from './DayRecord';
import { FireOutLayer, StreakCtx, useStreak } from './Streak';
import { WinCtx, WinLayer, useWinShow } from './WinShow';
import { MomentLayer, turnLeft, useMoments } from './Moments';
import { SharePhoto } from './SharePhoto';
import { LateModal, RestScreen, RestSheet, askText, useRestTick } from './Rest';
import { stopPlay } from './mini/playClock';
import { NO_PAUSE, aloneIn, fixPause, gameClock, gameTimeOf, isHidden, isResting } from '../engine/pause';
import { gameEntry } from '../engine/record';
import { fileName, resultCard } from '../engine/shareCard';
import { RULE_CARDS } from '../engine/ruleCards';
import { BLOCK_TEXT, THROW_COOLDOWN_MS, npcReaction, throwBlock, type Throwable } from '../engine/throwing';

/** 소리 · 요약에 쓰는 게임 상태의 공통 부분 */
type GameView = (PracticeState | Omit<DiceState, 'rng'> | Omit<ChuiniuState, 'rng'> | Omit<BlackjackState, 'rng' | 'shoe' | 'rc'> | OnecardView | ThiefView | LiarView | HulaView | SevenView | HoldemView | IndianView | LiarFindView | TycoonView | SevensView | YachtView | YutView | ChosungView | BingoView | SeotdaView | RelayView | MyWordsView | MafiaView | DotsView | KartView | GostopView | MiniView) & { session?: number };
type MiniView = Omit<MiniState, 'rng' | 'explodeAt' | 'votes' | 'npcDue' | 'bots' | 'bellX' | 'picX'> & MiniMarks;
type OnecardView = Omit<OnecardState, 'rng' | 'deck' | 'hands' | 'callNpc'>;
type ThiefView = Omit<ThiefState, 'rng' | 'hands' | 'tag'>;
type LiarView = Omit<LiarState, 'rng' | 'hands' | 'pile' | 'pileBy' | 'callNpc'>;
type HulaView = Omit<HulaState, 'rng' | 'hands' | 'deck' | 'thanksNpc'>;
type SevenView = Omit<SevenState, 'rng' | 'hands' | 'deck' | 'dropped'>;
type HoldemView = Omit<HoldemState, 'rng' | 'hands' | 'deck'>;
type IndianView = Omit<IndianState, 'rng' | 'cards'>;
type LiarFindView = Omit<LiarFindState, 'rng' | 'word' | 'liarWord'>;
type TycoonView = Omit<TycoonState, 'rng' | 'hands' | 'got'>;
type SevensView = Omit<SevensState, 'rng' | 'hands'>;
type YachtView = Omit<YachtState, 'rng' | 'npcAt'>;
type YutView = Omit<YutState, 'rng' | 'npcAt'>;
type ChosungView = Omit<ChosungState, 'rng' | 'word' | 'open' | 'used' | 'npcDue' | 'wrap'>;
type BingoView = Omit<BingoState, 'rng' | 'npcAt' | 'boards'>;
type SeotdaView = Omit<SeotdaState, 'rng' | 'npcAt' | 'deck'>;
type MyWordsView = Omit<MywordsState, 'rng' | 'words' | 'plan' | 'picX' | 'npcDue'>;
type RelayView = Omit<RelayState, 'rng' | 'words' | 'books' | 'npcDue' | 'claps'> & { seen?: OpenBook; voted?: Record<string, boolean> };
type DotsView = Omit<DotsState, 'rng' | 'npcAt'>;
type KartView = Omit<KartState, 'rng'>;
type GostopView = Omit<GostopState, 'rng' | 'npcAt' | 'deck' | 'hands'>;
import { GAMES, gameTitleOf } from '../engine/registry';

function useNow(ms = 500) {
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function Room(props: {
  code: string;
  uid: string;
  profile: Profile;
  onLeave: (message?: string) => void;
  onEditProfile: () => void;
}) {
  const { code, uid } = props;
  const d = useRoom(code, uid);
  const now = useNow();
  const mySeat = d.mySeat && d.players[d.mySeat]?.uid === uid ? d.mySeat : null;
  const me = mySeat ? d.players[mySeat] : null;
  const isHost = d.meta?.host?.uid === uid;
  const isRef = d.meta?.ref?.uid === uid;
  const together = (d.meta?.soundMode ?? 'together') === 'together';

  // 최신 방 모습을 심판 · 타이머가 읽을 수 있게
  const viewRef = useRef<RoomView>({ meta: null, players: {}, presence: {}, settings: {}, chips: {} });
  viewRef.current = { meta: d.meta, players: d.players, presence: d.presence, settings: d.settings, chips: d.chips };

  // ── 방이 없어졌거나 내 자리를 잃음 ──
  const seenSeat = useRef(false);
  useEffect(() => {
    if (d.loaded && d.gone) props.onLeave('방이 없어졌어요');
    if (mySeat) seenSeat.current = true;
    else if (seenSeat.current && Object.keys(d.players).length > 0) {
      props.onLeave('다른 폰으로 자리가 옮겨졌어요');
    }
  }, [d.loaded, d.gone, mySeat, d.players]);

  // ── 접속 표시 · 마지막 방 저장 ──
  useEffect(() => {
    if (!mySeat) return;
    saveLast({ ...(loadLast() ?? {}), code, at: Date.now() });
    return startPresence(code, uid, mySeat);
  }, [code, uid, mySeat]);
  useEffect(() => {
    const t = setInterval(() => {
      const l = loadLast();
      if (l?.code === code) saveLast({ ...l, at: Date.now() });
    }, 30_000);
    return () => clearInterval(t);
  }, [code]);

  // ── 숨은 방장(심판) ──
  useEffect(() => {
    if (!isRef || !mySeat) return;
    const ref = new Referee(code, uid, () => viewRef.current);
    void ref.start();
    return () => ref.stop();
  }, [isRef, mySeat, code, uid]);

  // ── 심판 · 방장 넘겨받기 (1초마다) ──
  useEffect(() => {
    if (!mySeat) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      const v = viewRef.current;
      if (!v.meta) return;
      const dec = decideTakeover({ ref: v.meta.ref, host: v.meta.host, players: v.players, presence: v.presence, now: serverNow(), myUid: uid });
      if (dec.ref) void R.takeRole(code, 'ref', mySeat, uid, v.meta.ref.uid);
      if (dec.host) void R.takeRole(code, 'host', mySeat, uid, v.meta.host.uid);
    }, 1000);
    return () => clearInterval(t);
  }, [mySeat, code, uid]);

  // ── 화면 꺼짐 방지 ──
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const req = async () => {
      try {
        if (document.visibilityState === 'visible' && 'wakeLock' in navigator) {
          lock = await (navigator as unknown as { wakeLock: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock.request('screen');
        }
      } catch { /* 지원 안 하면 넘어간다 */ }
    };
    void req();
    document.addEventListener('visibilitychange', req);
    return () => { document.removeEventListener('visibilitychange', req); void lock?.release().catch(() => {}); };
  }, []);

  // ── 이름 · 자리 비움 ──
  const names = useMemo(
    () => displayNames(Object.entries(d.players).map(([id, p]) => ({ id, name: p.name, auto: p.auto, joinedAt: p.joinedAt }))),
    [d.players],
  );
  const colors = useMemo(() => Object.fromEntries(Object.entries(d.players).map(([id, p]) => [id, p.color])), [d.players]);
  const away = useMemo(() => {
    const out: Record<string, boolean> = {};
    for (const [seat, p] of Object.entries(d.players)) {
      out[seat] = !p.isNpc && awayMs(d.presence[p.uid], now) > 10_000; // 10초 안은 티 안 나게
    }
    return out;
  }, [d.players, d.presence, now]);
  const bubbles = useBubbles(d.chat, now);

  // ── 쉬는 시간 (engine/pause.ts): 게임은 「게임 시계」로 돈다. 쉬는 동안은 그 시계가 선다 ──
  const pz = useMemo(() => {
    const s = d.state as { game?: string; pause?: unknown } | null;
    return s && d.meta?.status === 'playing' && s.game === d.meta.game ? fixPause(s.pause) : NO_PAUSE;
  }, [d.state, d.meta?.game, d.meta?.status]);
  const pzRef = useRef(pz); pzRef.current = pz;
  const resting = isResting(pz);
  const gnow = gameClock(pz, now);

  // ── 돌아왔을 때: 다시 연결 중 띠 · 놓친 일 요약 ──
  const [offlineSince, setOfflineSince] = useState<number | null>(null);
  useEffect(() => {
    if (!d.connected) setOfflineSince((v) => v ?? Date.now());
    else setOfflineSince(null);
  }, [d.connected]);
  const showReconnect = offlineSince !== null && Date.now() - offlineSince > 600 && document.visibilityState === 'visible';

  const [missed, setMissed] = useState<string[] | null>(null);
  const missedSinceRef = useRef<number | null>(loadLast()?.code === code ? loadLast()?.hiddenAt ?? null : null);
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') missedSinceRef.current = loadLast()?.hiddenAt ?? null;
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  useEffect(() => {
    const since = missedSinceRef.current;
    if (since === null || !d.state || isHidden(pzRef.current)) return;
    if (serverNow() - since < 10_000) { missedSinceRef.current = null; return; }
    const lines = missedSince((d.state as { log?: [] }).log, gameTimeOf(pzRef.current, since), names);
    missedSinceRef.current = null;
    const l = loadLast();
    if (l) saveLast({ ...l, hiddenAt: undefined });
    if (lines.length > 0) setMissed(lines);
  }, [d.state, now]);

  // ── 소리: 내 차례 · 결과 · 남의 채팅/리액션 ──
  // Firebase 는 빈 목록을 지워서 보내므로, 규칙 코드의 normalize 로 빈칸을 채운 뒤 화면에 넘긴다.
  // 공개 화면에만 있는 값(원카드 손패 장수 · 블랙잭 남은 카드 같은 것)은 normalize 가 모르니 그대로 둔다
  const st = useMemo(() => {
    if (!d.state || !d.meta || isHidden(pz)) return null;
    const rules = GAMES[d.meta.game];
    if (!rules || (d.state as { game?: string }).game !== d.meta.game) return null;
    const view = { ...(d.state as object), ...(rules.normalize(d.state) as GameView), session: (d.state as { session?: number }).session };
    // 모두 동시에 하는 게임은 남의 것이 가려져 온다. 내 것만 도로 합친다
    return mySeat && rules.withMine ? (rules.withMine(view, d.priv, mySeat) as typeof view) : view;
  }, [d.state, d.meta?.game, d.priv, mySeat, pz]);
  // 폰에서 혼자 도는 미니게임도 같이 세운다
  // 하던 중에 멈추면 서기 바로 전 시각에 맞추고, 멈춘 뒤에 들어온 폰은 선 시계에 맞춘다
  const ran = useRef(false);
  useLayoutEffect(() => {
    stopPlay(resting, resting && ran.current ? serverNow() - pz.shift : gameClock(pz, serverNow()));
    ran.current = !resting && !!d.state;
  }, [resting, !!d.state]);
  useLayoutEffect(() => () => stopPlay(false, 0), []);
  useRestTick(pz, serverNow, () => { if (mySeat) void R.sendAction(code, mySeat, uid, { type: 'restTick' }).catch(() => {}); });
  const [restOpen, setRestOpen] = useState(false);
  const askKey = pz.now?.stage === 'ask' ? `${pz.now.by}:${pz.now.why}` : '';
  useEffect(() => { if (askKey && pz.now) { flash(askText(pz, names)); if (pz.now.by !== mySeat) play('pop'); } }, [askKey]);
  useEffect(() => { if (resting) { setRestOpen(false); setReactOpen(false); } }, [resting]);
  const lastRound = useRef<string>('');
  useEffect(() => {
    if (!st || !mySeat || d.meta?.status !== 'playing') return;
    const key = `${st.session}:${st.round}:${st.phase}`;
    if (key === lastRound.current) return;
    lastRound.current = key;
    // 블랙잭은 걸기 · 보험 · 고르기마다 화면이 스스로 소리를 낸다 (이긴 사람이 여럿이고 비김도 있어서)
    // 추이니우는 컵 흔드는 소리로 시작한다 (Moments)
    // 원카드 · 도둑잡기 · 거짓말 카드 · 요트 주사위는 내 차례마다 화면이 스스로 소리를 낸다 (판 시작 소리는 여기서 안 낸다)
    // 미니게임 마당도 화면이 스스로 소리를 낸다 (판 결과가 순위라서)
    const own = st.game === 'blackjack' || st.game === 'minigames';
    if (!own && st.game !== 'onecard' && st.game !== 'thief' && st.game !== 'liar' && st.game !== 'hula' && st.game !== 'sevenpoker' && st.game !== 'holdem' && st.game !== 'indian' && st.game !== 'liarfind' && st.game !== 'tycoon' && st.game !== 'sevens' && st.game !== 'yut' && st.game !== 'chosung' && st.game !== 'bingo' && st.game !== 'seotda' && st.game !== 'relay' && st.game !== 'mywords' && st.game !== 'mafia' && st.game !== 'dots' && st.game !== 'kart' && st.game !== 'gostop' && st.game !== 'yacht' && st.game !== 'chuiniu' && (st.phase === 'roll' || st.phase === 'play') && st.participants?.includes(mySeat)) { play('ding'); buzz([30, 50, 30]); }
    // 판 결과 · 끝난 게임 소리는 승자 연출(useWinShow)이 금액에 맞춰 낸다
  }, [st?.session, st?.round, st?.phase]);
  const lastChat = useRef<string | null>(null);
  const [unread, setUnread] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  useEffect(() => {
    const m = d.chat[d.chat.length - 1];
    if (!m || m.id === lastChat.current) return;
    const first = lastChat.current === null;
    lastChat.current = m.id;
    if (first || m.seat === mySeat) return;
    if (!chatOpen) setUnread(true);
    if (!together) play('pop');
  }, [d.chat]);

  // ── 오류 알림 ──
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!d.error || !mySeat) return;
    setToast(d.error.msg);
    play('error');
    const t = setTimeout(() => { setToast(null); void R.clearError(code, mySeat); }, 2500);
    return () => clearTimeout(t);
  }, [d.error?.at]);
  const flash = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 2200); };

  // ── 업적 · 칭호 (설계안 7-1): 해낸 일을 세고, 고른 칭호를 이름 아래에 붙인다 ──
  useAchievementTracker(st, mySeat, d.meta?.status === 'playing' && me?.role === 'player', (ids) => {
    setToast(freshText(ids)); setTimeout(() => setToast(null), 3500);
    play('win');
  });
  const myTitle = useProgress().progress.title;

  // ── 승자 연출: 누가 · 얼마 이겼는지 크게 (ui/WinShow.tsx) ──
  const winNow = useWinShow(d.meta?.status === 'playing' ? st : null, gnow, {
    me: mySeat ?? '', players: d.players, names, together, away, hostSeat: d.meta?.host?.seat,
  });

  // ── 게임 중 연출: 주사위 · 카드 · 칩 · 외침 (ui/Moments.tsx) ──
  const playing = d.meta?.status === 'playing' ? st : null;
  const moments = useMoments(playing, gnow, {
    ready: !!d.meta && !!mySeat, me: mySeat ?? '', players: d.players, together, away, hostSeat: d.meta?.host?.seat, online: d.connected,
    left: turnLeft(playing, mySeat ?? '', gnow),
  });

  // ── 던지기 (설계안 5-4) ──
  const [throwAt, setThrowAt] = useState<string | null>(null);
  const lastThrow = useRef(0);
  const doThrow = (t: Throwable) => {
    const to = throwAt;
    setThrowAt(null);
    if (!to || !mySeat) return;
    const why = throwBlock(mySeat, to, d.players[to], lastThrow.current, Date.now());
    if (why) { flash(BLOCK_TEXT[why]); return; }
    lastThrow.current = Date.now();
    play('tap');
    void R.sendThrow(code, mySeat, uid, t.emoji, to).catch(() => flash(BLOCK_TEXT.blocked));
    if (t.mark === 'tomato') {
      const fresh = record(['tomato']);
      if (fresh.length > 0) { setToast(freshText(fresh)); setTimeout(() => setToast(null), 3500); }
    }
  };
  useEffect(() => {
    if (!mySeat || !me || (me.title ?? '') === myTitle) return;
    void R.updateMyPlayer(code, mySeat, { title: myTitle }).catch(() => {});
  }, [mySeat, me?.title, myTitle]);

  // ── 내 차례 · 내 상태 ──
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [reactOpen, setReactOpen] = useState(false);
  // 연승 불꽃 (설계안 7-5)
  const fireState = useStreak(code, !!mySeat);
  // 끝난 게임의 결과 (사진으로 저장용, 설계안 7-3)
  const resultEntry = st && st.phase === 'final' ? gameEntry(st as unknown as Parameters<typeof gameEntry>[0], (st.log?.[st.log.length - 1]?.at ?? serverNow() - pz.shift) + pz.shift) : null;
  const [settings, setSettings] = useState(loadSettings());
  const newerVersion = Object.values(d.players).some((p) => !p.isNpc && p.appVersion && compareVersion(p.appVersion, APP_VERSION) > 0);
  const myRequest = me?.role === 'spectator' && d.myRequest;
  const claim = mySeat ? d.claims[mySeat] : undefined;
  const requests = Object.entries(d.requests);

  if (!d.loaded || !d.meta) return <div class="screen center"><div class="spinner" />방에 들어가는 중…</div>;
  if (!mySeat || !me) return <div class="screen center"><div class="spinner" />자리를 확인하는 중…</div>;

  const share = async () => {
    play('tap');
    const url = new URL(location.href);
    url.search = '';
    url.searchParams.set('방', code);
    const text = `🎲 Jin's world ${code} — 눌러서 들어와!`;
    try {
      if (navigator.share) await navigator.share({ title: "Jin's world", text, url: url.toString() });
      else { await navigator.clipboard.writeText(`${text} ${url}`); flash('링크를 복사했어요. 카톡에 붙여 넣어 주세요'); }
    } catch { /* 공유 창을 닫았다 */ }
  };

  const status = d.meta.status;
  // 꽉 찬 판: 게임 중(끝 화면 말고)에는 스크롤 없이 화면 높이에 맞춘다. 아래 도구들은 위 줄로 접는다.
  const fit = status === 'playing' && FIT_GAMES.has(d.meta.game) && !!st && st.phase !== 'final';
  // 끝난 화면: 순위 · 룰 카드 · 버튼을 한 화면에 (FinalBoard)
  const ended = status === 'playing' && !!st && st.phase === 'final';
  const finalExtra = (
    <>
      <RuleCardPick offer={(st as { cardOffer?: CardOffer | null } | null)?.cardOffer} names={names} mySeat={mySeat}
        onPick={(id) => { void R.sendAction(code, mySeat, uid, { type: 'card', id }); }} />
      {resultEntry && <button class="btn ghost share-result" onClick={() => { play('tap'); setPhotoOpen(true); }}>📸 결과 사진으로 저장</button>}
    </>
  );
  const leave = () => { if (confirm('방에서 나갈까요?')) { void R.leaveRoom(code, mySeat, uid); saveLast(null); props.onLeave(); } };
  const brb = () => {
    const v = !me.brb;
    void R.updateMyPlayer(code, mySeat, { brb: v });
    if (v) void R.sendChat(code, mySeat, uid, '잠깐 다녀올게 🚽');
  };

  return (
    <StreakCtx.Provider value={fireState.streak}>
    <WinCtx.Provider value={winNow}>
    <ThrowProvider canTarget={(s) => s !== mySeat && !!d.players[s] && !d.players[s].noThrow} open={(s) => setThrowAt(s)}>
    <div class={`screen room${fit ? ' fit' : ''}${status === 'lobby' ? ' waiting' : ''}${ended ? ' ended' : ''}${resting ? ' resting' : ''}`}>
      <header class="room-head">
        <button class="chip ghost" aria-label="나가기" onClick={leave}>{fit ? '←' : '← 나가기'}</button>
        <div class="room-code">방 <b>{code}</b></div>
        {!fit && <button class="chip share" aria-label="카톡 부르기" onClick={share}>📣 <span class="share-long">카톡 </span>부르기</button>}
        {fit && me.role === 'player' && (me.brb
          ? <button class="chip on" onClick={brb} aria-label="다시 참가">🚽</button>
          : <button class={`chip rest-chip${askKey ? ' on' : ' ghost'}`} onClick={() => { play('tap'); setRestOpen(true); }} aria-label={askKey ? '곧 쉬어요' : '쉬는 시간'}>{askKey ? '⏸ 곧' : '⏸'}</button>)}
        {fit && me.role === 'spectator' && (
          <button class="chip" disabled={myRequest} aria-label="자리에 앉기 요청"
            onClick={() => { void R.requestSit(code, uid, mySeat, names[mySeat]); flash('방장에게 요청했어요'); }}>{myRequest ? '⏳' : '🙋 앉기'}</button>
        )}
        {fit && (
          <button class={`chip${reactOpen ? ' on' : ' ghost'} react-toggle${unread ? ' unread' : ''}`} aria-label="리액션 · 채팅"
            onClick={() => { play('tap'); setReactOpen(!reactOpen); }}>😀</button>
        )}
        {fit && isHost && <button class="chip ghost" aria-label="대기실로" onClick={() => R.backToLobby(code, d.players)}>🏠</button>}
        {!fit && <button class="chip ghost" onClick={() => { play('tap'); setRecordOpen(true); }} aria-label="오늘의 기록">📊</button>}
        <button class="chip ghost" onClick={() => setSettingsOpen(true)} aria-label="설정">⚙</button>
      </header>

      {showReconnect && <div class="banner warn">다시 연결 중…</div>}
      {newerVersion && (
        <div class="banner">
          새 버전이 있어요 {status === 'lobby'
            ? <button class="chip" onClick={() => location.reload()}>새로고침</button>
            : <small>(판이 끝나면 새로고침해 주세요)</small>}
        </div>
      )}

      <main class="room-main">
        {status === 'lobby' ? (
          <Lobby
            meta={d.meta} players={d.players} names={names} away={away} bubbles={bubbles}
            mySeat={mySeat} isHost={isHost} requested={myRequest}
            onReady={(v) => R.updateMyPlayer(code, mySeat, { ready: v })}
            onAddNpc={(level) => R.addNpc(code, d.players, level)}
            onNpcLevel={(seat, level) => R.setNpcLevel(code, seat, level)}
            onRemoveSeat={(seat) => R.removeSeat(code, seat)}
            onGiveHost={(seat) => { const to = d.players[seat]; if (to?.uid) void R.giveHost(code, mySeat, seat, to.uid); }}
            onPickGame={(id) => R.setMeta(code, { game: id })}
            onStart={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
            onSetting={(patch) => R.setMeta(code, patch)}
            settings={d.settings[d.meta.game] ?? {}}
            chips={d.chips}
            onGameSetting={(key, value) => R.setGameSetting(code, d.meta!.game, key, value)}
            onRequestSit={() => { void R.requestSit(code, uid, mySeat, names[mySeat]); flash('방장에게 요청했어요'); }}
          />
        ) : (
          <>
            {st?.phase !== 'final' && <RuleBadge id={(st as { ruleCard?: string } | null)?.ruleCard} />}
            <FinalExtra.Provider value={ended ? finalExtra : null}>
            {d.meta.game === 'dice' ? (
              <DiceGame
                state={st as Omit<DiceState, 'rng'> | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'chuiniu' ? (
              <ChuiniuGame
                state={st as Omit<ChuiniuState, 'rng'> | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'blackjack' ? (
              <BlackjackGame
                state={st as Omit<BlackjackState, 'rng' | 'shoe' | 'rc'> | null} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'onecard' ? (
              <OnecardGame
                state={st as OnecardView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'thief' ? (
              <ThiefGame
                state={st as ThiefView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'liar' ? (
              <LiarGame
                state={st as LiarView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'hula' ? (
              <HulaGame
                state={st as HulaView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'sevenpoker' ? (
              <SevenPokerGame
                state={st as SevenView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'holdem' ? (
              <HoldemGame
                state={st as HoldemView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'indian' ? (
              <IndianGame
                state={st as IndianView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'liarfind' ? (
              <LiarFindGame
                state={st as LiarFindView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'tycoon' ? (
              <TycoonGame
                state={st as TycoonView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'sevens' ? (
              <SevensGame
                state={st as SevensView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'yut' ? (
              <YutGame
                state={st as YutView | null} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'chosung' ? (
              <ChosungGame
                state={st as ChosungView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'bingo' ? (
              <BingoGame
                state={st as BingoView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'seotda' ? (
              <SeotdaGame
                state={st as SeotdaView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'gostop' ? (
              <GostopGame
                state={st as GostopView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'relay' ? (
              <RelayGame
                state={st as RelayView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'mywords' ? (
              <MyWordsGame
                state={st as MyWordsView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'mafia' ? (
              <MafiaGame
                state={st as MafiaView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'kart' ? (
              // 자리는 자주 보내서 떨림 없이. 화면 시계는 쉬는 시간을 뺀 게임 시계
              <KartGame
                state={st as KartView | null} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow} clock={() => gameClock(pzRef.current, serverNow())}
                live={(on) => openLive(code, mySeat, on)}
                onAction={(a) => { void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'dots' ? (
              <DotsGame
                state={st as DotsView | null} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'yacht' ? (
              <YachtGame
                state={st as YachtView | null} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : d.meta.game === 'minigames' ? (
              <MiniGame clock={() => gameClock(pzRef.current, serverNow())}
                state={st as MiniView | null} priv={d.priv as never} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} isHost={isHost} now={gnow}
                onAction={(a) => { buzz(15); void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
                onAgain={() => R.startGame(code, d.meta!.game, d.meta!.session ?? 0)}
                onLobby={() => R.backToLobby(code, d.players)}
              />
            ) : (
              <PracticeGame
                state={st as PracticeState | null} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={d.meta.host?.seat} now={gnow}
                onRoll={() => { play('dice'); buzz(15); void R.sendAction(code, mySeat, uid, { type: 'roll' }); }}
              />
            )}
            </FinalExtra.Provider>
            {st?.phase !== 'final' && !fit && !resting && <div class="game-tools">
              {me.role === 'player' && (
                <button class="chip" onClick={brb}>
                  {me.brb ? '다시 참가' : '🚽 잠깐 다녀올게'}
                </button>
              )}
              {me.role === 'spectator' && (
                <button class="chip" disabled={myRequest} onClick={() => { void R.requestSit(code, uid, mySeat, names[mySeat]); flash('방장에게 요청했어요'); }}>
                  {myRequest ? '승인 기다리는 중…' : '자리에 앉기 요청'}
                </button>
              )}
              {isHost && <button class="chip ghost" onClick={() => R.backToLobby(code, d.players)}>대기실로</button>}
            </div>}
          </>
        )}
      </main>

      {(!fit || reactOpen) && (
        <ReactionBar
          unread={unread}
          onReact={(e) => R.sendFx(code, mySeat, uid, e)}
          onChat={() => { setChatOpen(true); setUnread(false); setReactOpen(false); }}
        />
      )}
      <ChatSheet open={chatOpen} chat={d.chat} names={names} colors={colors}
        emojiOnly={status === 'playing' && st?.phase !== 'final' && (st as { ruleCard?: string } | null)?.ruleCard === 'emoji'}
        onSend={(t) => { play('tap'); void R.sendChat(code, mySeat, uid, t); }}
        onClose={() => setChatOpen(false)} />
      <FxLayer fx={d.fx} onIncoming={(f) => { if (f.seat !== mySeat && !together) play('react'); }} />
      {!resting && <MomentLayer now={moments} players={d.players} names={names} me={mySeat} />}
      {!resting && <WinLayer />}
      <FireOutLayer fire={fireState.fire} names={names} onText={(t) => { setToast(t); setTimeout(() => setToast(null), 3000); }} />
      <EntranceLayer players={d.players} names={names} mySeat={mySeat} sound={together} />
      <ThrowLayer fx={d.fx} mySeat={mySeat} together={together} onHit={(f) => {
        // 심판 폰이 NPC 대신 리액션 (설계안 6-2: 토마토를 맞으면 😱)
        const target = f.to ? d.players[f.to] : undefined;
        const r = npcReaction(f.emoji);
        if (isRef && f.to && target?.isNpc && r) setTimeout(() => { void R.sendFx(code, f.to!, uid, r).catch(() => {}); }, 500);
      }} />
      {throwAt && d.players[throwAt] && (
        <ThrowMenu name={names[throwAt] ?? ''} waitMs={Math.max(0, THROW_COOLDOWN_MS - (Date.now() - lastThrow.current))}
          onPick={doThrow} onClose={() => setThrowAt(null)} />
      )}

      {resting && (
        <RestScreen p={pz} now={now} me={mySeat} names={names} players={d.players} away={away}
          onBack={() => { if (me.brb) void R.updateMyPlayer(code, mySeat, { brb: false }); void R.sendAction(code, mySeat, uid, { type: 'back' }); }}
          tools={(
            <>
              <button class="chip ghost" onClick={leave}>← 나가기</button>
              <span class="rs-gap" />
              {isHost && <button class="chip ghost" onClick={() => { if (confirm('게임을 그만두고 모두 대기실로 갈까요?')) void R.backToLobby(code, d.players); }}>🏠 대기실로</button>}
              <button class={`chip chat-btn${unread ? ' unread' : ''}`} aria-label="채팅" onClick={() => { play('tap'); setChatOpen(true); setUnread(false); }}>💬</button>
            </>
          )} />
      )}
      {restOpen && !resting && status === 'playing' && me.role === 'player' && (
        <RestSheet p={pz} me={mySeat} names={names} alone={aloneIn(pz, seatInfos(viewRef.current, now), mySeat, now)}
          onRest={(why) => { void R.sendAction(code, mySeat, uid, { type: 'rest', why }); }}
          onCancel={() => { void R.sendAction(code, mySeat, uid, { type: 'restOff' }); }}
          onSolo={brb} onClose={() => setRestOpen(false)} />
      )}
      {!resting && !me.brb && status === 'playing' && st?.phase !== 'final' && pz.late[mySeat] && <LateModal onBack={() => { void R.sendAction(code, mySeat, uid, { type: 'back' }); }} />}

      {me.brb && !resting && status === 'playing' && (
        <div class="modal-backdrop">
          <div class="modal">
            <div class="big-emoji">🚽</div>
            <p>잠깐 쉬는 중이에요. 이번 판은 NPC가 대신 하고, 다음 판부터 빠져요.</p>
            <button class="btn primary big" onClick={() => R.updateMyPlayer(code, mySeat, { brb: false })}>다시 참가</button>
          </div>
        </div>
      )}

      {missed && (
        <div class="modal-backdrop" onClick={() => setMissed(null)}>
          <div class="modal">
            <b>자리 비운 동안</b>
            <ul class="missed">{missed.map((m, i) => <li key={i}>{m}</li>)}</ul>
            <button class="btn primary" onClick={() => setMissed(null)}>알겠어</button>
          </div>
        </div>
      )}

      {claim && claim.uid !== uid && (
        <div class="modal-backdrop">
          <div class="modal">
            <p><b>{claim.name}</b>(이)가 다른 폰에서 이 자리로 돌아오려고 해요. 자리를 넘겨줄까요?</p>
            <div class="actions">
              <button class="btn ghost" onClick={() => R.answerClaim(code, mySeat, claim.uid, false)}>아니요</button>
              <button class="btn primary" onClick={() => R.answerClaim(code, mySeat, claim.uid, true)}>넘겨주기</button>
            </div>
          </div>
        </div>
      )}

      {isHost && requests.length > 0 && (
        <div class="modal-backdrop">
          <div class="modal">
            <b>자리에 앉고 싶어 해요</b>
            {requests.map(([rUid, rq]) => (
              <div key={rUid} class="row">
                <span>{names[rq.seat] ?? rq.name}</span>
                <span>
                  <button class="chip ghost" onClick={() => R.answerSit(code, rUid, rq.seat, false)}>거절</button>
                  <button class="chip on" onClick={() => R.answerSit(code, rUid, rq.seat, true)}>승인</button>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {settingsOpen && (
        <SettingsSheet settings={settings} noThrow={!!me.noThrow} isRef={isRef}
          onSettings={(s) => { setSettings(s); saveSettings(s); }}
          onNoThrow={(v) => {
            const s = { ...settings, noThrow: v }; setSettings(s); saveSettings(s);
            void R.updateMyPlayer(code, mySeat, { noThrow: v });
          }}
          onShare={fit ? () => { setSettingsOpen(false); void share(); } : undefined}
          onRecord={fit ? () => { setSettingsOpen(false); setRecordOpen(true); } : undefined}
          onProfile={() => { setSettingsOpen(false); props.onEditProfile(); }}
          onClose={() => setSettingsOpen(false)} />
      )}

      {photoOpen && resultEntry && d.meta && (
        <SharePhoto
          card={resultCard(gameTitleOf(d.meta.game), resultEntry, names, {
            at: resultEntry.at,
            ruleCard: RULE_CARDS.find((c) => c.id === (st as { cardOffer?: CardOffer | null } | null)?.cardOffer?.pick)?.title,
          })}
          fileName={fileName('result', resultEntry.at)} onClose={() => setPhotoOpen(false)} />
      )}
      {recordOpen && <DayRecordSheet code={code} names={names} mySeat={mySeat} onClose={() => setRecordOpen(false)} />}
      {toast && <div class="toast">{toast}</div>}
    </div>
    </ThrowProvider>
    </WinCtx.Provider>
    </StreakCtx.Provider>
  );
}

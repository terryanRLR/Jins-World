// 방 화면: 대기실 / 게임 + 채팅 · 리액션 + 빠른 복귀 장치 (설계안 2-2, 2-5, 3장, 5장)
import { privOf } from '../net/privTag';
import { iga, igaOf } from '../engine/josa';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useRoom } from '../net/useRoom';
import { startPresence } from '../net/presence';
import { Referee, seatInfos, type RoomView } from '../net/referee';
import { awayMs, decideTakeover, hostSeatOf } from '../net/takeover';
import { serverNow } from '../net/time';
import * as R from '../net/room';
import { displayNames } from '../profile/name';
import { loadLast, loadSettings, saveLast, saveSettings, type Profile } from '../profile/store';
import { SettingsSheet } from './SettingsSheet';
import { APP_VERSION, compareVersion, versionFix } from '../version';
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
import type { JjiritView } from '../engine/jjirit';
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
import { JjiritGame } from './JjiritGame';
import { BingoGame } from './BingoGame';
import { SeotdaGame } from './SeotdaGame';
import { RelayGame } from './RelayGame';
import { MyWordsGame } from './MyWordsGame';
import { DotsGame } from './DotsGame';
import { KartGame } from './KartGame';
import { BloomGame } from './BloomGame';
import { BunsikGame } from './BunsikGame';
import { KimjangGame } from './KimjangGame';
import { KongGame } from './KongGame';
import { BodyTalkGame, type BodyView } from './BodyTalkGame';
import { CockpitGame } from './CockpitGame';
import { RaidGame } from './RaidGame';
import { RingGame } from './RingGame';
import { TankGame } from './TankGame';
import { TripGame, TripMenu, TripTag, type TripView } from './TripGame';
import { innerOf, type TripAction } from '../engine/trip';
import { openLive } from '../net/live';
import type { KartState } from '../engine/kart';
import type { BloomView } from '../engine/bloom/run';
import type { RingView } from '../engine/ring/run';
import type { TankView } from '../engine/tank/run';
import type { BunsikView } from '../engine/bunsik';
import type { KimjangView } from '../engine/kimjang';
import type { KongView } from '../engine/kong';
import type { CockpitView } from '../engine/cockpit';
import type { RaidView } from '../engine/raid';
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
import { Guard } from './Guard';
import { EntranceLayer } from './Entrance';
import { DayRecordSheet } from './DayRecord';
import { type FestAct, normalizeFest, newFest } from '../engine/fest';
import { FestMenu, FestScreen, FestTag, festCard, festSeats } from './Fest';
import { FireOutLayer, StreakCtx, useStreak } from './Streak';
import { WinCtx, WinLayer, useWinShow } from './WinShow';
import { MomentLayer, turnLeft, useMoments } from './Moments';
import { SharePhoto } from './SharePhoto';
import { LateModal, RestScreen, RestSheet, askText, useRestTick } from './Rest';
import { stopPlay } from './mini/playClock';
import { NO_PAUSE, aloneIn, fixPause, gameClock, gameTimeOf, isHidden, isResting } from '../engine/pause';
import { endedAt, gameEntry } from '../engine/record';
import { fileName, resultCard } from '../engine/shareCard';
import { RULE_CARDS } from '../engine/ruleCards';
import { BLOCK_TEXT, THROW_COOLDOWN_MS, npcReaction, throwBlock, type Throwable } from '../engine/throwing';

/** 소리 · 요약에 쓰는 게임 상태의 공통 부분 */
type GameView = (PracticeState | Omit<DiceState, 'rng'> | Omit<ChuiniuState, 'rng'> | Omit<BlackjackState, 'rng' | 'shoe' | 'rc'> | OnecardView | ThiefView | LiarView | HulaView | SevenView | HoldemView | IndianView | LiarFindView | TycoonView | SevensView | YachtView | YutView | ChosungView | BingoView | SeotdaView | RelayView | MyWordsView | MafiaView | DotsView | BodyView | KartView | BloomView | BunsikView | KimjangView | KongView | CockpitView | RaidView | TankView | RingView | GostopView | MiniView) & { session?: number };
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
import { GAMES, RULES_VERSION, gameTitleOf } from '../engine/registry';

function useNow(ms = 500) {
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** 판이 시작될 때 방이 대신 「땡」 소리를 내 주는 게임 */
const DING = new Set(['dice', 'practice']);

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
  const hostSeat = hostSeatOf(d.meta?.host, d.players);
  const isRef = d.meta?.ref?.uid === uid;
  const together = (d.meta?.soundMode ?? 'together') === 'together';

  // 최신 방 모습을 심판 · 타이머가 읽을 수 있게
  const viewRef = useRef<RoomView>({ meta: null, players: {}, presence: {}, settings: {}, chips: {} });
  viewRef.current = { meta: d.meta, players: d.players, presence: d.presence, settings: d.settings, chips: d.chips };

  // ── 방이 없어졌거나 내 자리를 잃음 ──
  const seenSeat = useRef(false);
  useEffect(() => {
    if (mySeat) seenSeat.current = true;
    else if (seenSeat.current && Object.keys(d.players).length > 0) {
      props.onLeave('다른 폰으로 자리가 옮겨졌어요');
    }
  }, [mySeat, d.players]);
  // 들어오자마자 아주 잠깐 「방이 없다」고 잘못 읽힐 때가 있다 (방금 적은 것과 읽는 것이 겹칠 때). 조금 기다려도 없을 때만 나간다
  useEffect(() => {
    if (!d.loaded || !d.gone) return;
    const t = setTimeout(() => props.onLeave('방이 없어졌어요'), 2500);
    return () => clearTimeout(t);
  }, [d.loaded, d.gone]);

  // ── 접속 표시 · 마지막 방 저장 ──
  useEffect(() => {
    if (!mySeat) return;
    saveLast({ ...(loadLast() ?? {}), code, at: Date.now() });
    return startPresence(code, uid, mySeat);
  }, [code, uid, mySeat]);
  // 새로고침하고 제자리로 돌아오면 이 폰의 버전을 자리에 다시 적는다. 안 적으면 「앱 버전이 다른 폰이 있어요」가 안 풀려서 그 방은 시작을 못 한다.
  // 자리를 잡을 때 한 번만: 한 사람이 창을 둘 열어도 서로 고쳐 쓰지 않게
  useEffect(() => {
    const fix = me && versionFix(me, RULES_VERSION);
    if (mySeat && fix) void R.updateMyPlayer(code, mySeat, fix).catch(() => {});
  }, [code, mySeat]);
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

  // ── 🏅 온 가족 운동회 (engine/fest.ts): 게임 위에 얹혀서, 사이 화면일 때만 게임 대신 보인다 ──
  const fest = useMemo(() => (d.meta?.status === 'playing' ? normalizeFest(d.meta.fest) : null), [d.meta?.status, d.meta?.fest]);
  const festGap = !!fest && fest.step !== 'play' && fest.step !== 'over';
  const [festMenu, setFestMenu] = useState(false);
  const [festPhoto, setFestPhoto] = useState(false);
  useEffect(() => { setFestMenu(false); setFestPhoto(false); }, [fest?.step, fest?.i, fest?.id]);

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
  // 손패는 지금 판의 것만 (net/privTag.ts)
  const priv = useMemo(() => privOf(d.priv, (d.state as { session?: number } | null)?.session), [d.priv, d.state]);
  const st = useMemo(() => {
    if (!d.state || !d.meta || isHidden(pz) || festGap) return null;
    const rules = GAMES[d.meta.game];
    if (!rules || (d.state as { game?: string }).game !== d.meta.game) return null;
    // 새 판을 시작했는데 심판이 아직 새 판을 안 올렸다 → 그만둔 옛 판을 보이지 않는다 (그 틈에 누르면 헛손질이 된다)
    const of = (d.state as { session?: number }).session;
    if (d.meta.status === 'playing' && of !== undefined && of !== d.meta.session) return null;
    const view = { ...(d.state as object), ...(rules.normalize(d.state) as GameView), session: (d.state as { session?: number }).session };
    // 모두 동시에 하는 게임은 남의 것이 가려져 온다. 내 것만 도로 합친다
    // 🗺️ 말판 여행의 놀이 중: 안에서 도는 게임을 꺼내서 그 게임의 화면으로 (engine/trip.ts)
    return (innerOf(view, priv, mySeat, of ?? 0) as typeof view | null) ?? (mySeat && rules.withMine ? (rules.withMine(view, priv, mySeat) as typeof view) : view);
  }, [d.state, d.meta?.game, d.meta?.status, d.meta?.session, priv, mySeat, pz, festGap]);
  /** 지금 화면에 그리는 게임 (말판 여행의 놀이 중이면 그 놀이) */
  const shown = (st as { game?: string } | null)?.game ?? d.meta?.game ?? '';
  const trip = useMemo(() => (st && d.meta?.status === 'playing' && d.meta.game === 'trip' ? GAMES.trip.normalize(d.state) as unknown as TripView : null), [st, d.state, d.meta?.status, d.meta?.game]);
  const [tripMenu, setTripMenu] = useState(false);
  // 지도에서는 장면이 몇 초마다 바뀐다: 놀이가 열리거나 닫힐 때, 끝났을 때만 저절로 닫는다
  useEffect(() => setTripMenu(false), [['play', 'over', 'next'].includes(trip?.step ?? ''), trip?.step === 'end', trip?.subNo]);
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
    // 거의 모든 게임은 차례마다 화면이 스스로 소리를 낸다. 여기서 「땡」을 내는 것은 주사위 마당과 연습 주사위뿐
    if (DING.has(st.game) && (st.phase === 'roll' || st.phase === 'play') && st.participants?.includes(mySeat)) { play('ding'); buzz([30, 50, 30]); }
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
  const toastOff = useRef(0);
  /** 알림 한 줄. 앞 알림의 끄기 예약이 새 알림을 일찍 지우지 않게 하나만 둔다 */
  const flash = (msg: string, ms = 2200) => { clearTimeout(toastOff.current); setToast(msg); toastOff.current = window.setTimeout(() => setToast(null), ms); };
  useEffect(() => () => clearTimeout(toastOff.current), []);
  useEffect(() => {
    if (!d.error || !mySeat) return;
    flash(d.error.msg, 2500);
    play('error');
    const t = setTimeout(() => { void R.clearError(code, mySeat); }, 2500);
    return () => clearTimeout(t);
  }, [d.error?.at]);

  // ── 업적 · 칭호 (설계안 7-1): 해낸 일을 세고, 고른 칭호를 이름 아래에 붙인다 ──
  useAchievementTracker(st, mySeat, d.meta?.status === 'playing' && me?.role === 'player', (ids) => {
    flash(freshText(ids), 3500);
    play('win');
  });
  const myTitle = useProgress().progress.title;

  // ── 승자 연출: 누가 · 얼마 이겼는지 크게 (ui/WinShow.tsx) ──
  const winNow = useWinShow(d.meta?.status === 'playing' && shown !== 'trip' ? st : null, gnow, {
    me: mySeat ?? '', players: d.players, names, together, away, hostSeat,
  });

  // ── 게임 중 연출: 주사위 · 카드 · 칩 · 외침 (ui/Moments.tsx) ──
  const playing = d.meta?.status === 'playing' ? st : null;
  const moments = useMoments(playing, gnow, {
    ready: !!d.meta && !!mySeat, me: mySeat ?? '', players: d.players, together, away, hostSeat, online: d.connected,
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
      if (fresh.length > 0) flash(freshText(fresh), 3500);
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
  const resultEntry = st && st.phase === 'final' ? gameEntry(st as unknown as Parameters<typeof gameEntry>[0], endedAt(st as unknown as Parameters<typeof endedAt>[0], serverNow())) : null;
  const [settings, setSettings] = useState(loadSettings());
  // 대기실로 돌아온 뒤에도 룰 카드를 바꿀 수 있게: 방금 끝난 판의 것만
  const lobbyCard = useMemo(() => {
    const s = d.state as { game?: string; phase?: string; session?: number } | null;
    return d.meta?.status === 'lobby' && s?.phase === 'final' && s.session === d.meta.session ? (GAMES[s.game ?? '']?.normalize(s) as { cardOffer?: CardOffer | null } | undefined)?.cardOffer ?? null : null;
  }, [d.state, d.meta?.status, d.meta?.session]);
  // 방장이 바뀌면 모두에게 알린다 (나가거나 끊겨서 저절로 넘어간 것도)
  const lastHost = useRef('');
  const hostNow = d.meta?.host?.uid ?? '';
  useEffect(() => {
    const was = lastHost.current; const seat = d.meta?.host?.seat;
    if (!hostNow || !mySeat || !seat || !names[seat]) return;
    lastHost.current = hostNow;
    if (!was || was === hostNow) return;
    flash(hostNow === uid ? '👑 이제 내가 방장이에요' : `👑 이제 ${iga(names[seat])} 방장이에요`, 3500);
    if (hostNow === uid) play('ding');
  }, [hostNow, mySeat, names]);
  const newerVersion = Object.values(d.players).some((p) => !p.isNpc && p.appVersion && compareVersion(p.appVersion, APP_VERSION) > 0);
  const myRequest = me?.role === 'spectator' && d.myRequest;
  const claim = mySeat ? d.claims[mySeat] : undefined;
  const requests = Object.entries(d.requests);

  if (!d.loaded || !d.meta) return <div class="screen center"><div class="spinner" />방에 들어가는 중…</div>;
  if (!mySeat || !me) return <div class="screen center"><div class="spinner" />자리를 확인하는 중…</div>;

  /** 관전하다 자리에 앉기. 방장은 자기가 승인하는 사람이라 묻지 않고 바로 앉는다 */
  const sit = () => {
    play('tap');
    if (isHost) return void R.answerSit(code, uid, mySeat, true);
    void R.requestSit(code, uid, mySeat, names[mySeat]);
    flash('방장에게 요청했어요');
  };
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
  /** 터진 연출은 다음 판에 다시 그려 본다 */
  const roundKey = `${status}:${d.meta.session}:${st?.round}`;
  // 꽉 찬 판: 게임 중(끝 화면 말고)에는 스크롤 없이 화면 높이에 맞춘다. 아래 도구들은 위 줄로 접는다.
  const fit = status === 'playing' && FIT_GAMES.has(shown) && !!st && st.phase !== 'final';
  // 끝난 화면: 순위 · 룰 카드 · 버튼을 한 화면에 (FinalBoard)
  const ended = status === 'playing' && !!st && st.phase === 'final';
  const festAct = (a: FestAct) => { void R.sendAction(code, mySeat, uid, { type: 'fest', do: a }).catch(() => {}); };
  const finalExtra = (
    <>
      <RuleCardPick offer={(st as { cardOffer?: CardOffer | null } | null)?.cardOffer} names={names} mySeat={mySeat}
        onPick={(id) => { void R.sendAction(code, mySeat, uid, { type: 'card', id }); }} />
      {resultEntry && <button class="btn ghost share-result" onClick={() => { play('tap'); setPhotoOpen(true); }}>📸 결과 사진으로 저장</button>}
    </>
  );
  /** 게임 화면이 모두 똑같이 받는 것 */
  const table = {
    players: d.players, names, away, bubbles, mySeat, hostSeat, isHost, now: gnow,
    onAction: (a: unknown) => { buzz(15); void R.sendAction(code, mySeat, uid, a as Record<string, unknown>); },
    onAgain: () => { void (d.meta!.game === 'trip' ? R.startTrip(code, d.players, d.meta!.session ?? 0, away) : R.startGame(code, d.meta!.game, d.meta!.session ?? 0)); },
    onLobby: () => { void R.backToLobby(code, d.players, fest?.was); },
  };
  /** 게임 중에 모두를 대기실로: 잘못 눌러서 판이 날아가지 않게 한 번 묻는다 */
  const stopAll = () => { if (fest) { play('tap'); return setFestMenu(true); } if (trip && trip.phase !== 'final') { play('tap'); return setTripMenu(true); } if (confirm('게임을 그만두고 모두 대기실로 갈까요?')) void R.backToLobby(code, d.players); };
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
    <div class={`screen room${fit ? ' fit' : ''}${status === 'lobby' ? ' waiting' : ''}${ended ? ' ended' : ''}${festGap ? ' festing' : ''}${fest || (trip && shown !== 'trip') ? ' fest-on' : ''}${resting ? ' resting' : ''}`}>
      <header class="room-head">
        <button class="chip ghost" aria-label="나가기" onClick={leave}>{fit ? '←' : '← 나가기'}</button>
        <div class="room-code">{fest && fest.plan.length > 0 && !festGap ? <FestTag f={fest} /> : trip ? <TripTag v={trip} /> : <>방 <b>{code}</b></>}</div>
        {!fit && <button class="chip share" aria-label="카톡 부르기" onClick={share}>📣 <span class="share-long">카톡 </span>부르기</button>}
        {fit && me.role === 'player' && (me.brb
          ? <button class="chip on" onClick={brb} aria-label="다시 참가">🚽</button>
          : <button class={`chip rest-chip${askKey ? ' on' : ' ghost'}`} onClick={() => { play('tap'); setRestOpen(true); }} aria-label={askKey ? '곧 쉬어요' : '쉬는 시간'}>{askKey ? '⏸ 곧' : '⏸'}</button>)}
        {fit && me.role === 'spectator' && (
          <button class="chip" disabled={myRequest} aria-label={isHost ? '자리에 앉기' : '자리에 앉기 요청'}
            onClick={sit}>{myRequest ? '⏳' : '🙋 앉기'}</button>
        )}
        {fit && (
          <button class={`chip${reactOpen ? ' on' : ' ghost'} react-toggle${unread ? ' unread' : ''}`} aria-label="리액션 · 채팅"
            onClick={() => { play('tap'); setReactOpen(!reactOpen); }}>😀</button>
        )}
        {fit && isHost && <button class="chip ghost" aria-label="대기실로" onClick={stopAll}>🏠</button>}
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
        <Guard name={status === 'lobby' ? '대기실' : festGap ? '운동회' : shown} on={`${status}:${shown}:${trip?.subNo ?? ''}:${d.meta.session}:${st?.round}:${st?.phase}:${fest?.step}:${fest?.i}`}>
        {status === 'lobby' ? (
          <Lobby
            meta={d.meta} players={d.players} names={names} away={away} bubbles={bubbles}
            mySeat={mySeat} isHost={isHost} requested={myRequest}
            onReady={(v) => R.updateMyPlayer(code, mySeat, { ready: v })}
            onAddNpc={(level) => R.addNpc(code, d.players, level)}
            onNpcLevel={(seat, level) => R.setNpcLevel(code, seat, level)}
            onRemoveSeat={(seat) => R.removeSeat(code, seat)}
            onGiveHost={(seat) => { const to = d.players[seat]; if (to?.uid) void R.giveHost(code, mySeat, seat, to.uid); }}
            onPickGame={(id, set) => { if (set) void R.setGameSetting(code, id, set.key, set.value); void R.setMeta(code, { game: id }); }}
            onStart={() => (d.meta!.game === 'trip' ? R.startTrip(code, d.players, d.meta!.session ?? 0, away) : R.startGame(code, d.meta!.game, d.meta!.session ?? 0))}
            onFest={(len, opts) => { void R.startFest(code, d.players, d.meta!.session ?? 0, newFest(len, opts, d.meta!.game, serverNow()), away); }}
            onTrip={(set) => { void R.startTrip(code, d.players, d.meta!.session ?? 0, away, set); }} tripSet={d.settings.trip}
            onSetting={(patch) => R.setMeta(code, patch)}
            settings={d.settings[d.meta.game] ?? {}}
            chips={d.chips} card={lobbyCard}
            onCard={(id) => { void R.sendAction(code, mySeat, uid, { type: 'card', id }); }}
            onGameSetting={(key, value) => R.setGameSetting(code, d.meta!.game, key, value)}
            onRequestSit={sit}
          />
        ) : fest && festGap ? (
          <FestScreen fest={fest} now={now} mySeat={mySeat} isHost={isHost} hostSeat={hostSeat} together={together} players={d.players} names={names} seats={seatInfos(viewRef.current, now)}
            onAct={festAct} onPhoto={() => setFestPhoto(true)} onMenu={() => setFestMenu(true)} onLobby={table.onLobby}
            onAgain={() => { void R.startFest(code, d.players, d.meta!.session ?? 0, newFest(fest.len, fest.opts, fest.was, serverNow()), away); }} />
        ) : (
          <>
            {st?.phase !== 'final' && <RuleBadge id={(st as { ruleCard?: string } | null)?.ruleCard} />}
            <FinalExtra.Provider value={ended && !fest && !trip ? finalExtra : null}>
            {shown === 'dice' ? (
              <DiceGame
                state={st as Omit<DiceState, 'rng'> | null} priv={priv as never} {...table}
              />
            ) : shown === 'chuiniu' ? (
              <ChuiniuGame
                state={st as Omit<ChuiniuState, 'rng'> | null} priv={priv as never} {...table}
              />
            ) : shown === 'blackjack' ? (
              <BlackjackGame
                state={st as Omit<BlackjackState, 'rng' | 'shoe' | 'rc'> | null} {...table}
              />
            ) : shown === 'onecard' ? (
              <OnecardGame
                state={st as OnecardView | null} priv={priv as never} {...table}
              />
            ) : shown === 'thief' ? (
              <ThiefGame
                state={st as ThiefView | null} priv={priv as never} {...table}
              />
            ) : shown === 'liar' ? (
              <LiarGame
                state={st as LiarView | null} priv={priv as never} {...table}
              />
            ) : shown === 'hula' ? (
              <HulaGame
                state={st as HulaView | null} priv={priv as never} {...table}
              />
            ) : shown === 'sevenpoker' ? (
              <SevenPokerGame
                state={st as SevenView | null} priv={priv as never} {...table}
              />
            ) : shown === 'holdem' ? (
              <HoldemGame
                state={st as HoldemView | null} priv={priv as never} {...table}
              />
            ) : shown === 'indian' ? (
              <IndianGame
                state={st as IndianView | null} priv={priv as never} {...table}
              />
            ) : shown === 'liarfind' ? (
              <LiarFindGame
                state={st as LiarFindView | null} priv={priv as never} {...table}
              />
            ) : shown === 'tycoon' ? (
              <TycoonGame
                state={st as TycoonView | null} priv={priv as never} {...table}
              />
            ) : shown === 'sevens' ? (
              <SevensGame
                state={st as SevensView | null} priv={priv as never} {...table}
              />
            ) : shown === 'yut' ? (
              <YutGame
                state={st as YutView | null} {...table}
              />
            ) : shown === 'chosung' ? (
              <ChosungGame
                state={st as ChosungView | null} priv={priv as never} {...table}
              />
            ) : shown === 'jjirit' ? (
              <JjiritGame
                state={st as JjiritView | null} priv={priv as never} {...table}
              />
            ) : shown === 'bodytalk' ? (
              <BodyTalkGame
                state={st as BodyView | null} priv={priv as never} {...table}
              />
            ) : shown === 'bingo' ? (
              <BingoGame
                state={st as BingoView | null} priv={priv as never} {...table}
              />
            ) : shown === 'seotda' ? (
              <SeotdaGame
                state={st as SeotdaView | null} priv={priv as never} {...table}
              />
            ) : shown === 'gostop' ? (
              <GostopGame
                state={st as GostopView | null} priv={priv as never} {...table}
              />
            ) : shown === 'relay' ? (
              <RelayGame
                state={st as RelayView | null} priv={priv as never} {...table}
              />
            ) : shown === 'mywords' ? (
              <MyWordsGame
                state={st as MyWordsView | null} priv={priv as never} {...table}
              />
            ) : shown === 'mafia' ? (
              <MafiaGame
                state={st as MafiaView | null} priv={priv as never} {...table}
              />
            ) : shown === 'kart' ? (
              // 자리는 자주 보내서 떨림 없이. 화면 시계는 쉬는 시간을 뺀 게임 시계
              <KartGame
                state={st as KartView | null} {...table}
                clock={() => gameClock(pzRef.current, serverNow())}
                live={(on) => openLive(code, mySeat, on)}
                onAction={(a) => { void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
              />
            ) : shown === 'bloom' ? (
              <BloomGame
                state={st as BloomView | null} {...table}
                clock={() => gameClock(pzRef.current, serverNow())}
                live={(on) => openLive(code, mySeat, on)}
                onAction={(a) => { void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
              />
            ) : shown === 'bunsik' ? (
              <BunsikGame
                state={st as BunsikView | null} {...table}
                clock={() => gameClock(pzRef.current, serverNow())}
                live={(on) => openLive(code, mySeat, on)}
                onAction={(a) => { void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
              />
            ) : shown === 'kimjang' ? (
              <KimjangGame
                state={st as KimjangView | null} {...table}
                clock={() => gameClock(pzRef.current, serverNow())}
                live={(on) => openLive(code, mySeat, on)}
                onAction={(a) => { void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
              />
            ) : shown === 'raid' ? (
              <RaidGame
                state={st as RaidView | null} {...table}
                clock={() => gameClock(pzRef.current, serverNow())}
                live={(on) => openLive(code, mySeat, on)}
                onAction={(a) => { void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
              />
            ) : shown === 'cockpit' ? (
              // 빠른 길(net/live.ts)은 안 쓴다: 다 누른 것만 보내서 심판의 답으로 넉넉하다
              <CockpitGame
                state={st as CockpitView | null} {...table}
                clock={() => gameClock(pzRef.current, serverNow())}
                onAction={(a) => { void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
              />
            ) : shown === 'kong' ? (
              <KongGame
                state={st as KongView | null} {...table}
                clock={() => gameClock(pzRef.current, serverNow())}
                live={(on) => openLive(code, mySeat, on)}
                onAction={(a) => { void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
              />
            ) : shown === 'ring' ? (
              <RingGame
                state={st as RingView | null} {...table}
                clock={() => gameClock(pzRef.current, serverNow())}
                live={(on) => openLive(code, mySeat, on)}
                onAction={(a) => { void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
              />
            ) : shown === 'tank' ? (
              <TankGame
                state={st as TankView | null} {...table}
                clock={() => gameClock(pzRef.current, serverNow())}
                live={(on) => openLive(code, mySeat, on)}
                onAction={(a) => { void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>); }}
              />
            ) : shown === 'trip' ? (
              <TripGame
                state={st as TripView | null} {...table} together={together}
                clock={() => gameClock(pzRef.current, serverNow())}
                onAction={(a: TripAction) => { void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>).catch(() => {}); }}
              />
            ) : shown === 'dots' ? (
              <DotsGame
                state={st as DotsView | null} {...table}
              />
            ) : shown === 'yacht' ? (
              <YachtGame
                state={st as YachtView | null} {...table}
              />
            ) : shown === 'minigames' ? (
              <MiniGame clock={() => gameClock(pzRef.current, serverNow())}
                state={st as MiniView | null} priv={priv as never} {...table}
              />
            ) : (
              <PracticeGame
                state={st as PracticeState | null} players={d.players} names={names} away={away} bubbles={bubbles}
                mySeat={mySeat} hostSeat={hostSeat} now={gnow}
                onRoll={() => { play('dice'); buzz(15); void R.sendAction(code, mySeat, uid, { type: 'roll' }); }}
              />
            )}
            </FinalExtra.Provider>
            {trip?.step === 'over' && <p class="ft-soon" role="status">🗺️ 잠시 뒤 지도로 돌아가요</p>}
            {fest?.step === 'over' && <p class="ft-soon" role="status">🏅 잠시 뒤 점수를 모아요</p>}
            {st?.phase !== 'final' && !fit && !resting && <div class="game-tools">
              {me.role === 'player' && (
                <button class="chip" onClick={brb}>
                  {me.brb ? '다시 참가' : '🚽 잠깐 다녀올게'}
                </button>
              )}
              {me.role === 'spectator' && (
                <button class="chip" disabled={myRequest} onClick={sit}>
                  {myRequest ? '승인 기다리는 중…' : isHost ? '자리에 앉기' : '자리에 앉기 요청'}
                </button>
              )}
              {isHost && <button class="chip ghost" onClick={stopAll}>대기실로</button>}
            </div>}
          </>
        )}
        </Guard>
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
      <Guard name="리액션" quiet on={String(d.fx.length)}><FxLayer fx={d.fx} onIncoming={(f) => { if (f.seat !== mySeat && !together) play('react'); }} /></Guard>
      {!resting && <Guard name="게임 중 연출" quiet on={roundKey}><MomentLayer now={moments} players={d.players} names={names} me={mySeat} /></Guard>}
      {!resting && <Guard name="승자 연출" quiet on={roundKey}><WinLayer /></Guard>}
      <Guard name="연승" quiet on={roundKey}><FireOutLayer fire={fireState.fire} names={names} onText={(t) => flash(t, 3000)} /></Guard>
      <Guard name="등장" quiet on={String(Object.keys(d.players).length)}><EntranceLayer players={d.players} names={names} mySeat={mySeat} sound={together} /></Guard>
      <Guard name="던지기" quiet on={String(d.fx.length)}><ThrowLayer fx={d.fx} mySeat={mySeat} together={together} onHit={(f) => {
        // 심판 폰이 NPC 대신 리액션 (설계안 6-2: 토마토를 맞으면 😱)
        const target = f.to ? d.players[f.to] : undefined;
        const r = npcReaction(f.emoji);
        if (isRef && f.to && target?.isNpc && r) setTimeout(() => { void R.sendFx(code, f.to!, uid, r).catch(() => {}); }, 500);
      }} /></Guard>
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
              {isHost && <button class="chip ghost" onClick={stopAll}>🏠 대기실로</button>}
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
            <p><b>{claim.name}</b>{igaOf(claim.name)} 다른 폰에서 이 자리로 돌아오려고 해요. 자리를 넘겨줄까요?</p>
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
      {festPhoto && fest && <SharePhoto card={festCard(fest, names, festSeats(fest, d.players))} fileName={fileName('fest', fest.id)} onClose={() => setFestPhoto(false)} />}
      {tripMenu && trip && isHost && <TripMenu step={trip.step} onAct={(a) => { void R.sendAction(code, mySeat, uid, a as unknown as Record<string, unknown>).catch(() => {}); }} onLobby={table.onLobby} onClose={() => setTripMenu(false)} />}
      {festMenu && fest && isHost && <FestMenu f={fest} onAct={festAct} onLobby={table.onLobby} onClose={() => setFestMenu(false)} />}
      {recordOpen && <DayRecordSheet code={code} names={names} mySeat={mySeat} onClose={() => setRecordOpen(false)} />}
      {toast && <div class="toast">{toast}</div>}
    </div>
    </ThrowProvider>
    </WinCtx.Provider>
    </StreakCtx.Provider>
  );
}

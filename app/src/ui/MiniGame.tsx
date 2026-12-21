// 미니게임 마당 화면 (설계안 1-5)
// 반응속도 · 연타 · 흔들기 · 스톱워치 · 숫자 터치 · 청기 백기 · 색깔 함정은 이 폰에서 재고 결과 숫자만 보낸다. 시각은 모두 서버 시각을 이 폰 시계로 바꿔 쓴다.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { MiniAction, MiniState } from '../engine/minigames';
import { INTRO_MS, QUESTION_MAX } from '../engine/minigames';
import {
  KIND_INFO, REACTION_FALSE, countShakes, countTaps, judgeNunchi, reactionResult, type MiniKind,
} from '../engine/miniMath';
import {
  COLOR_HEX, COLOR_NAME, FLAG_LEAD_MS, FLAG_MS, STOP_NONE, STOP_SHOW_MS, TOUCH_N, TOUCH_UNFINISHED,
  colorScore, courseDetail, flagWindow,
} from '../engine/miniCourse';
import type { ChatMsg, Player } from '../net/room';
import { serverNow } from '../net/time';
import { Seat } from './Seat';
import { buzz, play } from '../sound/sfx';

type View = Omit<MiniState, 'rng' | 'explodeAt' | 'votes' | 'npcDue'>;
type Act = (a: MiniAction) => void;

export function rulesText(): string[] {
  return [
    '짧은 게임을 이어 해요. 연속 모드는 무작위로 골라요 (같은 게임이 붙어 나오지 않아요).',
    '한 판마다 나보다 아래 순위인 사람 수만큼 점수를 받아요. 총점 1 · 2 · 3등은 은행이 배틀칩 보너스를 줘요.',
    ...(Object.keys(KIND_INFO) as MiniKind[]).map((k) => `${KIND_INFO[k].emoji} ${KIND_INFO[k].title}: ${KIND_INFO[k].how}`),
    '투표 · 밸런스 게임에는 NPC 가 끼지 않아요.',
  ];
}

/** 서버 시각 t 까지 남은 ms (이 폰 시계 기준) */
/** 화면이 쓰는 시계. 온라인은 서버 시각, 폰 하나 모드는 그 화면이 준 시계 (MiniGame 의 clock) */
let clockNow: () => number = serverNow;
const untilServer = (t: number) => t - clockNow();

/** 서버 시각 t 가 되면 한 번 부른다 */
function useAtServer(t: number, fn: () => void, deps: unknown[]) {
  useEffect(() => {
    if (!t) return;
    const id = setTimeout(fn, Math.max(0, untilServer(t)));
    return () => clearTimeout(id);
  }, deps);
}

/** 화면을 빠르게 다시 그린다 (카운트다운 · 숫자) */
function useTick(ms: number, on: boolean) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [on]);
}

// ── 🚦 반응속도 ──
function Reaction(props: { st: View; me: string; onAction: Act }) {
  const { st, me } = props;
  const [green, setGreen] = useState(false);
  const [mine, setMine] = useState<number | null>(null);
  const paint = useRef<number | null>(null);
  const sent = useRef(false);
  const done = st.res[me] !== undefined || mine !== null;
  useAtServer(st.greenAt, () => {
    if (sent.current) return;
    setGreen(true);
    play('beep');
    // 초록이 실제로 화면에 그려진 다음 프레임에서 시계를 잰다
    requestAnimationFrame(() => requestAnimationFrame((t) => { paint.current = t; }));
  }, [st.greenAt]);
  const tap = (e: Event) => {
    e.preventDefault();
    if (sent.current) return;
    const now = performance.now();
    const v = green ? reactionResult(paint.current ?? now, now) : REACTION_FALSE;
    sent.current = true;
    setMine(v);
    buzz(30);
    if (v === REACTION_FALSE) play('error');
    props.onAction({ type: 'result', v });
  };
  const label = mine === REACTION_FALSE ? '부정출발! 😵' : mine !== null ? `${mine}ms` : green ? '지금!' : '기다려…';
  return (
    <button class={`mini-light${green && !done ? ' green' : ''}${mine === REACTION_FALSE ? ' false' : ''}`} onPointerDown={tap} disabled={done}>
      <b>{label}</b>
      {!done && !green && <small>초록이 되면 누르세요</small>}
    </button>
  );
}

// ── 👆 연타왕 · 📳 흔들기왕 ──
/** 흔들기 센서 권한. 한 번 받으면 이 화면을 떠나기 전까지 쓴다 (아이폰은 버튼으로 받는다) */
let shakeSensor: 'wait' | 'on' | 'off' = 'wait';

export async function askSensor(): Promise<'on' | 'off'> {
  const D = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
  if (!D) return (shakeSensor = 'off');
  try {
    if (D.requestPermission) return (shakeSensor = (await D.requestPermission()) === 'granted' ? 'on' : 'off');
    return (shakeSensor = 'on');
  } catch {
    return (shakeSensor = 'off');
  }
}

function SensorButton(props: { onDone: (s: 'on' | 'off') => void }) {
  return (
    <div class="mini-box">
      <button class="btn primary big" onClick={async () => { play('tap'); props.onDone(await askSensor()); }}>📳 흔들기 준비 (센서 켜기)</button>
      <small class="hint">아이폰은 「허용」을 눌러 주세요</small>
    </div>
  );
}

function Counter(props: { st: View; me: string; onAction: Act; kind: 'mash' | 'shake' }) {
  const { st, me } = props;
  const taps = useRef<number[]>([]);
  const samples = useRef<{ t: number; a: number }[]>([]);
  const [n, setN] = useState(0);
  const [sensor, setSensor] = useState<'wait' | 'on' | 'off'>(props.kind === 'shake' ? shakeSensor : 'off');
  const sent = useRef(false);
  const running = untilServer(st.goAt) <= 0 && untilServer(st.endAt) > 0 && !sent.current;
  useTick(200, true);
  const finish = () => {
    if (sent.current) return;
    sent.current = true;
    const v = props.kind === 'mash' ? countTaps(taps.current)
      : sensor === 'on' ? countShakes(samples.current) : Math.floor(countTaps(taps.current) / 2);
    setN(v);
    play('beep');
    props.onAction({ type: 'result', v });
  };
  useAtServer(st.endAt, finish, [st.endAt, sensor]);

  // 흔들기: 센서 (아이폰은 버튼으로 권한을 받는다)
  useEffect(() => {
    if (props.kind !== 'shake' || sensor !== 'on') return;
    const on = (e: DeviceMotionEvent) => {
      const t = performance.now();
      if (untilServer(st.goAt) > 0 || untilServer(st.endAt) <= 0) return;
      const acc = e.acceleration;
      let a: number;
      if (acc && acc.x !== null) a = Math.hypot(acc.x ?? 0, acc.y ?? 0, acc.z ?? 0);
      else {
        const g = e.accelerationIncludingGravity;
        a = Math.abs(Math.hypot(g?.x ?? 0, g?.y ?? 0, g?.z ?? 0) - 9.8);
      }
      samples.current.push({ t, a });
      const c = countShakes(samples.current);
      if (c !== n) { setN(c); buzz(10); }
    };
    window.addEventListener('devicemotion', on);
    return () => window.removeEventListener('devicemotion', on);
  }, [sensor, st.goAt]);
  const askSensor = async () => {
    play('tap');
    const D = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
    if (!D) { setSensor('off'); return; }
    try {
      if (D.requestPermission) setSensor((await D.requestPermission()) === 'granted' ? 'on' : 'off');
      else setSensor('on');
    } catch {
      setSensor('off');
    }
  };
  const tap = (e: Event) => {
    e.preventDefault();
    if (!running) return;
    taps.current.push(performance.now());
    const c = props.kind === 'mash' ? countTaps(taps.current) : Math.floor(countTaps(taps.current) / 2);
    setN(c);
    play('tap');
  };
  const left = Math.max(0, Math.ceil(untilServer(st.endAt) / 1000));
  const result = st.res[me];
  if (props.kind === 'shake' && sensor === 'wait') return <SensorButton onDone={setSensor} />;
  const useTap = props.kind === 'mash' || sensor === 'off';
  return (
    <div class="mini-box">
      <div class="mini-big">{result ?? n}</div>
      <div class="hint">{sent.current || result !== undefined ? '끝! 결과를 기다려요' : running ? `${left}초` : '곧 시작!'}</div>
      {useTap ? (
        <button class="btn primary huge mini-tap" onPointerDown={tap} disabled={!running}>
          {props.kind === 'mash' ? '👆 연타!' : '📳 센서가 없어서 눌러요 (2번 = 1회)'}
        </button>
      ) : <div class="mini-shake">{running ? '📳 흔들어요!' : '📳'}</div>}
    </div>
  );
}

// ── 같은 시드 코스: 모두 같은 문제를 각자 폰에서 하고 결과 숫자만 낸다 ──
/** goAt 이 된 순간의 performance.now() (이 폰 시계). 늦게 열려도 지난 만큼 뺀다 */
function useStartMark(goAt: number): { current: number | null } {
  const t0 = useRef<number | null>(null);
  useAtServer(goAt, () => {
    t0.current = performance.now() + Math.min(0, untilServer(goAt));
    play('beep');
  }, [goAt]);
  return t0;
}

/** 끝 시각이 되면 한 번만 낸다 */
function useSendOnce(onAction: Act) {
  const sent = useRef(false);
  const send = (v: number) => {
    if (sent.current) return;
    sent.current = true;
    onAction({ type: 'result', v });
  };
  return { sent, send };
}

// ── ⏱ 스톱워치 멈추기 ──
function Stopwatch(props: { st: View; me: string; onAction: Act }) {
  const { st, me } = props;
  const t0 = useStartMark(st.goAt);
  const { sent, send } = useSendOnce(props.onAction);
  const [stopped, setStopped] = useState<number | null>(null);
  useTick(50, stopped === null);
  useAtServer(st.endAt, () => { if (!sent.current) send(STOP_NONE); }, [st.endAt]);
  const elapsed = t0.current === null ? 0 : performance.now() - t0.current;
  const stop = (e: Event) => {
    e.preventDefault();
    if (t0.current === null || sent.current) return;
    const at = performance.now() - t0.current;
    setStopped(at);
    buzz(30);
    send(Math.round(Math.abs(at - st.target)));
  };
  const shown = stopped ?? elapsed;
  const hide = stopped === null && shown >= STOP_SHOW_MS;
  const done = stopped !== null || st.res[me] !== undefined;
  return (
    <div class="mini-box">
      <div class="hint strong">목표 <b class="mini-target">{(st.target / 1000).toFixed(1)}초</b></div>
      <div class="mini-big">{hide ? '?.??' : (shown / 1000).toFixed(2)}</div>
      <div class="hint">
        {stopped !== null ? `${(Math.abs(stopped - st.target) / 1000).toFixed(2)}초 차이!` : done ? '끝! 결과를 기다려요'
          : t0.current === null ? '곧 시작!' : hide ? '마음속으로 세어요…' : '3초 뒤에 숫자가 가려져요'}
      </div>
      <button class="btn primary huge mini-tap" onPointerDown={stop} disabled={done || t0.current === null}>✋ 멈춰!</button>
    </div>
  );
}

// ── 🔢 숫자 터치 ──
function Touch(props: { st: View; me: string; onAction: Act }) {
  const { st, me } = props;
  const t0 = useStartMark(st.goAt);
  const { sent, send } = useSendOnce(props.onAction);
  const [next, setNext] = useState(1);
  const [miss, setMiss] = useState<number | null>(null);
  const [time, setTime] = useState<number | null>(null);
  useTick(200, time === null);
  useAtServer(st.endAt, () => { if (!sent.current) send(TOUCH_UNFINISHED + (TOUCH_N - (next - 1))); }, [st.endAt, next]);
  const running = t0.current !== null && !sent.current && untilServer(st.endAt) > 0;
  const tap = (n: number) => (e: Event) => {
    e.preventDefault();
    if (!running || t0.current === null) return;
    if (n !== next) { setMiss(n); play('error'); buzz(20); return; }
    setMiss(null);
    play('tap');
    if (n === TOUCH_N) {
      const ms = Math.round(performance.now() - t0.current);
      setTime(ms);
      send(ms);
    }
    setNext(n + 1);
  };
  const done = time !== null || st.res[me] !== undefined;
  const left = Math.max(0, Math.ceil(untilServer(st.endAt) / 1000));
  return (
    <div class="mini-box">
      <div class="hint strong">
        {time !== null ? `${(time / 1000).toFixed(1)}초 만에 다 눌렀어요!` : done ? '끝! 결과를 기다려요'
          : running ? `다음: ${next} · ${left}초` : '곧 시작!'}
      </div>
      <div class="mini-grid5">
        {st.layout.map((n) => (
          <button key={n} class={`mini-num${n < next ? ' done' : ''}${miss === n ? ' miss' : ''}`}
            onPointerDown={tap(n)} disabled={!running || n < next}>{running || done ? n : ''}</button>
        ))}
      </div>
    </div>
  );
}

// ── 🚩 청기 백기 ──
function Flags(props: { st: View; me: string; onAction: Act }) {
  const { st, me } = props;
  const t0 = useStartMark(st.goAt);
  const { sent, send } = useSendOnce(props.onAction);
  const [up, setUp] = useState<[boolean, boolean]>([false, false]);
  const hist = useRef<{ t: number; up: [boolean, boolean] }[]>([{ t: -1, up: [false, false] }]);
  useTick(100, !sent.current);
  const elapsed = t0.current === null ? -1 : performance.now() - t0.current;
  // 명령이 끝나는 순간의 깃발로 채점한다
  const upAt = (t: number) => {
    let u = hist.current[0].up;
    for (const h of hist.current) if (h.t <= t) u = h.up;
    return u;
  };
  const judged = st.flags.map((f, i) => {
    const end = flagWindow(i).to;
    if (elapsed < end) return null;
    const u = upAt(end);
    return u[0] === f.want[0] && u[1] === f.want[1];
  });
  const correct = judged.filter((x) => x === true).length;
  useAtServer(st.endAt, () => {
    if (sent.current) return;
    const n = st.flags.filter((f, i) => { const u = upAt(flagWindow(i).to); return u[0] === f.want[0] && u[1] === f.want[1]; }).length;
    send(n);
  }, [st.endAt]);
  const idx = elapsed < FLAG_LEAD_MS ? -1 : Math.floor((elapsed - FLAG_LEAD_MS) / FLAG_MS);
  const cmd = idx >= 0 && idx < st.flags.length ? st.flags[idx] : null;
  const last = idx > 0 ? judged[idx - 1] : null;
  const running = t0.current !== null && !sent.current && untilServer(st.endAt) > 0;
  const flip = (k: 0 | 1) => (e: Event) => {
    e.preventDefault();
    if (!running || t0.current === null) return;
    const nu: [boolean, boolean] = [...up];
    nu[k] = !nu[k];
    hist.current.push({ t: performance.now() - t0.current, up: nu });
    setUp(nu);
    play('tap');
  };
  const done = sent.current || st.res[me] !== undefined;
  return (
    <div class="mini-box">
      <div class="mini-question">{done ? `${correct}/${st.flags.length} 맞혔어요` : cmd ? cmd.text : t0.current === null ? '곧 시작!' : '준비…'}</div>
      <div class="hint">{!done && idx >= 1 && last !== null ? (last ? '⭕ 맞았어요' : '❌ 틀렸어요') : `${Math.min(Math.max(idx + 1, 0), st.flags.length)}/${st.flags.length}`}</div>
      <div class="mini-flags">
        <button class={`mini-flag blue${up[0] ? ' up' : ''}`} onPointerDown={flip(0)} disabled={!running}>
          <span>{up[0] ? '🟦' : '⬇'}</span><b>청기 {up[0] ? '올림' : '내림'}</b>
        </button>
        <button class={`mini-flag white${up[1] ? ' up' : ''}`} onPointerDown={flip(1)} disabled={!running}>
          <span>{up[1] ? '⬜' : '⬇'}</span><b>백기 {up[1] ? '올림' : '내림'}</b>
        </button>
      </div>
    </div>
  );
}

// ── 🎨 색깔 함정 ──
function Colors(props: { st: View; me: string; onAction: Act }) {
  const { st, me } = props;
  const t0 = useStartMark(st.goAt);
  const { sent, send } = useSendOnce(props.onAction);
  const answers = useRef<boolean[]>([]);
  const [i, setI] = useState(0);
  const [flash, setFlash] = useState<'ok' | 'no' | null>(null);
  useTick(200, !sent.current);
  useAtServer(st.endAt, () => send(colorScore(answers.current)), [st.endAt]);
  const running = t0.current !== null && !sent.current && untilServer(st.endAt) > 0 && i < st.colors.length;
  const pick = (c: number) => (e: Event) => {
    e.preventDefault();
    if (!running) return;
    const ok = c === st.colors[i].ink;
    answers.current.push(ok);
    setFlash(ok ? 'ok' : 'no');
    if (ok) play('tap'); else { play('error'); buzz(20); }
    setI(i + 1);
    if (i + 1 >= st.colors.length) send(colorScore(answers.current));
  };
  const q = st.colors[i];
  const score = colorScore(answers.current);
  const done = sent.current || st.res[me] !== undefined;
  const left = Math.max(0, Math.ceil(untilServer(st.endAt) / 1000));
  return (
    <div class="mini-box">
      <div class="hint strong">{done ? `끝! ${score}점` : running ? `${score}점 · ${left}초` : '곧 시작!'}</div>
      <div class={`mini-color-word${flash ? ` ${flash}` : ''}`} key={i} style={running && q ? { color: COLOR_HEX[q.ink] } : undefined}>
        {running && q ? COLOR_NAME[q.word] : '🎨'}
      </div>
      <div class="hint">글자 말고 글자 「색」을 눌러요</div>
      <div class="mini-choices">
        {COLOR_NAME.map((name, c) => (
          <button key={c} class="btn big mini-color-btn" style={{ background: COLOR_HEX[c] }} onPointerDown={pick(c)} disabled={!running}>{name}</button>
        ))}
      </div>
    </div>
  );
}

// ── 👀 눈치게임 ──
function Nunchi(props: { st: View; me: string; names: Record<string, string>; onAction: Act }) {
  const { st, me } = props;
  const pressed = st.presses.some((p) => p.seat === me);
  const groups = judgeNunchi(st.presses);
  const next = groups.filter((g) => !g.clash).length + 1;
  return (
    <div class="mini-box">
      <ol class="mini-presses">
        {groups.map((g, i) => (
          <li key={i} class={g.clash ? 'clash' : ''}>
            <b>{g.n}</b> {g.seats.map((x) => props.names[x] ?? '?').join(' · ')}{g.clash ? ' 💥' : ''}
          </li>
        ))}
      </ol>
      <button class="btn primary huge" disabled={pressed}
        onPointerDown={(e) => { e.preventDefault(); if (pressed) return; play('tap'); buzz(30); props.onAction({ type: 'press' }); }}>
        {pressed ? '눌렀어요 🙈' : `${next}!`}
      </button>
    </div>
  );
}

// ── 💣 폭탄 돌리기 ──
function Bomb(props: { st: View; me: string; names: Record<string, string>; onAction: Act }) {
  const { st, me } = props;
  const mine = st.holder === me;
  useEffect(() => { if (mine) { play('ding'); buzz([40, 30, 40]); } }, [mine, st.passes]);
  return (
    <div class="mini-box">
      <div class="mini-bomb">💣</div>
      <div class="hint">{mine ? '내가 들고 있어요! 빨리 맞혀요' : `${props.names[st.holder] ?? '?'} 이(가) 들고 있어요`} · 넘긴 횟수 {st.passes}</div>
      <div class="mini-quiz">{st.quiz.a} {st.quiz.op} {st.quiz.b} = ?</div>
      {mine && (
        <div class="mini-choices">
          {st.quiz.choices.map((c) => (
            <button key={`${st.passes}:${c}`} class="btn big" onClick={() => { play('tap'); props.onAction({ type: 'answer', v: c }); }}>{c}</button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── 🗳️ 투표 · ⚖️ 밸런스 ──
function Vote(props: { st: View; me: string; names: Record<string, string>; myVote?: string; onAction: Act }) {
  const { st, me } = props;
  const [text, setText] = useState('');
  const iVote = st.participants.includes(me);
  const count = Object.keys(st.voted).length;
  if (st.phase === 'ask') {
    return (
      <div class="mini-box">
        <div class="mini-question">「{st.question}」</div>
        {iVote ? (
          <>
            <button class="btn primary big" onClick={() => { play('tap'); props.onAction({ type: 'ready' }); }}>이 질문으로 ▶</button>
            <div class="mini-ask">
              <input value={text} maxLength={QUESTION_MAX} placeholder="질문 직접 쓰기" aria-label="질문 직접 쓰기"
                onInput={(e) => setText((e.target as HTMLInputElement).value)} />
              <button class="btn" disabled={text.trim().length < 2} onClick={() => { play('tap'); props.onAction({ type: 'ask', text }); }}>바꾸기</button>
            </div>
          </>
        ) : <div class="hint">질문을 고르는 중…</div>}
      </div>
    );
  }
  const opts = st.kind === 'vote'
    ? st.participants.map((x) => ({ v: x, label: props.names[x] ?? '?' }))
    : [{ v: 'a', label: st.optA }, { v: 'b', label: st.optB }];
  return (
    <div class="mini-box">
      <div class="mini-question">「{st.question}」{st.custom ? <small> ✍️</small> : ''}</div>
      {iVote ? (
        <div class={st.kind === 'balance' ? 'mini-balance' : 'mini-choices'}>
          {opts.map((o) => (
            <button key={o.v} class={`btn big${props.myVote === o.v ? ' primary' : ''}`}
              onClick={() => { play('tap'); props.onAction(st.kind === 'vote' ? { type: 'vote', to: o.v } : { type: 'pick', v: o.v as 'a' | 'b' }); }}>
              {o.label}
            </button>
          ))}
        </div>
      ) : <div class="hint">사람들끼리 고르는 중이에요 (NPC 는 쉬어요)</div>}
      <div class="hint">{count}/{st.participants.length}명 골랐어요 · 아무도 누가 뭘 골랐는지 몰라요</div>
    </div>
  );
}

function detail(st: View, x: string): string {
  const v = st.res[x];
  switch (st.kind) {
    case 'reaction':
      return v === undefined ? '안 누름' : v === REACTION_FALSE ? '부정출발' : `${v}ms`;
    case 'mash':
    case 'shake':
      return `${v ?? 0}회`;
    case 'stopwatch':
    case 'touch':
    case 'flags':
    case 'colors':
      return courseDetail(st.kind, v, st.flags.length);
    case 'nunchi': {
      const g = judgeNunchi(st.presses).find((y) => y.seats.includes(x));
      return !g ? '못 누름' : g.clash ? `${g.n} 💥` : `${g.n}`;
    }
    case 'bomb':
      return st.loser === x ? '💥 펑!' : '살았다';
    case 'vote':
      return `${st.tally[x] ?? 0}표`;
    default:
      return '';
  }
}

export function MiniGame(props: {
  state: View | null;
  priv: { round?: number; vote?: string } | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: Act;
  onAgain: () => void;
  onLobby: () => void;
  /** 폰 하나 모드: 서버 시각 대신 쓸 시계 */
  clock?: () => number;
}) {
  clockNow = props.clock ?? serverNow;
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false);
  const key = st ? `${st.round}:${st.phase}` : '';
  useEffect(() => {
    if (!st) return;
    if (st.phase === 'result' && st.participants.includes(mySeat)) play(st.rank[mySeat] === 1 ? 'win' : 'lose');
    if (st.phase === 'result' && st.kind === 'bomb') play('boom');
  }, [key]);
  useTick(250, !!st && st.phase === 'intro');

  if (!st || st.game !== 'minigames') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const kind = st.kind as MiniKind;
  const info = kind ? KIND_INFO[kind] : null;
  const iPlay = st.participants.includes(mySeat);
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = Object.keys(st.total).filter((x) => players[x]).sort((a, b) => (st.total[b] ?? 0) - (st.total[a] ?? 0));
    return (
      <div class="dice-game final">
        <h2>🏁 ⚡ 미니게임 마당 끝!</h2>
        <ol class="ranking">
          {rows.map((x) => (
            <li key={x} class={x === mySeat ? 'mine' : ''}>
              <span>{['🥇', '🥈', '🥉'][(st.rank[x] ?? 9) - 1] ?? `${st.rank[x]}.`} {names[x]}</span>
              <span class="plus">{st.total[x] ?? 0}점</span>
              <small>{st.bonus[x] ? `은행 보너스 🪙 +${st.bonus[x]} · ` : ''}🪙 {st.bank[x]?.n ?? '—'}</small>
            </li>
          ))}
        </ol>
        <p class="hint">한 게임: {st.kinds.map((k) => KIND_INFO[k].emoji).join(' ')}</p>
        {props.isHost ? (
          <div class="actions">
            <button class="btn primary big" onClick={props.onAgain}>🔁 한 판 더</button>
            <button class="btn ghost" onClick={props.onLobby}>대기실로</button>
          </div>
        ) : <p class="hint">방장이 다음 판을 고르고 있어요</p>}
      </div>
    );
  }

  let body = null;
  if (st.phase === 'wait') {
    body = <div class="target-box"><div class="cup">⚡</div><div>두 명 이상 모이면 시작해요 (투표 · 밸런스는 사람 둘 이상)</div></div>;
  } else if (st.phase === 'intro' && info) {
    const left = Math.max(1, Math.ceil((st.phaseAt + INTRO_MS - clockNow()) / 1000));
    body = (
      <div class="mini-intro" key={st.round}>
        <div class="mini-emoji">{info.emoji}</div>
        <h2>{info.title}</h2>
        <p>{info.how}</p>
        <div class="mini-count">{left}</div>
        {kind === 'shake' && iPlay && shakeSensor === 'wait' && <SensorButton onDone={() => buzz(20)} />}
      </div>
    );
  } else if ((st.phase === 'go' || st.phase === 'ask') && !iPlay) {
    body = <div class="hint center-line">{kind === 'vote' || kind === 'balance' ? '사람들끼리 하는 게임이에요. 구경해요' : '다음 판부터 같이 해요'}</div>;
  } else if (st.phase === 'go' || st.phase === 'ask') {
    const pv = props.priv && props.priv.round === st.round ? props.priv.vote : undefined;
    body = kind === 'reaction' ? <Reaction key={st.round} st={st} me={mySeat} onAction={props.onAction} />
      : kind === 'mash' || kind === 'shake' ? <Counter key={st.round} st={st} me={mySeat} onAction={props.onAction} kind={kind} />
        : kind === 'stopwatch' ? <Stopwatch key={st.round} st={st} me={mySeat} onAction={props.onAction} />
        : kind === 'touch' ? <Touch key={st.round} st={st} me={mySeat} onAction={props.onAction} />
        : kind === 'flags' ? <Flags key={st.round} st={st} me={mySeat} onAction={props.onAction} />
        : kind === 'colors' ? <Colors key={st.round} st={st} me={mySeat} onAction={props.onAction} />
        : kind === 'nunchi' ? <Nunchi st={st} me={mySeat} names={names} onAction={props.onAction} />
          : kind === 'bomb' ? <Bomb st={st} me={mySeat} names={names} onAction={props.onAction} />
            : <Vote key={st.round} st={st} me={mySeat} names={names} myVote={pv} onAction={props.onAction} />;
  } else if (st.phase === 'result') {
    const rows = [...st.participants].sort((a, b) => (st.rank[a] ?? 9) - (st.rank[b] ?? 9));
    body = (
      <div class="mini-box">
        {kind === 'balance' && <div class="mini-question">{st.optA} {st.tally.a ?? 0} : {st.tally.b ?? 0} {st.optB}</div>}
        {kind === 'vote' && <div class="mini-question">「{st.question}」</div>}
        <ol class="ranking">
          {rows.map((x) => (
            <li key={x} class={x === mySeat ? 'mine' : ''}>
              <span>{st.rank[x] === 1 ? '🏆' : `${st.rank[x]}.`} {names[x] ?? '?'}</span>
              <span class="plus">+{st.pts[x] ?? 0}</span>
              <small>{detail(st, x)}</small>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  return (
    <div class="dice-game minigames">
      <div class="stage">
      <div class="round-head">
        <b>{st.round}/{st.s.rounds}판 · {info ? `${info.emoji} ${info.title}` : '⚡ 미니게임 마당'}</b>
        <span class="head-right">
          {(st.phase === 'go' || st.phase === 'ask') && st.deadline > 0 && kind !== 'reaction' && kind !== 'bomb' && (
            <span class="timer">⏱ {Math.max(0, Math.ceil((st.deadline - now) / 1000))}</span>
          )}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      {body}

      </div>
      <div class="side">
      <div class="table">
        {seated.map(([seat, p]) => {
          const inRound = st.participants.includes(seat);
          let mark = '';
          if (st.phase === 'go' && inRound) {
            if (kind === 'bomb' && st.holder === seat) mark = '💣';
            else if ((kind === 'vote' || kind === 'balance') && st.voted[seat]) mark = '✔';
            else if (kind === 'nunchi' && st.presses.some((x) => x.seat === seat)) mark = '🙋';
            else if (st.res[seat] !== undefined) mark = '✔';
          }
          return (
            <Seat key={seat} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat}
              away={props.away[seat]} bubble={props.bubbles[seat]} active={kind === 'bomb' && st.phase === 'go' && st.holder === seat}>
              <div class="dice">
                {!inRound ? <span class="hint">{kind === 'vote' || kind === 'balance' ? '쉬는 중' : '다음 판'}</span> : <span class="mini-mark">{mark}</span>}
                {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
              </div>
              <div class="score">⭐ {st.total[seat] ?? 0}{st.phase === 'result' && st.pts[seat] ? <b class="plus"> +{st.pts[seat]}</b> : ''}</div>
              {st.phase === 'result' && st.rank[seat] === 1 && <div class="crown">🏆</div>}
            </Seat>
          );
        })}
      </div>

      </div>
      {help && (
        <div class="modal-backdrop" onClick={() => setHelp(false)}>
          <div class="modal">
            <b>⚡ 미니게임 마당</b>
            <ul class="rule-text">{rulesText().map((t, i) => <li key={i}>{t}</li>)}</ul>
            <button class="btn primary" onClick={() => setHelp(false)}>알겠어</button>
          </div>
        </div>
      )}
    </div>
  );
}

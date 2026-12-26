// 승자 연출 화면 (오빠 요청 2026-12-22): 「누가 이겼나 · 얼마 벌었나」를 모든 게임이 같은 모양으로 크게 보여 준다.
//   useWinShow  끝난 판을 알아채고 한 번만 연출을 켠다 (다시 들어온 폰 · 늦게 본 결과는 그림 없이 글만)
//   WinPlate    버튼 칸에 들어가는 승자판: 얼굴 · 이름 · 족보 · 금액. 결과가 보이는 동안 내내 있다
//   WinLayer    화면 위에 겹치는 칩 · 색종이 · 불꽃 · 큰 글자. 만질 수 없고, 아무 데나 누르면 바로 끝난다
// 단계 · 금액은 engine/winShow.ts 의 표 하나에서 고친다. 모양은 styles.css 「승자 연출」.
import { createContext } from 'preact';
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { LOSS_STEPS, chipFlow, isFresh, lossText, stepOf, watchWin, winShow, type WinShow } from '../engine/winShow';
import type { Player } from '../net/room';
import { buzzWin, playWin, winVoice } from '../sound/winSound';
import { Avatar } from './Avatar';
import { fullFx } from './Moments';
import { seatBox } from './seatSpot';
import { makeShow, type Pt, type Scene } from './winCanvas';

export interface WinNow {
  win: WinShow | null;
  /** 지금 연출 중 */
  live: boolean;
  me: string;
  players: Record<string, Player>;
  names: Record<string, string>;
  skip: () => void;
}

export const WinCtx = createContext<WinNow>({ win: null, live: false, me: '', players: {}, names: {}, skip: () => {} });

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const BIG_LOSS = Math.min(...LOSS_STEPS.map((s) => s.from));

/** state 는 normalize 를 거친 공개 화면 (게임이 아니면 null). now 는 판의 시계 */
export function useWinShow(state: unknown, now: number, o: {
  me: string; players: Record<string, Player>; names: Record<string, string>;
  /** 한자리 모드 (큰 소리는 한 폰만) */
  together: boolean;
  away?: Record<string, boolean>;
  hostSeat?: string;
}): WinNow {
  // 같은 판이면 같은 물건을 쓴다 (0.5초마다 다시 그려도 연출이 처음부터 다시 시작하지 않게)
  const kept = useRef<WinShow | null>(null);
  const got = winShow(state, now);
  // 주사위가 아직 구르는 중이면 누가 이겼는지 잠깐 아껴 둔다 (처음 그린 화면 · 가볍게 보기에서는 바로)
  const [shown, setShown] = useState('');
  const first = useRef<string | null>(null);
  if (!state) first.current = null; else first.current ??= got?.key ?? '';
  const wait = !!got && got.hold > 0 && shown !== got.key && first.current !== got.key && isFresh(got, now) && fullFx();
  useEffect(() => {
    if (!wait || !got) return;
    const t = setTimeout(() => setShown(got.key), got.hold);
    return () => clearTimeout(t);
  }, [wait, got?.key]);
  const fresh = wait ? null : got;
  if (!fresh) kept.current = null;
  else if (kept.current?.key !== fresh.key) kept.current = fresh;
  const win = kept.current;

  const [liveKey, setLiveKey] = useState('');
  /** 마지막으로 본 판. null 이면 아직 게임을 한 번도 못 봤다 */
  const seen = useRef<string | null>(null);
  const stop = useRef<() => void>(() => {});
  const skip = useCallback(() => { stop.current(); stop.current = () => {}; setLiveKey(''); }, []);
  const ready = !!state;

  useLayoutEffect(() => {
    if (!ready) return;
    if (win && seen.current === win.key) return;
    // 다음 판이 시작되면 남은 소리도 끈다
    stop.current();
    stop.current = () => {};
    const w = watchWin(seen.current, win, now, document.visibilityState === 'hidden');
    seen.current = w.seen;
    if (!win || !w.play) return;
    const star = win.stars.find((x) => o.players[x] && !o.players[x].isNpc && !o.away?.[x]);
    const voice = winVoice(win, o.me, star ?? o.hostSeat ?? '', o.together, BIG_LOSS);
    stop.current = playWin(win.level, voice);
    buzzWin(win.level, win.winners.includes(o.me), voice.lose);
    setLiveKey(win.key);
  }, [ready, win?.key]);

  const live = !!win && liveKey === win.key;
  useEffect(() => {
    if (!live || !win) return;
    const t = setTimeout(() => setLiveKey(''), win.ms);
    // 누르면 넘긴다. 누른 단추는 그대로 눌린다 (막지 않는다)
    const born = performance.now();
    const tap = () => { if (performance.now() - born > 250) skip(); };
    window.addEventListener('pointerdown', tap, { capture: true, passive: true });
    window.addEventListener('keydown', tap, { capture: true, passive: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener('pointerdown', tap, { capture: true });
      window.removeEventListener('keydown', tap, { capture: true });
    };
  }, [live, win?.key]);
  useEffect(() => () => stop.current(), []);

  return { win, live, me: o.me, players: o.players, names: o.names, skip };
}

/** 0 부터 올라가는 숫자. 연출이 아니면 바로 끝 숫자 */
function CountUp(props: { n: number; live: boolean; ms: number }) {
  const { n, live, ms } = props;
  const el = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const put = (v: number) => { if (el.current) el.current.textContent = v.toLocaleString('ko-KR'); };
    if (!live || n < 10 || reduced()) { put(n); return; }
    const wait = Math.min(300, ms * 0.2);
    const len = Math.max(300, ms * 0.72 - wait);
    const t0 = performance.now();
    let id = 0;
    put(0);
    const go = () => {
      const p = Math.min(1, Math.max(0, (performance.now() - t0 - wait) / len));
      put(Math.round(n * (1 - (1 - p) ** 3)));
      if (p < 1) id = requestAnimationFrame(go);
    };
    id = requestAnimationFrame(go);
    return () => { cancelAnimationFrame(id); put(n); };
  }, [n, live]);
  return <span ref={el}>{n.toLocaleString('ko-KR')}</span>;
}

const UNIT = { chip: '', point: '점', none: '' };
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('ko-KR')}`;

/** 승자판에 쓸 말 */
export function plateText(w: WinShow, me: string, names: Record<string, string>): { title: string; why: string; amount: number; each: boolean; mine: string; cheer: string } {
  const name = (x: string) => names[x] ?? '나간 사람';
  const iStar = w.stars.includes(me);
  const list = w.stars.length > 2 ? `${w.stars.length}명` : w.stars.map((x) => (x === me ? '나' : name(x))).join(' · ');
  let title = '';
  if (w.kind === 'none') title = w.why;
  else if (w.team) title = '다 같이 해냈어요!';
  else if (w.kind === 'caught') title = w.stars.length === 1 && iStar ? '내가 도둑이었어요!' : `도둑은 ${list}!`;
  else if (w.stars.length === 1) title = iStar ? '내가 이겼어요!' : `${name(w.stars[0])} 승리!`;
  else if (w.stars.length > 2) title = iStar ? `나랑 ${w.stars.length - 1}명 승리!` : `${w.stars.length}명 승리!`;
  else title = `${list} 승리!`;
  const why = w.kind === 'none' ? '' : w.kind === 'split' ? w.why || '똑같이 나눠요' : w.whoWhy ? `${w.whoWhy === me ? '나' : name(w.whoWhy)}: ${w.why}` : w.why;
  const big = iStar ? me : w.stars[0];
  const amount = w.unit === 'none' || !big ? 0 : w.delta[big] ?? 0;
  const mineN = w.delta[me] ?? 0;
  const mine = !iStar && mineN !== 0 ? `나 ${signed(mineN)}${UNIT[w.unit]}` : '';
  const cheer = !iStar && w.unit === 'chip' ? lossText(-mineN) : '';
  const same = w.stars.every((x) => (w.delta[x] ?? 0) === amount);
  return { title, why, amount, each: w.stars.length > 1 && same, mine, cheer };
}

/** 이 연출의 색깔 갈래 */
function toneOf(w: WinShow, me: string): Scene['tone'] | 'none' {
  if (w.kind === 'none') return 'none';
  if (w.kind === 'final' || w.kind === 'caught' || w.kind === 'split') return w.kind;
  return w.stars.includes(me) ? 'me' : 'other';
}

/** 승자판. 버튼 칸(.g-ctrl)이 비는 결과 때 그 자리에 들어가서 카드 · 족보를 가리지 않는다 */
export function WinPlate(props: { small?: boolean }) {
  const { win: w, live, me, players, names } = useContext(WinCtx);
  if (!w || w.kind === 'final') return null;
  const t = plateText(w, me, names);
  const tone = toneOf(w, me);
  const faces = w.stars.filter((x) => players[x]).sort((a, b) => (a === me ? -1 : b === me ? 1 : 0)).slice(0, 3);
  const color = players[w.stars[0]]?.color ?? '#ffe066';
  const len = signed(t.amount).length;
  return (
    <div class={`win-plate ${tone} lv${w.level}${live ? ' live' : ''}${props.small ? ' small' : ''}`} role="status" style={{ '--who': color }}>
      {w.kind !== 'none' && w.kind !== 'caught' && !w.team && w.level >= 2 && <span class="wp-word">{stepOf(w.level).word}</span>}
      <div class="wp-row">
        {faces.length > 0 && (
          <div class={`wp-faces n${faces.length}`}>
            {faces.map((x) => <Avatar key={x} avatar={players[x].avatar} size={props.small ? 40 : 50} ring={tone === 'other' ? players[x].color : undefined} />)}
            <span class="wp-mark">{w.kind === 'caught' ? '🦹' : '🏆'}</span>
          </div>
        )}
        <div class="wp-text">
          <b class="wp-title">{t.title}</b>
          {t.why && <span class="wp-why">{t.why}</span>}
        </div>
        {(t.amount !== 0 || t.mine) && (
          <div class={`wp-sum${t.amount < 0 ? ' minus' : ''}${len > 5 ? ' long' : ''}`}>
            {t.amount !== 0 && (
              <b aria-label={`${signed(t.amount)}${UNIT[w.unit]}`}>
                {w.unit === 'chip' && <i class="wp-chip" aria-hidden="true" />}
                {t.amount > 0 ? '+' : '−'}<CountUp n={Math.abs(t.amount)} live={live} ms={w.ms} />{w.unit === 'point' && <small>점</small>}
              </b>
            )}
            {t.each && <small>한 사람당</small>}
            {t.mine && <small class="wp-mine">{t.mine}</small>}
          </div>
        )}
      </div>
      {t.cheer && <div class="wp-cheer">{t.cheer}</div>}
    </div>
  );
}

const mid = (b: { left: number; top: number; width: number; height: number }): Pt => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 });
const seatPt = (seat: string): Pt | null => { const b = seatBox(seat, '.avatar'); return b ? mid(b) : null; };
const elPt = (sel: string): Pt | null => { const b = document.querySelector(sel)?.getBoundingClientRect(); return b && b.width > 0 ? mid(b) : null; };

/** 칩이 어디서 어디로 날아가나: 판돈이 있으면 판돈에서, 블랙잭은 딜러에서, 나머지는 낸 사람에게서 */
function paths(w: WinShow): Scene['flows'] {
  if (w.kind === 'final') return [];
  const { from, to } = chipFlow(w);
  const center = elPt('.fit-game .dealer .cards') ?? elPt('.fit-game .sp-pot');
  const board = elPt('.fit-game .g-mid') ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const ends = to.map(seatPt).filter((p): p is Pt => !!p);
  const starts = from.map(seatPt).filter((p): p is Pt => !!p);
  const out: Scene['flows'] = [];
  const src = center ? [center] : starts.length ? starts : [board];
  for (let i = 0; i < Math.max(src.length, ends.length) && ends.length; i++) out.push({ from: src[i % src.length], to: ends[i % ends.length] });
  return out;
}

/** 큰 글자가 뜨는 자리: 맨 위 줄(방 번호 · 판 이름). 카드 · 족보 · 버튼이 없는 곳 */
function wordBox(): { left: number; top: number; width: number; height: number } {
  const wide = document.documentElement.classList.contains('wide');
  const els = ['.g-head', '.fb-title', ...(wide ? [] : ['.room-head'])].map((s) => document.querySelector(s)?.getBoundingClientRect()).filter((b): b is DOMRect => !!b && b.width > 0);
  if (els.length === 0) return { left: 0, top: 6, width: window.innerWidth, height: 64 };
  const left = Math.min(...els.map((b) => b.left)); const top = Math.min(...els.map((b) => b.top));
  return { left, top, width: Math.max(...els.map((b) => b.right)) - left, height: Math.max(...els.map((b) => b.bottom)) - top };
}

/** 느린 폰인가 (처음부터 가볍게 그린다) */
const slowPhone = () => (navigator.hardwareConcurrency ?? 8) <= 4 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 2;

/** 화면 위 연출. 방 화면 맨 끝에 한 번만 둔다 */
export function WinLayer() {
  const { win: w, live, me, players } = useContext(WinCtx);
  const cv = useRef<HTMLCanvasElement>(null);
  const [word, setWord] = useState<ReturnType<typeof wordBox> | null>(null);
  const on = live && !!w && w.kind !== 'none' && !reduced();

  useLayoutEffect(() => {
    if (!on || !w) { setWord(null); return; }
    setWord(w.level >= 3 && w.kind !== 'caught' ? wordBox() : null);
    const c = cv.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const W = window.innerWidth; const H = window.innerHeight;
    const light = !fullFx();
    let half = light || slowPhone();
    const dpr = Math.min(window.devicePixelRatio || 1, half ? 1 : 1.5);
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const tone = toneOf(w, me) as Scene['tone'];
    const draw = makeShow({
      w: W, h: H, level: w.level, ms: w.ms, tone, color: players[w.stars[0]]?.color ?? '#ffe066',
      stars: w.stars.map(seatPt).filter((p): p is Pt => !!p).slice(0, 3), flows: paths(w),
      seed: [...w.key].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7),
    }, (cw, ch) => { const n = document.createElement('canvas'); n.width = cw; n.height = ch; return n; });
    // 크게 이기면 칩이 닿을 때 판이 한 번 들썩
    if (w.level >= 4 && !light) {
      const k = w.level === 5 ? 5 : 3;
      document.querySelector('.fit-game')?.animate?.(
        [{ transform: 'none' }, { transform: `translate(${k}px, ${-k}px)` }, { transform: `translate(${-k}px, ${k}px)` }, { transform: `translate(${k / 2}px, 0)` }, { transform: 'none' }],
        { duration: 340, delay: w.level === 5 ? 540 : 400 },
      );
    }
    const t0 = performance.now();
    let id = 0; let last = t0; let slow = 0; let frames = 0;
    const loop = (now: number) => {
      const t = now - t0;
      // 앞의 몇 장이 느리면(초당 30장 아래) 조각을 반으로
      if (frames++ > 3 && now - last > 34 && ++slow > 5) half = true;
      last = now;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      if (t >= w.ms) return;
      draw(g, Math.max(0, t), half);
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(id); c.width = 0; c.height = 0; };
  }, [on, w?.key]);

  if (!on || !w) return null;
  const text = w.team ? '해냈다!' : w.kind === 'final' ? '우승!' : stepOf(w.level).word;
  const size = word ? Math.min(word.height * 0.86, (word.width * 0.8) / text.length, 84) : 0;
  return (
    <div class="fx-layer win-layer" aria-hidden="true">
      <canvas ref={cv} />
      {word && (
        <div class={`win-word lv${w.level}`} style={{ left: `${word.left}px`, top: `${word.top}px`, width: `${word.width}px`, height: `${word.height}px`, fontSize: `${size}px`, '--ms': `${w.ms}ms` }}>
          {[...text].map((ch, i) => <span key={i} style={{ '--i': i }}>{ch}</span>)}
        </div>
      )}
    </div>
  );
}

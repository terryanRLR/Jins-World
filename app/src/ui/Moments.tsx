// 게임 중 연출 화면 (오빠 요청 2026-12-22): 주사위 굴리기 · 카드 섞기와 내기 · 칩 걸기 · 카이! 원카드! 같은 외침.
//   useMoments   공개 화면이 바뀔 때마다 engine/moments.ts 로 무슨 일인지 알아내서 소리와 그림을 튼다
//   MomentLayer  화면 위에 겹치는 그림(캔버스)과 외침 띠. 만질 수 없고, 아무 데나 누르면 바로 끝난다
// 판 위의 진짜 카드 · 주사위는 그대로 있고, 날아오는 동안만 잠깐 투명하게 둔다 (버튼은 늘 눌린다).
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { momentsOf, ROLL_MS, SHOUT_MS, type Moment, type Spot } from '../engine/moments';
import { pendingSeats } from '../local/session';
import type { Player } from '../net/room';
import { lookOf } from './gfx';
import { buzz } from '../sound/sfx';
import { hears, soundOf, tick } from '../sound/playSound';
import { Avatar } from './Avatar';
import { burst, die, flyCard, flyChip, ring, slash, tag, type Box, type Piece } from './momentCanvas';
import { seatBox } from './seatSpot';
import type { Pt } from './winCanvas';

/** 화면을 켜거나 다시 이어진 뒤 이만큼은 밀린 일을 틀지 않는다 */
const WAKE_MS = 1500;
/** 날아온 카드가 닿는 때 */
const LAND_MS = 210;

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** 그림까지 다 보여 주나 (아니면 글자와 소리만): 설정 「그림」이 가볍게 · 아주 가볍게면 아니다 */
export const fullFx = () => { const l = lookOf(); return l !== 'light' && l !== 'tiny' && !reduced(); };

interface Shout { key: number; m: Moment; still: boolean }
export interface MomentsNow { shout: Shout | null; canvas: { current: HTMLCanvasElement | null } }

const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const all = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
const one = (...sels: string[]) => { for (const s of sels) { const e = document.querySelector<HTMLElement>(s); if (e && e.getBoundingClientRect().width > 0) return e; } return null; };
const boxOf = (e: Element): Box => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
const mid = (b: Box): Pt => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const seatId = (x: string) => `#seat-${CSS.escape(x)}`;

/** 그림 무대: 조각을 모아 캔버스에 그리고, 판 위 요소를 잠깐 움직인다 */
class Stage {
  canvas: { current: HTMLCanvasElement | null } = { current: null };
  private pieces: (Piece & { t0: number })[] = [];
  private anims = new Set<Animation>();
  private raf = 0;
  private dpr = 1;

  add(p: Piece) { this.pieces.push({ ...p, t0: performance.now() + p.at }); }
  /** 판 위 요소 움직이기. 시작 전에도 첫 모양으로 둔다 (다 끝나면 원래 모양) */
  move(e: Element | null | undefined, frames: Keyframe[], ms: number, delay = 0, easing = 'ease-out') {
    const a = e?.animate?.(frames, { duration: ms, delay, easing, fill: 'backwards' });
    if (!a) return;
    this.anims.add(a);
    a.onfinish = a.oncancel = () => this.anims.delete(a);
  }
  /** ms 뒤에 톡 나타난다 */
  appear(e: Element | null | undefined, ms: number, from = 'scale(1.3)') {
    this.move(e, [{ opacity: 0, transform: from }, { opacity: 0, transform: from, offset: ms / (ms + 140) }, { opacity: 1, transform: 'none' }], ms + 140);
  }
  run() {
    if (this.raf || this.pieces.length === 0) return;
    const c = this.canvas.current; const g = c?.getContext('2d');
    if (!c || !g) { this.pieces = []; return; }
    const W = window.innerWidth; const H = window.innerHeight;
    const slow = (navigator.hardwareConcurrency ?? 8) <= 4;
    this.dpr = Math.min(window.devicePixelRatio || 1, slow ? 1.25 : 2);
    c.width = Math.round(W * this.dpr); c.height = Math.round(H * this.dpr);
    const loop = () => {
      const now = performance.now();
      this.pieces = this.pieces.filter((p) => now < p.t0 + p.ms);
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
      if (this.pieces.length === 0) { this.raf = 0; c.width = 0; c.height = 0; return; }
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      for (const p of this.pieces) if (now >= p.t0) { g.save(); p.draw(g, (now - p.t0) / p.ms); g.restore(); }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  /** 판 위 요소가 움직이는 중인가 */
  get moving() { return this.anims.size > 0; }
  /** 바로 끝낸다: 그림은 지우고 판은 마지막 모양으로 */
  stop() { this.pieces = []; for (const a of [...this.anims]) a.finish(); this.anims.clear(); }
}

function spotOf(s: Spot | undefined, n?: number): Element | null {
  if (!s) return null;
  if (s.startsWith('@')) return document.querySelector(`${seatId(s.slice(1))} .avatar`);
  if (s.startsWith('#')) return one('.sv-slot.just') ?? all('.hd-board > *')[n ?? 0] ?? null;
  if (s === 'deck') return one('.oc-deck .card', '.g-mid');
  if (s === 'pile') return one('.g-pile .card', '.df-table .cards', '.th-discard .card', '.oc-deck .card', '.df-table', '.g-mid');
  if (s === 'pot') return one('.sp-pot b', '.sp-pot', '.g-mid');
  if (s === 'dealer') return one('.dealer .cards', '.dealer', '.g-mid');
  return one('.g-mid');
}
function ptOf(s: Spot | undefined, n?: number): Pt | null {
  // 옆으로 넘기는 줄에서 안 보이는 사람은 줄 끝에 (seatSpot)
  if (s?.startsWith('@')) { const b = seatBox(s.slice(1), '.avatar'); return b && b.width > 0 ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null; }
  const e = spotOf(s, n);
  return e ? mid(boxOf(e)) : null;
}

const RED = '#e03131'; const GOLD = '#f08c00'; const BLUE = '#1c7ed6'; const GREEN = '#2b8a3e'; const GRAY = '#495057';
const TAG_COLOR: Partial<Record<Moment['cue'], string>> = { strike: RED, bust: GRAY, block: BLUE, good: BLUE, last: RED, out: GREEN, pair: GREEN, push: GOLD, coin: GOLD, sweep: RED, draw: RED };
/** 화면이 쿵 하는 외침 */
const HEAVY = new Set(['kai', 'fanpi', 'joker', 'rev', 'allin', 'boom', 'bust', 'liar']);

/** 한 순간의 그림 */
function paint(st: Stage, m: Moment, me: string, color: (seat: string) => string) {
  const W = window.innerWidth;
  const from = ptOf(m.from); const to = ptOf(m.to, m.n);
  const hop = (x: string | undefined, d = m.at) => x && st.move(document.querySelector(`${seatId(x)} .seat-avatar`), [{ transform: 'none' }, { transform: 'translateY(-7px) scale(1.1)' }, { transform: 'none' }], 260, d);
  const shake = (e: Element | null, k = 5, d = m.at) => st.move(e, [0, k, -k, k * 0.6, -k * 0.4, 0].map((v) => ({ transform: `translateX(${v}px)` })), 320, d);
  switch (m.cue) {
    case 'roll': {
      const n = m.dice?.length ?? 0;
      const seat = m.seat ? seatId(m.seat) : '';
      // 내 것은 크게 고르는 칸이 먼저, 자리 칸의 작은 주사위도 같이 감춘다
      const big = m.seat === me ? all('.dice-pick .die-face, .yc-dice .die-face') : [];
      const small = m.seat ? all(`${seat} .dice .die-face`) : all('.g-mid .dice-row .die-face');
      const land = big.length === n ? big : small.length === n ? small : [];
      const center = ptOf('mid') ?? { x: W / 2, y: window.innerHeight / 2 };
      for (const list of [big, small]) {
        if (list.length !== n) continue;
        list.forEach((e, i) => { if (!m.held?.[i]) st.move(e, [{ opacity: 0 }, { opacity: 0, offset: 0.98 }, { opacity: 1 }], ROLL_MS + 20 + i * 24, m.at, 'linear'); });
      }
      land.forEach((e, i) => {
        if (m.held?.[i]) return;
        const b = boxOf(e); const c = mid(b);
        const start = m.seat === me ? { x: W / 2 + (i - n / 2) * 18, y: window.innerHeight * 0.96 } : m.seat ? { x: c.x + (center.x - c.x) * 0.45 + i * 8, y: c.y + Math.min(130, Math.abs(center.y - c.y) * 0.7) } : { x: W * 0.5 + (i - n / 2) * 30, y: center.y + 190 };
        st.add(die(mk, m.dice![i], start, b, m.at + i * 24, ROLL_MS));
      });
      // 합 · 족보 · 점수도 멈춘 다음에
      const late = m.seat ? all(`${seat} .dice .val, ${seat} > .crown${m.seat === me ? ', .my-dice .hint b, .yc-cats' : ''}`) : all('.g-mid .target-box > b, .g-mid .target-box > .hint');
      late.forEach((e) => st.move(e, [{ opacity: 0 }, { opacity: 0, offset: 0.95 }, { opacity: 1 }], ROLL_MS + 60, m.at, 'linear'));
      break;
    }
    case 'shake':
      (m.seats ?? []).forEach((x, i) => st.move(document.querySelector(`${seatId(x)} .cup-closed`), [0, -13, 12, -14, 11, -12, 10, -6, 0].map((d, k) => ({ transform: `rotate(${d}deg) translateY(${k % 2 ? -4 : 0}px)` })), 860, m.at + i * 20, 'linear'));
      break;
    case 'open': {
      if (m.seats) { // 가려 둔 주사위를 모두 한꺼번에
        const late = (e: Element | null, d: number) => st.move(e, [{ opacity: 0 }, { opacity: 0, offset: 0.9 }, { opacity: 1 }], d, 0, 'linear');
        m.seats.forEach((x) => {
          const dice = all(`${seatId(x)} .dice .die-face`);
          dice.forEach((e, i) => st.move(e, [{ opacity: 0, transform: 'translateY(10px) scale(.3) rotate(-160deg)' }, { opacity: 1, transform: 'translateY(-5px) scale(1.3) rotate(12deg)', offset: 0.6 }, { opacity: 1, transform: 'none' }], 380, m.at + i * 26));
          if (dice[0]) { const p = mid(boxOf(dice[Math.floor((dice.length - 1) / 2)])); st.add(ring(p, color(x), m.at + 60, 42)); st.add(burst(p, [color(x), '#ffe066', '#fff'], 10, m.at + 60, 52)); }
          all(`${seatId(x)} .dice .val, ${seatId(x)} .said`).forEach((e) => late(e, m.at + 330));
        });
        all('.seat > .crown, .crown, .result-line').forEach((e) => late(e, m.at + 420));
        break;
      }
      const c = m.seat ? document.querySelector(`${seatId(m.seat)} .cup-open`) : null;
      st.move(c, [{ opacity: 0, transform: 'translateY(6px) scale(.5)' }, { opacity: 1, transform: 'scale(1.18)', offset: 0.6 }, { opacity: 1, transform: 'none' }], 300, m.at);
      if (c) { const p = mid(boxOf(c)); st.add(ring(p, '#ffe066', m.at + 40, 34)); st.add(burst(p, ['#ffe066', '#fff'], 8, m.at + 40, 44)); }
      break;
    }
    case 'bid': case 'knock': case 'aim': case 'sticks': case 'hop': hop(m.seat); break;
    case 'coin': hop(m.seat); break;
    case 'chips': case 'push': {
      const list = m.seats ? m.seats.map((x) => ptOf(`@${x}`)) : [from];
      if (!to) break;
      list.forEach((f, k) => { if (f) for (let i = 0; i < (m.n ?? 1); i++) st.add(flyChip(mk, f, to, m.at + k * 40 + i * (m.cue === 'push' ? 22 : 45), 380, i + k)); });
      if (m.cue === 'push') { st.add(ring(to, '#ffd43b', m.at + 400, 60)); st.move(one('.sp-pot'), [{ transform: 'none' }, { transform: 'scale(1.14)' }, { transform: 'none' }], 300, m.at + 380); }
      break;
    }
    case 'shuffle': {
      if (!to) break;
      const small = m.loud === 1; const k = small ? 6 : 12;
      for (let i = 0; i < k; i++) { // 두 뭉치가 번갈아 가운데로
        const s = i % 2 ? 1 : -1; const w = small ? 26 : 44;
        st.add(flyCard(mk, { x: to.x + s * w * 1.5, y: to.y + 6 }, { x: to.x + s * 2, y: to.y - i * 1.2 }, { at: m.at + i * (small ? 26 : 32), ms: 150 + (k - i) * (small ? 14 : 30), w, tilt: s * 0.03 }));
      }
      break;
    }
    case 'deal': {
      const list = m.seats ?? []; const rounds = Math.min(3, m.n ?? 1);
      for (let r = 0; r < rounds; r++) list.forEach((x, i) => { const p = ptOf(`@${x}`); if (from && p) st.add(flyCard(mk, from, p, { at: m.at + r * 130 + i * 34, ms: 260, w: 34, endW: 24, fade: true })); });
      // 내 손패는 한 장씩 들어온다 (이미 있던 카드는 두고, 한 장만 받을 때는 끝 장만)
      if (list.includes(me)) {
        const mine = all('.oc-hand .card, .bj-mine-hands .card');
        const fresh = (m.n ?? 1) === 1 ? mine.slice(-1) : mine;
        fresh.forEach((e, i) => st.move(e, [{ opacity: 0, transform: 'translateY(-90px) rotate(-14deg) scale(.8)' }, { opacity: 1, transform: 'none' }], 260, m.at + 120 + i * Math.min(45, 360 / fresh.length)));
      }
      break;
    }
    case 'draw': {
      if (!from || !to) break;
      for (let i = 0; i < (m.n ?? 1); i++) st.add(flyCard(mk, from, to, { at: m.at + i * 75, ms: 300, w: 42, endW: 28, fade: true }));
      if (m.to === 'dealer') { const c = all('.dealer .cards .card'); st.move(c[c.length - 1], [{ opacity: 0, transform: 'translateX(40px) rotate(12deg)' }, { opacity: 1, transform: 'none' }], 260, m.at + 120); }
      break;
    }
    case 'place': {
      if (!from) break;
      const board = m.to?.startsWith('#') ? one('.sv-slot.just') : null;
      const pile = board ? [board] : all('.g-pile .card').length ? all('.g-pile .card') : all('.df-table .cards .card');
      const n = m.cards?.length ?? m.n ?? 1;
      for (let i = 0; i < Math.min(5, n); i++) {
        const e = pile[pile.length - n + i] ?? pile[pile.length - 1]; const b = e ? boxOf(e) : null; const p = b ? mid(b) : to;
        if (!p) continue;
        st.add(flyCard(mk, from, p, { at: m.at + i * 45, ms: LAND_MS, w: 34, endW: b && !board ? b.w : 36, face: m.cards?.[i], tilt: 0 }));
        if (e && m.cards) st.appear(e, m.at + i * 45 + LAND_MS - 20, board ? 'scale(1.7)' : 'scale(1.16)');
        if (i === n - 1 || i === 4) st.add(ring(p, n >= 3 ? '#ffd43b' : 'rgba(255,255,255,.8)', m.at + i * 45 + LAND_MS, n >= 3 ? 80 : 40));
      }
      if (n >= 3) shake(one('.g-mid'), 4, m.at + LAND_MS + n * 40);
      break;
    }
    case 'flip': {
      const list = m.to?.startsWith('#') ? [all('.hd-board > *')[m.n ?? 0]] : m.to === 'dealer' ? all('.dealer .cards .card').slice(1, 2)
        : m.seats ? m.seats.flatMap((x) => all(`${seatId(x)} .dice .card`)) : all('.lc-reveal .card');
      list.forEach((e, i) => st.move(e, [{ transform: 'perspective(300px) rotateY(92deg) scale(1.1)', opacity: 0 }, { transform: 'perspective(300px) rotateY(60deg) scale(1.14)', opacity: 1, offset: 0.3 }, { transform: 'none', opacity: 1 }], 300, m.at + (m.seats ? (i % 5) * 60 : i * 70)));
      if (list[0] && m.to?.startsWith('#')) st.add(ring(mid(boxOf(list[0])), '#ffe066', m.at + 200, 46));
      // 거짓말인지 아닌지는 카드가 뒤집힌 다음에
      if (m.to === 'mid') st.move(one('.lc-reveal > b'), [{ opacity: 0 }, { opacity: 0, offset: 0.95 }, { opacity: 1 }], m.at + 420, 0, 'linear');
      if (m.seats) m.seats.forEach((x) => all(`${seatId(x)} .said, ${seatId(x)} > .crown`).forEach((e) => st.move(e, [{ opacity: 0 }, { opacity: 0, offset: 0.9 }, { opacity: 1 }], m.at + 560, 0, 'linear')));
      break;
    }
    case 'fold': if (from && to) { for (let i = 0; i < 2; i++) st.add(flyCard(mk, from, { x: from.x + (to.x - from.x) * 0.5, y: from.y + (to.y - from.y) * 0.5 }, { at: m.at + i * 50, ms: 360, w: 28, fade: true })); } break;
    case 'pair': {
      if (!from || !to) break;
      (m.cards ?? []).forEach((c, i) => st.add(flyCard(mk, from, { x: to.x + (i - ((m.cards?.length ?? 1) - 1) / 2) * 20, y: to.y }, { at: m.at + i * 55, ms: 340, w: 32, endW: 40, face: c, fade: true, tilt: (i - 1) * 0.1 })));
      st.add(burst(to, ['#69db7c', '#ffe066', '#fff'], 12, m.at + 260, 62));
      break;
    }
    case 'sweep': if (from && to) for (let i = 0; i < Math.min(6, m.n ?? 3); i++) st.add(flyCard(mk, { x: from.x + (i - 2) * 12, y: from.y }, to, { at: m.at + i * 40, ms: 380, w: 40, endW: 24, fade: true })); break;
    case 'strike': {
      const f = m.seat ? ptOf(`@${m.seat}`) : null;
      if (f && to) { st.add(slash(f, to, '#ff6b6b', m.at)); st.add(burst(to, ['#ff6b6b', '#ffd43b', '#fff'], 14, m.at + 150, 66)); }
      if (m.to?.startsWith('@')) shake(document.querySelector(seatId(m.to.slice(1))), 6, m.at + 150);
      break;
    }
    case 'block': if (to) { st.add(ring(to, '#74c0fc', m.at, 80)); st.add(ring(to, '#fff', m.at + 90, 60)); st.add(burst(to, ['#74c0fc', '#fff'], 12, m.at, 70)); } break;
    case 'bust': if (to) { st.add(burst(to, ['#adb5bd', '#fff', '#868e96'], 14, m.at, 76, true)); shake(m.to === 'dealer' ? one('.dealer') : m.seat ? document.querySelector(seatId(m.seat)) : null); } break;
    case 'out': { hop(m.seat); const p = m.seat ? ptOf(`@${m.seat}`) : null; if (p) st.add(burst(p, ['#ffe066', '#69db7c', '#74c0fc', '#ff8787'], 18, m.at, 74)); break; }
    case 'last': shake(m.seat ? document.querySelector(seatId(m.seat)) : null, 3); break;
    case 'shout': {
      const p = m.seat ? ptOf(`@${m.seat}`) : null;
      if (p) { st.add(ring(p, color(m.seat!), m.at, 70)); hop(m.seat); }
      if (HEAVY.has(m.shout ?? '')) st.move(document.querySelector('.fit-game'), [[0, 0], [4, -3], [-4, 3], [3, 2], [-2, 0], [0, 0]].map(([x, y]) => ({ transform: `translate(${x}px, ${y}px)` })), 320, m.at + 110);
      if (m.shout === 'joker') { const t = ptOf('pile'); if (p && t) st.add(slash(p, t, '#7048e8', m.at)); }
      if (m.shout === 'allin') { const t = ptOf('pot'); if (t) st.add(burst(t, ['#ffd43b', '#ff922b', '#fff'], 20, m.at + 420, 90)); }
      break;
    }
    default: break;
  }
}

/** 내가 움직여야 하면 남은 시간(초). 욕심 주사위(5초마다) · 미니게임 · 거짓말! 받는 3초는 늘 짧아서 재촉하지 않는다 */
export function turnLeft(state: unknown, me: string, now: number): number | null {
  const st = state as { game: string; phase: string; deadline?: number; log: []; s?: { mode?: string } } | null;
  if (!st || !me || !st.deadline || st.game === 'minigames' || st.phase === 'call' || st.phase === 'final' || (st.game === 'dice' && st.s?.mode === 'greed')) return null;
  return pendingSeats(st).includes(me) ? Math.ceil((st.deadline - now) / 1000) : null;
}

export interface MomentsOpt {
  /** 방에 들어와서 처음 그림이 끝났나 */
  ready: boolean;
  me: string;
  players: Record<string, Player>;
  together: boolean;
  away?: Record<string, boolean>;
  hostSeat?: string;
  /** 인터넷이 이어져 있나 */
  online?: boolean;
  /** 이 화면이 게임의 시작부터 있었다 (폰 하나 모드) */
  fromStart?: boolean;
  /** 내가 움직여야 하는 동안 남은 시간(초). 아니면 null */
  left: number | null;
}

/** state 는 공개 화면 (게임이 아니면 null) */
export function useMoments(state: unknown, now: number, o: MomentsOpt): MomentsNow {
  const stage = useRef<Stage | null>(null);
  stage.current ??= new Stage();
  const st = stage.current;
  const [shout, setShout] = useState<Shout | null>(null);
  const prev = useRef<{ state: unknown; now: number } | null>(o.fromStart ? { state: null, now } : null);
  const awake = useRef(0);
  const count = useRef(0);
  const stops = useRef<(() => void)[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  // 화면을 껐다 켜거나 끊겼다 이어지면, 밀린 일은 틀지 않는다
  useLayoutEffect(() => {
    const on = () => { awake.current = performance.now() + WAKE_MS; };
    document.addEventListener('visibilitychange', on);
    return () => { document.removeEventListener('visibilitychange', on); stops.current.forEach((f) => f()); timers.current.forEach(clearTimeout); st.stop(); };
  }, []);
  useLayoutEffect(() => { if (o.online === false) awake.current = Number.MAX_VALUE; else if (awake.current === Number.MAX_VALUE) awake.current = performance.now() + WAKE_MS; }, [o.online]);

  useLayoutEffect(() => {
    if (!o.ready) return;
    const was = prev.current;
    prev.current = { state, now };
    if (!was || !state || document.visibilityState === 'hidden' || performance.now() < awake.current) return;
    const list = momentsOf(was.state, state, was.now, now);
    if (list.length === 0) return;
    const human = (x: string) => !!o.players[x] && !o.players[x].isNpc && !o.away?.[x];
    const host = o.hostSeat && human(o.hostSeat) ? o.hostSeat : Object.keys(o.players).find(human) ?? '';
    const full = fullFx(); const still = reduced();
    for (const m of list) {
      if (hears(m, o.me, o.together, human, host)) {
        const stop = soundOf(m, m.seat === o.me);
        if (m.loud === 3 || m.cue === 'tension') { stops.current.push(stop); if (stops.current.length > 6) stops.current.shift(); }
      }
      if (m.loud >= 2 && m.seat !== o.me && m.to === `@${o.me}`) buzz([30, 30, 50]);
      if (m.cue === 'shout' && m.seat === o.me) buzz([40, 30, 80]);
      if (full) paint(st, m, o.me, (x) => o.players[x]?.color ?? '#ffe066');
      if (m.tag) { const p = ptOf(m.seat ? `@${m.seat}` : m.to); if (p) st.add(tag(p, m.tag, TAG_COLOR[m.cue] ?? GOLD, m.at + (m.cue === 'draw' || m.cue === 'sweep' ? 160 : 60), window.innerWidth, still)); }
      if (m.cue === 'shout') {
        const key = ++count.current;
        timers.current.push(setTimeout(() => {
          setShout({ key, m, still: !full });
          timers.current.push(setTimeout(() => setShout((s) => (s?.key === key ? null : s)), SHOUT_MS));
        }, m.at));
        if (timers.current.length > 12) timers.current.splice(0, 6);
      }
    }
    st.run();
  }, [state, now, o.ready]);

  // 누르면 바로 끝난다. 누른 단추는 그대로 눌린다.
  // 끝내는 순간 날아오던 카드가 제자리로 옮겨 가서, 손을 뗄 때는 다른 것 위라 안 눌린 것이 되곤 했다 → 누르려던 단추를 기억했다가 대신 눌러 준다
  useLayoutEffect(() => {
    let want: HTMLButtonElement | null = null;
    let at = 0;
    const btn = (e: EventTarget | null) => { const b = (e as Element | null)?.closest?.('button') ?? null; return b && !b.disabled ? b : null; };
    const tap = (e: PointerEvent) => {
      const moving = st.moving;
      const seen = moving ? btn(e.target) : null;
      const shown = seen && Number(getComputedStyle(seen).opacity) > 0.4; // 아직 안 보이는 카드를 누르려던 것은 아니다
      st.stop(); setShout(null); timers.current.forEach(clearTimeout); timers.current = []; stops.current.forEach((f) => f()); stops.current = [];
      want = !moving ? null : shown ? seen : btn(document.elementFromPoint(e.clientX, e.clientY));
      at = performance.now();
    };
    const click = (e: MouseEvent) => {
      const w = want; want = null;
      if (!e.isTrusted || !w || !w.isConnected || w.contains(e.target as Node) || performance.now() - at > 700) return;
      e.preventDefault(); e.stopPropagation();
      w.click();
    };
    const drop = () => { want = null; };
    window.addEventListener('pointerdown', tap, { capture: true, passive: true });
    window.addEventListener('pointercancel', drop, true);
    window.addEventListener('click', click, true);
    return () => { window.removeEventListener('pointerdown', tap, { capture: true }); window.removeEventListener('pointercancel', drop, true); window.removeEventListener('click', click, true); };
  }, []);

  // 내 차례에 3초 남으면 똑 · 딱
  useLayoutEffect(() => {
    if (o.left !== null && o.left > 0 && o.left <= 3 && document.visibilityState !== 'hidden') { tick(o.left); if (o.left === 1) buzz(20); }
  }, [o.left]);

  return { shout, canvas: st.canvas };
}

/** 화면 위 연출. 방 화면 맨 끝에 한 번만 둔다 */
export function MomentLayer(props: { now: MomentsNow; players: Record<string, Player>; names: Record<string, string>; me: string }) {
  const { shout: s, canvas } = props.now;
  const p = s?.m.seat ? props.players[s.m.seat] : undefined;
  return (
    <div class="fx-layer moment-layer" aria-hidden="true">
      <canvas ref={(e) => { canvas.current = e; }} />
      {s && (
        <div key={s.key} class={`shout ${s.m.shout}${s.still ? ' still' : ''}`} style={{ '--ms': `${SHOUT_MS}ms` }}>
          <div class="sh-band">
            {p && <Avatar avatar={p.avatar} size={58} ring={p.color} />}
            <span class="sh-text">
              {p && <small>{s.m.seat === props.me ? '나' : props.names[s.m.seat!] ?? ''}</small>}
              <b>{s.m.word}</b>
              {s.m.sub && <small>{s.m.sub}</small>}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

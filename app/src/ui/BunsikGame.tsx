// 🍢 우당탕 분식집 화면. 셈은 engine/bunsik (내 폰이 굴리는 BunsikRun), 그림은 ui/bunsik/, 규칙과 별은 engine/bunsik.ts.
// 누르면 거기로 달려가서 일을 한다. 부엌은 세로로 10 × 16. 넓은 화면에서는 눕혀서 손님이 왼쪽에 선다 (가로 · 세로만 바꿔 그린다).
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { PRAISE, daysOf, fameOf, goalsOf, praiseOf, starsOf, type BunsikAction, type BunsikView, dayNo } from '../engine/bunsik';
import { DISH, FOOD, H, KITCHENS, MID, TOOL_NAME, W, byHand, canReach, isDish, isFood, mix, sideOf, type Dish, type Food, type Station, type Tool } from '../engine/bunsik/kitchen';
import { askOf } from '../engine/bunsik/bot';
import { BunsikRun } from '../engine/bunsik/run';
import { CAT_RUN, CAT_WALK, SLIDE_WARN, STAR_MS, WISH, dayOf, dishAt, fuseNeed, heatOf, owed, progress, slideAt, slideWay, vipOf, type Why } from '../engine/bunsik/world';
import { iga } from '../engine/josa';
import type { ChatMsg, Player } from '../net/room';
import type { LiveLink, OpenLive } from '../net/live';
import { buzz } from '../sound/sfx';
import * as S from '../sound/miniSound';
import { Avatar, Face } from './Avatar';
import { FinalExtra } from './FinalBoard';
import { GameLabel } from './GameIcon';
import { HelpSheet } from './HelpSheet';
import { fullFx } from './Moments';
import { WinPlate } from './WinShow';
import { LOOKS, cat, colorOf, cook, counter, fallen, guest, gull, label, night, shop, station, surf, text, ticket } from './bunsik/art';
import { box, type G } from './bunsik/food';
import { Pic } from './bunsik/Pic';
import { setClock, untilServer } from './mini/common';
import { Particles } from './mini/particles';
import { isStopped, playNow } from './mini/playClock';
import { Stage, type Pointer } from './mini/Stage';

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`;
const DAY = ['첫째 날', '둘째 날', '셋째 날'];
export const dayName = (st: Pick<BunsikView, 's' | 'round' | 'tour'>): string => (daysOf(st).length > 1 ? DAY[st.round - 1] ?? '' : '오늘');
export function rulesText(st: Pick<BunsikView, 's' | 'tour'>): string[] {
  const shops = daysOf(st); const has = (h: 'cat' | 'dark' | 'slide' | 'star') => shops.some((k) => KITCHENS[k].happen[h]); const all = [...new Set(shops.flatMap((k) => KITCHENS[k].menus.flatMap((m) => [...m])))].filter((d) => d !== 'S') as Dish[];
  return [
    '온 가족이 한편이에요. 이기고 지는 사람 없이, 다 같이 음식을 팔아서 별을 모아요.',
    '부엌의 아무 데나 누르면 내 캐릭터가 달려가서 일을 해요. 할 일을 세 가지까지 미리 눌러 둘 수 있어요. 마루를 누르면 하던 것을 멈춰요.',
    '재료 통을 누르면 집고, 냄비 · 튀김솥 · 도마 · 빙수기를 누르면 넣어요. 다 되면 빈손으로 눌러서 그릇에 담고, 손님을 눌러서 내줘요.',
    '메뉴와 조리대 자리는 할 때마다 달라져요. 오늘의 인기 메뉴 🔥는 반 배 더 비싸게 팔려요.',
    ...all.map((d) => `${DISH[d].emoji} ${DISH[d].name}: ${[...DISH[d].need].map((f) => FOOD[f as Food].name).join(' + ')} → ${TOOL_NAME[DISH[d].tool as 'p']}`),
    `${all.includes('L') ? '떡볶이 냄비에 면을 더 넣으면 라볶이가 돼요. ' : ''}다 된 냄비를 오래 두면 타서, 박박 닦아야 다시 써요.`,
    '김밥 말기 · 빙수 갈기 · 설거지 · 냄비 닦기는 둘이 붙으면 두 배로 빨라요.',
    '손님을 오래 안 기다리게 하면 덤으로 팁을 주고, 안 놓치고 이어 가면 팁이 점점 커져요.',
    '👑 먹방 스타는 세 가지를 한꺼번에 시키고, 값을 두 배로 내요.',
    ...(shops.some((k) => KITCHENS[k].wash) ? ['그릇이 다 떨어지면 음식을 못 담아요. 틈틈이 설거지해요.'] : []),
    ...(has('cat') ? ['도둑고양이나 갈매기가 나타나면 누구든 바로 눌러서 쫓아요.'] : []),
    ...(shops.includes('market') ? ['장날에는 부엌이 둘로 갈라져서 건너갈 수 없어요. 가운데 선반에 올려서 건네요. 정전이 되면 두 사람이 두꺼비집으로 달려가요.'] : []),
    ...(has('slide') ? ['바닷가의 파도와 열차의 덜컹은 모두를 한쪽으로 밀어 버려요. 조리대에서 일하거나 기다리는 사람은 안 밀려요. 파도가 지나가면 설거지가 다 돼 있어요.'] : []),
    ...(has('star') ? ['달나라에 떨어진 별똥별을 누르면 주우러 가요. 주우면 끓이던 것이 한꺼번에 다 되고, 손님들이 더 기다려 줘요.'] : []),
  ];
}
const TELL: Record<Why, string> = { full: '손에 음식이 있어요. 먼저 내줘요', raw: '아직 요리하지 않은 재료예요', busy: '지금은 그 재료를 못 넣어요', need: '재료를 먼저 넣어요', bowl: '깨끗한 그릇이 없어요! 설거지!', none: '선반이 비어 있어요', clean: '씻을 그릇이 없어요', reach: '건너갈 수 없어요. 가운데 선반으로 건네요', lots: '세 가지까지만 미리 눌러 둬요', nowant: '아무도 안 시켰어요. 선반에 올려 둬요' };
const OR: Record<Tool, string> = { p: '냄비나 ', f: '튀김솥이나 ', c: '도마나 ', v: '빙수기나 ' };
/** 이 재료를 오늘 어디에 넣나 */
const holds = (menu: Dish[], f: Food): Tool[] => [...new Set(menu.filter((d) => DISH[d].need.includes(f)).map((d) => DISH[d].tool as Tool))];
const holdText = (l: Tool[]): string => l.map((t, i) => (i < l.length - 1 ? OR[t] : TOOL_NAME[t])).join('');

interface Hud { left: number; money: number; big: string; note: string; bad: boolean; live: boolean; h: string; job: string; ask: string; bring: boolean; closing: boolean }
const HUD0: Hud = { left: 0, money: 0, big: '', note: '', bad: false, live: false, h: '', job: '', ask: '', bring: false, closing: false };
const SEC = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const Stars = (p: { n: number; big?: boolean }) => <span class={`bs-stars${p.big ? ' big' : ''}`} role="img" aria-label={`별 ${p.n}개`}>{[0, 1, 2].map((i) => <i key={i} class={i < p.n ? 'on' : ''} style={{ '--i': i }}>★</i>)}</span>;

export function BunsikGame(props: {
  state: BunsikView | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: BunsikAction) => void;
  onAgain: () => void;
  onLobby: () => void;
  /** 화면 시계 (폰 하나 모드 · 미리보기). 없으면 서버 시각 */
  clock?: () => number;
  /** 폰끼리 바로 알리는 길 (온라인만) */
  live?: OpenLive;
}) {
  setClock(props.clock); const st = props.state; const [help, setHelp] = useState(false);
  if (!st || st.game !== 'bunsik') return <div class="center hint">게임을 준비하고 있어요…</div>;
  if (st.phase === 'final') return <TeamBoard {...props} st={st} />;
  if (st.phase === 'wait') return <div class="dice-game fit-game bs"><div class="target-box"><div class="cup">🍢</div><div>자리에 앉으면 가게 문을 열어요</div></div></div>;
  return (
    <div class={`dice-game fit-game bs ${st.k}`}>
      <Shop key={`${dayNo(st)}`} {...props} st={st} onHelp={() => setHelp(true)} />
      {st.phase === 'result' && <Closed {...props} st={st} />}
      {help && <HelpSheet title="🍢 우당탕 분식집" lines={rulesText(st)} onClose={() => setHelp(false)} />}
    </div>
  );
}
type P = Parameters<typeof BunsikGame>[0] & { st: BunsikView };

/** 하루가 끝났을 때: 별과 매출 */
function Closed({ st }: P) {
  const d = st.days[st.days.length - 1]; if (!d) return null; const next = daysOf(st)[st.round]; const goals = goalsOf(d.k, st.participants.length, st.s, d.seed); const more = goals[d.stars];
  return (
    <div class="kt-result bs-closed" role="status">
      <h2>{KITCHENS[d.k].title}</h2><Stars n={d.stars} big />
      <p class="bs-sum"><b>{won(d.money)}</b></p>
      <ul><li>받은 손님 <b>{d.served}명</b></li><li>놓친 손님 <b>{d.lost}명</b></li><li>가장 길게 이은 손님 <b>{d.best}명</b></li></ul>
      <p class="bs-more">{more ? `${won(more - d.money)}만 더 팔았으면 별이 하나 더!` : '별을 다 모았어요!'}{next && <><br />다음은 <b>{KITCHENS[next].title}</b></>}</p>
      <WinPlate />
    </div>
  );
}
/** 다 끝났을 때: 등수 대신 가게 별과 저마다의 칭찬 */
function TeamBoard(p: P) {
  const { st, players, names, mySeat } = p; const extra = useContext(FinalExtra); const stars = st.days.reduce((s, d) => s + d.stars, 0); const most = daysOf(st).length * 3; const seats = Object.keys(st.did).filter((x) => players[x]); const pr = praiseOf(st.did, seats); const sum = st.days.reduce((s, d) => s + d.money, 0);
  return (
    <div class="dice-game final fb bs-final">
      <div class="fb-scroll">
        <div class="fb-left">
          <h2 class="fb-title"><GameLabel text="🍢 우당탕 분식집" /> 끝!</h2>
          <div class="bs-fame"><small>우리 가게는</small><b>{fameOf(stars, most)}</b><span>★ {stars}/{most} · {won(sum)}</span></div>
          {st.days.length > 1 && <ul class="bs-days">{st.days.map((d, i) => <li key={i}><span>{KITCHENS[d.k].title}</span><Stars n={d.stars} /><small>{won(d.money)}</small></li>)}</ul>}
          <ol class="ranking bs-praise">{seats.map((x) => { const a = PRAISE[pr[x]?.stat ?? 'walk']; return <li key={x} id={`seat-${x}`} class={x === mySeat ? 'mine' : ''}><Avatar avatar={players[x].avatar} size={40} ring={players[x].color} /><span class="fb-name"><b>{names[x]}{x === mySeat && <span class="me-tag">나</span>}</b><small>{pr[x]?.n ?? 0}{a.unit}</small></span><span class="bs-tag">{a.emoji} {a.title}</span></li>; })}</ol>
        </div>
        {extra && <div class="fb-right">{extra}</div>}
      </div>
      {p.isHost ? <div class="actions fb-act"><button class="btn ghost" onClick={p.onLobby}>대기실로</button><button class="btn primary huge" onClick={p.onAgain}>🔁 한 번 더</button></div> : <p class="hint fb-act">방장이 다음 판을 고르고 있어요</p>}
    </div>
  );
}
/** 재료 + 재료 → 도구 */
function How({ d, size = 26 }: { d: Dish; size?: number }) { const r = DISH[d]; return <span class="bs-how">{r.need ? [...r.need].map((f, i) => <>{i > 0 && <em>+</em>}<Pic h={f} size={size} label={FOOD[f as Food].name} /></>) : <small>식혜 통</small>}{r.tool && <><em>→</em><small>{TOOL_NAME[r.tool]}</small></>}</span>; }

/** 넓은 화면에서 방 위쪽 단추가 오른쪽 위 구석을 얼마나 덮나 */
function headOf(el: HTMLElement | null): { w: number; h: number } { const head = el?.closest('.fit')?.querySelector(':scope > .room-head'); const a = el?.getBoundingClientRect(); const b = head?.getBoundingClientRect(); const c = head?.firstElementChild?.getBoundingClientRect(); if (!a || !b || !c) return { w: 0, h: 0 }; const w = a.right - c.left; const h = b.bottom - a.top; return h > 8 && w > 0 && w < a.width ? { w, h } : { w: 0, h: 0 }; }
/** 부엌을 화면 어디에 얼마나 크게 놓을까 */
export function fitShop(w: number, h: number, head: { w: number; h: number }): { s: number; x0: number; y0: number; wide: boolean } {
  const wide = w > h; const put = (l: number, r: number, t: number, b: number) => { const s = Math.floor(Math.min((w - l - r) / (wide ? H : W), (h - t - b) / (wide ? W : H)) * 4) / 4; return { s, x0: Math.round(l + (w - l - r - s * (wide ? H : W)) / 2), y0: Math.round(t + (h - t - b - s * (wide ? W : H)) / 2), wide }; };
  if (!wide) return put(6, 6, 50, 58); const side = Math.min(196, w * 0.2); if (!head.w) return put(side, 10, 8, 10); const under = put(side, 10, head.h + 8, 10); const beside = put(side, head.w + 10, 8, 10); return under.s > beside.s ? under : beside;
}
const FACES = ['🐸', '🐨', '🐷', '🐵', '🐮', '🐔', '🐹', '🦔', '🐿️', '🐼', '🦁', '🐧', '🐶', '🐱'];

function Shop(p: P & { onHelp: () => void }) {
  const { st, players, names, mySeat: me } = p; const now = useRef(p); now.current = p; const T0 = useRef(playNow() + untilServer(st.goAt)).current; const clock = () => playNow() - T0;
  const link = useRef<LiveLink | null>(null); const run = useRef<BunsikRun>(null as never); run.current ??= new BunsikRun(me, st, { act: (a) => now.current.onAction(a), send: (l) => link.current?.send(l) }, clock()); const R = run.current; const mine = R.mine; const side = mine >= 0 ? sideOf(R.p, mine) : 2; const def = KITCHENS[st.k]; const day = dayOf(R.e); const goals = goalsOf(st.k, st.participants.length, st.s, st.seed); const thiefName = st.k === 'beach' ? '갈매기' : '고양이';
  const V = useRef({ ms: 0, count: 9, big: '', bigAt: -1e9, note: '', noteAt: -1e9, bad: false, shown: 0, s: 30, x0: 0, y0: 0, wide: false, fx: new Particles(fullFx()), dark: 0, tick: 99, closing: false, head: { w: 0, h: 0 }, headAt: -1e9, way: [] as number[], was: [] as number[], pop: new Map<string, number>(), marks: [] as { x: number; y: number; at: number }[], stars: 0, bumpAt: -1e9, warned: -1, surfAt: -1e9, surfWay: 1, tilt: 0, vips: new Set<number>() }).current; const root = useRef<HTMLDivElement>(null); const [hud, setHud] = useState<Hud>(HUD0); const brb = !!players[me]?.brb;
  const big = (t: string) => { V.big = t; V.bigAt = V.ms; }; const note = (t: string, bad = false) => { V.note = t; V.noteAt = V.ms; V.bad = bad; }; const nm = (i: number) => names[st.participants[i]] ?? '누군가';
  useEffect(() => { link.current = p.live?.((seat, line) => R.hear(seat, line, clock())) ?? null; return () => link.current?.stop(); }, []);
  useEffect(() => { R.sync(st, clock()); }, [st]);

  const px = (x: number, y: number): [number, number] => (V.wide ? [V.x0 + y * V.s, V.y0 + x * V.s] : [V.x0 + x * V.s, V.y0 + y * V.s]);
  const at = (id: string): [number, number] => { const s = R.p.at[id]; return s ? px(s.x, id[0] === 'w' ? 2.4 : s.y) : [0, 0]; }; const seat = (i: number, up = 0): [number, number] => { const q = R.spot(i, clock()); const [x, y] = px(q.x, q.y); return [x, y - up * V.s]; };
  /** 고양이가 지금 어디 있나 */
  const kitty = (T: number) => { const k = R.w.cat; if (!k) return null; const to = R.p.at[k.st]; if (!to) return null; const from = to.x > W / 2 ? W + 1.2 : -1.2; const y = to.y + (to.y === MID ? 0.6 : 0.35); const goal = to.x + (to.x > W / 2 ? -0.2 : 0.2); const q = Math.min(1, Math.max(0, (T - k.at) / CAT_WALK)); const sneak = q < 0.35 ? (q / 0.35) * 0.45 : q < 0.6 ? 0.45 : 0.45 + ((q - 0.6) / 0.4) * 0.55; const x = k.off ? (() => { const q0 = Math.min(1, (k.off - k.at) / CAT_WALK); const s0 = q0 < 0.35 ? (q0 / 0.35) * 0.45 : q0 < 0.6 ? 0.45 : 0.45 + ((q0 - 0.6) / 0.4) * 0.55; const xs = from + (goal - from) * s0; return xs + (from - xs) * Math.min(1, (T - k.off) / CAT_RUN); })() : from + (goal - from) * sneak; return { x, y, way: (goal > from ? 1 : -1) * (k.off ? -1 : 1), run: !!k.off, loot: k.got }; };

  const press = (q: Pointer) => {
    if (q.type !== 'down' || mine < 0 || brb || now.current.st.phase !== 'play' || clock() < 0 || isStopped()) return; const [u, v] = [(q.x - V.x0) / V.s, (q.y - V.y0) / V.s]; const [x, y] = V.wide ? [v, u] : [u, v]; if (x < -1.5 || y < -0.5 || x > W + 1.5 || y > H + 0.6) return; const T = clock();
    const k = kitty(T); if (k && !k.run && Math.hypot(k.x - x, k.y - y) < 1.25) { R.press('cat', T); buzz(30); return; } const fs = R.w.star; if (fs && Math.hypot(fs.x - x, fs.y - y) < 1.35) { V.marks.push({ x: q.x, y: q.y, at: V.ms }); S.nudge(); buzz(12); R.press(`@${Math.round(fs.x * 10)}_${Math.round(fs.y * 10)}`, T); return; } V.marks.push({ x: q.x, y: q.y, at: V.ms }); S.nudge(); buzz(8);
    if (y < 4.35) { R.press(`w${Math.max(0, Math.min(R.p.windows - 1, Math.floor(x / (W / R.p.windows))))}`, T); return; }
    let best: Station | null = null; let far = 1.12; for (const s of R.p.list) { if (s.id[0] === 'w') continue; const d = Math.max(Math.abs(s.x - x), Math.abs(s.y - y)); if (d < far) { far = d; best = s; } } R.press(best ? best.id : `@${Math.round(x * 10)}_${Math.round(y * 10)}`, T);
  };
  /** 지금 내 손으로 여기서 무엇을 할 수 있나 */
  const useful = (s: Station, T: number): boolean => {
    if (mine < 0 || (side !== 2 && s.side !== 2 && s.side !== side)) return false; const h = R.w.cooks[mine].h; const k = s.id[0]; const b = R.w.bench[s.id]; if (k === 'z') return R.w.dark > 0; if (k === 'k') return !h && R.w.clean < 1 && R.w.dirty > 0; if (k === 'p' || k === 'f' || byHand(k)) { const heat = heatOf(s.id, b, T); if (isFood(h)) return heat !== 'burnt' && !isDish(b.c) && mix(day.menu, k, b.c, h) !== null && !(h === 'm' && heat !== 'part' && heat !== 'empty' && !R.w.win.some((o) => o && owed(o).includes('L'))); return !h && (heat === 'ready' || heat === 'smoke' || (byHand(k) && heat === 'cooking')); }
    return false;
  };
  const say = () => {
    const l = R.events; if (!l.length) return; R.events = []; const fx = V.fx; fx.full = fullFx(); const s = V.s;
    for (const e of l) { const my = 's' in e && e.s === mine; switch (e.k) {
      case 'grab': case 'take': if (my) { S.pickUp(); buzz(12); } break; case 'drop': case 'bin': if (my) S.pack(); break;
      case 'put': { const [x, y] = at(e.to); if (my) { if (e.to[0] === 's') S.putBox(false); else S.plop(0); buzz(12); } fx.burst(x, y - s * 0.2, ['#fff', '#ffe066'], 6, s * 2, { size: s * 0.08, ms: 340 }); break; }
      case 'boil': { const [x, y] = at(e.to); S.slosh(); fx.ring(x, y, '#ffd43b', s * 0.9); fx.text(x, y - s, e.to[0] === 'c' ? '말자!' : e.to[0] === 'v' ? '돌리자!' : e.to[0] === 'f' ? '치이익!' : '보글보글!', '#fff3bf', s * 0.5); break; }
      case 'rolled': { const [x, y] = at(e.to); S.stitch(3); fx.text(x, y - s, e.h === 'B' ? '사각사각 완성!' : '돌돌 완성!', '#8ce99a', s * 0.5); break; }
      case 'washed': { const [x, y] = at(e.to); S.starUp(2); fx.burst(x, y, ['#d0ebff', '#fff'], 9, s * 2.4, { size: s * 0.12, ms: 480 }); break; }
      case 'scrubbed': { const [x, y] = at(e.to); S.good(3); fx.text(x, y - s, '반짝!', '#a5d8ff', s * 0.55); break; }
      case 'come': { S.hop(); V.pop.set(e.to, V.ms); const o = R.w.win[Number(e.to.slice(1))]; if (o && vipOf(R.e, o) && !V.vips.has(o.i)) { V.vips.add(o.i); S.ding(); big('먹방 스타다!'); note('👑 세 가지를 다 내주면 값이 두 배!'); } break; }
      case 'leave': { const [x, y] = at(e.to); S.giveUp(); fx.text(x, y, '그냥 갈래요…', '#ffa8a8', s * 0.5, 1_300); note('💨 손님이 기다리다 갔어요', true); break; }
      case 'serve': { const [x, y] = at(e.to); V.bumpAt = V.ms; if (e.full) { S.ding(); S.good(Math.min(10, R.w.combo)); fx.text(x, y, `+${won(e.won + e.tip)}`, '#ffe066', s * 0.72, 1_100); fx.burst(x, y, ['#ffd43b', '#ff8787', '#8ce99a', '#fff'], 18, s * 5, { size: s * 0.13, ms: 700, gravity: s * 5 }); if (R.w.combo >= 3) note(`🔥 ${R.w.combo}명째 안 놓쳤어요!`); if (my) buzz([20, 30, 40]); } else { S.gotIt(); fx.text(x, y, `+${won(e.won)}`, '#fff', s * 0.5); if (my) buzz(20); } break; }
      case 'no': if (my) { S.bad(); buzz(40); note(TELL[e.why], true); } break;
      case 'cat': S.boing(); big(`${thiefName}다!`); note(`${thiefName}를 눌러서 쫓아요!`, true); break; case 'shoo': { const k = kitty(clock()); const [x, y] = k ? px(k.x, k.y) : at(e.to); S.flickOff(); fx.text(x, y - s * 0.8, '훠이!', '#ffe066', s * 0.8); note(my ? `${thiefName}를 쫓았어요! +500원` : `${iga(nm(e.s))} ${thiefName}를 쫓았어요!`); break; }
      case 'steal': { const [x, y] = at(e.to); S.munch(0, 1); fx.text(x, y - s, '냠!', '#ffa8a8', s * 0.7); note(`${thiefName}가 물고 달아났어요!`, true); break; }
      case 'rush': S.rushBell(); big('단체 손님이다!'); note(`「여기 다 ${DISH[e.h as Dish].name} 주세요!」`); break;
      case 'slide': V.surfAt = V.ms; V.surfWay = e.way; buzz([70, 40, 110]); if (st.k === 'beach') { S.plunge(); S.spillOver(); big('촤아아!'); if (e.n > 0) { note(`🌊 파도가 그릇 ${e.n}개를 씻어 줬어요!`); } } else { S.crumble(); fx.quake(s * 0.35); big('덜컹!'); } break;
      case 'star': S.starUp(9); big('별똥별이다!'); note('🌠 얼른 눌러서 주워요!'); break; case 'gone': { const [x, y] = px(e.x, e.y); fx.burst(x, y, ['#ffe066', '#fff'], 8, s * 2, { size: s * 0.1, ms: 420 }); break; }
      case 'wish': { const [x, y] = px(e.x, e.y); S.firework(); S.quiltDone(); buzz([40, 40, 40, 40, 160]); big('소원 성취!'); note(`🌠 ${e.s === mine ? '내가' : iga(nm(e.s))} 주웠어요! 다 익었어요 +${won(WISH)}`); fx.quake(s * 0.2); for (let i = 0; i < 4; i++) fx.burst(x, y, ['#ffe066', '#b197fc', '#fff', '#ff8fab'], 16, s * (4 + i * 3), { size: s * 0.17, ms: 900, gravity: s * 2 }); for (const id of R.p.tools) { const [a, b] = at(id); fx.ring(a, b, '#ffe066', s * 1.2, 520); fx.burst(a, b, ['#ffe066', '#fff'], 10, s * 3, { size: s * 0.12, ms: 600 }); } break; }
      case 'dark': if (!R.p.at.z0) { S.zoom(); big('터널이다!'); note('🚇 깜깜해도 조금만 참아요'); break; } S.fall(); buzz([80, 60, 80]); big('정전!'); note(fuseNeed(R.e) > 1 ? '⚡ 두 사람이 두꺼비집으로!' : '⚡ 두꺼비집을 눌러요!', true); break; case 'light': S.power(); note(R.p.at.z0 ? '💡 불이 다시 들어왔어요' : '☀️ 터널을 빠져나왔어요'); break;
    } }
  };
  const step = (dt: number) => {
    V.ms += dt; const T = clock(); const c = Math.ceil(-T / 1000); if (T < 0 && c <= 3 && c < V.count) { V.count = c; S.count(c); big(String(c)); } else if (T >= 0 && V.count > 0 && T < 1_500) { V.count = 0; S.green(); big('문 열어요!'); buzz(60); }
    if (!isStopped() && st.phase !== 'result') { R.step(Math.max(0, T)); say(); } V.fx.step(dt); V.dark += ((R.w.dark && st.phase === 'play' ? 1 : 0) - V.dark) * Math.min(1, dt / 220); const left = R.e.span - Math.max(0, T); const sec = Math.ceil(left / 1000); if (st.phase === 'play' && sec <= 5 && sec > 0 && sec < V.tick) { V.tick = sec; S.hurry(sec); } if (st.phase === 'play' && left <= 0 && !V.closing) { V.closing = true; S.knock(); big('마지막 손님!'); }
    const sl = R.w.slides; const due = slideAt(R.e, sl) - T; if (st.phase === 'play' && T > 0 && V.warned < sl && due < SLIDE_WARN && due > 200) { V.warned = sl; S.siren(); buzz(40); note(st.k === 'beach' ? '🌊 파도가 와요! 조리대를 붙잡아요!' : '🚃 굽은 길이에요! 조리대를 붙잡아요!', true); }
    const n = starsOf(R.w.money, goals); if (n > V.stars) { V.stars = n; if (T > 500) { S.clear(); big(`별 ${['하나', '둘', '셋'][n - 1]}!`); } }
    if (V.ms - V.shown > 110) {
      V.shown = V.ms; const c0 = mine >= 0 ? R.w.cooks[mine] : null; const todo = askOf(R.e, R.w); const h: Hud = { left: Math.ceil(Math.max(0, left) / 1000) * 1000, money: R.w.money, big: V.ms - V.bigAt < 1_250 ? V.big : '', note: V.ms - V.noteAt < 2_100 ? V.note : '', bad: V.bad, live: T > 0, h: c0?.h ?? '', job: c0?.job ?? '', ask: todo.d, bring: todo.bring, closing: left <= 0 }; setHud((o) => ((Object.keys(h) as (keyof Hud)[]).every((x) => o[x] === h[x]) ? o : h));
    }
  };
  const draw = (g: G, w: number, h: number) => {
    const T = Math.max(0, clock()); if (V.ms - V.headAt > 500) { V.headAt = V.ms; V.head = headOf(root.current); } const f = fitShop(w, h, V.head); if (f.s < 6) return; Object.assign(V, f); const s = V.s; const wide = V.wide; const world = R.w; const live = st.phase === 'play' && T > 0; g.save(); V.fx.jolt(g); const gone = V.ms - V.surfAt;
    if (st.k === 'train' && fullFx()) { const k = gone < 700 ? Math.sin((gone / 700) * Math.PI) * 0.035 * V.surfWay : 0; const r = Math.sin(V.ms / 90) * s * 0.012; g.translate(w / 2, h / 2 + r); g.rotate(k); g.translate(-w / 2, -h / 2); }
    const [bw, bh] = wide ? [H * s, W * s] : [W * s, H * s]; shop(g, LOOKS[st.k], V.x0, V.y0, bw, bh, s, 4.2 * s, wide, V.ms); if (R.p.middle) { const [ax, ay] = px(0, MID - 0.62); const c = 'rgba(110,70,40,.55)'; const a = def.split ? 0 : Math.min(...R.p.list.filter((z) => z.y === MID).map((z) => z.x)) - 0.95; const b = W - 2 * a; if (wide) box(g, ax, ay + a * s, 1.24 * s, b * s, def.split ? 0 : s * 0.3, c); else box(g, ax + a * s, ay, b * s, 1.24 * s, def.split ? 0 : s * 0.3, c); }
    // 손님과 주문표. 손님은 카운터 뒤에 선다
    const slot = W / R.p.windows; const holding = mine >= 0 ? world.cooks[mine].h : ''; world.win.forEach((o, i) => {
      if (!o) return; const x = (i + 0.5) * slot; const q = Math.max(0, Math.min(1, (o.by - T) / (o.by - o.at))); const inn = Math.min(1, (V.ms - (V.pop.get(`w${i}`) ?? -1e9)) / 260); const face = FACES[(o.i * 5 + st.seed) % FACES.length];
      const [gx, gy] = wide ? px(x, 2.92) : px(x, 2.86); guest(g, face, s * 1.18, gx, gy + (1 - inn) * s * 0.8, q, V.ms + i * 300); });
    counter(g, LOOKS[st.k], V.x0, V.y0, bw, bh, s, 4.2 * s, wide); world.win.forEach((o, i) => {
      if (!o) return; const x = (i + 0.5) * slot; const q = Math.max(0, Math.min(1, (o.by - T) / (o.by - o.at))); const inn = Math.min(1, (V.ms - (V.pop.get(`w${i}`) ?? -1e9)) / 260); const hot = isDish(holding) && owed(o).includes(holding); const [tx, ty] = wide ? px(x, 1.45) : px(x, 1.36); const tw = wide ? 2.05 * s : Math.min(3, slot * 0.95) * s; const th = Math.min(wide ? slot * 0.8 : 1.5, 1.5) * s; ticket(g, o.d, o.got, q, tx, ty, tw * (0.6 + 0.4 * inn), th * (0.6 + 0.4 * inn), hot, V.ms, vipOf(R.e, o), day.hot);
    });
    // 조리대
    const size = s * 1.62; for (const z of R.p.list) { if (z.id[0] === 'w') continue; const b = world.bench[z.id]; const [x, y] = px(z.x, z.y); const heat = b ? heatOf(z.id, b, T) : 'empty'; const busy = world.cooks.some((c) => c.job === 'work' && c.q[0] === z.id); const dish = b ? dishAt(R.e, z.id, b) : ''; const q = heat === 'cooking' && !byHand(z.id) ? 1 - (b.d - T) / DISH[(dish || 'T') as Dish].ms : b ? progress(world, z.id, T) : 0; station(g, z, size, x, y, { heat, c: b?.c ?? '', dish, q, clock: V.ms + z.x * 90, glow: live && useful(z, T), dirty: world.dirty, clean: world.clean, dark: world.dark > 0, busy }); }
    // 내가 갈 곳
    if (mine >= 0) world.cooks[mine].q.forEach((id, i) => { if (id[0] === '@') return; const z = R.p.at[id]; if (!z) return; const [x, y] = id[0] === 'w' ? px(z.x, 3.85) : px(z.x, z.y); const [ox, oy] = id[0] === 'w' ? [0, 0] : [-0.62 * s, -0.62 * s]; g.fillStyle = '#fff'; g.beginPath(); g.arc(x + ox, y + oy, s * 0.31, 0, Math.PI * 2); g.fill(); text(g, String(i + 1), x + ox, y + oy + 1, s * 0.4, colorOf(mine), '', 0); });
    // 사람: 아래(앞)에 있는 사람이 나중에
    const folk = world.cooks.map((c, i) => ({ c, i, q: R.spot(i, T) })).map((a) => ({ ...a, at: px(a.q.x, a.q.y) })).sort((a, b) => a.at[1] - b.at[1]); for (const { c, i, q, at: [x, y] } of folk) { const pl = players[st.participants[i]]; if (q.go && Math.abs(x - (V.was[i] ?? x)) > 0.4) V.way[i] = x > V.was[i] ? 1 : -1; V.was[i] = x; cook(g, s * 1.22, x, y - s * 0.12, { i, face: pl?.avatar.face ?? '🙂', acc: pl?.avatar.acc ?? '', go: q.go, way: V.way[i] ?? 1, h: c.h, work: c.job === 'work', wait: c.job === 'wait', me: i === mine, clock: V.ms + i * 137 }); }
    if (T < 5_000) for (const { i, at: [x, y] } of folk) label(g, i === mine ? '나' : nm(i), x, y + s * 0.72, Math.max(12, s * 0.38), w, i === mine ? '#ffe066' : '#fff');
    if (world.star) { const [x, y] = px(world.star.x, world.star.y); fallen(g, s, x, y, 1 - (T - world.star.at) / STAR_MS, V.ms); text(g, '줍기!', x, y + s * 1.05, Math.max(13, s * 0.44), '#ffe066'); }
    if (st.k === 'beach' && gone < 1_150) surf(g, V.x0, V.y0, bw, bh, s, gone / 1_150, V.surfWay, !wide ? false : true);
    const soon = slideAt(R.e, world.slides) - T; if (live && soon > 0 && soon < SLIDE_WARN && Math.floor(V.ms / 180) % 3) { const way = slideWay(R.e, world.slides); for (let i = 0; i < 3; i++) { const [x, y] = px(W / 2 + (i - 1) * 2.4, MID - 1.6); g.save(); g.translate(x, y); if (wide) g.rotate(Math.PI / 2); if (way < 0) g.scale(-1, 1); g.globalAlpha = 0.8; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(s * 0.75, 0); g.lineTo(-s * 0.1, -s * 0.72); g.lineTo(-s * 0.1, -s * 0.28); g.lineTo(-s * 0.75, -s * 0.28); g.lineTo(-s * 0.75, s * 0.28); g.lineTo(-s * 0.1, s * 0.28); g.lineTo(-s * 0.1, s * 0.72); g.closePath(); g.fill(); g.restore(); } }
    const k = kitty(T); if (k) { const [x, y] = px(k.x, k.y); (st.k === 'beach' ? gull : cat)(g, s * 1.55, x, y, wide ? 1 : k.way, k.run, k.loot, V.ms); if (!k.run) text(g, '눌러서 쫓기!', x < V.x0 + s * 2 ? V.x0 + s * 2.2 : x > V.x0 + bw - s * 2 ? V.x0 + bw - s * 2.2 : x, y - s * 1.05, Math.max(13, s * 0.42), '#ffe066'); }
    if (V.dark > 0.02) { const l: [number, number, number][] = folk.map(({ i, at: [x, y] }) => [x, y - s * 0.3, s * (i === mine ? 2.5 : 1.25)]); for (const id of R.p.tools) if (!byHand(id) && heatOf(id, world.bench[id], T) !== 'empty') { const [x, y] = at(id); l.push([x, y, s * 1.3]); } const [zx, zy] = R.p.at.z0 ? at('z0') : [0, 0]; if (R.p.at.z0) l.push([zx, zy, s * (1.5 + 0.2 * Math.sin(V.ms / 160))]); night(g, w, h, V.dark, l); if (R.p.at.z0) text(g, `⚡ ${world.cooks.filter((c) => c.job === 'work' && c.q[0] === 'z0').length}/${fuseNeed(R.e)}`, zx, zy - s * 1.05, Math.max(14, s * 0.46), '#ffe066'); }
    V.marks = V.marks.filter((m) => V.ms - m.at < 320); for (const m of V.marks) { const q = (V.ms - m.at) / 320; g.globalAlpha = 1 - q; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(m.x, m.y, 8 + q * 20, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; } V.fx.draw(g); g.restore();
  };
  const bubbles = Object.entries(p.bubbles).filter(([x, m]) => x !== me && m?.text).slice(-2); const top = goals[2]; const h = hud.h; const can = mine >= 0 && !brb; const card = !hud.live && st.phase === 'ready'; // 안내 카드가 떠 있으면 셋 둘 하나는 카드 구석에 (제목을 안 가리게)
  const tip = !can ? (brb ? '🚽 쉬는 동안 NPC가 맡고 있어요' : '👀 다음 날부터 같이 해요') : hud.job === 'work' ? <><b>뚝딱뚝딱!</b> 둘이 하면 두 배로 빨라요</> : hud.job === 'wait' ? <><b>익기를 기다려요.</b> 다른 곳을 눌러도 돼요</> : isFood(h) ? <><Pic h={h} size={34} /><b>{FOOD[h].name}</b> {side !== 2 && !R.p.tools.some((t) => holds(day.menu, h).includes(t[0] as Tool) && canReach(R.p, mine, t)) ? '가운데 선반에 올려서 건네요' : `${holdText(holds(day.menu, h))}에 넣어요`}</> : isDish(h) ? <><Pic h={h} size={34} /><b>{DISH[h].name}</b> {side === 1 ? '가운데 선반에 올려서 건네요' : '손님에게 가져다줘요'}</> : isDish(hud.ask) && hud.bring ? <><Pic h={hud.ask} size={34} /><b>{DISH[hud.ask].name}</b> 다 됐어요! 빈손으로 눌러서 담아요</> : isDish(hud.ask) ? <><small>급한 주문</small><Pic h={hud.ask} size={34} /><How d={hud.ask} /></> : <>다음 손님을 기다려요</>;
  return (
    <div class="bs-root" ref={root}>
      <Stage label="분식집 부엌. 누른 곳으로 달려가서 일해요" class="bunsik" step={step} draw={draw} onPointer={press} />
      <div class="bs-top">
        <div class={`bs-time${hud.live && hud.left <= 15_000 ? ' hot' : ''}`} role="timer">{hud.closing ? '마감' : SEC(hud.left)}</div>
        <div class="bs-goal" role="img" aria-label={`매출 ${won(hud.money)}, 별 셋은 ${won(top)}`}><i style={{ width: `${Math.min(100, (hud.money / top) * 100)}%` }} />{goals.map((x, i) => <span key={i} class={hud.money >= x ? 'on' : ''} style={{ left: `${(x / top) * 100}%` }}>★</span>)}<b>{won(hud.money)}</b></div>
        <button class="chip ghost bs-help" onClick={p.onHelp} aria-label="규칙 보기">?</button>
      </div>
      {hud.big && !card && <div class="kt-big bs-big" key={hud.big} aria-live="assertive">{hud.big}</div>}
      {hud.note && <div class={`kt-note bs-note${hud.bad ? '' : ' ok'}`} key={hud.note} role="status">{hud.note}</div>}
      {bubbles.length > 0 && <div class="kt-talk bs-talk">{bubbles.map(([x, m]) => <div key={x}>{players[x] && <Face face={players[x].avatar.face} />} {m.text}</div>)}</div>}
      {card && (
        <div class="bs-card">
          {hud.big && <b class="bs-count" key={hud.big} aria-live="assertive">{hud.big}</b>}<small>{dayName(st)}</small><h2>{def.title}</h2><p>{def.line}</p>
          <ul>{day.menu.map((d) => <li key={d}><Pic h={d} size={40} /><b>{DISH[d].name}{d === day.hot && <em class="bs-best">인기 ×1.5</em>}</b><How d={d} size={30} /></li>)}</ul>
          <p class="bs-role">{side === 2 ? '온 가족이 한편! 누르면 거기로 달려가요' : side === 0 ? <>나는 <b>불 쪽</b>! 건네받아 끓이고 손님에게 내줘요</> : <>나는 <b>재료 쪽</b>! 선반에 올려서 건네줘요</>}</p>
        </div>
      )}
      {st.phase !== 'result' && <div class="bs-hand">{tip}</div>}
    </div>
  );
}

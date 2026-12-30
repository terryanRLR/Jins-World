// 🪢 줄다리기 화면. 셈은 engine/mini/tug.ts, 소리는 sound/tugSound.ts, 그림은 tugArt.ts.
// 박자는 이 폰의 시계로 재고, 묶음(두 「영차」)마다 맞힌 정도만 심판에게 보낸다. 줄은 심판의 답이 올 때까지 같은 셈으로 미리 그린다.
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  type Rope, type Side, type Tug, type TugEvent, type TugRun, type TugSong, SIDE_DOT, SIDE_NAME, TUG_SHOW_MS, bearSide, bestOf, guessRope, liftPull, powerOf, sideOf, startPull, stepPull, tapPull, tugSong, tugWinner, winsOf,
} from '../../engine/mini/tug';
import { buzz } from '../../sound/sfx';
import { bullSound, cheerSound, leadTug, pullSound, slipSound } from '../../sound/tugSound';
import * as S from '../../sound/miniSound';
import type { Conductor } from '../../sound/rhythmSound';
import { Avatar } from '../Avatar';
import { fullFx } from '../Moments';
import type { TableProps } from './Bell';
import { clockNow, useTick, type View } from './common';
import { Particles } from './particles';
import { isStopped, playNow, sinceTouch } from './playClock';
import { Stage, type Pointer } from './Stage';
import { AHEAD, TEAM, drawBack, drawBull, drawLane, drawPuller, drawRope, drawTop, frameTug, label, placeOf, type Frame, type Puller } from './tugArt';

/** 이 폰에서 배운 늦음. 다음 판은 여기서 시작한다 */
let known = 0;
/** 게임 시계가 이만큼 어긋나면 다시 맞춘다 (작은 흔들림은 박자를 밀지 않게 두어 둔다) */
const DRIFT = 140;
interface Fx {
  /** 몇째 판을 하고 있나 · 그 판의 0 이 놀이 시계로 언제인가 */
  leg: number; base: number; song: TugSong; run: TugRun; con: Conductor;
  t: number; pos: number; rope: Rope | null; press: number; down: Set<number>; bulls: [number, number]; said: number; c: number; say: { text: string; c: string; at: number } | null; f: Frame | null; boom: number;
}
const BEAR: Puller = { id: '~bear', face: '🐻', acc: '', bg: '#f3c79b', me: false, bear: true };

export function TugGame(p: TableProps) {
  const { st, me } = p; const g = st.tug; const lv = st.s.level; const mySide = sideOf(g, me) as Side; const now = useRef(p); now.current = p;
  const clock = () => clockNow() - now.current.st.goAt - now.current.st.tug.at;
  const R = useRef<Fx>(null as never); const [, draw] = useState(0); const redraw = () => draw((x) => x + 1);
  const ps = useRef<Particles>(null as never); ps.current ??= new Particles(fullFx());
  const open = (): Fx => { const t = clock(); const G = now.current.st.tug; const song = tugSong(st.seed, G.leg, lv, st.bd); return { leg: G.leg, base: playNow() - t, song, run: startPull(song, Math.max(0, t), known), con: leadTug(song), t, pos: R.current?.pos ?? G.pos, rope: null, press: 0, down: new Set(), bulls: [0, 0], said: R.current?.said ?? G.wins.length, c: G.c, say: null, f: R.current?.f ?? null, boom: 0 }; };
  R.current ??= open(); const act = useRef(p.onAction); act.current = p.onAction;

  const at = () => { const f = R.current.f; return f ? { x: f.hx, y: f.ly - f.kn * 2.2, r: f.kn } : null; };
  const word = (s: string, c: string, z = 1) => { const m = at(); if (m) ps.current.text(m.x + m.r * 1.6, m.y, s, c, m.r * z, 520); };
  const show = (e: TugEvent) => {
    const q = R.current; const m = at();
    if (e.type === 'hit') {
      const late = e.off > 0; pullSound(e.q, e.combo); buzz(e.q >= 8 ? 18 : 9); if (m) { ps.current.ring(m.x, m.y + m.r * 2.2, e.q >= 8 ? '#ffd43b' : '#8ce99a', m.r * (e.q >= 8 ? 2.4 : 1.7), 340); ps.current.burst(m.x, m.y + m.r * 2.2, ['#ffe066', '#ffffff', '#ff8787'], e.q >= 8 ? 12 : 5, 170, { size: m.r * 0.18, ms: 420, gravity: 240 }); }
      word(e.q >= 8 ? '딱!' : e.q >= 5 ? '좋아!' : e.off === 999 ? '떼요!' : late ? '늦어요' : '빨라요', e.q >= 8 ? '#ffe066' : e.q >= 5 ? '#8ce99a' : '#c3fae8', e.q >= 8 ? 1.15 : 0.95); if (e.combo > 0 && e.combo % 10 === 0) q.say = { text: `${e.combo}번 연속!`, c: '#ff922b', at: q.t }; redraw();
    } else if (e.type === 'grab') { pullSound(e.q, 0); buzz(12); word('꾸욱…', '#ffd8a8'); }
    else if (e.type === 'roll') { pullSound(4, 0); buzz(6); q.press = 1; if (m) ps.current.burst(m.x, m.y + m.r * 2.2, ['#ffd43b', '#ffffff'], 3, 150, { size: m.r * 0.15, ms: 300 }); }
    else if (e.type === 'miss') { if (q.song.notes[e.i].c >= 0) { word('놓쳤어요', '#ced4da', 0.85); redraw(); } }
    else if (e.type === 'slip') { slipSound(); word('미끌!', '#ffa8a8'); redraw(); }
    else if (e.type === 'chunk') act.current({ type: 'pull', l: q.leg, c: e.c, v: e.v });
  };
  const can = () => !isStopped() && !now.current.st.tug.over && now.current.st.tug.leg === R.current.leg && mySide >= 0;
  const raw = (stamp?: number) => playNow() - R.current.base - sinceTouch(stamp);
  const press = (stamp?: number) => { const q = R.current; q.press = 1; if (!can()) return; for (const e of tapPull(q.song, q.run, raw(stamp), lv)) show(e); };
  const lift = (stamp?: number) => { const q = R.current; if (!can()) return; for (const e of liftPull(q.song, q.run, raw(stamp), lv)) show(e); };
  const point = (e: Pointer) => { const q = R.current; const id = e.id ?? 0; if (e.type === 'down') { q.down.add(id); press(e.at); } else if (e.type === 'up' && q.down.delete(id) && q.down.size === 0) lift(e.at); };
  const keys = useRef<(e: KeyboardEvent, on: boolean) => void>(() => {}); keys.current = (e, on) => { if (![' ', 'Enter', 'ArrowDown'].includes(e.key) || (e.target as HTMLElement | null)?.closest?.('input, textarea, button')) return; e.preventDefault(); if (e.repeat) return; if (on) press(e.timeStamp); else lift(e.timeStamp); };
  useEffect(() => { const d = (e: KeyboardEvent) => keys.current(e, true); const u = (e: KeyboardEvent) => keys.current(e, false); window.addEventListener('keydown', d); window.addEventListener('keyup', u); return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', u); }; }, []);

  const step = (dt: number) => {
    const G = now.current.st.tug; let q = R.current; ps.current.step(dt); q.press = Math.max(0, q.press - dt / 190);
    if (G.leg !== q.leg) q = R.current = open(); if (isStopped()) return;
    // 심판이 다음 판의 때를 알려 주면 맞춘다
    let t = playNow() - q.base; const off = clock() - t; if (Math.abs(off) > DRIFT) { q.base -= off; t += off; } const jump = t - q.t > 700; q.t = t;
    if (!G.over) { q.con.pump(t); for (const e of stepPull(q.song, q.run, t, lv)) if (e.type === 'chunk' || !jump) show(e); known = q.run.bias; }
    const resting = t < -500 || G.over; const r = resting ? null : guessRope(G, q.song, q.run, me, t - q.run.bias, st.bd, st.tw); q.rope = r;
    const to = resting && G.wins.length ? G.endPos : r?.pos ?? 0; q.pos += (to - q.pos) * Math.min(1, dt / (resting ? 260 : 190));
    // 한 판이 끝났다
    if (G.wins.length > q.said) { q.said = G.wins.length; const w = G.wins[G.wins.length - 1]; cheerSound(w === mySide); buzz(w === mySide ? [40, 40, 120] : 80); q.boom = G.over ? 9 : 4; ps.current.quake(5); redraw(); }
    if (q.boom > 0 && q.f && resting) { const every = 330; const k = Math.floor((TUG_SHOW_MS + t) / every); if (k !== Math.floor((TUG_SHOW_MS + t - dt) / every)) { q.boom--; const w = G.wins[G.wins.length - 1]; const f = q.f; const x = w === 0 ? f.w * (0.08 + Math.random() * 0.4) : f.w * (0.52 + Math.random() * 0.4); ps.current.burst(x, f.sh * (0.14 + Math.random() * 0.34), ['#ffe066', '#ff8787', '#74c0fc', '#8ce99a', '#ffffff'], 24, 230, { size: 4, ms: 900, gravity: 190 }); if (G.over) S.firework(); } }
    // 황소가 나왔다
    const b = r?.bull ?? [0, 0]; for (const s of [0, 1] as const) { if (b[s] > 0 && q.bulls[s] === 0 && !jump) { bullSound(s === mySide); ps.current.quake(6); q.say = { text: `${SIDE_NAME[s]} 황소 힘!`, c: '#ffe066', at: t }; if (s === mySide) buzz([30, 30, 80]); } q.bulls[s] = b[s]; }
    if (G.c !== q.c) { q.c = G.c; const team = G.sides[mySide] ?? []; if (G.c > 0 && team.length > 1 && team.every((x) => (G.got[x] ?? 0) >= 7)) q.say = { text: '한마음!', c: '#8ce99a', at: t }; }
  };

  const men = (s: Side): Puller[] => { const l = now.current.st.tug.sides[s].map((x): Puller => { const a = now.current.players[x]?.avatar; return { id: x, face: a?.face ?? '🙂', acc: a?.acc ?? '', bg: a?.bg ?? '#ffe8cc', me: x === me }; }); return bearSide(now.current.st.tug) === s ? [...l, BEAR] : l; };
  const paint = (c: CanvasRenderingContext2D, w: number, h: number) => {
    const q = R.current; const G = now.current.st.tug; const t = q.t; const teams = [men(0), men(1)] as const; const n = Math.max(teams[0].length, teams[1].length); const f = frameTug(w, h, n); q.f = f; const wall = playNow();
    c.save(); ps.current.jolt(c); drawBack(c, f, st.bd);
    const resting = (t < -500 && G.wins.length > 0) || G.over; const won = resting ? G.wins[G.wins.length - 1] : -1; const since = resting ? (G.over ? 9e9 : TUG_SHOW_MS + t) : 0; const u = G.over ? 1 : Math.min(1, since / 420);
    // 영 하면 몸을 앞으로, 차 하면 뒤로
    let k = -1; for (let i = 0; i < q.song.calls.length && q.song.calls[i].t <= t; i++) k = i; const call = k >= 0 ? q.song.calls[k] : null; const age = call ? t - call.t : 9e9; const heave = resting || !call || call.mode === 0 ? 0 : call.word === '차' ? Math.max(0, 1 - Math.max(0, age - 130) / 420) * Math.min(1, age / 70) : 0;
    const bull = q.rope?.bull ?? [0, 0]; for (const s of [0, 1] as const) if (bull[s] > 0) drawBull(c, f, s, 1, wall);
    const mineHeave = Math.max(q.press, q.run.hold ? 1 : 0); const one = (s: Side, i: number, back: boolean) => { const m = teams[s][i]; const N = G.sides[s]; const quality = m.bear ? N.reduce((a, x) => a + (G.got[x] ?? 6), 0) / Math.max(1, N.length) : G.got[m.id] ?? 6; drawPuller(c, f, m, s, placeOf(f, s, i, teams[s].length, q.pos), back, i, { heave: m.me ? Math.max(mineHeave, heave * 0.4) : heave, win: won === s ? u : 0, fall: won >= 0 && won !== s ? Math.min(1, u * (0.75 + 0.25 * ((i * 7) % 3) / 2)) : 0, t: wall, q: quality }); };
    for (const s of [0, 1] as const) for (let i = teams[s].length - 1; i >= 0; i--) if (i % 2) one(s, i, true);
    drawRope(c, f, q.pos, heave, wall, false); for (const s of [0, 1] as const) for (let i = teams[s].length - 1; i >= 0; i--) if (i % 2 === 0) one(s, i, false);
    for (const s of [0, 1] as const) drawTop(c, f, s, { mine: s === mySide, gi: q.rope?.gi[s] ?? 0, bull: bull[s], t: wall });
    // 큰 글자
    const big = Math.min(w * 0.13, f.sh * 0.17, 54); const cy = f.sh * 0.36;
    if (resting) { const z = u < 1 ? 0.6 + 0.4 * u : 1; label(c, w / 2, cy, G.over ? `${SIDE_NAME[won as Side]} 승리!` : `${SIDE_NAME[won as Side]}이 한 판!`, big * z, won === 0 ? TEAM[0].soft : '#fff'); label(c, w / 2, cy + big * 0.92, `${winsOf(G, 0)} : ${winsOf(G, 1)}`, big * 0.62, '#ffe066'); }
    else if (t < 0 || !call) label(c, w / 2, cy, G.leg === 0 ? '준비…' : `${G.leg + 1}번째 판!`, big * 0.8, '#fff');
    else if (q.say && t - q.say.at < 950) { const m = (t - q.say.at) / 950; label(c, w / 2, cy, q.say.text, big * 0.8 * (m < 0.15 ? 0.6 + m * 2.7 : 1), q.say.c); }
    else { const pop = call.word === '차' ? 1.12 + 0.35 * Math.max(0, 1 - age / 160) : 0.85; label(c, w / 2, cy, call.mode === 0 ? (t > q.song.chunks[0].at - 900 ? '시작!' : '준비…') : call.word === '차' ? '차!' : '영~', big * pop, call.mode === 0 ? '#fff' : call.word === '차' ? '#ffe066' : '#fff'); if (call.mode === 1) label(c, w / 2, cy + big * 1.02, '같이 당겨 봐요 (몸풀기)', Math.max(14, big * 0.36), '#b2f2bb'); }
    c.restore();
    let soon = q.run.next; while (soon < q.run.got.length && q.run.got[soon] >= 0) soon++;
    if (!resting) drawLane(c, f, q.song, { t: Math.max(t, -900) - q.run.bias, got: q.run.got, hold: q.run.hold?.i ?? -1, press: Math.max(q.press, q.run.hold ? 1 : 0), ahead: AHEAD[lv], blind: st.tw === 'blind', rolls: q.run.rolls, soon, side: mySide });
    else label(c, w / 2, f.ly, G.over ? (won === mySide ? '우리 편이 이겼어요!' : '잘 버텼어요!') : won === mySide ? '좋아요! 한 판 더!' : '괜찮아요! 다음 판에 힘내요', Math.min(22, w * 0.055), '#fff3bf');
    ps.current.draw(c);
  };

  useTick(250, true); const q = R.current; const left = q.leg === g.leg && !g.over && clock() > 0 ? Math.max(0, Math.ceil((q.song.ms - clock()) / 1000)) : null; const early = g.leg === 0 && clock() < q.song.chunks[0].at;
  return (
    <div class="mini-box full tug">
      <div class="mh"><div class="mh-row"><b class="mh-main">{SIDE_DOT[0]} {winsOf(g, 0)} : {winsOf(g, 1)} {SIDE_DOT[1]} <small>{SIDE_NAME[mySide] ? `나는 ${SIDE_NAME[mySide]}` : ''}{q.run.combo > 2 ? ` · ${q.run.combo}연속` : ''}</small></b><span class="mh-right">{g.over ? '끝!' : left === null ? '곧 시작!' : `${left}초`}</span></div><i class="mh-bar" style={{ transform: `scaleX(${left === null ? (g.over ? 0 : 1) : Math.min(1, (left * 1000) / q.song.ms)})` }} /></div>
      <Stage label={`줄다리기. 매듭이 손에 닿는 순간 아무 데나 눌러요. 지금 ${winsOf(g, 0)} 대 ${winsOf(g, 1)}`} class="tug" step={step} draw={paint} onPointer={point}>
        {early && <span class="mst-tip tug-tip">매듭이 손에 닿는 순간 톡!</span>}
      </Stage>
    </div>
  );
}

/** 소개: 누가 어느 편인가 */
export function TugTeams(p: { st: View; me: string; players: TableProps['players']; names: Record<string, string> }) {
  const g = p.st.tug; const bear = bearSide(g);
  return (
    <div class="tug-teams">
      {([0, 1] as const).map((s) => (
        <div key={s} class={`tug-team s${s}${sideOf(g, p.me) === s ? ' mine' : ''}`}>
          <b>{SIDE_NAME[s]}{sideOf(g, p.me) === s ? ' (우리 편)' : ''}</b>
          <span>{g.sides[s].map((x) => p.players[x] && <i key={x}><Avatar avatar={p.players[x].avatar} size={36} ring={x === p.me ? '#ffd43b' : undefined} /><small>{x === p.me ? '나' : p.names[x] ?? '?'}</small></i>)}{bear === s && <i><em>🐻</em><small>도우미 곰</small></i>}</span>
        </div>
      ))}
    </div>
  );
}
/** 결과: 몇 대 몇 · 편마다 으뜸 장사 */
export function TugScore(p: { g: Tug; names: Record<string, string> }) {
  const w = tugWinner(p.g); return (
    <div class="tug-score"><b>{SIDE_DOT[0]} 청군 {winsOf(p.g, 0)} : {winsOf(p.g, 1)} 백군 {SIDE_DOT[1]}</b>
      <span>{([0, 1] as const).map((s) => { const x = bestOf(p.g, s); return x && <small key={s} class={w === s ? 'won' : ''}>💪 {SIDE_NAME[s]} 으뜸 장사: {p.names[x] ?? '?'}</small>; })}</span></div>
  );
}
export const tugDetail = (g: Tug, x: string): string => { const s = sideOf(g, x); return s < 0 ? '' : `${SIDE_DOT[s as Side]} ${SIDE_NAME[s as Side]} · 힘 ${powerOf(g, x)}`; };
export const tugMark = (g: Tug, x: string): string => { const s = sideOf(g, x); return s < 0 ? '' : SIDE_DOT[s as Side]; };

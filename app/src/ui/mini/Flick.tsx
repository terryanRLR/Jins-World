// ⚫ 알까기 화면. 셈은 engine/mini/flick.ts, 그림은 flickArt.ts, 차례를 넘기는 것은 심판(minigames.ts 의 tickTurn).
// 겨눈 것은 이 폰에만 있다가 「준비 완료」 때 심판에게만 간다. 펼칠 때는 심판이 적어 준 길을 모두의 폰이 똑같이 튼다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { alive, isOut } from '../../engine/mini/battle';
import { HALF, POW_LOW, READY_MS, SR, angleOf, cutTurn, flickMs, flickText, knockText, pegOf, readFlick, readKnock, rollAt, rollOf, sight, sightFar, stonesOf, wayOf, type Flick, type Roll, type Stone } from '../../engine/mini/flick';
import { AIM_GRACE_MS } from '../../engine/mini/siege';
import { buzz, play } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { fullFx } from '../Moments';
import { type BattleProps } from './Battle';
import { untilServer, useTick } from './common';
import { TX, TY, drawArrow, drawFence, drawKnock, drawSight, drawStone, drawTable, label, tableOf, type Table } from './flickArt';
import { Particles } from './particles';
import { Stage, type Pointer } from './Stage';
import { isStopped, playLater, stopLater, type Later } from './playClock';

interface Ev { ms: number; go: () => void }
interface Film { /** 버섯이 마지막으로 눌린 때 */ boing?: number; key: string; clock: number; list: Stone[]; rolls: Roll[][]; drops: Map<number, number>; ev: Ev[]; next: number; rad: number; hp: Record<string, number>; banner: { text: string; at: number; c: string } | null; t: Table | null }
const turnMax = 1.4;

export function FlickGame(p: BattleProps) {
  const { st, me, players, names } = p; const { bt } = st; const lv = st.s.level; const P = st.participants; const now = useRef(p); now.current = p;
  const show = bt.step === 'show'; const dead = isOut(bt, me); const ghost = dead && !(show && bt.out[me] === bt.turn); const resting = !!players[me]?.brb;
  const ps = useRef<Particles>(null as never); ps.current ??= new Particles(fullFx());
  const film = useRef<Film>(null as never); film.current ??= { key: '', clock: 0, list: stonesOf(P, bt.stones), rolls: [], drops: new Map(), ev: [], next: 0, rad: bt.rad, hp: bt.hp, banner: null, t: null };
  const mineOf = (b = bt) => stonesOf(P, b.stones).filter((s) => s.by === me);
  /** 처음에는 가운데 쪽을 겨눈다 */
  const start = (b = bt): Flick => { const m = mineOf(b); const s = m[Math.floor(m.length / 2)] ?? { n: 0, x: 1, y: 0 }; return { n: s.n, a: angleOf(-s.x, -s.y), pow: 55, iron: false }; };
  const [aim, setAimState] = useState<Flick>(() => readFlick(p.myVote) ?? start()); const aimRef = useRef(aim); const [tap, setTapState] = useState(readKnock(p.myVote, bt.rad)); const tapRef = useRef(tap);
  const sent = useRef({ turn: p.myVote ? bt.turn : 0, v: p.myVote ?? '' }); const [, redraw] = useState(0); const ready = !show && sent.current.turn === bt.turn; const touched = useRef(!!p.myVote);
  const pull = useRef<{ x0: number; y0: number; x: number; y: number; on: boolean; tick: number } | null>(null);
  const setAim = (o: Partial<Flick>) => { aimRef.current = { ...aimRef.current, ...o }; touched.current = true; setAimState(aimRef.current); };
  const send = (v: string) => { const q = now.current.st.bt; if (q.step !== 'pick' || (sent.current.turn === q.turn && sent.current.v === v)) return; sent.current = { turn: q.turn, v }; now.current.onAction({ type: 'move', v }); redraw((x) => x + 1); };
  /** 벌써 준비했으면 바꾼 것을 바로 다시 알린다 (모두 준비되면 곧장 튕기기 때문에) */
  const again = () => { if (sent.current.turn === now.current.st.bt.turn && now.current.st.bt.step === 'pick') send(flickText(aimRef.current)); };
  // 새 차례: 알이 움직였으니 다시 가운데를 겨눈다. 힘은 지난번 그대로
  const seen = useRef(bt.turn); useEffect(() => { if (seen.current === bt.turn) return; seen.current = bt.turn; const m = mineOf(); const old = m.find((s) => s.n === aimRef.current.n); const f = start(); aimRef.current = old ? { ...f, n: old.n, a: angleOf(-old.x, -old.y), pow: aimRef.current.pow } : { ...f, pow: aimRef.current.pow }; touched.current = false; setAimState(aimRef.current); tapRef.current = null; setTapState(null); }, [bt.turn]);
  // 준비한 뒤 새로고침한 폰: 심판이 나에게만 알려 준 것으로 되살린다
  useEffect(() => { if (show || !p.myVote || sent.current.turn === bt.turn) return; sent.current = { turn: bt.turn, v: p.myVote }; const f = readFlick(p.myVote); if (f) setAim(f); const k = readKnock(p.myVote, bt.rad); tapRef.current = k; setTapState(k); }, [p.myVote]);
  useEffect(() => { play('beep'); }, []);
  const say = (text: string, c = '#ffe066') => { film.current.banner = { text, at: film.current.clock, c }; };

  /** 알 i 가 펼친 뒤 ms 에 있는 자리 */
  const where = (i: number, ms: number) => {
    const F = film.current; const t = ms - READY_MS; const s = F.list[i]; let r: Roll | null = null; for (const q of F.rolls[i] ?? []) if (q.t0 <= t) r = q; else break; const at = r ? rollAt(r, t, now.current.st.bt.drag || undefined) : { x: s.x, y: s.y, v: 0 }; const d = F.drops.get(i);
    if (d === undefined || t < d) return { ...at, z: 1, d: 0 }; const e = Math.min(1, (t - d) / 460); if (at.x * at.x + at.y * at.y < (F.rad * F.rad) / 3) return { x: at.x * (1 - 0.6 * e), y: at.y * (1 - 0.6 * e), v: 0, z: 1 - 0.7 * e, d: e }; /* 가운데 구멍으로 */ return { x: at.x * (1 + 0.05 * e), y: at.y * (1 + 0.05 * e) + e * e * 7, v: 0, z: 1 - 0.7 * e, d: e };
  };
  // ── 펼치기: 심판이 적어 준 길로 할 일을 차례대로 적는다 ──
  const plan = () => {
    const F = film.current; const q = now.current.st.bt; const list: Ev[] = []; F.list = stonesOf(P, q.stones); F.rolls = F.list.map(() => []); for (const s of q.rolls) { const r = rollOf(s); F.rolls[r.i]?.push(r); } F.drops = new Map(q.drops.map((d) => d.split(':').map(Number) as [number, number])); F.rad = q.rad; F.hp = Object.fromEntries(P.map((x) => [x, (q.hp[x] ?? 0) - (q.fx[x] ?? 0)]));
    const shot = P.some((x) => readFlick(q.moves[x])); const knock = P.some((x) => readKnock(q.moves[x], q.rad));
    if (shot || knock) list.push({ ms: READY_MS, go: () => { if (shot) S.flickOff(); if (knock) { S.knock(); ps.current.quake(2.5); } if (q.moves[me]) buzz(30); } });
    for (const s of q.taps) { const [t, x, y, v] = s.split(':').map(Number); const k = s.split(':')[4]; list.push({ ms: READY_MS + t, go: () => { if (k === 'm') { S.boing(); F.boing = F.clock; } else if (k === 'f') S.cushion(v); else S.clack(v); const T = F.t; if (T) { ps.current.burst(TX(T, x), TY(T, y), ['#ffffff', '#ffe8a3'], 4 + Math.round(v / 12), 60 + v * 1.6, { size: Math.max(2, T.k * 0.8), ms: 300 }); if (v > 60) ps.current.quake(v / 40); } } }); }
    for (const [i, t] of F.drops) { const x = F.list[i].by; list.push({ ms: READY_MS + t, go: () => { S.tumble(); F.hp = { ...F.hp, [x]: Math.max(0, (F.hp[x] ?? 0) - 1) }; const w = where(i, READY_MS + t); const T = F.t; if (T) ps.current.text(TX(T, w.x * 0.86), TY(T, w.y * 0.86), x === me ? '으악!' : '툭!', x === me ? '#ff8787' : '#fff', Math.max(17, T.k * 6), 900); if (x === me) buzz([50, 30, 70]); } }); }
    if (q.cut < q.rad) list.push({ ms: q.len - 1_700, go: () => { S.chop(); F.rad = q.cut; const T = F.t; if (T) for (let a = 0; a < 24; a++) { const w = wayOf(a * 30); ps.current.burst(TX(T, w.x * q.rad), TY(T, w.y * q.rad), ['#cf9440', '#7a4a1e', '#f6d391'], 2, 90, { size: T.k * 1.6, ms: 700, shard: true, gravity: 260 }); } ps.current.quake(3); } });
    const fell = P.filter((x) => q.out[x] === q.turn); const lost = P.filter((x) => (q.fx[x] ?? 0) < 0);
    list.push({ ms: q.len - 1_150, go: () => { F.hp = q.hp; if (fell.length) say(fell.includes(me) ? '이제 훈수꾼이에요!' : `${fell.map((x) => names[x] ?? '?').join(', ')} 훈수꾼으로!`, '#ffd8a8'); else if (!lost.length && shot) say('아무도 안 떨어졌어요', '#fff'); } });
    F.ev = list.sort((a, b) => a.ms - b.ms); F.next = 0;
  };
  const step = (dt: number) => {
    const F = film.current; F.clock += dt; ps.current.step(dt); const q = now.current; const b = q.st.bt; const key = `${b.turn}:${b.step}`; const ms = -untilServer(q.st.phaseAt);
    if (F.key !== key) {
      const first = !F.key; F.key = key;
      if (b.step === 'show') { plan(); while (F.next < F.ev.length && F.ev[F.next].ms < ms - 700) { const e = F.ev[F.next++]; if (e.ms >= b.len - 1_700 && b.cut < b.rad) F.rad = b.cut; } }
      else { F.list = stonesOf(P, b.stones); F.rolls = []; F.drops = new Map(); F.ev = []; F.hp = b.hp; F.rad = b.rad; if (!first && b.turn === cutTurn(q.st.s.level)) say('빨간 테두리가 곧 깎여요!', '#ffa8a8'); }
    }
    if (b.step === 'show') while (F.next < F.ev.length && F.ev[F.next].ms <= ms) F.ev[F.next++].go();
    // 시간이 다 되면 겨누던 그대로 튕긴다 (한 번도 안 겨눴으면 가만히)
    if (b.step === 'pick' && sent.current.turn !== b.turn && touched.current && !isOut(b, me) && !q.players[me]?.brb && P.includes(me) && untilServer(q.st.deadline) - AIM_GRACE_MS <= 60) { pull.current = null; send(flickText(aimRef.current)); S.thud(); }
  };
  const draw = (g: CanvasRenderingContext2D, w: number, h: number) => {
    const F = film.current; const q = now.current.st; const b = q.bt; const T = tableOf(w, h); F.t = T; const full = ps.current.full; const showing = b.step === 'show'; const ms = -untilServer(q.phaseAt); const over = isOut(b, me) && !(showing && b.out[me] === b.turn); const pegs = b.pegs.map(pegOf);
    g.save(); ps.current.jolt(g); drawTable(g, T, F.rad, showing && F.rad === b.cut ? F.rad : Math.min(F.rad, b.cut), F.clock, full, { ice: b.drag > 0, pegs, boing: F.boing === undefined ? 1 : Math.min(1, (F.clock - F.boing) / 420) });
    const all = F.list.map((s, i) => ({ s, i, at: where(i, showing ? ms : -1) })); const a = aimRef.current;
    // 떨어지는 알은 판 아래로
    const look = (o: (typeof all)[number]) => drawStone(g, T, players[o.s.by], { x: o.at.x, y: o.at.y, z: o.at.z, me: o.s.by === me, picked: !showing && !over && o.s.by === me && o.s.n === a.n, iron: showing ? readFlick(b.moves[o.s.by])?.n === o.s.n && !!readFlick(b.moves[o.s.by])?.iron : o.s.by === me && o.s.n === a.n && a.iron, turn: Math.max(-turnMax, Math.min(turnMax, ((o.at.x - o.s.x) / SR) * 0.35)) }, F.clock);
    for (const o of all) if (o.at.z > 0.31) look(o);
    if (!showing && !over) { const s = F.list.find((v) => v.by === me && v.n === a.n); if (s) { const d = wayOf(a.a); const v = sight(F.list, s, a.a, a.pow, sightFar(q.s.level), b); drawSight(g, T, s.x, s.y, d.x, d.y, v, q.s.level !== 'hard'); } }
    drawFence(g, T, F.rad, pegs);
    // 튕기기 바로 전: 모두가 겨눈 쪽을 한꺼번에 보여 준다
    if (showing && ms < READY_MS + 120) { const m = Math.min(1, Math.max(0, ms / 420)); for (const s of F.list) { const f = readFlick(b.moves[s.by]); if (f && f.n === s.n) { const d = wayOf(f.a); drawArrow(g, T, s.x, s.y, d.x, d.y, (4 + f.pow * 0.16) * m, players[s.by]?.color ?? '#fff'); } } }
    if (showing) for (const x of P) { const k = readKnock(b.moves[x], b.rad); if (k && ms < READY_MS + 700) drawKnock(g, T, k.x, k.y, Math.max(0, Math.min(1, (ms - READY_MS + 150) / 850)), players[x]?.avatar.face ?? ''); }
    if (!showing && over && tapRef.current) drawKnock(g, T, tapRef.current.x, tapRef.current.y, 0, '');
    ps.current.draw(g); g.restore();
    const u = pull.current; if (u?.on) { g.strokeStyle = 'rgba(255,224,102,.85)'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(u.x0, u.y0); g.lineTo(u.x, u.y); g.stroke(); g.fillStyle = '#ffe066'; g.beginPath(); g.arc(u.x, u.y, 13, 0, Math.PI * 2); g.fill(); }
    if (F.banner && F.clock - F.banner.at < 1_700) { const m = (F.clock - F.banner.at) / 1_700; g.globalAlpha = Math.min(1, m / 0.08) * Math.min(1, (1 - m) / 0.25); let size = Math.max(17, Math.min(28, w * 0.064)); g.font = `900 ${size}px system-ui, sans-serif`; size *= Math.min(1, (w - 20) / g.measureText(F.banner.text).width); label(g, w / 2, T.cy, F.banner.text, size, F.banner.c); g.globalAlpha = 1; }
  };

  // ── 조작 ── 내 알을 누르고(또는 아무 데나) 뒤로 당긴다. 훈수꾼은 두드릴 곳을 누른다
  const canAim = !show && !dead && !resting; const calm = st.s.hinder === 'off'; const canTap = !show && ghost && !bt.tired[me] && !resting && !calm;
  const point = (q: Pointer, _w: number, h: number) => {
    const T = film.current.t; if (!T) return; const bx = (q.x - T.cx) / T.k; const by = (q.y - T.cy) / T.k;
    if (canTap) { if (q.type === 'move' && !pull.current) return; pull.current = q.type === 'up' ? null : { x0: q.x, y0: q.y, x: q.x, y: q.y, on: false, tick: 0 }; const d = Math.sqrt(bx * bx + by * by); const k = Math.min(1, (bt.rad - 1) / Math.max(1, d)); const at = { x: Math.round(bx * k), y: Math.round(by * k) }; tapRef.current = at; setTapState(at); if (q.type === 'up') { send(knockText(at.x, at.y)); S.knock(); buzz(20); } return; }
    if (!canAim) { pull.current = null; return; }
    if (q.type === 'down') {
      const near = mineOf().map((s) => ({ s, d: Math.sqrt((s.x - bx) ** 2 + (s.y - by) ** 2) })).sort((a, b) => a.d - b.d)[0];
      if (near && near.d < SR * 2.3 && near.s.n !== aimRef.current.n) { setAim({ n: near.s.n, a: angleOf(-near.s.x, -near.s.y) }); S.pickUp(); buzz(10); again(); }
      pull.current = { x0: q.x, y0: q.y, x: q.x, y: q.y, on: false, tick: 0 }; return;
    }
    const u = pull.current; if (!u) return; if (q.type === 'up') { pull.current = null; if (u.on) { S.pickUp(); again(); } return; }
    u.x = q.x; u.y = q.y; const dx = u.x0 - q.x; const dy = u.y0 - q.y; const d = Math.sqrt(dx * dx + dy * dy); if (d < 12) return; u.on = true;
    const a = angleOf(dx, dy); const pow = Math.max(POW_LOW, Math.min(100, Math.round(((d - 8) / Math.max(90, Math.min(160, h * 0.42))) * 100))); if (Math.floor(pow / 10) !== u.tick) { u.tick = Math.floor(pow / 10); S.stretch(pow / 100); buzz(6); } if (a !== aimRef.current.a || pow !== aimRef.current.pow) setAim({ a, pow });
  };
  const canRef = useRef(canAim); canRef.current = canAim; const againRef = useRef(again); againRef.current = again;
  const nudge = (k: 'a' | 'pow', d: number) => { if (!canRef.current) return; const f = aimRef.current; const v = k === 'a' ? (f.a + d + HALF) % HALF : Math.max(POW_LOW, Math.min(100, f.pow + d)); if (v !== f[k]) { setAim({ [k]: v }); S.nudge(); } };
  const rep = useRef<Later | null>(null); const release = () => { if (!rep.current) return; stopLater(rep.current); rep.current = null; againRef.current(); }; useEffect(() => () => { if (rep.current) stopLater(rep.current); }, []);
  const hold = (k: 'a' | 'pow', d: number) => ({ onPointerDown: (e: PointerEvent) => { e.preventDefault(); if (rep.current) stopLater(rep.current); nudge(k, d); let n = 0; const go = () => { nudge(k, d * (++n > 14 ? 3 : 1)); rep.current = playLater(go, 45); }; rep.current = playLater(go, 280); }, onPointerUp: release, onPointerLeave: release, onPointerCancel: release, onContextMenu: (e: Event) => e.preventDefault() });
  const nextStone = (d = 1) => { if (!canRef.current) return; const m = stonesOf(P, now.current.st.bt.stones).filter((s) => s.by === me); if (m.length < 2) return; const s = m[(m.findIndex((v) => v.n === aimRef.current.n) + d + m.length) % m.length]; setAim({ n: s.n, a: angleOf(-s.x, -s.y) }); S.pickUp(); buzz(10); again(); };
  const heavy = () => { if (!canRef.current || now.current.st.bt.iron[me]) return; setAim({ iron: !aimRef.current.iron }); S.land(); buzz(15); again(); };
  const fire = () => { if (!canRef.current) return; send(flickText(aimRef.current)); S.shieldOn(); buzz([20, 30, 20]); };
  const keys = useRef({ nudge, nextStone, heavy, fire }); keys.current = { nudge, nextStone, heavy, fire };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isStopped() || (e.target as HTMLElement | null)?.closest?.('input, textarea') || !canRef.current) return; const k = keys.current; const d = e.shiftKey ? 10 : 2;
      if (e.key === 'ArrowLeft') k.nudge('a', -d); else if (e.key === 'ArrowRight') k.nudge('a', d); else if (e.key === 'ArrowUp') k.nudge('pow', d / 2); else if (e.key === 'ArrowDown') k.nudge('pow', -d / 2); else if (e.key === 'Tab') k.nextStone(e.shiftKey ? -1 : 1); else if (e.key === 'i') k.heavy(); else if (e.key === ' ' || e.key === 'Enter') { if (!e.repeat) k.fire(); } else return; e.preventDefault();
    };
    const up = (e: KeyboardEvent) => { if (e.key.startsWith('Arrow')) againRef.current(); }; window.addEventListener('keydown', down); window.addEventListener('keyup', up); return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  useTick(200, true); const left = Math.max(0, untilServer(st.deadline) - AIM_GRACE_MS); const sec = Math.ceil(left / 1000); useEffect(() => { if (!show && !ready && !ghost && sec <= 3 && sec > 0) S.hurry(sec); }, [sec, show]);
  const L = alive(bt, P); const n = L.filter((x) => st.voted[x]).length; const told = show && -untilServer(st.phaseAt) > bt.len - 1_150; const hp = show && !told ? (bt.hp[me] ?? 0) - (bt.fx[me] ?? 0) : bt.hp[me] ?? 0; const lost = -(bt.fx[me] ?? 0);
  const line = show ? (!told ? (Object.keys(bt.moves).length ? '모두 한꺼번에 튕겨요!' : '아무도 안 튕겼어요') : ghost ? `남은 사람 ${L.length}명` : dead ? (calm ? '이제 구경해요 👀' : '이제 훈수꾼! 판을 톡톡 두드려요') : lost > 0 ? `내 알 ${lost}개가 떨어졌어요` : '휴, 다 남았어요!')
    : resting ? '🚽 쉬는 동안 대신 튕기고 있어요' : ghost ? (calm ? '누가 이길까요? 구경해요 👀' : bt.tired[me] ? '손을 쉬는 중. 다음 차례에 두드려요' : tap ? '여기를 톡톡! 바꿔도 돼요' : '두드릴 곳을 눌러요. 알이 밀려나요') : ready ? `준비 완료! ${n}/${L.length}명` : `${n}/${L.length}명 준비`;
  const used = !!bt.iron[me]; const many = mineOf().length;
  return (
    <div class={`mini-box full sg fk${ghost ? ' out' : ''}`}>
      <div class={`mh sg-hud${!show && !ready && sec <= 3 ? ' hurry' : ''}`}><div class="mh-row"><b class="mh-main">{ghost ? '👆' : '⚫'} {bt.turn}번째 {!ghost && <span class="fk-left" aria-label={`내 알 ${hp}개`}>내 알 {hp}</span>} <small>{line}</small></b><span class="mh-right">{show ? '딱!' : `${sec}초`}</span></div><i class="mh-bar" style={{ transform: `scaleX(${show ? 0 : Math.min(1, left / flickMs(lv))})` }} /></div>
      <Stage label={ghost ? (calm ? '구경하기' : '판에서 두드릴 곳 고르기') : '알을 뒤로 당겨서 겨누기'} class="flick" step={step} draw={draw} onPointer={point}>
        {canAim && !ready && bt.turn === 1 && !pull.current?.on && !touched.current && <span class="mst-tip sg-tip">👆 하얀 테두리가 내 알이에요. 누르고 뒤로 당겨요</span>}
      </Stage>
      {!ghost && <>
        <div class="sg-fine">
          <div role="group" aria-label={`방향 ${Math.round(aim.a / 2)}도`}><button class="btn" aria-label="왼쪽으로 돌리기" disabled={!canAim} {...hold('a', -2)}>↺</button><b>방향</b><button class="btn" aria-label="오른쪽으로 돌리기" disabled={!canAim} {...hold('a', 2)}>↻</button></div>
          <div role="group" aria-label={`힘 ${aim.pow}`}><button class="btn" aria-label="힘 줄이기" disabled={!canAim} {...hold('pow', -1)}>−</button><b>{aim.pow}<small>힘</small></b><button class="btn" aria-label="힘 늘리기" disabled={!canAim} {...hold('pow', 1)}>+</button></div>
        </div>
        <div class="sg-walk"><button class="btn" aria-label="다른 알 고르기" disabled={!canAim || many < 2} onPointerDown={(e) => { e.preventDefault(); nextStone(); }}>⚫<small>다른 알</small></button><button class={`btn${aim.iron && !used ? ' on' : ''}`} aria-pressed={aim.iron && !used} aria-label="무쇠알로 튕기기 (한 번만)" disabled={!canAim || used} onPointerDown={(e) => { e.preventDefault(); heavy(); }}>🔩<small>{used ? '썼어요' : '무쇠알'}</small></button></div>
        <button class={`btn primary sg-go${ready ? ' done' : ''}`} disabled={!canAim} onPointerDown={(e) => { e.preventDefault(); fire(); }}>{show ? '⚫ 굴러간다!' : ready ? '✔ 준비 완료' : '준비 완료!'}</button>
      </>}
    </div>
  );
}

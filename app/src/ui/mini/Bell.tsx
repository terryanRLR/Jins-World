// 🔔 열 만들기 종 화면. 카드는 모든 폰이 정해진 때(at)에 같이 뒤집고, 종은 이 폰에서 카드를 본 뒤 걸린 시간으로 겨룬다 (engine/mini/bell.ts).
import { timeText } from './lives';
import { useEffect, useRef, useState } from 'preact/hooks';
import { FRUIT_NAME, bellMs, LATE_MAX_MS, readFlip, seenAt, sums, tenOf, topsAt, type Fruit } from '../../engine/mini/bell';
import type { Player } from '../../net/room';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { Avatar } from '../Avatar';
import { clockNow, useTick, type GameProps } from './common';
import { FruitCard, FruitIcon } from './fruitArt';
import { isStopped, playLater, stopLater } from './playClock';
import { useFx } from './Stage';

export interface TableProps extends GameProps { players: Record<string, Player>; names: Record<string, string> }
const secs = (ms: number) => `${(ms / 1000).toFixed(2)}초`;

function BellArt(props: { shake: boolean }) {
  return (
    <svg class={`bl-bell${props.shake ? ' ring' : ''}`} viewBox="0 0 120 92" aria-hidden="true">
      <defs><linearGradient id="bl-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3bf" /><stop offset=".45" stop-color="#fcc419" /><stop offset="1" stop-color="#e67700" /></linearGradient></defs>
      <ellipse cx="60" cy="82" rx="52" ry="8" fill="rgba(0,0,0,.28)" /><rect x="14" y="68" width="92" height="12" rx="6" fill="#5c3d1e" />
      <g class="bl-dome"><path d="M18 68 C18 32 40 18 60 18 C80 18 102 32 102 68z" fill="url(#bl-g)" /><path d="M32 56 C34 40 44 30 54 28" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".75" /></g>
      <rect class="bl-knob" x="53" y="6" width="14" height="14" rx="6" fill="#868e96" />
    </svg>
  );
}

export function BellGame(p: TableProps) {
  const { st, me, players, names } = p; const { bell } = st; const fx = useFx(); const [, draw] = useState(0);
  const now = useRef(p); now.current = p; const t = () => clockNow() - now.current.st.goAt;
  // 카드가 이 폰에 닿은 때. 처음 열었을 때(새로고침) 이미 와 있던 카드는 제때 본 것으로 친다
  const came = useRef<Record<number, number>>({}); const opened = useRef(false);
  for (const s of bell.list) { const f = readFlip(s); if (came.current[f.n] === undefined) came.current[f.n] = opened.current ? t() : -Infinity; } opened.current = true;
  /** 이 폰이 카드를 늦게 받은 만큼 */
  const late = (n: number) => { const f = now.current.st.bell.list.map(readFlip).find((x) => x.n === n); return f ? Math.max(0, Math.min(LATE_MAX_MS, (came.current[n] ?? -Infinity) - f.at)) : 0; };
  // 지금 화면에 보이는 카드: 장면마다 보고, 새 카드가 뒤집힐 때만 다시 그린다
  const seen = useRef({ n: 0, t: 0, ten: '' as Fruit | '', key: '' }); const table = useRef<HTMLDivElement>(null); const bellBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let id = 0; const loop = () => {
      const b = now.current.st.bell; const at = t(); const n = seenAt(b, at); const key = `${n}:${b.holds}:${b.step}:${b.list.length ? 1 : 0}`; const s = seen.current;
      if (key !== s.key) {
        const ten = tenOf(sums(topsAt(b, at)), b.goal); if (n > s.n && !isStopped()) S.card();
        if (s.ten && !ten && n > s.n && b.step === 'flip') fx.say(table.current, `${FRUIT_NAME[s.ten]} ${b.goal === 9 ? '아홉이었는데' : '열이었는데'}!`, '#a5d8ff', 24);
        seen.current = { n, t: at, ten, key }; draw((x) => x + 1);
      } else s.t = at;
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop); return () => cancelAnimationFrame(id);
  }, []);
  const top = topsAt(bell, seen.current.t); const shown = seen.current.n;

  // ── 종 ── 내가 쳤으면 판정이 끝날 때까지 기다린다. 안 쳤는데 종이 울렸으면 「안 쳤다」고 바로 알려서 심판이 오래 안 기다리게 한다
  const rung = useRef(false); const [wait, setWait] = useState(false); const act = useRef(p.onAction); act.current = p.onAction;
  const rest = Math.max(0, (bell.rest[me] ?? 0) - Math.max(shown, bell.list.length ? 0 : bell.n)); const can = bell.step === 'flip' && !wait && shown > 0 && top.some(Boolean) && rest === 0;
  const canRef = useRef(can); canRef.current = can;
  const ring = () => {
    if (!canRef.current || rung.current || isStopped()) return; const n = seen.current.n; const v = Math.round(t() - late(n)); rung.current = true; setWait(true);
    act.current({ type: 'ring', n, t: v }); S.ding(); buzz(40); fx.ok(bellBtn.current, 0, ['#ffe066', '#ffffff', '#ffc078']);
  };
  useEffect(() => { if (!wait) return; const id = playLater(() => { rung.current = false; setWait(false); }, 6_000); return () => stopLater(id); }, [wait]);
  useEffect(() => { if (bell.step === 'flip') { rung.current = false; setWait(false); } }, [bell.step, bell.holds]);
  useEffect(() => {
    if (bell.step !== 'hold') return; if (!rung.current) { act.current({ type: 'seen', h: bell.holds }); if (!bell.rang[me]) S.ding(); } const id = playLater(S.roll, 160); return () => stopLater(id);
  }, [bell.holds, bell.step === 'hold']);
  const { last } = bell;
  useEffect(() => {
    if (bell.step !== 'show' || !last) return;
    if (last.win.includes(me)) { S.clear(); buzz([30, 40, 80]); fx.say(table.current, '내가 먼저!', '#ffe066', 38); } else if (last.wrong.includes(me)) { S.bad(); buzz(120); } else if (last.ok) S.good(3); else S.giveUp();
  }, [bell.holds, bell.step === 'show']);
  useEffect(() => { const down = (e: KeyboardEvent) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !(e.target as HTMLElement | null)?.closest?.('input, textarea')) { e.preventDefault(); ring(); } }; window.addEventListener('keydown', down); return () => window.removeEventListener('keydown', down); }, []);

  useTick(250, true); const left = Math.max(0, st.endAt - clockNow()); const sec = Math.ceil(left / 1000); const run = st.goAt > 0 && bell.step === 'flip'; useEffect(() => { if (run && sec <= 5 && sec > 0) S.hurry(sec); }, [sec]);
  const nine = bell.goal === 9; const nm = (x: string) => (x === me ? '나' : names[x] ?? '?'); const rang = Object.keys(bell.rang); const glow = bell.step === 'show' && last?.ok ? last.fruit as Fruit : '';
  const order = last ? [...last.win, ...last.second, ...Object.keys(last.ms).filter((x) => !last.win.includes(x) && !last.second.includes(x) && !last.wrong.includes(x)).sort((a, b) => last.ms[a] - last.ms[b]), ...last.wrong] : [];
  return (
    <div class={`mini-box full bl k${bell.piles}`}>
      <div class={`mh bl-hud${run && sec <= 5 ? ' hurry' : ''}`}><div class="mh-row"><b class="mh-main"><em>{bell.score[me] ?? 0}</em>점 <small>종 {bell.bells}번</small></b><span class="mh-right">{timeText(sec)}</span></div><i class="mh-bar" style={{ transform: `scaleX(${Math.min(1, left / bellMs(st.span.ms))})` }} /></div>
      <div class="bl-table" ref={table}>
        {Array.from({ length: bell.piles }, (_, k) => { const f = top[k]; return <div key={k} class="bl-pile">{f ? <div class="bl-flip" key={f.n}><FruitCard pic={f.pic} glow={glow} /></div> : <span class="bl-empty" />}</div>; })}
        {bell.step !== 'flip' && (
          <div class={`bl-call${bell.step === 'show' ? (last?.ok ? ' ok' : ' bad') : ''}`} role="status">
            {bell.step === 'hold' ? <><b>땡! 누가 먼저였을까?</b><span class="bl-faces">{rang.map((x) => players[x] && <Avatar key={x} avatar={players[x].avatar} size={38} ring={players[x].color} />)}</span></>
              : last && <><b>{last.ok ? <>{glow && <FruitIcon f={glow} />} {FRUIT_NAME[last.fruit as Fruit]} 딱 {nine ? '아홉' : '열'} 개!</> : nine ? '땡! 아홉이 아니에요' : '땡! 열이 아니에요'}</b>
                <ol>{order.slice(0, 4).map((x) => <li key={x} class={last.wrong.includes(x) ? 'no' : last.win.includes(x) ? 'win' : ''}><span>{last.win.includes(x) ? '🔔' : last.wrong.includes(x) ? '🙈' : '·'} {nm(x)}</span><small>{secs(last.ms[x] ?? 0)}</small><i>{last.win.includes(x) ? '+3' : last.second.includes(x) ? '+1' : last.wrong.includes(x) ? '−1' : ''}</i></li>)}</ol></>}
          </div>
        )}
      </div>
      <button ref={bellBtn} class={`bl-btn${can ? ' live' : ''}`} disabled={!can} aria-label="종 치기" onPointerDown={(e) => { e.preventDefault(); ring(); }}>
        <BellArt shake={bell.step === 'hold' || wait} />
        <span>{rest > 0 && bell.step === 'flip' ? `카드 ${rest}장 동안 쉬어요` : bell.step === 'flip' && !wait ? `같은 과일이 딱 ${nine ? '아홉' : '열'} 개면 종!` : wait && bell.step === 'flip' ? '땡!' : '\u00a0'}</span>
      </button>
      {fx.layer}
    </div>
  );
}

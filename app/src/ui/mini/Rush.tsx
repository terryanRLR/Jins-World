// 🚀 연타왕(로켓) · 🍾 흔들기왕(탄산병) 화면. 마지막 3초는 피버(한 번이 두 번).
// 판이 더 있다 (boards.ts): 🌺 무궁화 꽃(술래가 볼 때 멈추기) · 💎 보석 광산(바위 자리가 옮겨 다닌다).
import { useEffect, useRef, useState } from 'preact/hooks';
import { RUSH_MS, isLooking, looksOf, oresOf, shakeScore, tapScore } from '../../engine/miniCourse';
import { boardInfo, boardOf } from '../../engine/mini/boards';
import { CAUGHT, FEVER_MS, alternate, hasFever } from '../../engine/miniMath';
import { buzz, play } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { useFx } from './Stage';
import { Hud, useCourse, useTick, type GameProps } from './common';

/** 흔들기 센서 권한. 한 번 받으면 이 화면을 떠나기 전까지 쓴다 (아이폰은 버튼으로 받는다) */
let shakeSensor: 'wait' | 'on' | 'off' = 'wait';
export const sensorNow = () => shakeSensor;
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
export function SensorButton(props: { onDone: (s: 'on' | 'off') => void }) {
  return (
    <div class="mini-box">
      <button class="btn primary big" onClick={async () => { play('tap'); props.onDone(await askSensor()); }}>📳 흔들기 준비 (센서 켜기)</button>
      <small class="hint">아이폰은 「허용」을 눌러 주세요</small>
    </div>
  );
}

function Rocket(props: { p: number; fever: boolean; gone: boolean }) {
  const y = 178 - 138 * Math.min(1, props.p);
  return (
    <svg class={`ru-art${props.fever ? ' fever' : ''}${props.gone ? ' gone' : ''}`} viewBox="0 0 200 240" role="img" aria-label={`로켓 높이 ${Math.round(props.p * 100)}%`}>
      <defs><linearGradient id="ru-sky" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#74c0fc" /><stop offset=".45" stop-color="#4263eb" /><stop offset="1" stop-color="#0b1030" /></linearGradient>
        <linearGradient id="ru-fire" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3bf" /><stop offset=".4" stop-color="#ff922b" /><stop offset="1" stop-color="#ff6b6b" stop-opacity="0" /></linearGradient></defs>
      <rect width="200" height="240" rx="18" fill="url(#ru-sky)" />
      {[[30, 30], [160, 22], [120, 48], [58, 66], [178, 74], [18, 92]].map(([a, b], i) => <circle key={i} cx={a} cy={b} r={i % 2 ? 1.4 : 2.2} fill="#fff" opacity=".9" />)}
      <circle cx="162" cy="42" r="15" fill="#ffe8a3" /><circle cx="156" cy="38" r="3.4" fill="#e8c96a" /><circle cx="167" cy="48" r="2.4" fill="#e8c96a" />
      <path d="M0 228 q30 -22 62 -8 t70 -4 t68 4 V240 H0z" fill="#2f9e44" /><ellipse cx="42" cy="160" rx="24" ry="8" fill="#fff" opacity=".55" /><ellipse cx="160" cy="134" rx="28" ry="8" fill="#fff" opacity=".45" />
      <g class="ru-ship" style={{ transform: `translate(100px, ${y}px)` }}>
        <path class="ru-flame" d={`M-13 34 Q0 ${66 + props.p * 40} 13 34z`} fill="url(#ru-fire)" />
        <path d="M-14 12 l-14 24 l15 -4z M14 12 l14 24 l-15 -4z" fill="#f03e3e" />
        <path d="M0 -42 q19 22 15 76 h-30 q-4 -54 15 -76z" fill="#f8f9fa" /><path d="M0 -42 q11 12 14 32 h-28 q3 -20 14 -32z" fill="#f03e3e" />
        <circle r="8" cy="4" fill="#4dabf7" stroke="#adb5bd" stroke-width="3" />
      </g>
    </svg>
  );
}
function Bottle(props: { p: number; fever: boolean; gone: boolean }) {
  const h = 12 + 96 * Math.min(1, props.p);
  return (
    <svg class={`ru-art bottle${props.fever ? ' fever' : ''}${props.gone ? ' gone' : ''}`} viewBox="0 0 200 240" role="img" aria-label={`거품 ${Math.round(props.p * 100)}%`}>
      <defs><clipPath id="ru-b"><path d="M84 46 h32 v26 q26 16 26 48 v88 q0 18 -18 18 h-48 q-18 0 -18 -18 v-88 q0 -32 26 -48z" /></clipPath></defs>
      <g class="ru-spray">{Array.from({ length: 9 }, (_, i) => <circle key={i} cx={100 + (i - 4) * 13} cy={22 - ((i * 7) % 22)} r={4 + (i % 3) * 2.5} fill="#fff" opacity=".9" />)}</g>
      <g class="ru-body">
        <g clip-path="url(#ru-b)"><rect x="50" y="40" width="100" height="190" fill="#1c6e58" /><rect x="50" y="96" width="100" height="134" fill="#ff922b" />
          <rect x="50" y={118 - h * 0.7} width="100" height={h} fill="#fff4e6" /><circle cx="78" cy={150 - props.p * 30} r="5" fill="#fff" opacity=".7" /><circle cx="116" cy={184 - props.p * 60} r="7" fill="#fff" opacity=".6" /><circle cx="96" cy={208 - props.p * 80} r="4" fill="#fff" opacity=".7" />
          <rect x="62" y="60" width="9" height="150" rx="4" fill="#fff" opacity=".28" /></g>
        <rect x="58" y="142" width="84" height="46" rx="8" fill="#f8f9fa" /><text x="100" y="172" text-anchor="middle" font-size="24" font-weight="900" fill="#e8590c">톡톡!</text>
        <g class="ru-cork"><rect x="86" y="26" width="28" height="22" rx="5" fill="#c98f6b" /><rect x="82" y="22" width="36" height="9" rx="4" fill="#a86f4c" /></g>
      </g>
    </svg>
  );
}

/** 🌺 술래와 달리는 아이. look 이면 술래가 돌아본다 */
function Tagger(props: { p: number; look: boolean; song: string; last: boolean }) {
  const { look } = props; const x = 26 + 104 * Math.min(1, props.p);
  return (
    <svg class={`ru-art tg${look ? ' look' : ''}${props.last ? ' last' : ''}`} viewBox="0 0 200 240" role="img" aria-label={look ? '술래가 돌아봤어요' : '술래가 노래해요'}>
      <defs><linearGradient id="tg-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={look ? '#ffa8a8' : '#a5d8ff'} /><stop offset="1" stop-color={look ? '#ffe3e3' : '#e7f5ff'} /></linearGradient></defs>
      <rect width="200" height="240" rx="18" fill="url(#tg-sky)" /><path d="M0 176 Q50 162 100 172 T200 168 V222 a18 18 0 0 1 -18 18 H18 a18 18 0 0 1 -18 -18z" fill="#69db7c" /><path d="M0 206 q60 -10 120 0 t80 -4" fill="none" stroke="#40c057" stroke-width="4" />
      <path d="M158 190 q8 -40 2 -78 h20 q-4 40 6 78z" fill="#8a5a36" /><g fill="#2f9e44"><circle cx="150" cy="92" r="26" /><circle cx="184" cy="96" r="22" /><circle cx="168" cy="70" r="28" /></g>{[[146, 80], [172, 58], [186, 90], [160, 102]].map(([a, b], i) => <g key={i} transform={`translate(${a} ${b})`}>{[0, 72, 144, 216, 288].map((q) => <circle key={q} cx="0" cy="-5" r="4" fill="#faa2c1" transform={`rotate(${q})`} />)}<circle r="2.6" fill="#ffd43b" /></g>)}
      <g class="tg-it" transform="translate(140 158)"><path d="M-15 38 L-9 4 H9 L15 38z" fill="#e64980" /><path d="M-9 4 H9 L7 16 H-7z" fill="#ffd43b" /><circle cy="-12" r="19" fill={look ? '#ffe0c2' : '#343a40'} />
        {look ? <><path d="M-19 -14 q3 -20 19 -20 t19 20 q-10 -9 -19 -9 t-19 9z" fill="#343a40" /><circle cx="-7" cy="-10" r="5" fill="#fff" /><circle cx="7" cy="-10" r="5" fill="#fff" /><circle cx="-8.6" cy="-9.4" r="2.6" fill="#212529" /><circle cx="5.4" cy="-9.4" r="2.6" fill="#212529" /><path d="M-13 -18 l10 4 M13 -18 l-10 4" stroke="#212529" stroke-width="2.6" stroke-linecap="round" /><path d="M-5 0 q5 -4 10 0" fill="none" stroke="#212529" stroke-width="2.4" stroke-linecap="round" /></> : <><path d="M-6 -34 q6 -7 12 0 l-6 6z" fill="#e64980" /><path d="M0 -28 V0" stroke="#5c636a" stroke-width="1.6" /></>}
        {look && <path class="tg-ray" d="M-24 -8 L-150 -22 L-150 44z" fill="#fa5252" opacity=".28" />}
      </g>
      <g class="tg-me" style={{ transform: `translate(${x}px, 186px)` }}><path class="tg-leg" d="M-4 14 L-12 30 M4 14 L12 30" stroke="#1864ab" stroke-width="7" stroke-linecap="round" /><rect x="-10" y="-8" width="20" height="26" rx="8" fill="#339af0" /><path class="tg-arm" d="M-9 -2 L-19 8 M9 -2 L19 -10" stroke="#ffe0c2" stroke-width="6" stroke-linecap="round" /><circle cy="-22" r="16" fill="#ffe0c2" /><path d="M-16 -24 q2 -16 16 -16 t16 16 q-16 -8 -32 0z" fill="#5c3b1e" /><circle cx="3" cy="-20" r="2.2" fill="#212529" /><circle cx="10" cy="-20" r="2.2" fill="#212529" /><path d={look ? 'M3 -13 h7' : 'M2 -14 q5 6 9 0'} fill="none" stroke="#212529" stroke-width="2" stroke-linecap="round" /></g>
      <rect x="10" y="10" width="180" height="34" rx="14" fill="#fff" /><text x="100" y="33" text-anchor="middle" font-size={look ? 22 : 14} font-weight="900" fill={look ? '#e03131' : '#343a40'}>{props.last ? '지금이야! 달려!' : look ? '멈춰!' : props.song || '…'}</text>
    </svg>
  );
}
const SONG = '무궁화 꽃이 피었습니다';
/** 바위: 맞을수록 금이 가고 속의 보석이 비친다 */
const GEM = ['#ff6b6b', '#4dabf7', '#51cf66', '#cc5de8', '#ffd43b'];
function Ore(props: { left: number; hp: number; c: number }) {
  const m = 1 - props.left / props.hp; const col = GEM[props.c % GEM.length];
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M14 58 L24 26 L52 12 L80 26 L90 58 L74 86 L30 88z" fill="#868e96" /><path d="M24 26 L52 12 L60 40 L36 48z" fill="#adb5bd" /><path d="M80 26 L90 58 L66 62 L60 40z" fill="#6c757d" /><path d="M30 88 L74 86 L66 62 L36 48z" fill="#5c636a" />
      <g opacity={0.35 + 0.65 * m}><path d="M50 34 L66 50 L50 74 L34 50z" fill={col} /><path d="M50 34 L56 50 L50 74 L44 50z" fill="#fff" opacity=".5" /></g>
      {m > 0.2 && <path d="M52 12 L46 34 L58 48" fill="none" stroke="#212529" stroke-width="3.4" stroke-linejoin="round" />}{m > 0.45 && <path d="M90 58 L66 56 L54 70 L58 88" fill="none" stroke="#212529" stroke-width="3.4" stroke-linejoin="round" />}{m > 0.7 && <path d="M14 58 L36 54 L46 68" fill="none" stroke="#212529" stroke-width="3.4" stroke-linejoin="round" />}
    </svg>
  );
}

export function Rush(p: GameProps & { kind: 'mash' | 'shake' }) {
  const mash = p.kind === 'mash';
  const lv = p.st.s.level;
  const taps = useRef<{ t: number; side: 0 | 1 }[]>([]);
  const samples = useRef<{ t: number; a: number }[]>([]);
  const [n, setN] = useState(0);
  const [side, setSide] = useState<0 | 1>(0);
  const [sensor, setSensor] = useState<'wait' | 'on' | 'off'>(mash ? 'off' : shakeSensor);
  const bd = boardOf(p.kind, p.st.seed); const tag = bd === 1; const mine = mash && bd === 2; const looks = tag ? looksOf(p.st.seed, lv) : []; const ores = mine ? oresOf(p.st.seed, lv) : [];
  const ore = useRef({ i: 0, left: ores[0]?.hp ?? 0 }); const caught = useRef(0);
  const two = mash && (lv === 'hard' || p.st.tw === 'swap') && !mine; const hot = p.st.tw === 'fever'; // 돌발 규칙 「끝까지 피버」
  const fx = useFx();
  const art = useRef<HTMLDivElement>(null);
  const lastN = useRef(0);
  const calc = () => {
    const r = !mash && sensor === 'on' ? shakeScore(samples.current, lv, looks, hot) : tapScore(two ? alternate(taps.current) : taps.current.map((x) => x.t), lv, looks, hot);
    if (r.caught > caught.current) { caught.current = r.caught; S.bad(); fx.bad(art.current); fx.say(art.current, `들켰다! −${mash ? CAUGHT.mash : CAUGHT.shake}`, '#ff8787', 34); buzz(90); }
    return mash || sensor === 'on' ? r.v : Math.floor(r.v / 2);
  };
  const c = useCourse(p, () => { const v = calc(); setN(v); if (tag || mine) S.clear(); else if (mash) S.liftoff(); else S.cork(); fx.ok(art.current, 12); fx.say(art.current, `${v}!`, '#ffe066', 54); buzz([40, 30, 80]); return v; });
  useTick(tag ? 60 : 120, !c.done);
  const t = c.t();
  const run = c.running();
  const fever = run && (hot || (hasFever(lv) && t >= RUSH_MS - FEVER_MS));
  // 술래: 노래가 끝나면 돌아본다
  const look = tag && run && isLooking(looks, t); const nextLook = looks.find(([a]) => a > t); const from = looks.filter(([, e]) => e <= t).pop()?.[1] ?? 0; const last = tag && run && !look && !nextLook;
  const song = nextLook && t >= 0 ? SONG.slice(0, Math.ceil(((t - from) / (nextLook[0] - from)) * SONG.length)) : '';
  useEffect(() => { if (look) { S.whistle(); buzz([30, 20, 30]); } }, [look]); useEffect(() => { if (last && t > 500) S.rushBell(); }, [last]);
  useEffect(() => { if (tag && run && !look && song) S.tock(song.length); }, [song.length]);
  useEffect(() => { if (fever) { S.fever(); fx.say(art.current, '피버! ×2', '#ff922b', 46); buzz(60); } }, [fever]);
  const bump = () => {
    const v = calc(); if (v === lastN.current) return;
    lastN.current = v; setN(v); if (mash) S.pump(v); else S.slosh();
    if (v % 25 === 0) fx.say(art.current, `${v}!`, '#ffe066', 36);
  };
  useEffect(() => {
    if (mash || sensor !== 'on') return;
    const on = (e: DeviceMotionEvent) => {
      if (!c.running()) return;
      const acc = e.acceleration;
      let a: number;
      if (acc && acc.x !== null) a = Math.hypot(acc.x ?? 0, acc.y ?? 0, acc.z ?? 0);
      else { const g = e.accelerationIncludingGravity; a = Math.abs(Math.hypot(g?.x ?? 0, g?.y ?? 0, g?.z ?? 0) - 9.8); }
      samples.current.push({ t: c.t(), a });
      bump();
    };
    window.addEventListener('devicemotion', on);
    return () => window.removeEventListener('devicemotion', on);
  }, [sensor]);
  const tap = (s: 0 | 1) => (e: Event) => {
    e.preventDefault();
    if (!c.running()) return;
    taps.current.push({ t: c.t(), side: s });
    if (two) setSide(s === 0 ? 1 : 0);
    bump();
  };
  /** 바위를 두드린다. 다 깨지면 다음 자리로 */
  const dig = (e: Event) => {
    e.preventDefault(); if (!c.running()) return; const at = e.currentTarget as HTMLElement; const o = ore.current; const now = ores[o.i % ores.length];
    taps.current.push({ t: c.t(), side: 0 }); o.left--; bump();
    if (o.left <= 0) { S.brick(3 + (o.i % 8)); fx.ok(at, 6, [GEM[now.c], '#ffffff', '#ced4da']); fx.say(at, '💎', '#fff', 34); buzz(25); o.i++; o.left = ores[o.i % ores.length].hp; } else S.chip();
  };
  if (!mash && sensor === 'wait' && !c.done) return <SensorButton onDone={setSensor} />;
  const Art = mash ? Rocket : Bottle; const icon = boardInfo(p.kind, bd)?.emoji ?? '🚀'; const full = mash ? (lv === 'easy' ? 80 : 105) : lv === 'easy' ? 35 : 45; const rock = ores[ore.current.i % Math.max(1, ores.length)];
  const shown = p.st.res[p.me] ?? n;
  return (
    <div class={`mini-box full ru${fever ? ' fever' : ''}`}>
      <Hud c={c} total={RUSH_MS}>{icon} {shown}{fever ? <small> ×2 피버!</small> : null}</Hud>
      <div class={`ru-stage${mine ? ' cave' : ''}`} ref={art}>
        {tag ? <Tagger p={shown / (full * 0.8) / (hot ? 1.8 : 1)} look={look} song={song} last={last} /> : mine ? (
          <div class="ru-cave">{Array.from({ length: 9 }, (_, k) => (rock && k === rock.at && !c.done ? <button key={`${k}:${ore.current.i}`} class="ru-ore" onPointerDown={dig} disabled={!run} aria-label={`바위, ${ore.current.left}번 더`}><Ore left={ore.current.left} hp={rock.hp} c={rock.c} /></button> : <i key={k} />))}</div>
        ) : <Art p={shown / full / (hot ? 1.8 : 1)} fever={fever} gone={c.done} />}
      </div>
      {mine ? <div class="hint strong">{c.done ? `보석 ${ore.current.i}개를 캤어요!` : `💎 ${ore.current.i}개 · 바위를 톡톡 두드려요`}</div> : sensor === 'off' || mash ? (
        <div class={`ru-keys${two ? ' two' : ''}`}>
          {(two ? [0, 1] as const : [0] as const).map((s) => (
            <button key={s} class={`btn primary huge mini-tap${look ? ' stop' : ''}${two && side === s ? ' next' : ''}`} onPointerDown={tap(s)} disabled={!run}>
              {look ? '✋ 멈춰!' : mash ? (two ? (s === 0 ? '👈 왼쪽' : '오른쪽 👉') : '👆 연타!') : '📳 센서가 없어서 눌러요 (2번 = 1회)'}
            </button>
          ))}
        </div>
      ) : <div class={`mini-shake${look ? ' stop' : ''}`}>{look ? '✋ 얼음!' : run ? '📳 흔들어요!' : '📳'}</div>}
      {fx.layer}
    </div>
  );
}

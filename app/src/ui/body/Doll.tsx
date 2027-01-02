// 종이 인형: 몸으로 말해요의 무대에서 몸짓을 한다. 머리는 지금 몸짓하는 사람의 얼굴이고, 팔다리는 마디마다 돌아간다.
// 자세는 스스로 바꾸고 사이는 CSS 가 잇는다. 움직임을 줄여 달라고 한 폰에서는 한 자세로 서 있는다.
import { useEffect, useState } from 'preact/hooks';
import { faceUri } from '../faces';

/** 왼어깨 · 왼팔꿈치 · 오른어깨 · 오른팔꿈치 · 왼엉덩이 · 왼무릎 · 오른엉덩이 · 오른무릎 · 기울기 · 뛰기. 각도는 아래로 늘어뜨린 것이 0, 화면 바깥쪽이 + */
type Pose = [number, number, number, number, number, number, number, number, number, number];
const STAND: Pose = [14, 8, 14, 8, 6, 0, 6, 0, 0, 0];
const ACTS: Pose[][] = [
  [[150, 20, 20, 10, 8, 0, 8, 0, -4, 0], [150, 60, 20, 10, 8, 0, 8, 0, 4, 0]], // 손 흔들기
  [[95, 80, 95, 80, 20, -10, 20, -10, 0, 0], [60, 20, 60, 20, 8, 0, 8, 0, 0, -14]], // 날갯짓
  [[40, -120, 40, -120, 14, 0, 14, 0, -6, 0], [70, -130, 20, -100, 14, 0, 14, 0, 6, 0]], // 북 치기
  [[160, -40, 30, -110, 34, -60, 6, 0, -10, 0], [30, -110, 160, -40, 6, 0, 34, -60, 10, 0]], // 춤
  [[120, -150, 60, -60, 12, 0, 12, 0, 8, 0], [120, -150, 66, -90, 12, 0, 12, 0, 8, 0]], // 전화 받기
  [[100, 90, 100, 90, 10, 0, 10, 0, -5, 0], [100, 110, 100, 110, 10, 0, 10, 0, 5, 0]], // 힘자랑
  [[170, 0, 170, 0, 30, 0, 30, 0, 0, -26], [30, 10, 30, 10, 26, -50, 26, -50, 0, 6]], // 팔짝
  [[80, 0, 110, -30, 40, -70, 4, 0, 12, 0], [110, -30, 80, 0, 4, 0, 40, -70, 12, 0]], // 달리기
  [[50, -140, 20, 10, 10, 0, 10, 0, 6, 0], [56, -148, 20, 10, 10, 0, 10, 0, 0, 0]], // 먹기
];
export const ACT_COUNT = ACTS.length;

const LINE = '#2b1d33'; const SKIN = '#ffd9b3';
/** 팔 하나 (dir −1 왼쪽, +1 오른쪽) */
function Arm(p: { dir: -1 | 1; a: number; b: number }) {
  const x = 100 + p.dir * 27; const s = -p.dir;
  return (
    <g class="dl-j" style={{ transformOrigin: `${x}px 112px`, transform: `rotate(${s * p.a}deg)` }}>
      <rect x={x - 9} y="103" width="18" height="48" rx="9" fill="#ff8f6b" stroke={LINE} stroke-width="3" />
      <g class="dl-j" style={{ transformOrigin: `${x}px 145px`, transform: `rotate(${s * p.b}deg)` }}>
        <rect x={x - 7.5} y="138" width="15" height="42" rx="7.5" fill={SKIN} stroke={LINE} stroke-width="3" />
        <circle cx={x} cy="182" r="10" fill={SKIN} stroke={LINE} stroke-width="3" />
      </g>
      <circle cx={x} cy="112" r="3.4" fill="#ffe066" stroke={LINE} stroke-width="2" />
    </g>
  );
}
function Leg(p: { dir: -1 | 1; a: number; b: number }) {
  const x = 100 + p.dir * 14; const s = -p.dir;
  return (
    <g class="dl-j" style={{ transformOrigin: `${x}px 178px`, transform: `rotate(${s * p.a}deg)` }}>
      <rect x={x - 10} y="168" width="20" height="46" rx="9" fill="#3f6fd1" stroke={LINE} stroke-width="3" />
      <g class="dl-j" style={{ transformOrigin: `${x}px 208px`, transform: `rotate(${s * p.b}deg)` }}>
        <rect x={x - 8.5} y="201" width="17" height="42" rx="8" fill="#3f6fd1" stroke={LINE} stroke-width="3" />
        <path d={`M${x - 9} 240h18q8 2 8 10H${x - 9}q-3-5 0-10Z`} transform={p.dir < 0 ? `translate(${2 * x} 0) scale(-1 1)` : undefined} fill="#fff" stroke={LINE} stroke-width="3" stroke-linejoin="round" />
      </g>
    </g>
  );
}

/** moving 이 아니면 가만히 서 있는다. at 을 주면 그 몸짓만 한다 (시험 · 아이콘) */
export function Doll(props: { face?: string; bg?: string; moving?: boolean; at?: number; class?: string }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!props.moving || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    const id = setInterval(() => setStep((n) => n + 1), 430); return () => clearInterval(id);
  }, [props.moving]);
  const act = ACTS[(props.at ?? Math.floor(step / 6)) % ACTS.length]; const p = props.moving || props.at !== undefined ? act[step % act.length] : STAND;
  const face = props.face ? faceUri(props.face) : '';
  return (
    <svg class={`dl ${props.class ?? ''}`} viewBox="0 0 200 262" aria-hidden="true">
      <ellipse cx="100" cy="252" rx="54" ry="8" fill="#000" opacity=".28" />
      <g class="dl-j" style={{ transformOrigin: '100px 230px', transform: `translateY(${p[9]}px) rotate(${p[8]}deg)` }}>
        <Leg dir={-1} a={p[4]} b={p[5]} /><Leg dir={1} a={p[6]} b={p[7]} />
        <path d="M72 106Q72 98 82 98H118Q128 98 128 106L132 172Q132 182 122 182H78Q68 182 68 172Z" fill="#ff8f6b" stroke={LINE} stroke-width="3" />
        <path d="M84 98L100 118L116 98" fill="#fff6e0" stroke={LINE} stroke-width="3" stroke-linejoin="round" /><circle cx="100" cy="136" r="3.6" fill="#ffe066" stroke={LINE} stroke-width="2" /><circle cx="100" cy="154" r="3.6" fill="#ffe066" stroke={LINE} stroke-width="2" />
        <Arm dir={-1} a={p[0]} b={p[1]} /><Arm dir={1} a={p[2]} b={p[3]} />
        <circle cx="100" cy="56" r="45" fill={props.bg ?? '#ffe8c2'} stroke={LINE} stroke-width="3.5" />
        {face ? <image href={face} x="58" y="14" width="84" height="84" /> : props.face ? <text x="100" y="76" text-anchor="middle" font-size="56">{props.face}</text>
          : <><circle cx="84" cy="54" r="5" fill={LINE} /><circle cx="116" cy="54" r="5" fill={LINE} /><path d="M84 70Q100 84 116 70" fill="none" stroke={LINE} stroke-width="4" stroke-linecap="round" /></>}
      </g>
    </svg>
  );
}

const Drape = (p: { side: 'l' | 'r' }) => (
  <svg class={`bt-drape ${p.side}`} viewBox="0 0 60 300" preserveAspectRatio="none" aria-hidden="true">
    <g transform={p.side === 'r' ? 'translate(60 0) scale(-1 1)' : undefined}>
      <path d="M0 0H58Q56 120 26 190Q40 240 34 296H0Z" fill="#c2274a" /><path d="M12 0Q14 120 8 190Q12 240 10 296H0V0Z" fill="#9c1b3a" /><path d="M30 0Q30 120 15 190Q24 240 22 296H16Q18 240 11 190Q22 120 22 0Z" fill="#9c1b3a" /><path d="M48 0Q46 120 22 190Q34 240 30 296H27Q29 240 19 190Q40 120 40 0Z" fill="#e0526f" /><path d="M0 184H27V196H0Z" fill="#ffe066" />
    </g>
  </svg>
);

/** 막이 걷힌 무대. 안에 인형과 글이 들어간다 */
export function Stage(props: { children?: preact.ComponentChildren; dim?: boolean }) {
  return (
    <div class={`bt-stage${props.dim ? ' dim' : ''}`}>
      <i class="bt-light" aria-hidden="true" />
      <svg class="bt-floor" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true"><rect width="400" height="60" fill="#a8683a" /><path d="M0 2H400" stroke="#d09a63" stroke-width="5" /><path d="M0 24H400M0 44H400M70 5V24M190 5V24M310 5V24M130 24V44M260 24V44M40 44V60M170 44V60M330 44V60" stroke="#87502a" stroke-width="1.6" /></svg>
      <Drape side="l" /><Drape side="r" />
      <svg class="bt-top" viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden="true"><path d={`M0 0H400V7${Array.from({ length: 10 }, (_, i) => `Q${380 - i * 40} 30 ${360 - i * 40} 7`).join('')}Z`} fill="#d8385c" stroke="#7d1230" stroke-width="1.5" /><path d="M0 2H400" stroke="#ffe066" stroke-width="3" /></svg>
      <div class="bt-on">{props.children}</div>
    </div>
  );
}

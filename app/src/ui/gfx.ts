// 화면 단계: 폰이 느려도 버벅이지 않게 그림을 얼마나 자세히 그릴지 (설정 「그림」, 0.90.0).
//   고른 것  알아서 · 화려하게 · 보통 · 가볍게 · 아주 가볍게.  「알아서」는 3D 게임이 도는 동안 재 보고 스스로 내려간다
//   LOOKS    단계마다 3D 를 얼마나 줄이나. 2D 게임은 「가볍게」부터 날아다니는 조각만 줄인다 (fullFx)
import { loadSettings, type Look, type Settings } from '../profile/store';

/** 그리는 단계: 3 화려하게 · 2 보통 · 1 가볍게 · 0 아주 가볍게 */
export type Lv = 0 | 1 | 2 | 3;
export interface Spec {
  /** 덩어리를 이루는 세모의 촘촘함 (1 이 모두) · 무기와 터지는 것은 알아볼 수 있게 덜 줄인다 */
  fine: number; gear: number;
  /** 까만 테두리: 2 모두 · 1 몸과 무기만 · 0 없음 */
  ink: 0 | 1 | 2;
  /** 화면 px 하나에 점 몇 개까지: 3D 그림 · 그 위의 글자 */
  dots: number; over: number;
  smooth: boolean;
  /** 연기와 불똥의 몫 */
  bits: number;
  /** 물결을 자세히 */
  sea: boolean;
  /** 1초에 많아야 몇 장 (0 이면 폰이 되는 만큼) */
  fps: number;
}
export const SPECS: Record<Lv, Spec> = {
  3: { fine: 1, gear: 1, ink: 2, dots: 2, over: 2, smooth: true, bits: 1, sea: true, fps: 0 },
  2: { fine: 0.66, gear: 0.8, ink: 2, dots: 1.5, over: 1.5, smooth: true, bits: 0.7, sea: true, fps: 60 },
  1: { fine: 0.48, gear: 0.62, ink: 1, dots: 1.1, over: 1.25, smooth: true, bits: 0.4, sea: false, fps: 60 },
  0: { fine: 0.36, gear: 0.5, ink: 0, dots: 0.8, over: 1, smooth: false, bits: 0.22, sea: false, fps: 30 },
};
export const LOOK_LV: Record<Exclude<Look, 'auto'>, Lv> = { full: 3, mid: 2, light: 1, tiny: 0 };
export const LV_NAME: Record<Lv, string> = { 3: '화려하게', 2: '보통', 1: '가볍게', 0: '아주 가볍게' };
export const LOOK_LIST: [Look, string][] = [['auto', '🔄 알아서'], ['full', '화려하게'], ['mid', '보통'], ['light', '가볍게'], ['tiny', '아주 가볍게']];
/** 고른 단계. 예전 설정의 「연출 가볍게」는 「가볍게」로 이어진다 */
export const lookOf = (s: Settings = loadSettings()): Look => s.look ?? (s.fx === 'light' ? 'light' : 'auto');

// ── 알아서 ── 이 기기에서 지난번에 맞춘 단계를 적어 두고, 다음 판은 거기서 시작한다
const KEY = 'jw.gfx'; const FRESH = 3 * 86_400_000;
const clampLv = (n: number): Lv => Math.max(0, Math.min(3, Math.round(n))) as Lv;
export function loadLv(now = Date.now()): Lv | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { lv?: number; at?: number } | null; if (typeof v?.lv !== 'number') return null; return clampLv(now - (v.at ?? 0) > FRESH ? v.lv + 1 : v.lv); } catch { return null; }
}
export function saveLv(lv: Lv, now = Date.now()): void { try { localStorage.setItem(KEY, JSON.stringify({ lv, at: now })); } catch { /* 못 적어도 게임은 된다 */ } }
/** 처음부터 다시 재기 (설정에서 「알아서」를 누르면) */
export function forgetLv(): void { try { localStorage.removeItem(KEY); } catch { /* 괜찮다 */ } }
/** 재 보기 전의 짐작: 두뇌가 적거나 기억이 작은 기기는 한두 칸 아래에서 시작한다 */
export function guessLv(cores = navigator.hardwareConcurrency, memory = (navigator as { deviceMemory?: number }).deviceMemory): Lv {
  if ((memory ?? 8) <= 2 || (cores ?? 8) <= 2) return 1;
  return (memory ?? 8) <= 4 || (cores ?? 8) <= 4 ? 2 : 3;
}
export const startLv = (look: Look = lookOf()): Lv => (look === 'auto' ? loadLv() ?? guessLv() : LOOK_LV[look]);

/** 한 번에 이만큼의 장면을 보고 정한다 */
const LOOK_N = 40; const LOOK_MS = 900;
/** 게임 하나가 도는 동안의 단계. 「알아서」면 장면 사이의 시간을 재서 스스로 내려간다 */
export class Gauge {
  lv: Lv; /** 맨 아래에서도 느리면 그림을 더 작게 */ q = 1;
  private rest = 700; private sum = 0; private n = 0; private even = 0;
  /** 내려가기 전의 빠르기와 단계: 내려가도 안 빨라지면 폰이 스스로 묶은 것이라 돌아간다 */
  private from: { ms: number; lv: Lv } | null = null; private done = false;
  constructor(readonly look: Look = lookOf(), private save: (lv: Lv) => void = saveLv) { this.lv = startLv(look); }
  get spec(): Spec { return SPECS[this.lv]; }
  private at = 0;
  /** 장면마다 부르면 진짜 시계로 앞 장면부터의 시간을 스스로 잰다 (놀이 시계는 돌발 규칙에 빨라지고 쉬는 시간에 선다) */
  beat(rest = false): boolean { const t = performance.now(); const ms = t - this.at; const first = !this.at; this.at = t; return first || rest ? false : this.frame(ms); }
  /** 한 장면 (ms = 앞 장면부터 지난 시간). 단계가 바뀌었으면 true */
  frame(ms: number): boolean {
    if (this.look !== 'auto' || this.done || ms <= 0 || ms > 400) return false;
    if (this.rest > 0) { this.rest -= ms; return false; }
    this.sum += ms; this.n++; if (Math.abs(ms - 1000 / 30) < 3.5) this.even++;
    if (this.n < LOOK_N && this.sum < LOOK_MS * 2) return false; if (this.sum < LOOK_MS) return false;
    const avg = this.sum / this.n; const locked = this.even / this.n > 0.85; this.sum = 0; this.n = 0; this.even = 0;
    const slow = this.lv === 0 ? 42 : 23; const was = this.lv;
    if (this.from && avg > this.from.ms * 0.9 && locked && this.from.lv - this.lv >= 2) { this.lv = this.from.lv; this.done = true; this.save(this.lv); this.rest = 700; return this.lv !== was; } // 전기 아끼기 등으로 1초 30장에 묶인 폰: 가볍게 해도 그대로라 도로 예쁘게
    if (avg <= slow) { if (this.from) { this.from = null; } this.save(this.lv); return false; }
    if (this.lv === 0) { if (this.q <= 0.7) { this.done = true; return false; } this.q = Math.max(0.7, this.q - 0.15); this.rest = 500; return true; }
    this.from ??= { ms: avg, lv: this.lv }; this.lv = clampLv(this.lv - (avg > 45 ? 2 : 1)); this.save(this.lv); this.rest = 500; return true;
  }
}

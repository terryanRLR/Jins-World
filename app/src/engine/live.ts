// 실시간으로 자리 나누기의 셈 (장보기 카트가 처음 쓰고, 다음 실시간 게임도 같이 쓴다). 순수 코드: 보내고 받는 일은 net/live.ts.
// 폰마다 제 자리만 짧은 글자로 보낸다. 남의 자리는 늦게 오므로, 마지막으로 온 것에서 「지금쯤 어디일까」를 미루어 그리고,
// 새 소식이 오면 어긋난 만큼을 조금씩 없앤다. 그래서 늦어도 뚝뚝 끊기지 않는다.

/** 보내는 한 줄: 판 번호 · 시각 · 숫자 여럿. 보안 규칙이 이 모양만 받는다 (firebase/build-rules.mjs 의 live) */
export interface Sample { t: number; p: number[] }
export const LIVE_MAX = 64;
export const LIVE_OK = /^[0-9a-z.-]{1,64}$/;

/** units = 칸마다 1을 몇으로 쪼개나 (100 이면 0.01 까지) */
export const packLive = (race: number, s: Sample, units: number[]): string => [race, Math.round(s.t), ...s.p.map((v, i) => Math.round(v * units[i]))].map((n) => n.toString(36)).join('.');
/** 다른 판의 것이나 모르는 모양이면 null */
export function unpackLive(raw: unknown, race: number, units: number[]): Sample | null {
  if (typeof raw !== 'string' || !LIVE_OK.test(raw)) return null; const v = raw.split('.').map((x) => parseInt(x, 36));
  return v.length === units.length + 2 && v.every(Number.isFinite) && v[0] === race ? { t: v[1], p: units.map((u, i) => v[i + 2] / u) } : null;
}

export interface FollowOpts {
  /** 자리 p 에서 ms 뒤를 어림한다 */
  ahead: (p: number[], ms: number) => number[];
  /** 어긋난 것을 없애는 빠르기 (ms). 클수록 부드럽고, 작을수록 정확하다 */
  tau?: number;
  /** 소식이 끊겨도 이만큼까지만 앞을 어림한다 (ms) */
  most?: number;
  /** 첫 칸이 이만큼 넘게 어긋나면 잇지 않고 바로 옮긴다 */
  jump?: number;
}
/** 남의 카트 하나를 따라가기 */
export class Follower {
  private last: Sample | null = null;
  private err: number[] = [];
  private from = 0;
  constructor(private o: FollowOpts) {}
  /** 마지막 소식의 시각 (없으면 −Infinity) */
  get heard(): number { return this.last?.t ?? -Infinity; }
  private guess(t: number): number[] { const l = this.last!; return this.o.ahead(l.p, Math.min(this.o.most ?? 1_200, Math.max(0, t - l.t))); }
  /** 새 소식. now 는 지금 시각 (보낸 쪽과 같은 시계). 늦게 온 옛 소식은 버린다 */
  feed(s: Sample, now: number): boolean {
    if (s.t <= this.heard) return false;
    const was = this.last ? this.at(now) : null; this.last = s; const is = this.guess(now);
    this.err = was && Math.abs(was[0] - is[0]) < (this.o.jump ?? 15) ? is.map((v, i) => was[i] - v) : is.map(() => 0); this.from = now; return true;
  }
  /** 시각 t 에 그릴 자리 */
  at(t: number): number[] { const k = Math.exp(-Math.max(0, t - this.from) / (this.o.tau ?? 220)); return this.guess(t).map((v, i) => v + (this.err[i] ?? 0) * k); }
}

// 모든 게임 규칙이 따르는 모양 (설계안 2-3).
// 규칙 코드는 화면도 네트워크도 모른다. 같은 코드를 온라인 심판 · 폰 하나 모드 · NPC · 시험이 같이 쓴다.

/** 심판이 규칙 코드에 넘겨주는 자리 정보. */
export interface SeatInfo {
  id: string;
  isNpc: boolean;
  role: 'player' | 'spectator';
  /** 자리를 비운 시간(ms). 접속 중이고 화면을 보고 있으면 0. */
  awayMs: number;
  /** 「🚽 잠깐 다녀올게」를 누른 상태 */
  brb: boolean;
}

export interface Ctx {
  /** 서버 시각(ms) */
  now: number;
  seats: SeatInfo[];
}

/** 게임 기록 한 줄. 이름은 화면에서 자리 id로 찾아 붙인다 (이름이 바뀌어도 맞게). */
export interface LogEntry {
  at: number;
  kind: string;
  seats?: string[];
  n?: number;
}

export interface BaseState {
  game: string;
  log: LogEntry[];
}

export type ApplyResult<S> = S | { error: string };

export interface GameRules<S extends BaseState, A, Settings> {
  id: string;
  title: string;
  /** 규칙이 바뀌면 올린다. 방 안 폰들의 값이 다르면 시작을 막는다. */
  rulesVersion: number;
  defaultSettings: Settings;
  init(settings: Settings, ctx: Ctx, seed: number): S;
  /** 플레이어 행동 처리. 순수 함수: 같은 입력이면 같은 결과. */
  apply(state: S, seatId: string, action: A, ctx: Ctx): ApplyResult<S>;
  /** 시간이 흐를 때(0.5초마다): 제한시간, NPC 차례, 자리 비운 사람 대리. 바뀐 게 없으면 null. */
  tick(state: S, ctx: Ctx): S | null;
  /** 모두에게 보여도 되는 것만. */
  publicView(state: S): unknown;
  /** 그 자리 사람에게만 보이는 것 (손패 · 주사위). 없으면 null. */
  privateView(state: S, seatId: string): unknown | null;
  /** Firebase는 빈 배열 · 빈 객체를 저장하지 않아서, 다시 읽은 상태의 빈칸을 채운다. */
  normalize(raw: unknown): S;
}

export function isError<S>(r: ApplyResult<S>): r is { error: string } {
  return typeof r === 'object' && r !== null && 'error' in r;
}

/** 자리 비움 판정 기준 (설계안 2-5) */
export const AWAY_PROXY_MS = 10_000; // 10초 넘게 비우면 대리 NPC
export const AWAY_SITOUT_MS = 5 * 60_000; // 5분 넘게 비우면 다음 판부터 쉬기

export function isSittingOut(s: SeatInfo): boolean {
  return s.brb || s.awayMs >= AWAY_SITOUT_MS;
}

export function needsProxy(s: SeatInfo): boolean {
  return !s.isNpc && (s.brb || s.awayMs >= AWAY_PROXY_MS);
}

export function pushLog(log: LogEntry[], entry: LogEntry, max = 30): LogEntry[] {
  const next = [...log, entry];
  return next.length > max ? next.slice(next.length - max) : next;
}

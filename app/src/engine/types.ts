// 모든 게임 규칙이 따르는 모양 (설계안 2-3).
// 규칙 코드는 화면도 네트워크도 모른다. 같은 코드를 온라인 심판 · 폰 하나 모드 · NPC · 시험이 같이 쓴다.

import type { AboutLine } from '../data/gameAbout';
import type { Seen } from './fresh';

/** 심판이 규칙 코드에 넘겨주는 자리 정보. */
export interface SeatInfo {
  id: string;
  isNpc: boolean;
  role: 'player' | 'spectator';
  /** 자리를 비운 시간(ms). 접속 중이고 화면을 보고 있으면 0. */
  awayMs: number;
  /** 「🚽 잠깐 다녀올게」를 누른 상태 */
  brb: boolean;
  /** NPC 난이도 (설계안 6-1). 사람 자리는 없음 */
  npcLevel?: NpcLevel;
  /** 사람의 번호. 나갔다가 새 자리로 돌아온 사람을 알아볼 때 (온 가족 말판 여행) */
  uid?: string;
}

export type NpcLevel = 'easy' | 'normal' | 'hard';

/** 배틀칩 (설계안 7-6): 방 안에서 게임을 바꿔도 이어진다. debt 는 가족 대출 누적 */
export interface Chips {
  n: number;
  debt: number;
}

export const START_CHIPS = 1000;
export const LOAN = 500;

export interface Ctx {
  /** 서버 시각(ms) */
  now: number;
  seats: SeatInfo[];
  /** 행동에 서버가 찍은 시각. 심판 폰의 시계가 틀려도 쉬는 시간을 못 늘리게 (engine/pause.ts) */
  at?: number;
  /** 방에 저장된 배틀칩 (자리별) */
  chips?: Record<string, Chips>;
  /** 이 방에서 요즘 나온 질문 · 낱말 · 판 (engine/fresh.ts). 숨은 정보라서 화면에는 안 보낸다 */
  seen?: Seen;
  /** 방장의 자리 (온라인 심판만 안다) */
  host?: string;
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

/** 대기실 스위치 하나 (설계안: 하우스룰은 전부 스위치) */
export interface SettingDef {
  key: string;
  label: string;
  help?: string;
  /** shelf = 칸이 많을 때 묶어 보일 갈래 이름. about = 고르기 전에 볼 설명 (게임을 고르는 스위치만. label 은 「그림 이름」 꼴) */
  options: { value: string | number; label: string; shelf?: string; about?: AboutLine }[];
  /** 다른 스위치 값에 따라 보일 때만 */
  showIf?: (s: Record<string, unknown>) => boolean;
}

/** 대기실에 켜진 것으로 보일 값. 지금 값이 보이는 칸에 없으면 첫 칸 (규칙 코드도 그렇게 고친다: 주사위 마당 fixSettings) */
export function shownValue(d: SettingDef, cur: Record<string, unknown>): unknown {
  return d.options.some((o) => o.value === cur[d.key]) ? cur[d.key] : d.options[0]?.value;
}

export type ApplyResult<S> = S | { error: string };

export interface GameRules<S extends BaseState, A, Settings> {
  id: string;
  title: string;
  /** 규칙이 바뀌면 올린다. 방 안 폰들의 값이 다르면 시작을 막는다. */
  rulesVersion: number;
  defaultSettings: Settings;
  settingsSchema?: SettingDef[];
  init(settings: Settings, ctx: Ctx, seed: number): S;
  /** 플레이어 행동 처리. 순수 함수: 같은 입력이면 같은 결과. */
  apply(state: S, seatId: string, action: A, ctx: Ctx): ApplyResult<S>;
  /** 시간이 흐를 때(0.5초마다): 제한시간, NPC 차례, 자리 비운 사람 대리. 바뀐 게 없으면 null. */
  tick(state: S, ctx: Ctx): S | null;
  /** 모두에게 보여도 되는 것만. */
  publicView(state: S): unknown;
  /** 그 자리 사람에게만 보이는 것 (손패 · 주사위). 없으면 null. */
  privateView(state: S, seatId: string): unknown | null;
  /** 모두 동시에 하는 게임: 공개 화면에서 가린 내 것(privateView)을 도로 합친 「내 화면」. 없으면 공개 화면 그대로 */
  withMine?(view: unknown, priv: unknown, seatId: string): unknown;
  /** 자주 오는 가벼운 행동인가. 심판이 하나마다 쓰지 않고 모아서 다음 박자(0.5초)에 한 번에 쓴다 (Firebase 에 쓰는 양을 줄인다). 앞뒤 상태를 보고 정해도 된다 */
  lazy?(action: A, before?: S, after?: S): boolean;
  /** 배틀칩을 쓰는 게임이면 지금 자리별 배틀칩. 심판이 방에 저장한다 */
  chips?(state: S): Record<string, Chips> | null;
  /** 이번 게임에서 나온 질문 · 낱말 · 판. 심판이 방에 모아 두고 다음 게임에 ctx.seen 으로 넘긴다 */
  seen?(state: S): Seen;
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

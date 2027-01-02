// 온 가족 말판 여행의 상태. 심판이 통째로 적고 이어받는다 (engine/trip.ts).
import type { BaseState, LogEntry } from '../types';
import type { FestLog } from '../fest';
import type { Hinder } from '../hinder';
import type { TripLen } from './map';

export interface TripSettings { len: TripLen; level: 'easy' | 'normal' | 'hard'; hinder: Hinder }
/**
 * wait 사람을 기다림 · hello 떠나기 전 · day 새 날 · turn 굴리기를 기다림 · ask 고르기 · move 말이 움직임 · card 무슨 일이 생김
 * next 놀이 소개 · play 놀이 중 · over 그 놀이의 끝 화면 · tally 놀이 결과 · last 막차 · end 사진첩(끝)
 */
export type TripStep = 'wait' | 'hello' | 'day' | 'turn' | 'ask' | 'move' | 'card' | 'next' | 'play' | 'over' | 'tally' | 'last' | 'end';
/** 줄 서 있는 일. 하나씩 꺼내서 한 장면이 된다 */
export type Op =
  | { o: 'day' } | { o: 'turn' } | { o: 'after' } | { o: 'again' } | { o: 'close' } | { o: 'end' }
  | { o: 'go'; s: string; n: number; land?: 1; dice?: number[]; plus?: number; way?: 0 | 1; w?: string; k?: string }
  | { o: 'back'; s: string; n: number }
  | { o: 'to'; s: string; i: number; land?: 1 }
  | { o: 'many'; m: Record<string, number> }
  | { o: 'swap'; a: string; b: string }
  | { o: 'land'; s: string } | { o: 'item'; s: string } | { o: 'buff'; s: string } | { o: 'goal'; s: string }
  | { o: 'play'; how: PlayHow; by: string } | { o: 'duel'; by: string };
export type PlayHow = 'all' | 'coop' | 'fin' | 'duel';

/** 지금 화면에 보이는 장면 */
export interface Scene {
  /** roll · walk · fly · ride · swap / snack · gift · trap · event · closed · cheer · goal · fair · umb / fork · pick · rival */
  k: string;
  s?: string; to?: string; id?: string; r?: number; n?: number;
  dice?: number[]; plus?: number;
  /** 누가 어느 길로 (첫 칸은 떠난 칸) */
  mv?: Record<string, number[]>;
  /** 사진이 늘고 준 것 (이미 더해져 있다) */
  d?: Record<string, number>;
  /** 명소에서 찍은 것: 사람 → 고장 번호 */
  snap?: Record<string, number>;
  item?: string; items?: Record<string, string>;
  ask?: string[]; pot?: number;
  /** 놀이 등수 · 별 */
  rk?: Record<string, number>; star?: number;
}
export interface Play { k: string; how: PlayHow; by: string; duo: string[]; bet: Record<string, string>; ok: Record<string, boolean> }
export interface Snap { c: string; s: string; day: number; n?: number; to?: string }
export interface Count { step: number; ride: number; boom: number; win: number; play: number; cheer: number; lost: number; gate: number }
export interface Gone { u: string; pos: number; ph: number; best: number; bag: string[]; tk: number; cnt: Count }

export interface TripState extends BaseState {
  game: 'trip'; s: TripSettings; phase: 'wait' | 'play' | 'final'; phaseAt: number;
  rng: number; seed: number; /** 말판을 만들 때의 사람 수 */ crowd: number;
  /** 며칠째 (다른 게임의 「판」과 같은 칸) */
  round: number; sky: string;
  participants: string[]; /** 오늘 몇 번째 차례 */ ti: number; turn: string; /** 지금까지의 차례 수 */ turnNo: number;
  step: TripStep; at: number; until: number; sc: Scene; q: Op[];
  pos: Record<string, number>; ph: Record<string, number>; bag: Record<string, string[]>; tk: Record<string, number>; best: Record<string, number>; buff: Record<string, boolean>; cnt: Record<string, Count>;
  cheer: Record<string, boolean>; /** 이번 차례에 늘어난 사진 */ gain: number; lens: boolean; chain: number;
  /** 지금 묻고 있는 사건 */
  ev: string;
  used: string[]; /** 오늘 놀이를 했나 · 놀이 없이 지난 날 · 협동을 했나 */ played: boolean; dry: number; coop: boolean;
  first: Record<string, string>; goal: string[]; /** 막차가 떠나는 날 (0 이면 아직) */ last: number;
  g: Play | null; sub: BaseState | null; subNo: number; games: string[]; plays: FestLog[];
  uid: Record<string, string>; gone: Record<string, Gone>; album: Snap[];
  /** 끝난 뒤의 점수 (다른 게임과 같은 칸) */
  points: Record<string, number>;
  log: LogEntry[];
}
export type TripAction =
  | { type: 'trip'; do: 'roll'; i?: string; who?: string; n?: number }
  | { type: 'trip'; do: 'pick'; v: string }
  | { type: 'trip'; do: 'ok' | 'cheer' | 'next' | 'skip' | 'finish' }
  | { type: 'trip'; do: 'bet'; v: string };

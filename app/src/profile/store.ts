// 폰에만 저장하는 것들: 프로필 · 설정 · 마지막 방 (설계안 4장, 2-5)
import type { NameParts } from './name';
import type { Deco } from './deco';
import { FACES, BGS, ACCS, COLORS } from '../data/names';
import { fixSeen, type Seen } from '../engine/fresh';
import type { FestOpts } from '../engine/fest/events';

export interface Avatar { face: string; bg: string; acc: string }

export interface Profile {
  parts: NameParts;
  avatar: Avatar;
  color: string;
  /** 말풍선 꾸미기 (설계안 5-2). 없으면 기본 */
  deco?: Deco;
}

export interface Settings {
  sound: boolean;
  /** 소리 크기. 없으면 크게 (지금까지와 같다) */
  volume?: 'low' | 'mid' | 'high';
  /** 그림: 폰이 느리면 가볍게 (ui/gfx.ts). 없으면 알아서 */
  look?: Look;
  /** 0.89.0 까지의 연출 설정 (읽기만 한다) */
  fx?: 'full' | 'light';
  vibrate: boolean;
  /** 나한테 던지기 금지 (설계안 5-4) */
  noThrow?: boolean;
  /** 화면: 자동(넓고 옆으로 길면 가로) · 세로 · 가로 */
  layout?: Layout;
}

export type Layout = 'auto' | 'tall' | 'wide';
export type Look = 'auto' | 'full' | 'mid' | 'light' | 'tiny';

export interface LastRoom {
  code: string;
  at: number;
  /** 화면을 뒤로 보낸 서버 시각. 돌아왔을 때 「놓친 일 요약」에 쓴다 */
  hiddenAt?: number;
}

const K = { profile: 'jw.profile', settings: 'jw.settings', last: 'jw.last', hint: 'jw.inappHint' };

function read<T>(key: string): T | null {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, v: unknown) {
  try {
    if (v === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* 저장 공간이 막힌 브라우저는 그냥 넘어간다 */
  }
}

export function randomProfile(): Profile {
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  return {
    parts: { mod: '', title: '', emoji: '' },
    avatar: { face: pick(FACES).emoji, bg: pick(BGS), acc: ACCS[0] },
    color: pick(COLORS),
  };
}

export const loadProfile = () => read<Profile>(K.profile);
export const saveProfile = (p: Profile) => write(K.profile, p);
/** 게임이 도는 동안 장면마다 물어보므로, 글이 그대로면 다시 풀지 않는다 */
let known: { raw: string | null; s: Settings } | null = null;
export function loadSettings(): Settings {
  let raw: string | null = null; try { raw = localStorage.getItem(K.settings); } catch { /* 막힌 브라우저 */ }
  if (!known || known.raw !== raw) known = { raw, s: { sound: true, vibrate: true, layout: 'auto', ...(read<Settings>(K.settings) ?? {}) } };
  return { ...known.s };
}
export const saveSettings = (s: Settings) => write(K.settings, s);
export const loadLast = () => read<LastRoom>(K.last);
export const saveLast = (l: LastRoom | null) => write(K.last, l);
/** 시험 중인 게임 보기: 주소에 ?try 를 붙여 한 번 열면 그 폰에 남는다 (?try=off 면 지운다) */
export function trialOn(): boolean { try { const q = new URLSearchParams(location.search).get('try'); if (q !== null) write('jw.try', q === 'off' ? null : true); return read<boolean>('jw.try') === true; } catch { return false; } }
export const inAppHintSeen = () => read<boolean>(K.hint) === true;
export const markInAppHintSeen = () => write(K.hint, true);

/** 이 폰에서 요즘 시작한 게임 (catalog.ts 의 key, 새것부터). 게임 고르기의 「최근」 */
export const RECENT_MAX = 8;
export const loadRecent = (): string[] => { const v = read<unknown>('jw.recent'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, RECENT_MAX) : []; };
export const pushRecent = (key: string) => write('jw.recent', [key, ...loadRecent().filter((x) => x !== key)].slice(0, RECENT_MAX));

/** 운동회에서 골라 둔 것 (방해 · 3D · 빼고 싶은 종목). 다음에도 그대로 */
export const loadFestOpts = (): FestOpts => { const v = read<Partial<FestOpts>>('jw.fest'); return { hinder: v?.hinder === 'off' ? 'off' : 'on', d3: v?.d3 === true, off: Array.isArray(v?.off) ? v.off.filter((x): x is string => typeof x === 'string') : [] }; };
export const saveFestOpts = (o: FestOpts) => write('jw.fest', o);
/** 요즘 나온 질문 · 낱말 · 판 (engine/fresh.ts). 이 폰이 심판을 보거나 폰 하나 모드로 놀 때 적는다: 며칠 뒤 새 방에서도 덜 겹친다 */
export const loadSeen = (): Seen => fixSeen(read<unknown>('jw.seen'));
export const saveSeen = (s: Seen) => write('jw.seen', s);

/** 택배 대결을 하다가 새로고침한 폰이 쌓던 판을 이어 하게, 이 창이 열려 있는 동안만 적어 둔다 */
const DUEL = 'jw.duel';
export function saveDuel(key: string, run: unknown) { try { sessionStorage.setItem(DUEL, JSON.stringify({ key, run })); } catch { /* 저장이 막혀도 게임은 된다 */ } }
export function loadDuel(key: string): unknown { try { const v = JSON.parse(sessionStorage.getItem(DUEL) ?? 'null') as { key?: string; run?: unknown } | null; return v?.key === key ? v.run ?? null : null; } catch { return null; } }

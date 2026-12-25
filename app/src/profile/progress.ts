// 업적 기록과 「내 코드」 (설계안 7-1)
// 기록은 이 폰에도 두고, 서버(profiles/{내 코드})에도 둔다. 코드를 다른 폰에 넣으면 기록이 이어진다.
// 이 파일은 순수 계산과 폰 저장만 한다. 서버 읽기 · 쓰기는 net/profiles.ts.
import { ACHIEVEMENTS, countOf } from '../engine/achievements';

export const PROGRESS_VERSION = 1;

export interface Progress {
  v: number;
  /** 마지막으로 바뀐 때 */
  at: number;
  /** 고른 칭호 id ('' 이면 안 붙임) */
  title: string;
  /** 해낸 횟수 */
  c: Record<string, number>;
  /** 얻은 업적과 처음 얻은 때 */
  got: Record<string, number>;
}

export const emptyProgress = (): Progress => ({ v: PROGRESS_VERSION, at: 0, title: '', c: {}, got: {} });

/** 코드 글자: 헷갈리는 0 O 1 I 는 뺐다 (firebase/build-rules.mjs 의 CODE_CHARS 와 같아야 한다) */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LEN = 8;

/** 새 코드 (32글자 × 8자리 ≈ 1조 가지라서 아무 코드나 넣어서 맞히기 어렵다) */
export function newCode(rand: (n: number) => number = cryptoInt): string {
  let s = '';
  for (let i = 0; i < CODE_LEN; i++) s += CODE_ALPHABET[rand(CODE_ALPHABET.length)];
  return s;
}

function cryptoInt(n: number): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] % n;
}

/** 사람이 친 코드를 다듬는다: 소문자 · 띄어쓰기 · 줄표를 정리하고, 0→O 가 아니라 틀린 것으로 본다 */
export function cleanCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[\s-]/g, '');
  if (s.length !== CODE_LEN) return null;
  for (const ch of s) if (!CODE_ALPHABET.includes(ch)) return null;
  return s;
}

export const formatCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;

/** 서버나 옛 기록에서 온 값을 안전한 모양으로 (Firebase 는 빈 칸을 지워서 보낸다) */
export function normalizeProgress(raw: unknown): Progress {
  const r = (raw ?? {}) as Partial<Progress>;
  const nums = (o: unknown) => {
    const out: Record<string, number> = {};
    if (o && typeof o === 'object') {
      for (const [k, v] of Object.entries(o)) if (typeof v === 'number' && v >= 0) out[k] = v;
    }
    return out;
  };
  return {
    v: PROGRESS_VERSION,
    at: typeof r.at === 'number' ? r.at : 0,
    title: typeof r.title === 'string' ? r.title : '',
    c: nums(r.c),
    got: nums(r.got),
  };
}

/** 횟수가 채워진 업적을 got 에 올린다. 새로 얻은 id 목록도 돌려준다 */
export function settle(p: Progress, now: number): { p: Progress; fresh: string[] } {
  const got = { ...p.got };
  const fresh: string[] = [];
  // 「칭호 부자」 는 다른 칭호 수를 보므로 맨 끝에 다시 본다
  for (const a of [...ACHIEVEMENTS.filter((x) => x.id !== 'rich'), ...ACHIEVEMENTS.filter((x) => x.id === 'rich')]) {
    if (got[a.id] === undefined && countOf(a, { c: p.c, got }) >= a.need) {
      got[a.id] = now;
      fresh.push(a.id);
    }
  }
  return { p: fresh.length > 0 ? { ...p, got, at: now } : p, fresh };
}

/** 해낸 일 id 들을 1씩 더한다 */
export function addCounts(p: Progress, ids: string[], now: number): { p: Progress; fresh: string[] } {
  if (ids.length === 0) return { p, fresh: [] };
  const c = { ...p.c };
  for (const id of ids) c[id] = Math.min(1_000_000, (c[id] ?? 0) + 1);
  return settle({ ...p, c, at: now }, now);
}

/**
 * 두 기록 합치기 (폰 ↔ 서버). 횟수는 큰 쪽, 업적은 둘 다 (먼저 얻은 때).
 * 칭호는 base 쪽(서버)을 따른다. base 에 칭호가 없을 때만 다른 쪽 것을 쓴다.
 */
export function mergeProgress(base: Progress, other: Progress): Progress {
  const c = { ...base.c };
  for (const [k, v] of Object.entries(other.c)) c[k] = Math.max(c[k] ?? 0, v);
  const got = { ...base.got };
  for (const [k, v] of Object.entries(other.got)) got[k] = got[k] === undefined ? v : Math.min(got[k], v);
  const title = base.title || other.title;
  return { v: PROGRESS_VERSION, at: Math.max(base.at, other.at), title: got[title] !== undefined ? title : '', c, got };
}

/** 칭호 고르기 (얻은 것만, '' 은 떼기) */
export function withTitle(p: Progress, id: string, now: number): Progress {
  if (id !== '' && p.got[id] === undefined) return p;
  return { ...p, title: id, at: now };
}

// ── 폰 저장 ──
const K = { progress: 'jw.progress', code: 'jw.code' };

export function loadProgress(): Progress {
  try {
    const v = localStorage.getItem(K.progress);
    return v ? normalizeProgress(JSON.parse(v)) : emptyProgress();
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(p: Progress) {
  try { localStorage.setItem(K.progress, JSON.stringify(p)); } catch { /* 저장 공간이 막혔다 */ }
}

export function loadCode(): string | null {
  try {
    const v = localStorage.getItem(K.code);
    return v ? cleanCode(v) : null;
  } catch {
    return null;
  }
}

export function saveCode(code: string | null) {
  try {
    if (code) localStorage.setItem(K.code, code);
    else localStorage.removeItem(K.code);
  } catch { /* 저장 공간이 막혔다 */ }
}

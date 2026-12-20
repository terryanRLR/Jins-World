// 이 폰 사람의 업적 기록을 들고 있는 곳. 폰 저장과 서버 맞추기를 이어 준다.
import { useEffect, useState } from 'preact/hooks';
import { fetchProfile, syncProfile } from '../net/profiles';
import {
  type Progress, addCounts, cleanCode, loadCode, loadProgress, mergeProgress, newCode,
  saveCode, saveProgress, withTitle,
} from './progress';

let progress: Progress = loadProgress();
let code: string | null = loadCode();
const listeners = new Set<() => void>();

function set(p: Progress) {
  progress = p;
  saveProgress(p);
  for (const f of listeners) f();
}

export const getProgress = () => progress;
export const getCode = () => code;

function setCode(c: string | null) {
  code = c;
  saveCode(c);
  for (const f of listeners) f();
}

/** 코드가 없으면 만든다 (서버에 기록을 두려면 코드가 있어야 한다) */
export function ensureCode(): string {
  if (!code) setCode(newCode());
  return code!;
}

/** 서버와 맞춘다. 성공하면 true */
export async function syncNow(add: string[] = [], title?: string): Promise<boolean> {
  const c = ensureCode();
  const merged = await syncProfile(c, progress, add, title);
  if (!merged || c !== code) return false;
  set(mergeProgress(merged, progress));
  return true;
}

/** 방에서 해낸 일을 적는다. 새로 얻은 업적 id 를 돌려준다 */
export function record(ids: string[]): string[] {
  if (ids.length === 0) return [];
  const r = addCounts(progress, ids, Date.now());
  set(r.p);
  void syncNow(ids);
  return r.fresh;
}

/** 칭호 고르기 ('' 은 떼기) */
export function chooseTitle(id: string) {
  set(withTitle(progress, id, Date.now()));
  void syncNow([], id);
}

export type EnterCodeResult = 'ok' | 'bad' | 'missing' | 'offline' | 'same';

/**
 * 다른 폰에서 쓰던 코드를 넣는다.
 * 이 폰에 코드가 이미 있으면 새 코드의 기록으로 바꾼다 (원래 코드의 기록은 서버에 그대로 남는다).
 * 코드가 없던 폰이면 이 폰에서 한 것까지 합친다.
 */
export async function enterCode(input: string): Promise<EnterCodeResult> {
  const c = cleanCode(input);
  if (!c) return 'bad';
  if (c === code) return 'same';
  let server: Progress | null;
  try { server = await fetchProfile(c); } catch { return 'offline'; }
  if (!server) return 'missing';
  const hadCode = code !== null;
  setCode(c);
  set(hadCode ? server : mergeProgress(server, progress));
  if (!hadCode) void syncNow();
  return 'ok';
}

/** 화면이 기록 · 코드가 바뀔 때 다시 그리게 */
export function useProgress(): { progress: Progress; code: string | null } {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  return { progress, code };
}

// 서버에 둔 업적 기록 (profiles/{내 코드}). 설계안 7-1 · 보안 규칙은 firebase/build-rules.mjs.
// 서버 쓰기가 실패해도(인터넷 끊김 · 보안 규칙을 아직 다시 게시 안 함) 게임은 그대로 간다.
// 폰에 둔 기록이 있으니, 다음에 다시 맞춘다.
import { get, ref, runTransaction } from 'firebase/database';
import { getDb, isConfigured } from './firebase';
import { serverNow } from './time';
import {
  type Progress, addCounts, emptyProgress, mergeProgress, normalizeProgress, settle, withTitle,
} from '../profile/progress';

const path = (code: string) => `profiles/${code}`;

/** 서버로 보낼 모양 (빈 칸은 Firebase 가 지우므로 그대로 보내도 된다) */
const toServer = (p: Progress): Progress => ({ ...p, at: serverNow() });

/** 서버에 그 코드의 기록이 있나 (없으면 null, 못 읽으면 예외) */
export async function fetchProfile(code: string): Promise<Progress | null> {
  const s = await Promise.race([
    get(ref(getDb(), path(code))),
    new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), 8000)),
  ]);
  return s.exists() ? normalizeProgress(s.val()) : null;
}

/**
 * 서버 기록과 폰 기록을 맞춘다. add 가 있으면 서버 쪽에도 그만큼 더한 뒤 합친다
 * (다른 폰에서 같은 코드로 한 것까지 모두 쌓이게).
 * 성공하면 합친 기록을, 실패하면 null 을 돌려준다.
 */
export async function syncProfile(code: string, local: Progress, add: string[] = [], title?: string): Promise<Progress | null> {
  if (!isConfigured()) return null;
  try {
    const res = await runTransaction(ref(getDb(), path(code)), (cur) => {
      const now = serverNow();
      let server = cur ? normalizeProgress(cur) : emptyProgress();
      server = addCounts(server, add, now).p;
      let merged = settle(mergeProgress(server, local), now).p;
      if (title !== undefined) merged = withTitle(merged, title, now);
      return toServer(merged);
    }, { applyLocally: false });
    if (!res.committed) return null;
    return normalizeProgress(res.snapshot.val());
  } catch {
    return null;
  }
}

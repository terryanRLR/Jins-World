import { onValue, ref } from 'firebase/database';
import { getDb } from './firebase';

let offset = 0;
let started = false;

/** 서버 시각(ms). 제한시간 · 자리 비움은 모두 서버 시각 기준이다 (설계안 2-4). */
export function serverNow(): number {
  if (!started) {
    started = true;
    onValue(ref(getDb(), '.info/serverTimeOffset'), (s) => {
      offset = s.val() ?? 0;
    });
  }
  return Date.now() + offset;
}

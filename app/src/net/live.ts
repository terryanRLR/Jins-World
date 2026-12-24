// 실시간 자리 나누기: 폰마다 제 자리 한 줄을 rooms/<방>/live/<자리> 에 덮어쓰고, 남의 줄을 바로 받는다.
// 심판을 안 거쳐서 빠르다 (state 는 0.5초에 한 번). 무엇이 적힌 줄인지는 모른다: 셈은 engine/live.ts, 뜻은 게임이 안다.
// 보안 규칙(live)을 아직 게시하지 않았거나 쓰기가 거절되면 fast 가 false 가 되고, 게임은 심판이 적는 자리로 계속된다.
import { onChildAdded, onChildChanged, onValue, ref, set } from 'firebase/database';
import { LIVE_OK } from '../engine/live';
import { getDb } from './firebase';

export interface LiveLink {
  /** 내 줄 보내기. 앞의 것이 아직 가는 중이면 건너뛴다 (밀린 옛 자리를 쌓지 않는다) */
  send: (line: string) => void;
  fast: () => boolean;
  stop: () => void;
}
export type OpenLive = (on: (seat: string, line: string) => void) => LiveLink;

/** 답을 기다리는 쓰기가 이만큼이면 더 안 보낸다 */
const MAX_FLIGHT = 2;

export function openLive(code: string, seat: string, on: (seat: string, line: string) => void): LiveLink {
  const base = `rooms/${code}/live`; const db = getDb(); let shut = false; let open = true; let online = false; let flight = 0; let ok = false;
  const got = (c: { key: string | null; val: () => unknown }) => { ok = true; const v = c.val(); if (!shut && c.key && c.key !== seat && typeof v === 'string') on(c.key, v); };
  const fail = () => { open = false; };
  const offs = [onValue(ref(db, '.info/connected'), (s) => { online = s.val() === true; }), onChildAdded(ref(db, base), got, fail), onChildChanged(ref(db, base), got, fail)];
  return {
    send(line) {
      if (shut || !open || !online || flight >= MAX_FLIGHT || !LIVE_OK.test(line)) return; flight += 1;
      set(ref(db, `${base}/${seat}`), line).then(() => { ok = true; }, (e: { code?: string }) => { if (String(e?.code ?? e).includes('PERMISSION_DENIED')) open = false; }).finally(() => { flight -= 1; });
    },
    // 한 번이라도 오간 적이 있어야 빠른 길로 친다: 그 전에는 심판에게도 자주 알린다
    fast: () => open && ok && online,
    stop() { shut = true; offs.forEach((f) => f()); },
  };
}

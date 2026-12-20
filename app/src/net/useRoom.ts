// 방 데이터를 실시간으로 받아 화면에 넘긴다.
// 읽기 권한 순서: meta · players · presence 는 누구나 → 내 자리가 확인되면 state · chat · fx · private
import { useEffect, useState } from 'preact/hooks';
import {
  limitToLast, onChildAdded, onValue, query, ref, startAt, orderByChild,
} from 'firebase/database';
import { getDb } from './firebase';
import { serverNow } from './time';
import type { Chips } from '../engine/types';
import type { ChatMsg, Claim, FxMsg, Meta, Player, Presence, SitRequest } from './room';

export interface RoomData {
  loaded: boolean;
  gone: boolean;
  meta: Meta | null;
  players: Record<string, Player>;
  presence: Record<string, Presence>;
  claims: Record<string, Claim>;
  requests: Record<string, SitRequest>;
  approvals: Record<string, boolean>;
  /** 내가 보낸 「자리에 앉기 요청」이 아직 남아 있나 */
  myRequest: boolean;
  mySeat: string | null;
  state: Record<string, unknown> | null;
  priv: unknown;
  /** 게임별 대기실 스위치 */
  settings: Record<string, Record<string, unknown>>;
  /** 자리별 배틀칩 */
  chips: Record<string, Chips>;
  chat: (ChatMsg & { id: string })[];
  fx: (FxMsg & { id: string })[];
  error: { msg: string; at: number } | null;
  connected: boolean;
}

const empty: RoomData = {
  loaded: false, gone: false, meta: null, players: {}, presence: {}, claims: {}, requests: {},
  approvals: {}, myRequest: false, mySeat: null, state: null, priv: null, settings: {}, chips: {}, chat: [], fx: [], error: null, connected: true,
};

export function useRoom(code: string, uid: string): RoomData {
  const [d, setD] = useState<RoomData>(empty);
  const set = (patch: Partial<RoomData>) => setD((prev) => ({ ...prev, ...patch }));
  const base = `rooms/${code}`;

  // 누구나 읽는 것
  useEffect(() => {
    const db = getDb();
    setD(empty);
    const offs = [
      onValue(ref(db, `${base}/meta`), (s) => set({ meta: s.val(), loaded: true, gone: !s.exists() })),
      onValue(ref(db, `${base}/players`), (s) => set({ players: s.val() ?? {} })),
      onValue(ref(db, `${base}/presence`), (s) => set({ presence: s.val() ?? {} })),
      onValue(ref(db, `${base}/claims`), (s) => set({ claims: s.val() ?? {} })),
      onValue(ref(db, `${base}/approvals`), (s) => set({ approvals: s.val() ?? {} })),
      onValue(ref(db, '.info/connected'), (s) => set({ connected: s.val() === true })),
      onValue(ref(db, `${base}/members/${uid}`), (s) => set({ mySeat: s.val() ?? null })),
      onValue(ref(db, `${base}/requests/${uid}`), (s) => set({ myRequest: s.exists() }), () => {}),
    ];
    return () => offs.forEach((off) => off());
  }, [code, uid]);

  const seatOwner = d.mySeat ? d.players[d.mySeat]?.uid : undefined;
  const isMember = !!d.mySeat && seatOwner === uid;
  const isHost = d.meta?.host?.uid === uid;

  // 방 사람만 읽는 것
  useEffect(() => {
    if (!isMember || !d.mySeat) {
      set({ state: null, priv: null, settings: {}, chips: {}, chat: [], fx: [], error: null });
      return;
    }
    const db = getDb();
    const seat = d.mySeat;
    const offs = [
      onValue(ref(db, `${base}/state`), (s) => set({ state: s.val() })),
      onValue(ref(db, `${base}/private/${seat}`), (s) => set({ priv: s.val() })),
      onValue(ref(db, `${base}/settings`), (s) => set({ settings: s.val() ?? {} })),
      onValue(ref(db, `${base}/chips`), (s) => set({ chips: s.val() ?? {} })),
      onValue(ref(db, `${base}/errors/${seat}`), (s) => set({ error: s.val() })),
      onValue(query(ref(db, `${base}/chat`), limitToLast(50)), (s) => {
        const list: (ChatMsg & { id: string })[] = [];
        s.forEach((c) => {
          list.push({ id: c.key!, ...(c.val() as ChatMsg) });
        });
        set({ chat: list });
      }),
      // 리액션은 들어온 뒤의 것만 (지나간 것은 다시 날리지 않는다)
      onChildAdded(query(ref(db, `${base}/fx`), orderByChild('at'), startAt(serverNow() - 1500)), (c) => {
        const item = { id: c.key!, ...(c.val() as FxMsg) };
        setD((prev) => ({ ...prev, fx: [...prev.fx.slice(-30), item] }));
      }),
    ];
    return () => offs.forEach((off) => off());
  }, [code, isMember, d.mySeat]);

  // 방장 · 심판만 읽는 자리 요청
  useEffect(() => {
    if (!isHost) {
      set({ requests: {} });
      return;
    }
    return onValue(ref(getDb(), `${base}/requests`), (s) => set({ requests: s.val() ?? {} }), () => {});
  }, [code, isHost]);

  return d;
}

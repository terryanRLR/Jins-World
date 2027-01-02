// 방 만들기 · 들어가기 · 자리 되찾기 · 채팅 같은 Firebase 쓰기 (설계안 2-4, 2-5, 3장)
import {
  child, endAt, get, limitToFirst, orderByValue, push, query, ref, remove,
  runTransaction, serverTimestamp, update,
} from 'firebase/database';
import { packAction } from './clean';
import { getDb } from './firebase';
import { serverNow } from './time';
import { composeName } from '../profile/name';
import { getProgress } from '../profile/myProgress';
import { normalizeDeco, type Deco } from '../profile/deco';
import { loadSettings, type Profile, type Avatar } from '../profile/store';
import { APP_VERSION } from '../version';
import { RULES_VERSION } from '../engine/registry';
import type { Presence, Role } from './takeover';
import type { NpcLevel } from '../engine/types';
import { pickNpc, type NpcPick } from '../data/npcs';
import type { Fest } from '../engine/fest';

export const MAX_PLAYERS = 8;
const DAY = 86_400_000;

export interface Meta {
  createdAt?: number;
  lastActive?: number;
  host: Role;
  ref: Role;
  status: 'lobby' | 'playing';
  game: string;
  session: number;
  approvalInLobby?: boolean;
  soundMode?: 'together' | 'apart';
  /** 온 가족 운동회 (engine/fest.ts). 하는 동안만 있다 */
  fest?: unknown;
}

export interface Player {
  uid: string;
  name: string;
  auto?: boolean;
  avatar: Avatar;
  color: string;
  role: 'player' | 'spectator';
  isNpc?: boolean;
  npc?: string;
  npcLevel?: NpcLevel;
  joinedAt?: number;
  ready?: boolean;
  brb?: boolean;
  appVersion?: string;
  rulesVersion?: number;
  /** 고른 칭호 id (설계안 7-1) */
  title?: string;
  /** 나한테 던지기 금지 (설계안 5-4) */
  noThrow?: boolean;
  /** 말풍선 꾸미기 (설계안 5-2) */
  deco?: Deco;
}

export interface ChatMsg { seat: string; uid: string; text: string; at?: number }
/** 리액션 · 던지기. to 가 있으면 던지기 (설계안 5-4) */
export interface FxMsg { seat: string; uid: string; emoji: string; to?: string; at?: number }
export interface Claim { uid: string; name: string; at?: number }
export interface SitRequest { seat: string; name: string; at?: number }

export type { Presence };

const r = (path: string) => ref(getDb(), path);
const room = (code: string) => `rooms/${code}`;

export function playerRecord(profile: Profile, uid: string, role: Player['role']) {
  const n = composeName(profile.parts, profile.avatar.face);
  return {
    uid,
    name: n.text,
    auto: n.auto,
    avatar: profile.avatar,
    color: profile.color,
    deco: normalizeDeco(profile.deco),
    role,
    isNpc: false,
    joinedAt: serverTimestamp(),
    ready: false,
    brb: false,
    appVersion: APP_VERSION,
    rulesVersion: RULES_VERSION,
    title: getProgress().title,
    noThrow: loadSettings().noThrow === true,
  };
}

function newSeatId(code: string): string {
  return push(r(`${room(code)}/players`)).key!;
}

/** 24시간 넘게 안 쓴 방 몇 개를 지운다. 서버가 없어도 방이 쌓이지 않게 (설계안 2-4). */
export async function cleanupStale(): Promise<void> {
  try {
    const q = query(r('roomIndex'), orderByValue(), endAt(serverNow() - DAY), limitToFirst(5));
    const snap = await get(q);
    const jobs: Promise<unknown>[] = [];
    snap.forEach((c) => {
      jobs.push(remove(r(room(c.key!))).then(() => remove(c.ref)).catch(() => {}));
    });
    await Promise.all(jobs);
  } catch {
    /* 청소는 실패해도 괜찮다 */
  }
}

export async function createRoom(profile: Profile, uid: string): Promise<string> {
  void cleanupStale();
  for (let tries = 0; tries < 30; tries++) {
    const code = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
    const now = serverNow();
    let stale = false;
    const tx = await runTransaction(r(`roomIndex/${code}`), (cur: number | null) => {
      if (cur === null || now - cur > DAY) {
        stale = cur !== null;
        return now;
      }
      return undefined; // 쓰는 중인 번호 → 다른 번호로
    }, { applyLocally: false }).catch(() => null);
    if (!tx?.committed) continue;
    if (stale) await remove(r(room(code))).catch(() => {});
    const seat = newSeatId(code);
    await update(r(room(code)), {
      meta: {
        createdAt: serverTimestamp(),
        lastActive: serverTimestamp(),
        host: { seat, uid },
        ref: { seat, uid },
        status: 'lobby',
        game: 'dice',
        session: 0,
        approvalInLobby: false,
        soundMode: 'together',
      },
      [`players/${seat}`]: playerRecord(profile, uid, 'player'),
      [`members/${uid}`]: seat,
    });
    return code;
  }
  throw new Error('방 번호를 잡지 못했어요. 잠시 뒤 다시 해 주세요');
}

export async function getMeta(code: string): Promise<Meta | null> {
  const s = await get(r(`${room(code)}/meta`));
  return s.exists() ? (s.val() as Meta) : null;
}

export async function getPlayersAndPresence(code: string) {
  const [p, pr] = await Promise.all([get(r(`${room(code)}/players`)), get(r(`${room(code)}/presence`))]);
  return {
    players: (p.val() ?? {}) as Record<string, Player>,
    presence: (pr.val() ?? {}) as Record<string, Presence>,
  };
}

/** 이 방에 내 자리가 있으면 그 자리 id */
export async function getMySeat(code: string, uid: string): Promise<string | null> {
  const m = await get(r(`${room(code)}/members/${uid}`));
  if (!m.exists()) return null;
  const seat = m.val() as string;
  const owner = await get(r(`${room(code)}/players/${seat}/uid`));
  return owner.val() === uid ? seat : null;
}

/** 새로 자리 잡기. 대기실이면 바로 앉고, 게임 중이거나 꽉 찼으면 관전으로 들어온다. */
export async function joinNew(code: string, profile: Profile, uid: string, meta: Meta, players: Record<string, Player>) {
  const playerCount = Object.values(players).filter((p) => p.role === 'player').length;
  const canSit = meta.status === 'lobby' && !meta.approvalInLobby && playerCount < MAX_PLAYERS;
  const role: Player['role'] = canSit ? 'player' : 'spectator';
  const seat = newSeatId(code);
  await update(r(room(code)), {
    [`players/${seat}`]: playerRecord(profile, uid, role),
    [`members/${uid}`]: seat,
  });
  return { seat, role, full: playerCount >= MAX_PLAYERS };
}

/** 주인이 자리를 비운 자리를 가져온다 (설계안 2-5의 3번). */
export async function reclaimSeat(code: string, seat: string, uid: string) {
  await update(r(room(code)), {
    [`players/${seat}/uid`]: uid,
    [`players/${seat}/appVersion`]: APP_VERSION,
    [`players/${seat}/rulesVersion`]: RULES_VERSION,
    [`members/${uid}`]: seat,
    [`claims/${seat}`]: null,
  });
}

/** 주인이 아직 화면을 보고 있으면 「넘겨줄까요?」를 묻는다 */
export function requestClaim(code: string, seat: string, uid: string, name: string) {
  return update(r(room(code)), { [`claims/${seat}`]: { uid, name, at: serverTimestamp() } });
}

export async function answerClaim(code: string, seat: string, claimantUid: string, yes: boolean) {
  if (yes) await update(r(room(code)), { [`players/${seat}/uid`]: claimantUid });
  else await remove(r(`${room(code)}/claims/${seat}`));
}

/** 내 자리가 이제 내 것이 됐으면 members 를 맞춘다 (넘겨받은 쪽이 부른다) */
export function confirmMembership(code: string, seat: string, uid: string) {
  return update(r(room(code)), { [`members/${uid}`]: seat, [`claims/${seat}`]: null });
}

export function updateMyPlayer(code: string, seat: string, patch: Partial<Player>) {
  const flat: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) flat[`players/${seat}/${k}`] = v;
  return update(r(room(code)), flat);
}

export function updateProfileInRoom(code: string, seat: string, profile: Profile) {
  const n = composeName(profile.parts, profile.avatar.face);
  return updateMyPlayer(code, seat, { name: n.text, auto: n.auto, avatar: profile.avatar, color: profile.color, deco: normalizeDeco(profile.deco) });
}

export async function leaveRoom(code: string, seat: string, uid: string) {
  await update(r(room(code)), { [`players/${seat}`]: null, [`members/${uid}`]: null }).catch(() => {});
  await update(r(`${room(code)}/presence/${uid}`), { online: false, at: serverTimestamp() }).catch(() => {});
}

// ── 자리 승인 (방 잠금, 설계안 2-4) ─────────────────────────────
export function requestSit(code: string, uid: string, seat: string, name: string) {
  return update(r(room(code)), { [`requests/${uid}`]: { seat, name, at: serverTimestamp() } });
}
export function cancelSit(code: string, uid: string) {
  return remove(r(`${room(code)}/requests/${uid}`));
}
export function answerSit(code: string, uid: string, seat: string, yes: boolean) {
  return update(r(room(code)), yes
    ? { [`players/${seat}/role`]: 'player', [`approvals/${uid}`]: true, [`requests/${uid}`]: null }
    : { [`requests/${uid}`]: null });
}

// ── 방장 ───────────────────────────────────────────────────────
export function setMeta(code: string, patch: Partial<Meta>) {
  const flat: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) flat[`meta/${k}`] = v;
  return update(r(room(code)), flat);
}

/** 대기실 스위치 (방장) */
export function setGameSetting(code: string, game: string, key: string, value: unknown) {
  return update(r(room(code)), { [`settings/${game}/${key}`]: value });
}

export function startGame(code: string, game: string, session: number) {
  return setMeta(code, { status: 'playing', game, session: session + 1, fest: null });
}

/** 깨어 있는 사람이 혼자면 NPC 셋을 앉힌다 (난이도는 하나씩). away = 자리를 비운 사람, 안 센다 */
function fillNpcs(code: string, players: Record<string, Player>, away: Record<string, boolean>, flat: Record<string, unknown>) {
  const seated = Object.values(players).filter((p) => p.role === 'player'); if (Object.entries(players).filter(([seat, p]) => p.role === 'player' && !away[seat]).length >= 2) return; const have = seated.map((p) => p.npc);
  for (const level of (['easy', 'normal', 'hard'] as NpcLevel[]).slice(0, MAX_PLAYERS - seated.length)) { const pick = pickNpc(have, level); have.push(pick.npc); flat[`players/${newSeatId(code)}`] = npcRecord(pick); }
}

/** 🗺️ 온 가족 말판 여행을 떠난다. set 은 대기실에서 고른 길이와 스위치 */
export function startTrip(code: string, players: Record<string, Player>, session: number, away: Record<string, boolean> = {}, set: Record<string, string> = {}) {
  const flat: Record<string, unknown> = { 'meta/status': 'playing', 'meta/game': 'trip', 'meta/session': session + 1, 'meta/fest': null }; for (const [k, v] of Object.entries(set)) flat[`settings/trip/${k}`] = v;
  fillNpcs(code, players, away, flat); return update(r(room(code)), flat);
}

/** 🏅 온 가족 운동회를 연다. 혼자면 NPC 셋이 같이 뛴다 (away = 자리를 비운 사람, 안 센다). 종목의 순서는 심판이 짠다 (engine/fest.ts) */
export async function startFest(code: string, players: Record<string, Player>, session: number, fest: Fest, away: Record<string, boolean> = {}) {
  const flat: Record<string, unknown> = { 'meta/status': 'playing', 'meta/session': session + 1, 'meta/fest': fest };
  fillNpcs(code, players, away, flat);
  return update(r(room(code)), flat);
}

/** game = 운동회 전에 골라 둔 게임으로 되돌릴 때 */
export function backToLobby(code: string, players: Record<string, Player>, game?: string) {
  const flat: Record<string, unknown> = { 'meta/status': 'lobby', 'meta/fest': null, ...(game ? { 'meta/game': game } : {}) };
  for (const [seat, p] of Object.entries(players)) if (!p.isNpc) flat[`players/${seat}/ready`] = false;
  return update(r(room(code)), flat);
}

// NPC 성격과 난이도는 data/npcs.ts (폰 하나 모드와 함께 쓴다)
export { NPCS, LEVEL_LABEL } from '../data/npcs';

/** NPC 넣기. level 을 주면 그 난이도로 (안 주면 성격의 난이도) */
export function addNpc(code: string, players: Record<string, Player>, level?: NpcLevel) {
  const pick = pickNpc(Object.values(players).map((p) => p.npc), level);
  return update(r(room(code)), { [`players/${newSeatId(code)}`]: npcRecord(pick) });
}
const npcRecord = (pick: NpcPick) => ({
  uid: 'npc', name: pick.name, auto: false, npc: pick.npc, npcLevel: pick.level, isNpc: true, role: 'player',
  avatar: { face: pick.face, bg: pick.bg, acc: '' }, color: '#adb5bd',
  joinedAt: serverTimestamp(), ready: true, brb: false,
});

/** 대기실에서 NPC 난이도 바꾸기 (방장) */
export function setNpcLevel(code: string, seat: string, level: NpcLevel) {
  return update(r(`${room(code)}/players/${seat}`), { npcLevel: level });
}

export function removeSeat(code: string, seat: string) {
  return remove(r(`${room(code)}/players/${seat}`));
}

/** 방장 넘겨주기 (지금 방장만): 그 자리에 앉은 사람에게. 넘긴 사람은 바로 「준비」로 둔다 */
export async function giveHost(code: string, mySeat: string, toSeat: string, toUid: string) {
  await update(r(`${room(code)}/meta/host`), { seat: toSeat, uid: toUid });
  await update(r(`${room(code)}/players/${mySeat}`), { ready: true }).catch(() => null);
}

/** 심판 · 방장 자리 가져오기. 기대한 사람이 아직 그 자리에 있을 때만 바꾼다 (동시에 둘이 가져가지 않게). */
export async function takeRole(code: string, which: 'ref' | 'host', seat: string, uid: string, expectedUid: string) {
  return runTransaction(r(`${room(code)}/meta/${which}`), (cur: Role | null) => {
    if (cur && cur.uid !== expectedUid) return undefined;
    return { seat, uid };
  }, { applyLocally: false }).catch(() => null);
}

// ── 채팅 · 리액션 · 행동 ────────────────────────────────────────
export function sendChat(code: string, seat: string, uid: string, text: string) {
  return push(r(`${room(code)}/chat`), { seat, uid, text: text.slice(0, 30), at: serverTimestamp() });
}
export function sendFx(code: string, seat: string, uid: string, emoji: string) {
  return push(r(`${room(code)}/fx`), { seat, uid, emoji, at: serverTimestamp() });
}

/** 던지기: 내 자리에서 to 자리로 */
export function sendThrow(code: string, seat: string, uid: string, emoji: string, to: string) {
  return push(r(`${room(code)}/fx`), { seat, uid, emoji, to, at: serverTimestamp() });
}
export function sendAction(code: string, seat: string, uid: string, action: Record<string, unknown>) {
  return push(r(`${room(code)}/actions`), { ...packAction(action, seat, uid), at: serverTimestamp() });
}
export function clearError(code: string, seat: string) {
  return remove(child(r(room(code)), `errors/${seat}`));
}

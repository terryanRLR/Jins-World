// ⚔️ 배틀 게임 아홉의 규칙: 🧊 살얼음판 · ⛄ 눈싸움 · 🎈 물풍선 포격 대결 · ⚫ 알까기 · 🌠 운석 전쟁 · 📦 택배 블록 대결 · 🐾 동물 톡톡 대결 · 🌕 달나라 핀볼 · 🐸 방울방울 개구리. 마지막까지 살아남으면 이긴다.
// 앞의 넷은 「모두 몰래 고르고 → 한꺼번에 펼친다」라서 인터넷이 느려도 공정하다. 고른 것은 펼칠 때까지 심판만 안다 (MiniState.votes). 물풍선 포격의 셈은 siege.ts, 알까기는 flick.ts.
// 운석 전쟁은 각자 폰에서 피하고, 「던졌다 · 다쳤다 · 떨어졌다」만 보낸다 (자리는 안 맞춘다).
// 택배 블록 대결도 각자 폰에서 쌓고(판의 셈은 parcel.ts), 「보냈다 · 창고 높이 · 하트를 잃었다 · 문을 닫았다」만 보낸다. 동물 톡톡 대결(zoo.ts)도 같은 길이고, 높이 대신 밤송이 수를 보낸다.
// 탈락해도 구경만 하지 않는다: 얼음에 금 내기 · 눈뭉치 녹이기 · 운석 던지기로 끼어든다. 「상대 방해」를 끄면(MiniSettings.hinder) 구경만 하고, 운석 · 반품 · 밤송이도 안 보낸다.
// 동물 톡톡 대결의 「점수 내기」와 달나라 핀볼, 방울방울 개구리는 떨어지는 사람 없이 점수(Battle.score)로만 가린다.
import type { MiniKind, MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import { DUEL_MS, PH, duelHearts, skyTop } from './parcel';
import { EMPTY_FLICK, FLICK_TURNS, fixFlick, flickMs, flickShow as rollAll, flickStart as newFlick, flickTurn as nextFlick, stonesFor, type FlickState } from './flick';
import { type Pick } from './pick';
import { zooPlan } from './zoo';
import { AIM_GRACE_MS, EMPTY_SIEGE, SIEGE_TURNS, aimMs, fixSiege, siegeHearts, siegeShow as shootAll, siegeStart as newSiege, siegeTurn as nextSiege, type SiegeState } from './siege';

export type TurnKind = 'ice' | 'snow' | 'siege' | 'flick';
export type BattleKind = TurnKind | 'war' | 'duel' | 'zoo' | 'pinball' | 'bubble';
export const BATTLE_KINDS: BattleKind[] = ['ice', 'snow', 'siege', 'flick', 'war', 'duel', 'zoo', 'pinball', 'bubble'];
export const isBattle = (k: MiniKind | ''): k is BattleKind => (BATTLE_KINDS as string[]).includes(k);
export const isTurn = (k: MiniKind | ''): k is TurnKind => k === 'ice' || k === 'snow' || k === 'siege' || k === 'flick';

export interface Shot {
  by: string;
  to: string;
  /** 서버 시각 */
  at: number;
  /** 1 유령의 혜성 · 2 별 셋으로 보낸 거대 운석 */
  p: 1 | 2;
}
export interface Battle extends SiegeState, FlickState {
  turn: number;
  /** pick 몰래 고르는 중 · show 한꺼번에 펼친 뒤 */
  step: 'pick' | 'show';
  hp: Record<string, number>;
  /** 탈락한 턴 (운석 전쟁은 버틴 ms). 없으면 살아 있다 */
  out: Record<string, number>;
  /** show 때만: 모두가 고른 것 */
  moves: Record<string, string>;
  /** show 때만: −1 다침 · 1 좋은 일 (물풍선 포격은 하트가, 알까기는 알이 바뀐 만큼) */
  fx: Record<string, number>;
  // ── 살얼음판 ──
  /** 한 줄에 몇 칸 */
  w: number;
  /** 칸마다 한 글자: . 멀쩡 · # 금 감 · x 깨짐 */
  tiles: string;
  /** 물고기가 있는 칸 (−1 없음) */
  fish: number;
  /** 서 있는 칸 */
  on: Record<string, number>;
  /** 이번에 깨진 칸 (공백으로 이은 번호) */
  fell: string;
  // ── 눈싸움 ──
  ammo: Record<string, number>;
  /** 바로 앞 턴에 막았나 (물풍선 포격은 비를 뿌렸나, 알까기는 판을 두드렸나) */
  tired: Record<string, boolean>;
  // ── 운석 전쟁 ──
  shots: Shot[];
  // ── 택배 블록 대결 ──
  /** 세로줄 여덟의 높이 (36진수 한 글자씩). 남의 판은 이것만 보인다: 상자까지 보이면 다음에 올 상자를 미리 안다 */
  sky: Record<string, string>;
  // ── 동물 톡톡 대결 ──
  /** 판에 있는 밤송이 수. 남의 판은 이것만 보인다 */
  load: Record<string, number>;
  /** 점수 내기일 때만: 점수. 「끝까지 버티기」에는 비어 있다 */
  score: Record<string, number>;
  /** (택배 · 동물) 요즘 오간 반품 · 밤송이와 응원 (짧게 글자로: boxText) · 다음 번호 */
  box: string[];
  nbox: number;
}
export const EMPTY_BATTLE: Battle = { ...EMPTY_SIEGE, ...EMPTY_FLICK, turn: 0, step: 'pick', hp: {}, out: {}, moves: {}, fx: {}, w: 0, tiles: '', fish: -1, on: {}, fell: '', ammo: {}, tired: {}, shots: [], sky: {}, load: {}, score: {}, box: [], nbox: 0 };
export const fixBattle = (b: Partial<Battle> | undefined): Battle => ({
  ...EMPTY_BATTLE, ...(b ?? {}), hp: b?.hp ?? {}, out: b?.out ?? {}, moves: b?.moves ?? {}, fx: b?.fx ?? {}, on: b?.on ?? {}, ammo: b?.ammo ?? {}, tired: b?.tired ?? {}, shots: Object.values(b?.shots ?? []), sky: b?.sky ?? {}, load: b?.load ?? {}, score: b?.score ?? {}, box: Object.values(b?.box ?? []), ...fixSiege(b), ...fixFlick(b),
});

const by = <T>(lv: MiniLevel, a: T, b: T, c: T) => (lv === 'easy' ? a : lv === 'hard' ? c : b);
export const pickMs = (lv: MiniLevel, k: TurnKind = 'ice') => (k === 'siege' ? aimMs(lv) + AIM_GRACE_MS : k === 'flick' ? flickMs(lv) + AIM_GRACE_MS : by(lv, 10_000, 8_000, 6_000));
export const showMs = (k: TurnKind, b?: Battle) => (k === 'siege' || k === 'flick' ? b?.len ?? 0 : k === 'ice' ? 2_800 : 2_700);
export const maxHp = (k: BattleKind, lv: MiniLevel) => (k === 'ice' ? by(lv, 3, 2, 2) : k === 'snow' ? by(lv, 3, 3, 2) : k === 'duel' ? duelHearts(lv) : k === 'zoo' ? zooPlan(lv).hearts : k === 'siege' ? siegeHearts(lv) : k === 'flick' ? stonesFor(lv, 2) : by(lv, 4, 3, 2));
export const maxTurn = (k: TurnKind) => (k === 'ice' ? 12 : k === 'siege' ? SIEGE_TURNS : k === 'flick' ? FLICK_TURNS : 13);
export const isOut = (b: Battle, seat: string) => b.out[seat] !== undefined;
export const alive = (b: Battle, P: string[]) => P.filter((x) => !isOut(b, x));

/** 끝났나: 하나 이하로 남았거나, 턴이 다 됐거나, 얼음이 하나 이하 */
export const battleOver = (k: BattleKind, b: Battle, P: string[]) => alive(b, P).length <= 1 || (isTurn(k) && b.turn >= maxTurn(k)) || (k === 'ice' && left(b).length <= 1);
/** 순위 값: 살아남은 사람(하트 많은 순) > 늦게 탈락한 사람. 물풍선 포격은 같으면 남을 많이 적신 사람, 알까기는 남의 알을 많이 떨어뜨린 사람 */
export const battleValue = (b: Battle, seat: string) => b.score[seat] ?? Math.min(99, b.soak[seat] ?? 0) / 100 + (isOut(b, seat) ? b.out[seat] : 1e7 + (b.hp[seat] ?? 0) * 100 + (b.sky[seat] ? Math.max(0, PH - skyTop(b.sky[seat])) : 0) + (b.load[seat] !== undefined ? Math.max(0, 60 - b.load[seat]) : 0));

/** 남은 사람이 다 같이 떨어지면 승부가 안 난다: 하트 하나로 살려서 이어 한다 */
function together(b: Battle, P: string[], hp: Record<string, number>, out: Record<string, number>) {
  const live = alive(b, P); if (!live.every((x) => out[x] !== undefined)) return;
  for (const x of live) { delete out[x]; hp[x] = 1; }
}

// ═══ 🧊 살얼음판 ═══
const iceSize = (n: number) => (n <= 2 ? [4, 4] : n <= 5 ? [4, 5] : [5, 5]) as [number, number];
/** 아직 남은 칸들 */
export const left = (b: Battle) => [...b.tiles].flatMap((c, i) => (c === 'x' ? [] : [i]));
const mark = (s: string, i: number, c: string) => s.slice(0, i) + c + s.slice(i + 1);

export function iceStart(P: string[], lv: MiniLevel, p: Pick, tw = ''): Battle {
  const [w, h] = iceSize(P.length); const hp = maxHp('ice', lv); const spots = p.shuffle(Array.from({ length: w * h }, (_, i) => i));
  return iceTurn({ ...EMPTY_BATTLE, w, tiles: '.'.repeat(w * h), hp: Object.fromEntries(P.map((x) => [x, hp])), on: Object.fromEntries(P.map((x, i) => [x, spots[i]])) }, lv, p, tw);
}
/** 새 턴: 금이 더 가고, 가끔 물고기가 올라온다 (금 간 칸 위로) */
export function iceTurn(b: Battle, lv: MiniLevel, p: Pick, tw = ''): Battle {
  let tiles = b.tiles; const turn = b.turn + 1;
  const ok = p.shuffle([...tiles].flatMap((c, i) => (c === '.' ? [i] : [])));
  const want = by(lv, 3, 4, 5) + Math.floor(turn / 3) + (tw === 'crack' ? 5 : 0); // 🧊 돌발 규칙 「금이 쩍쩍」
  // 멀쩡한 칸을 늘 둘은 남긴다
  while ([...tiles].filter((c) => c === '#').length < want && ok.length > 2) tiles = mark(tiles, ok.pop()!, '#');
  let fish = b.fish >= 0 && tiles[b.fish] !== 'x' ? b.fish : -1;
  const cracks = [...tiles].flatMap((c, i) => (c === '#' ? [i] : []));
  if (fish < 0 && turn >= 2 && cracks.length && p.chance(0.7)) fish = p.of(cracks);
  return { ...b, turn, step: 'pick', tiles, fish, moves: {}, fx: {}, fell: '' };
}
export const iceOk = (b: Battle, v: string) => /^\d+$/.test(v) && Number(v) < b.tiles.length && b.tiles[Number(v)] !== 'x';

/** 모두 한꺼번에 뛰어서 내린다. votes = 고른 칸 (탈락한 사람은 두드릴 칸) */
export function iceShow(b: Battle, P: string[], votes: Record<string, string>, lv: MiniLevel, p: Pick): Battle {
  const live = alive(b, P); const rest = left(b); const on = { ...b.on }; const moves: Record<string, string> = {};
  for (const x of live) {
    // 안 고르면 그 자리에. 그 자리가 없어졌으면 아무 데나
    const v = votes[x]; const at = v !== undefined && iceOk(b, v) ? Number(v) : rest.includes(on[x]) ? on[x] : p.of(rest);
    on[x] = at; moves[x] = String(at);
  }
  const crowd = (i: number) => live.filter((x) => on[x] === i).length;
  const down = new Set<number>();
  for (const i of rest) if (crowd(i) >= 2 || (b.tiles[i] === '#' && p.chance(i === b.fish ? 0.35 : 0.55))) down.add(i);
  // 갑자기 깨지는 칸
  const sound = p.shuffle(rest.filter((i) => !down.has(i) && b.tiles[i] === '.')); const surprise = by(lv, 0, b.turn >= 4 ? 1 : 0, b.turn >= 4 ? 2 : 1);
  for (let k = 0; k < surprise && sound.length > 1; k++) down.add(sound.pop()!);
  if (down.size === 0) down.add(p.of(rest.filter((i) => b.tiles[i] === '#').concat(rest)));
  // 한꺼번에 다 사라져서 모두 비기지 않게 설 곳을 남긴다 (겹친 칸은 봐주지 않는다)
  const spare = p.shuffle([...down].filter((i) => crowd(i) < 2)); while (down.size > rest.length - (rest.length > 3 ? 2 : 1) && spare.length) down.delete(spare.pop()!);
  const hp = { ...b.hp }; const out = { ...b.out }; const fx: Record<string, number> = {}; let fish = b.fish;
  for (const x of live) {
    if (down.has(on[x])) { hp[x] = Math.max(0, hp[x] - 1); fx[x] = -1; if (hp[x] === 0) out[x] = b.turn; } else if (on[x] === fish) { hp[x] = Math.min(maxHp('ice', lv) + 1, hp[x] + 1); fx[x] = 1; }
  }
  if (fish >= 0 && (down.has(fish) || live.some((x) => on[x] === fish))) fish = -1;
  if (rest.length - down.size > 1) together(b, P, hp, out);
  let tiles = b.tiles; for (const i of down) tiles = mark(tiles, i, 'x');
  // 탈락한 사람이 물속에서 두드린 칸은 다음 턴에 금이 간다
  for (const x of P) if (isOut(b, x) && votes[x] !== undefined && iceOk(b, votes[x])) { const i = Number(votes[x]); moves[x] = votes[x]; if (tiles[i] === '.' && [...tiles].filter((c) => c === '.').length > 1) tiles = mark(tiles, i, '#'); }
  return { ...b, step: 'show', tiles, fish, on, hp, out, moves, fx, fell: [...down].join(' ') };
}
export function iceNpc(b: Battle, seat: string, n: NpcLevel, lv: MiniLevel, p: Pick): string {
  const rest = left(b); const ok = rest.filter((i) => b.tiles[i] === '.');
  if (isOut(b, seat)) return String(p.of(ok.length ? ok : rest));
  if (n === 'easy' && p.chance(0.7)) return String(p.of(rest));
  if (b.fish >= 0 && (b.hp[seat] ?? 0) <= maxHp('ice', lv) && p.chance(n === 'hard' ? 0.35 : 0.25)) return String(b.fish);
  return String(p.of(ok.length ? ok : rest));
}

// ═══ ⛄ 눈싸움 ═══
export const AMMO_MAX = 3;
/** 이 턴부터 눈보라: 모두에게 눈뭉치가 저절로 하나씩 */
export const BLIZZARD = 7;
/** 고를 수 있는 것: make 뭉치기 · block 막기 · hit:자리 던지기 · melt:자리 (탈락한 눈사람) */
export function snowOk(b: Battle, P: string[], seat: string, v: string): string | null {
  const [k, to] = v.split(':');
  const target = !!to && to !== seat && P.includes(to) && !isOut(b, to);
  if (isOut(b, seat)) return k === 'melt' && target ? null : '눈사람은 눈뭉치만 녹일 수 있어요';
  if (k === 'make') return b.ammo[seat] >= AMMO_MAX ? '눈뭉치는 세 개까지예요' : null;
  if (k === 'block') return b.tired[seat] ? '이어서 두 번은 못 막아요' : null;
  if (k === 'hit') return !target ? '던질 사람을 골라요' : (b.ammo[seat] ?? 0) < 1 ? '눈뭉치가 없어요' : null;
  return '모르는 행동이에요';
}
export const snowStart = (P: string[], lv: MiniLevel, tw = ''): Battle => snowTurn({ ...EMPTY_BATTLE, hp: Object.fromEntries(P.map((x) => [x, maxHp('snow', lv)])), ammo: Object.fromEntries(P.map((x) => [x, tw === 'ammo' ? AMMO_MAX : 1])) }, P, tw);
export function snowTurn(b: Battle, P: string[], tw = ''): Battle {
  const turn = b.turn + 1; const ammo = { ...b.ammo };
  if (turn >= BLIZZARD || tw === 'ammo') for (const x of alive(b, P)) ammo[x] = Math.min(AMMO_MAX, (ammo[x] ?? 0) + 1);
  return { ...b, turn, step: 'pick', ammo, moves: {}, fx: {} };
}
export function snowShow(b: Battle, P: string[], votes: Record<string, string>): Battle {
  const live = alive(b, P); const moves: Record<string, string> = {}; const ammo = { ...b.ammo }; const hp = { ...b.hp }; const out = { ...b.out }; const fx: Record<string, number> = {}; const tired: Record<string, boolean> = {};
  for (const x of P) { const v = votes[x]; if (v !== undefined && snowOk(b, P, x, v) === null) moves[x] = v; else if (live.includes(x)) moves[x] = 'none'; }
  for (const x of live) { if (moves[x] === 'make') ammo[x] = Math.min(AMMO_MAX, ammo[x] + 1); if (moves[x].startsWith('hit:')) ammo[x]--; if (moves[x] === 'block') tired[x] = true; }
  for (const x of live) {
    const balls = live.filter((y) => moves[y] === `hit:${x}`).length; if (!balls) continue;
    // 막으면 날아온 눈으로 하나 뭉친다. 여러 개를 맞아도 하트는 하나만
    if (moves[x] === 'block') { ammo[x] = Math.min(AMMO_MAX, ammo[x] + 1); fx[x] = 1; } else { hp[x]--; fx[x] = -1; if (hp[x] <= 0) { hp[x] = 0; out[x] = b.turn; } }
  }
  together(b, P, hp, out);
  for (const x of live) if (P.some((y) => isOut(b, y) && moves[y] === `melt:${x}`)) ammo[x] = Math.max(0, ammo[x] - 1);
  return { ...b, step: 'show', moves, ammo, hp, out, fx, tired };
}
export function snowNpc(b: Battle, P: string[], seat: string, n: NpcLevel, p: Pick): string {
  const foes = alive(b, P).filter((x) => x !== seat);
  if (!foes.length) return isOut(b, seat) ? 'melt:' : 'make';
  if (isOut(b, seat)) return `melt:${p.of(foes.filter((x) => b.ammo[x] > 0).length ? foes.filter((x) => b.ammo[x] > 0) : foes)}`;
  const mine = b.ammo[seat] ?? 0; const danger = foes.filter((x) => b.ammo[x] > 0).length / foes.length; const can = !b.tired[seat];
  if (n === 'easy') { const list = [...(mine < AMMO_MAX ? ['make'] : []), ...(can ? ['block'] : []), ...(mine ? [`hit:${p.of(foes)}`] : [])]; return p.of(list); }
  const guard = can ? danger * (n === 'hard' ? 0.42 : 0.32) + (b.hp[seat] === 1 ? 0.15 : 0) : 0;
  if (p.chance(guard)) return 'block';
  if (mine === 0 || (mine < AMMO_MAX && p.chance(n === 'hard' ? 0.22 : 0.35))) return 'make';
  // 어려움은 방금 막은 사람(이번에 못 막는다)과 하트 적은 사람을 노린다
  const open = foes.filter((x) => b.tired[x]);
  if (n === 'hard' && open.length && p.chance(0.75)) return `hit:${p.of(open)}`;
  const low = Math.min(...foes.map((x) => b.hp[x])); const weak = foes.filter((x) => b.hp[x] === low);
  return `hit:${p.of(p.chance(n === 'hard' ? 0.5 : 0.25) ? weak : foes)}`;
}

// ═══ 🎈 물풍선 포격 대결 ═══ 셈은 siege.ts
export { siegeNpc, siegeOk } from './siege';
export const siegeStart = (P: string[], lv: MiniLevel, p: Pick, tw = ''): Battle => nextSiege({ ...EMPTY_BATTLE, ...newSiege(P, lv, p) }, P, lv, p, tw === 'storm');
export const siegeTurn = (b: Battle, P: string[], lv: MiniLevel, p: Pick, tw = ''): Battle => ({ ...nextSiege(b, P, lv, p, tw === 'storm'), step: 'pick' });
export const siegeShow = (b: Battle, P: string[], votes: Record<string, string>, lv: MiniLevel, p: Pick): Battle => shootAll(b, P, votes, lv, p, (hp, out) => together(b, P, hp, out));

// ═══ ⚫ 알까기 ═══ 셈은 flick.ts. 하트 대신 남은 알 수를 hp 에 적는다
export { flickNpc, flickOk } from './flick';
export const flickStart = (P: string[], lv: MiniLevel, p: Pick): Battle => nextFlick({ ...EMPTY_BATTLE, ...newFlick(P, lv, p) }, lv);
/** ⚙️ 돌발 규칙 「모두 무쇠알」: 쓴 것을 차례마다 도로 준다 */
export const flickTurn = (b: Battle, lv: MiniLevel, tw = ''): Battle => ({ ...nextFlick(b, lv), step: 'pick', ...(tw === 'iron' ? { iron: {} } : {}) });
export const flickShow = (b: Battle, P: string[], votes: Record<string, string>, p: Pick): Battle => rollAll(b, P, votes, p, (hp, out) => together(b, P, hp, out));

// ═══ 🌠 운석 전쟁 ═══
export const WAR_MS = 75_000;
/** 별을 이만큼 모으면 거대 운석을 보낸다 */
export const WAR_STARS = 3;
/** 탈락한 사람이 다시 던질 때까지 */
export const GHOST_REST_MS = 4_000;
/** 산 사람이 다시 보낼 때까지 (별이 아무리 빨리 모여도) */
export const LIVE_REST_MS = 2_500;
export const SHOT_MAX = 160;
export const warStart = (P: string[], lv: MiniLevel): Battle => ({ ...EMPTY_BATTLE, turn: 1, hp: Object.fromEntries(P.map((x) => [x, maxHp('war', lv)])) });
/** NPC 가 버티는 시간 (go 시작부터 ms) */
export function warNpcOut(n: NpcLevel, lv: MiniLevel, p: Pick): number {
  const mean = { easy: 20, normal: 30, hard: 42 }[n] * by(lv, 1.25, 1, 0.8); const sd = mean * 0.2;
  return Math.round(Math.max(9, Math.min(74, mean + (p.num(-1, 1) + p.num(-1, 1)) * sd)) * 1000);
}
/** NPC 가 다음에 던지는 때까지 */
export const warNpcThrow = (n: NpcLevel, ghost: boolean, p: Pick) => (ghost ? p.int(5_000, 9_000) : p.int(9_000, 15_000)) * ({ easy: 1.3, normal: 1, hard: 0.85 }[n]);
/** 던진 운석이 NPC 를 이만큼 빨리 떨어뜨린다 */
export const warNpcHurt = (s: Shot) => (s.p === 2 ? 2_600 : 1_300);
/** 던질 수 있나 */
export function warThrow(b: Battle, P: string[], seat: string, to: string, now: number, p: Pick): Battle | string {
  const ghost = isOut(b, seat); const foes = alive(b, P).filter((x) => x !== seat);
  if (!foes.length) return '던질 사람이 없어요';
  if (b.shots.length >= SHOT_MAX) return '운석이 다 떨어졌어요';
  const last = Math.max(-Infinity, ...b.shots.filter((s) => s.by === seat).map((s) => s.at));
  if (now - last < (ghost ? GHOST_REST_MS : LIVE_REST_MS) - 400) return '조금 쉬었다가 던져요';
  if (ghost && !foes.includes(to)) return '살아 있는 사람에게 던져요';
  // 산 사람이 별로 보낸 것은 아무에게나 간다
  return { ...b, shots: [...b.shots, { by: seat, to: ghost ? to : p.of(foes), at: now, p: ghost ? 1 : 2 }] };
}

// ═══ 📦 택배 블록 대결 ═══ 판 하나의 셈은 parcel.ts. 여기는 누가 누구에게 보냈나
export { DUEL_MS };
/** 한 번에 보낼 수 있는 가장 큰 반품 (네 줄 6 + 이어서 2 + 특급 2 + 텅 빈 창고 3) */
export const SEND_MAX = 13;
/** 이보다 오래된 반품은 상태에서 지운다 (폰들이 이미 다 받았다) */
export const BOX_KEEP_MS = 12_000;
export interface Box { id: number; by: string; to: string; /** go 시작부터 ms */ at: number; /** 반품 줄 수. 0 보다 작으면 응원 */ n: number }
export const boxText = (P: string[], b: Box) => `${b.id}:${P.indexOf(b.by)}:${P.indexOf(b.to)}:${b.at}:${b.n}`;
export function boxesOf(P: string[], list: string[]): Box[] {
  return list.map((s) => { const [id, a, c, at, n] = s.split(':').map(Number); return { id, by: P[a] ?? '', to: P[c] ?? '', at, n }; });
}
export const duelStart = (P: string[], lv: MiniLevel): Battle => ({ ...EMPTY_BATTLE, turn: 1, hp: Object.fromEntries(P.map((x) => [x, duelHearts(lv)])), sky: Object.fromEntries(P.map((x) => [x, '00000000'])) });
/** 하나 보낸다. 오래된 것은 지운다. at 은 go 시작부터 ms */
export function addBox(b: Battle, P: string[], o: Omit<Box, 'id'>): Battle {
  const keep = b.box.filter((s) => Number(s.split(':')[3]) > o.at - BOX_KEEP_MS);
  return { ...b, box: [...keep, boxText(P, { ...o, id: b.nbox })], nbox: b.nbox + 1 };
}
/** 문을 닫은 사람이 다시 보낼 때까지. 닫은 사람이 많을수록 천천히 (마지막 둘에게 쏟아지지 않게) */
export const closedRest = (b: Battle, P: string[]) => 5_000 + Math.max(0, P.length - alive(b, P).length - 1) * 1_500;

// ═══ 🐾 동물 톡톡 대결 ═══ 판 하나의 셈은 zoo.ts. 보내고 받는 것은 택배와 같은 길(addBox)을 쓴다
export const pinStart = (P: string[]): Battle => ({ ...EMPTY_BATTLE, turn: 1, hp: Object.fromEntries(P.map((x) => [x, 1])), load: Object.fromEntries(P.map((x) => [x, 0])), score: Object.fromEntries(P.map((x) => [x, 0])) });
export const zooStart = (P: string[], lv: MiniLevel, sc = false): Battle => ({ ...EMPTY_BATTLE, turn: 1, hp: Object.fromEntries(P.map((x) => [x, zooPlan(lv).hearts])), load: Object.fromEntries(P.map((x) => [x, 0])), ...(sc ? { score: Object.fromEntries(P.map((x) => [x, 0])) } : {}) });

// 오늘의 기록 (설계안 7-3): 방에서 오늘 한 게임 · MVP · 명장면 · 웃긴 통계
// 순수 코드: 심판이 상태가 바뀔 때마다 새 기록 줄을 세고, 게임이 끝나면 한 판을 적는다.
// 저장은 net/referee.ts 가 rooms/{방}/record 에 한다.
import type { BaseState, Chips, LogEntry } from './types';
import { describe } from '../ui/summary';
import { type FireOut, applyRound, roundWinners } from './streak';

export interface GameEntry {
  game: string;
  at: number;
  /** 이 게임에서 배틀칩이 늘거나 준 만큼 */
  net: Record<string, number>;
  /** 가장 많이 번 사람 (여럿일 수 있다, 아무도 못 벌면 빈 목록) */
  win: string[];
}

export interface Highlight {
  at: number;
  /** 사람 말로 바꾼 한 줄 (그때 이름으로) */
  t: string;
  /** 클수록 명장면 */
  s: number;
}

export type StatKey = 'loan' | 'bj' | 'kai' | 'obust' | 'eat' | 'catch' | 'boom' | 'false' | 'thrown' | 'hit' | 'tomato' | 'best' | 'putout' | 'thief' | 'lie' | 'yacht' | 'hula' | 'poker';

export interface DayRecord {
  v: number;
  /** 첫 기록 시각 */
  since: number;
  games: Record<string, GameEntry>;
  /** 자리별 셈 */
  c: Record<string, Partial<Record<StatKey, number>>>;
  /** 명장면 후보 (점수 높은 것부터, HL_KEEP 개까지) */
  hl: Highlight[];
  /** 자리별 마지막 이름 (나간 사람도 기록에 이름이 남게) */
  names: Record<string, string>;
  /** 지금 연승 (설계안 7-5) */
  streak: Record<string, number>;
  /** 마지막으로 불이 꺼진 일 */
  fire?: FireOut;
}

export const RECORD_VERSION = 1;
const HL_KEEP = 6;
export const MAX_GAMES = 60;

export const emptyRecord = (now: number): DayRecord => ({ v: RECORD_VERSION, since: now, games: {}, c: {}, hl: [], names: {}, streak: {} });

/** Firebase 에서 온 값을 안전한 모양으로 (빈 칸은 지워져서 온다) */
export function normalizeRecord(raw: unknown, now: number): DayRecord {
  const r = (raw ?? {}) as Partial<DayRecord>;
  if (!r || typeof r !== 'object' || r.v !== RECORD_VERSION) return emptyRecord(now);
  const games: Record<string, GameEntry> = {};
  for (const [k, g] of Object.entries(r.games ?? {})) {
    if (!g || typeof g.game !== 'string') continue;
    games[k] = { game: g.game, at: g.at ?? 0, net: g.net ?? {}, win: g.win ?? [] };
  }
  return {
    v: RECORD_VERSION,
    since: r.since ?? now,
    games,
    c: r.c ?? {},
    hl: Array.isArray(r.hl) ? r.hl.filter((h) => h && typeof h.t === 'string') : Object.values(r.hl ?? {}),
    names: r.names ?? {},
    streak: r.streak ?? {},
    ...(r.fire && typeof r.fire.out === 'string' ? { fire: { at: r.fire.at ?? 0, out: r.fire.out, n: r.fire.n ?? 0, by: r.fire.by ?? [] } } : {}),
  };
}

/** 지난 기록 줄 다음에 새로 생긴 줄 (같은 순간 같은 줄은 번호로 구별) */
export function newLines(prev: LogEntry[] | undefined, next: LogEntry[] | undefined): LogEntry[] {
  const sig = (log: LogEntry[]) => {
    const count = new Map<string, number>();
    return log.map((e) => {
      const base = `${e.at}:${e.kind}:${(e.seats ?? []).join(',')}:${e.n ?? ''}`;
      const k = count.get(base) ?? 0;
      count.set(base, k + 1);
      return `${base}#${k}`;
    });
  };
  const seen = new Set(sig(prev ?? []));
  const n = next ?? [];
  const ns = sig(n);
  return n.filter((_, i) => !seen.has(ns[i]));
}

function bump(rec: DayRecord, seat: string | undefined, key: StatKey, by = 1): void {
  if (!seat || by === 0) return;
  const c = rec.c[seat] ?? {};
  c[key] = (c[key] ?? 0) + by;
  rec.c[seat] = c;
}

/** 명장면 점수 (0 이면 명장면 아님) */
function scoreOf(e: LogEntry, st: { game?: string; caller?: string }): number {
  switch (e.kind) {
    case 'bjnat': return 3;
    case 'dbj': return 2;
    case 'cres': return st.caller === e.seats?.[0] ? 3 : 2; // 카이 성공이 더 극적
    case 'cout': return 2;
    case 'otake': return (e.n ?? 0) >= 7 ? Math.min(5, (e.n ?? 0) / 2) : 0;
    case 'obust': return 4;
    case 'ocatch': return 3;
    case 'owin': return 1;
    case 'mboom': return 3;
    case 'mfalse': return 2;
    case 'tthief': return 2;
    case 'yyacht': return 4;
    case 'hhula': return 4;
    case 'pbig': return (e.n ?? 0) >= 7 ? 5 : 3;
    case 'gswin': return (e.n ?? 0) >= 500 ? 4 : 0; // 고스톱에서 크게 이김
    case 'gbig': return (e.n ?? 0) >= 40 ? 5 : 3; // 섯다 광땡 · 장땡
    case 'ltake': return (e.n ?? 0) >= 12 ? 3 : 0;
    case 'dwin': return (e.n ?? 0) >= 200 ? 2 : 0;
    default: return 0;
  }
}

/**
 * 새 기록 줄을 오늘의 기록에 더한다 (rec 을 바꾼다).
 * st 는 그 줄이 생긴 순간의 상태 (카이를 누가 했는지 같은 것을 본다).
 */
export function tally(rec: DayRecord, lines: LogEntry[], st: BaseState & Record<string, unknown>, names: Record<string, string>): boolean {
  let changed = false;
  for (const e of lines) {
    const s = e.seats ?? [];
    switch (e.kind) {
      case 'loan': bump(rec, s[0], 'loan'); changed = true; break;
      case 'bjnat': for (const x of s) bump(rec, x, 'bj'); changed = true; break;
      case 'cres': if (st.caller === s[0]) { bump(rec, s[0], 'kai'); changed = true; } break;
      case 'obust': bump(rec, s[0], 'obust'); changed = true; break;
      case 'otake': bump(rec, s[0], 'eat', e.n ?? 0); changed = true; break;
      case 'ocatch': bump(rec, s[0], 'catch'); changed = true; break;
      case 'mboom': bump(rec, s[0], 'boom'); changed = true; break;
      case 'mfalse': bump(rec, s[0], 'false'); changed = true; break;
      case 'tthief': for (const x of s) bump(rec, x, 'thief'); changed = true; break;
      case 'lcall': if (e.n) { bump(rec, s[1], 'lie'); changed = true; } break;
      case 'yyacht': bump(rec, s[0], 'yacht'); changed = true; break;
      case 'hhula': bump(rec, s[0], 'hula'); changed = true; break;
      case 'pbig': bump(rec, s[0], 'poker'); changed = true; break;
      default: break;
    }
    const winners = roundWinners(e);
    if (winners) {
      const players = Array.isArray(st.participants) ? (st.participants as string[]) : winners;
      const outs = applyRound(rec.streak, winners, players, e.at);
      for (const w of winners) {
        const n = rec.streak[w] ?? 0;
        const c = rec.c[w] ?? {};
        if (n > (c.best ?? 0)) { c.best = n; rec.c[w] = c; }
      }
      for (const f of outs) {
        rec.fire = f;
        for (const b of f.by) bump(rec, b, 'putout');
        const who = f.by.map((b) => names[b] ?? rec.names[b] ?? '?').join(', ');
        const t = who ? `🧯 ${who}이(가) ${names[f.out] ?? rec.names[f.out] ?? '?'}의 ${f.n}연승을 끊음` : `🧯 ${names[f.out] ?? '?'}의 ${f.n}연승이 끝남`;
        rec.hl = [...rec.hl, { at: e.at, t, s: Math.min(5, f.n) }].sort((a, b) => b.s - a.s || b.at - a.at).slice(0, HL_KEEP);
      }
      changed = true;
    }
    const score = scoreOf(e, st as { caller?: string });
    if (score > 0) {
      const t = describe(e, names);
      if (t) {
        rec.hl = [...rec.hl, { at: e.at, t, s: score }]
          .sort((a, b) => b.s - a.s || b.at - a.at)
          .slice(0, HL_KEEP);
        changed = true;
      }
    }
  }
  for (const [seat, n] of Object.entries(names)) {
    if (n && rec.names[seat] !== n) { rec.names[seat] = n; changed = true; }
  }
  return changed;
}

/** 던지기 하나 (보낸 자리 · 받은 자리 · 토마토인가) */
export function tallyThrow(rec: DayRecord, from: string, to: string, tomato: boolean): void {
  bump(rec, from, 'thrown');
  bump(rec, to, 'hit');
  if (tomato) bump(rec, to, 'tomato');
}

/** 끝난 게임 하나를 적는다. 배틀칩이 없는 게임(연습)은 적지 않는다 */
export function gameEntry(st: BaseState & { bank?: Record<string, Chips>; startNet?: Record<string, number> }, at: number): GameEntry | null {
  if (!st.bank || !st.startNet) return null;
  const net: Record<string, number> = {};
  for (const [seat, start] of Object.entries(st.startNet)) {
    const b = st.bank[seat];
    if (!b) continue;
    net[seat] = b.n - (b.debt ?? 0) - start;
  }
  const best = Math.max(0, ...Object.values(net));
  const win = best > 0 ? Object.keys(net).filter((x) => net[x] === best) : [];
  return { game: st.game, at, net, win };
}

/** 게임을 적는다 (같은 판은 한 번만). 너무 많으면 오래된 것부터 지운다 */
export function addGame(rec: DayRecord, key: string, g: GameEntry): boolean {
  if (rec.games[key]) return false;
  rec.games[key] = g;
  const keys = Object.keys(rec.games).sort((a, b) => rec.games[a].at - rec.games[b].at);
  while (keys.length > MAX_GAMES) delete rec.games[keys.shift()!];
  return true;
}

// ── 화면에 보이는 정리 ──

export interface Standing { seat: string; wins: number; net: number; games: number }

/** 자리별 이긴 게임 수 · 번 배틀칩 */
export function standings(rec: DayRecord): Standing[] {
  const m = new Map<string, Standing>();
  for (const g of Object.values(rec.games)) {
    for (const [seat, n] of Object.entries(g.net)) {
      const s = m.get(seat) ?? { seat, wins: 0, net: 0, games: 0 };
      s.net += n;
      s.games += 1;
      if (g.win.includes(seat)) s.wins += 1;
      m.set(seat, s);
    }
  }
  return [...m.values()].sort((a, b) => b.wins - a.wins || b.net - a.net);
}

/** 오늘의 MVP: 가장 많이 이긴 사람, 같으면 배틀칩을 더 번 사람. 아무도 못 이겼으면 없음 */
export function mvp(rec: DayRecord): Standing | null {
  const s = standings(rec)[0];
  return s && (s.wins > 0 || s.net > 0) ? s : null;
}

export interface FunStat { key: StatKey; emoji: string; label: string; seat: string; n: number }

const FUN: { key: StatKey; emoji: string; label: string; min?: number }[] = [
  { key: 'best', emoji: '🔥', label: '최고 연승', min: 2 },
  { key: 'putout', emoji: '🧯', label: '불 끈 사람' },
  { key: 'tomato', emoji: '🍅', label: '토마토를 가장 많이 맞은 사람' },
  { key: 'thrown', emoji: '🎯', label: '가장 많이 던진 사람' },
  { key: 'loan', emoji: '🏦', label: '가족 은행 단골' },
  { key: 'eat', emoji: '🃏', label: '원카드에서 가장 많이 먹은 사람' },
  { key: 'kai', emoji: '🕵️', label: '카이 성공왕' },
  { key: 'bj', emoji: '🂡', label: '블랙잭 최다' },
  { key: 'boom', emoji: '💣', label: '폭탄이 가장 많이 터진 사람' },
  { key: 'false', emoji: '🚦', label: '부정출발 단골' },
  { key: 'thief', emoji: '🦹', label: '도둑 단골' },
  { key: 'lie', emoji: '🤥', label: '거짓말이 가장 많이 들킨 사람' },
  { key: 'yacht', emoji: '⛵', label: '요트를 가장 많이 낸 사람' },
  { key: 'hula', emoji: '🀄', label: '훌라를 가장 많이 한 사람' },
  { key: 'poker', emoji: '♠️', label: '풀하우스 넘는 족보를 가장 많이 잡은 사람' },
];

/** 웃긴 통계: 항목마다 1등 한 명 (0 이면 빼고, 같으면 먼저 적힌 사람) */
export function funStats(rec: DayRecord): FunStat[] {
  const out: FunStat[] = [];
  for (const f of FUN) {
    let top: { seat: string; n: number } | null = null;
    for (const [seat, c] of Object.entries(rec.c)) {
      const n = c[f.key] ?? 0;
      if (n >= (f.min ?? 1) && (!top || n > top.n)) top = { seat, n };
    }
    if (top) out.push({ ...f, ...top });
  }
  return out;
}

/** 명장면 3개 (오래된 순서로) */
export function topHighlights(rec: DayRecord, n = 3): Highlight[] {
  return [...rec.hl].sort((a, b) => b.s - a.s || b.at - a.at).slice(0, n).sort((a, b) => a.at - b.at);
}

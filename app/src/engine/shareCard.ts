// 사진으로 저장 (설계안 7-3): 결과 화면 · 오늘의 기록을 한 장짜리 그림으로.
// 순수 코드: 그림에 들어갈 줄들을 고른다. 실제로 그리는 것은 ui/shareImage.ts (Canvas).
import {
  type DayRecord, type GameEntry, funStats, mvpText, mvps, resultText, standings, starText, topHighlights,
} from './record';

export interface CardLine {
  text: string;
  /** 글자 크기 단계: h1 제목 · h2 소제목 · big 강조 · body 보통 · small 작게 */
  size: 'h1' | 'h2' | 'big' | 'body' | 'small';
  /** 이 줄의 색 (없으면 기본 흰색) */
  color?: string;
  /** 왼쪽 정렬 (없으면 가운데) */
  left?: boolean;
}

export interface CardData {
  title: string;
  lines: CardLine[];
}

const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;
const MEDAL = ['🥇', '🥈', '🥉'];
const medalOf = (above: number) => MEDAL[above] ?? `${above + 1}.`;
const GOLD = '#ffe066';

/** 날짜 · 시각 (그 폰 시계 기준) */
export function dateText(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
}

/** 이름이 너무 길면 줄인다 (그림 폭을 넘지 않게) */
export function shortName(name: string, max = 10): string {
  const chars = [...name];
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : name;
}

/** 끝난 게임 한 판의 결과 카드 */
export function resultCard(
  gameTitle: string,
  g: GameEntry,
  names: Record<string, string>,
  opts: { at: number; ruleCard?: string } = { at: Date.now() },
): CardData {
  const nameOf = (s: string) => shortName(names[s] ?? '나간 사람');
  const lines: CardLine[] = [{ text: dateText(opts.at), size: 'small' }];
  if (g.team) {
    // 온 가족이 한편: 순위 대신 모은 별과 같이 한 사람
    lines.push({ text: `🤝 ${starText(g.team)}`, size: 'big', color: GOLD });
    lines.push({ text: '함께 한 가족', size: 'h2' });
    for (const s of g.team.seats) lines.push({ text: nameOf(s), size: 'body' });
  } else {
    if (g.win.length > 0) lines.push({ text: `🏆 ${g.win.map(nameOf).join(' · ')}`, size: 'big', color: GOLD });
    else lines.push({ text: resultText(g, nameOf), size: 'big' });
    lines.push({ text: '순위', size: 'h2' });
    const pts = g.pts;
    if (pts) {
      // 승점은 같은 사람이 많아서 등수도 같게 (편을 나눴으면 이긴 편이 모두 🥇)
      const all = Object.keys(pts).sort((a, b) => pts[b] - pts[a]);
      for (const s of all) {
        lines.push({ text: `${medalOf(all.filter((x) => pts[x] > pts[s]).length)} ${nameOf(s)}   승점 ${pts[s]}`, size: 'body', left: true, color: g.win.includes(s) ? GOLD : undefined });
      }
    } else {
      Object.keys(g.net).sort((a, b) => g.net[b] - g.net[a]).forEach((s, i) => {
        lines.push({ text: `${medalOf(i)} ${nameOf(s)}   ${signed(g.net[s])} 🪙`, size: 'body', left: true, color: g.net[s] > 0 ? GOLD : undefined });
      });
    }
  }
  if (opts.ruleCard) lines.push({ text: `🃏 다음 판 룰 카드: ${opts.ruleCard}`, size: 'small' });
  return { title: gameTitle, lines };
}

/** 오늘의 기록 카드 */
export function dayCard(
  rec: DayRecord,
  names: Record<string, string>,
  gameTitle: (id: string) => string,
  now: number,
): CardData {
  const nameOf = (s: string) => shortName(names[s] ?? rec.names[s] ?? '나간 사람');
  const lines: CardLine[] = [{ text: dateText(now), size: 'small' }];
  const best = mvps(rec);
  if (best.length > 0) {
    lines.push({ text: '👑 오늘의 MVP', size: 'h2', color: GOLD });
    lines.push({ text: best.map((s) => nameOf(s.seat)).join(' · '), size: 'big', color: GOLD });
    lines.push({ text: `${best.length > 1 ? '나란히 ' : ''}${mvpText(best[0])}`, size: 'small' });
  }
  const hl = topHighlights(rec);
  if (hl.length > 0) {
    lines.push({ text: '🎬 명장면', size: 'h2' });
    for (const h of hl) lines.push({ text: h.t, size: 'body', left: true });
  }
  const fun = funStats(rec).slice(0, 4);
  if (fun.length > 0) {
    lines.push({ text: '😂 웃긴 통계', size: 'h2' });
    for (const f of fun) lines.push({ text: `${f.emoji} ${f.label}: ${nameOf(f.seat)} (${f.n})`, size: 'body', left: true });
  }
  const table = standings(rec);
  if (table.length > 0) {
    lines.push({ text: '🏅 오늘 성적', size: 'h2' });
    for (const s of table) {
      const above = table.filter((x) => x.wins > s.wins || (x.wins === s.wins && x.net > s.net)).length;
      lines.push({ text: `${medalOf(above)} ${nameOf(s.seat)}   ${s.wins}번 1등${s.chips > 0 ? `  ${signed(s.net)} 🪙` : ''}`, size: 'body', left: true, color: s.wins > 0 ? GOLD : undefined });
    }
  }
  const games = Object.values(rec.games);
  if (games.length > 0) {
    const counts = new Map<string, number>();
    for (const g of games) counts.set(g.game, (counts.get(g.game) ?? 0) + 1);
    const list = [...counts.entries()].map(([id, n]) => `${gameTitle(id)} ${n}`).join(' · ');
    lines.push({ text: `🎲 오늘 ${games.length}판: ${list}`, size: 'small' });
  }
  if (lines.length === 1) lines.push({ text: '아직 기록이 없어요', size: 'body' });
  return { title: '📊 오늘의 기록', lines };
}

/** 파일 이름 (카톡에서 보기 좋게) */
export function fileName(kind: 'result' | 'day' | 'fest', at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, '0');
  return `jins-world-${kind === 'day' ? '오늘의기록' : kind === 'fest' ? '운동회' : '결과'}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.png`;
}

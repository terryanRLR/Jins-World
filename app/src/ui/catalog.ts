// 폰의 게임 고르기 목록. 미니게임 마당의 게임들과 주사위 마당의 놀이를 큰 게임과 나란히 펼쳐서, 규칙 창에 들어가지 않고 바로 고른다.
// 화면을 모르는 순수 함수. 모양은 PhonePicker.tsx.
import { GAMES, GAME_LIST, aboutOf, type GameCat } from '../engine/registry';
import { choOf } from '../engine/chosung';
import { SOLO_KINDS, type MiniKind } from '../engine/miniMath';
import { shownValue } from '../engine/types';
import type { About } from '../data/gameAbout';

export interface Entry {
  /** 'onecard' · 'minigames:golf' */
  key: string;
  game: string;
  /** 게임 안에서 또 고르는 것이면 그 스위치와 값 */
  set?: { key: string; value: string };
  /** 그림이 없을 때 쓰는 이모지, 그림을 찾는 글 (「⛳ 미니 골프」) */
  emoji: string; label: string;
  title: string; blurb: string; about?: About;
  cat: GameCat;
  /** 묶음 안의 갈래. 짧은 이름은 갈래 단추에 */
  shelf: string; shelfShort: string;
  ready: boolean; trial?: boolean;
}

/** 게임 안에서 또 고르는 스위치 */
export const PICK_KEY: Record<string, string> = { minigames: 'pick', dice: 'mode' };
const SHORT: Record<string, string> = {
  '이어 하기': '섞기', '🏁 경쟁: 오락실': '오락실', '🏁 경쟁: 머리 쓰기': '머리', '🏁 경쟁: 순발력': '순발력', '⚔️ 배틀: 끝까지 살아남기': '배틀', '💬 가족 이야기': '이야기',
};

/** 고를 수 있는 것 모두. only · solo = 폰 하나 모드 (한 명씩 할 수 있는 것만), trial = 시험 중인 게임도 */
export function gameEntries(o: { only?: string[]; solo?: boolean; trial?: boolean; keep?: string } = {}): Entry[] {
  const out: Entry[] = [];
  for (const g of GAME_LIST) {
    if ((o.only && !o.only.includes(g.id)) || (g.trial && !o.trial && g.id !== o.keep)) continue;
    const def = PICK_KEY[g.id] ? GAMES[g.id]?.settingsSchema?.find((d) => d.key === PICK_KEY[g.id]) : undefined;
    if (!def) {
      out.push({ key: g.id, game: g.id, emoji: g.emoji, label: `${g.emoji} ${g.title}`, title: g.title, blurb: g.blurb, about: aboutOf(g.id), cat: g.cat, shelf: g.cat === 'mini' || g.cat === 'dice' ? '⭐ 큰 게임' : '', shelfShort: g.cat === 'mini' || g.cat === 'dice' ? '큰 게임' : '', ready: g.ready, trial: g.trial });
      continue;
    }
    for (const x of def.options) {
      const value = String(x.value); if (o.solo && g.id === 'minigames' && value !== 'series' && !SOLO_KINDS.includes(value as MiniKind)) continue;
      const cut = x.label.indexOf(' '); const shelf = x.shelf ?? `${g.emoji} ${g.title}`;
      out.push({ key: `${g.id}:${value}`, game: g.id, set: { key: def.key, value }, emoji: x.label.slice(0, cut), label: x.label, title: x.label.slice(cut + 1), blurb: x.about?.blurb ?? '', about: x.about, cat: g.cat, shelf, shelfShort: SHORT[shelf] ?? shelf, ready: g.ready });
    }
  }
  // 미니게임: 섞기 → 큰 게임 → 갈래들
  const rank = (e: Entry) => (e.cat !== 'mini' ? 0 : e.shelfShort === '섞기' ? 0 : e.shelfShort === '큰 게임' ? 1 : 2);
  return out.map((e, i) => ({ e, i })).sort((a, b) => rank(a.e) - rank(b.e) || a.i - b.i).map((x) => x.e);
}

/** 지금 고른 것의 key. saved 는 그 게임의 방 설정 */
export function keyOf(game: string, saved: Record<string, unknown> = {}): string {
  const k = PICK_KEY[game]; const def = k ? GAMES[game]?.settingsSchema?.find((d) => d.key === k) : undefined; if (!def) return game;
  return `${game}:${String(shownValue(def, { ...(GAMES[game].defaultSettings as Record<string, unknown> ?? {}), ...saved }))}`;
}

const plain = (s: string) => s.toLowerCase().replace(/[\s·,.!?()「」]/g, '');
/** 이름으로 찾기. 초성만 쳐도 된다 (ㅋㅌ → 장보기 카트). 이름이 맞는 것이 먼저, 다음은 설명 */
export function search(list: Entry[], text: string): Entry[] {
  const q = plain(text); if (!q) return [];
  const cho = /^[ㄱ-ㅎ]+$/.test(q);
  const score = (e: Entry): number => {
    const t = plain(e.title); const at = cho ? choOf(t).indexOf(q) : t.indexOf(q);
    if (at === 0) return 0; if (at > 0) return 1; if (cho) return -1;
    return plain(e.blurb).includes(q) ? 2 : -1;
  };
  return list.map((e, i) => ({ e, i, s: score(e) })).filter((x) => x.s >= 0).sort((a, b) => a.s - b.s || a.i - b.i).map((x) => x.e);
}

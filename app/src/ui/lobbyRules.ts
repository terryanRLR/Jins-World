// 대기실 규칙 스위치: 지금 보일 스위치와 고른 값 (대기실 · 폰 하나 모드 준비 화면이 같이 쓴다). 화면을 모르는 순수 함수.
import { GAMES } from '../engine/registry';
import { shownValue, type SettingDef } from '../engine/types';

export interface RuleRow {
  def: SettingDef;
  /** 지금 켜진 값 (보이는 칸 기준) */
  value: unknown;
  /** 지금 값의 글자 */
  text: string;
  /** 기본(바닐라)과 다른가 */
  changed: boolean;
}

/** 지금 보여야 하는 스위치들. saved 는 방에 저장된 값 (기본값 위에 덮는다) */
export function ruleRows(game: string, saved: Record<string, unknown>): RuleRow[] {
  const rules = GAMES[game];
  const base = { ...(rules?.defaultSettings as Record<string, unknown> ?? {}) };
  const cur = { ...base, ...saved };
  return (rules?.settingsSchema ?? [])
    .filter((d) => !d.showIf || d.showIf(cur))
    .map((def) => {
      const value = shownValue(def, cur);
      return {
        def, value,
        text: def.options.find((o) => o.value === value)?.label ?? String(cur[def.key]),
        changed: value !== shownValue(def, base),
      };
    });
}

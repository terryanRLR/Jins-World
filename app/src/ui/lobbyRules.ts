// 대기실 규칙 스위치: 지금 보일 스위치와 고른 값 (대기실 · 폰 하나 모드 준비 화면이 같이 쓴다). 화면을 모르는 순수 함수.
import { GAMES } from '../engine/registry';
import { SOLO_KINDS, type MiniKind } from '../engine/miniMath';
import { shownValue, type SettingDef } from '../engine/types';

export interface RuleRow {
  def: SettingDef;
  /** 지금 켜진 값 (보이는 칸 기준) */
  value: unknown;
  /** 지금 값의 글자 */
  text: string;
  /** 기본(바닐라)과 다른가 */
  changed: boolean;
  /** 기본값 (처음 규칙으로 되돌리기) */
  basic: unknown;
}

/** 게임을 고르는 스위치인가 (미니게임 · 주사위 마당의 모드): 칸마다 설명이 있다 */
export const picksGame = (d: SettingDef): boolean => d.options.length > 0 && d.options.every((o) => !!o.about);

/** 폰 하나 모드에서 뜻이 없는 스위치 (사람이 동시에 누르는 것들). local/session.ts 가 값을 알아서 정한다 */
const LOCAL_HIDE: Record<string, string[]> = { onecard: ['call'], thief: ['peek'], liar: ['callers'], hula: ['thanks'], chosung: ['win'], jjirit: ['time'], relay: ['cheer'], minigames: ['hinder'] };

/** 폰 하나 모드용: 뜻 없는 스위치를 빼고, 미니게임은 한 명씩 할 수 있는 것만 고르게 */
export function localRuleRows(game: string, saved: Record<string, unknown>): RuleRow[] {
  return ruleRows(game, saved)
    .filter((r) => !LOCAL_HIDE[game]?.includes(r.def.key))
    .map((r) => (game === 'minigames' && r.def.key === 'pick'
      ? { ...r, def: { ...r.def, options: r.def.options.filter((o) => o.value === 'series' || SOLO_KINDS.includes(o.value as MiniKind)) } }
      : r));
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
        changed: value !== shownValue(def, base), basic: shownValue(def, base),
      };
    });
}

/**
 * 대기실에서 누구를 기다리나. 자리를 비운 사람(폰을 껐거나 끊김, 💤)은 기다리지 않는다: 안 그러면 「나가기」를 안 누르고 간 사람 때문에 시작을 못 한다.
 * 자리는 그대로 남는다. 게임에서는 NPC 가 대신하다가(오래 비우면 쉬고) 돌아오면 다시 그 사람 차례다.
 */
export function lobbyReady(humans: [seat: string, p: { ready?: boolean }][], away: Record<string, boolean>, me: string, crown: string | undefined) {
  const here = humans.filter(([seat]) => seat === me || !away[seat]).map(([seat]) => seat);
  const not = humans.filter(([seat, p]) => here.includes(seat) && !p.ready).map(([seat]) => seat);
  return { here, gone: humans.map(([seat]) => seat).filter((seat) => !here.includes(seat)), notReady: not.filter((seat) => seat !== me), waiting: not.filter((seat) => seat !== crown) };
}

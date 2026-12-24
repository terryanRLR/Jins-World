// 상대 방해 스위치 (가족 피드백 2026-12-25 「방해가 공정하지 않다고 생각하는 사람들이 있다」).
// 남을 직접 괴롭힐 수 있는 게임마다 같은 이름 · 같은 모양으로 둔다. 기본은 켬 (지금까지와 같다).
// 새 게임에 남을 방해하는 것이 생기면 여기 hinderSwitch 를 settingsSchema 에 넣고, 끄면 무엇이 없어지는지 help 에 적는다.
import type { SettingDef } from './types';

export type Hinder = 'on' | 'off';
export const hinderSwitch = (help: string, showIf?: SettingDef['showIf']): SettingDef => ({
  key: 'hinder', label: '상대 방해', help, options: [{ value: 'on', label: '켬' }, { value: 'off', label: '끔' }], ...(showIf ? { showIf } : {}),
});
/** 모르는 값(옛 방에 저장된 것)은 켬 */
export const fixHinder = (v: unknown): Hinder => (v === 'off' ? 'off' : 'on');

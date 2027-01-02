// 「놓친 일 요약」(설계안 2-5의 1번): 자리 비운 동안 게임 기록을 사람 말로 바꾼다.
import { iga } from '../engine/josa';
import type { LogEntry } from '../engine/types';
import { RULE_CARDS } from '../engine/ruleCards';
import { EVS } from '../engine/trip/events';

export function describe(e: LogEntry, names: Record<string, string>): string | null {
  const who = (e.seats ?? []).map((s) => names[s] ?? '나간 사람').join(', ');
  if (e.kind.startsWith('gs:')) return `🎴 ${who} ${e.kind.slice(3)}!`; // 고스톱의 쪽 · 뻑 · 폭탄 …
  switch (e.kind) {
    case 'round':
      return `${e.n}라운드 시작`;
    case 'proxyRoll':
      return `${who} 대신 NPC가 굴림`;
    case 'win':
      return who ? `🏆 ${who} 승리 (합 ${e.n})` : null;
    case 'proxy':
      return `${who} 대신 NPC가 했어요`;
    case 'dwin':
      return `🏆 ${who} +${e.n} 🪙`;
    case 'carry':
      return `아무도 못 이겨서 🪙 ${e.n} 이월`;
    case 'tie':
      return `동점! ${who} 다시 굴림`;
    case 'loan':
      return `${who} 가족 대출 🪙 ${e.n}`;
    case 'kai':
      return `${names[e.seats?.[0] ?? ''] ?? '?'} 카이! → ${names[e.seats?.[1] ?? ''] ?? '?'}`;
    case 'pi':
      return `${names[e.seats?.[0] ?? ''] ?? '?'} 피! → ${names[e.seats?.[1] ?? ''] ?? '?'}`;
    case 'cres':
      return `🏆 ${names[e.seats?.[0] ?? ''] ?? '?'} 승 · 😭 ${names[e.seats?.[1] ?? ''] ?? '?'} 짐 (${e.n}개였음)`;
    case 'cout':
      return `${who} 주사위를 다 잃었어요`;
    case 'bjnat':
      return `🂡 ${who} 블랙잭!`;
    case 'dbj':
      return '딜러 블랙잭 😱';
    case 'bjres':
      if (!e.n) return null; // 딜러 블랙잭은 dbj 로 이미 말했다
      return `딜러 ${e.n > 21 ? '버스트 💥' : e.n}${who ? ` · 🏆 ${who}` : ' · 딜러 승'}`;
    case 'shuffle':
      return '🔀 카드를 다시 섞었어요';
    case 'otake':
      return `${who} 공격 받아서 ${e.n}장 먹음`;
    case 'oatk':
      return `⚔️ ${who} 공격! (${e.n}장)`;
    case 'oblock':
      return `🛡 ${who} 3으로 막음`;
    case 'ocall':
      return `☝️ ${who} 원카드!`;
    case 'ocatch':
      return `🫵 ${iga(names[e.seats?.[0] ?? ''] ?? '?')} ${names[e.seats?.[1] ?? ''] ?? '?'} 원카드를 잡음 (1장 벌칙)`;
    case 'obust':
      return `💥 ${who} 파산 (${e.n}장)`;
    case 'owin':
      return `🏆 ${who} 다 냈다! +${e.n} 🪙`;
    case 'oshuffle':
      return null;
    case 'tout':
      return `🎉 ${who} 손패를 다 털었다 (${e.n}등)`;
    case 'twin':
      return null; // tthief 와 같이 나온다
    case 'tthief':
      return who ? `🦹 ${who} 도둑!` : null;
    case 'lcall':
      return `🤥 ${names[e.seats?.[0] ?? ''] ?? '?'} → ${names[e.seats?.[1] ?? ''] ?? '?'} 거짓말! ${e.n ? '들켰다!' : '…진짜였다'}`;
    case 'ltake':
      return `${who} 더미 ${e.n}장 가져감`;
    case 'lwin':
      return `🏆 ${who} 다 냈다! +${e.n} 🪙`;
    case 'hthanks':
      return `🙏 ${who} 땡큐!`;
    case 'hhula':
      return `🀄 ${who} 훌라!`;
    case 'hstop':
      return e.n ? `✋ ${who} 스톱! 성공` : `✋ ${who} 스톱! 틀렸다`;
    case 'hwin':
      return `🏆 ${who} 다 냈다! +${e.n} 🪙`;
    case 'hmeld':
      return null;
    case 'pdie':
      return null;
    case 'sout':
      return `🎉 ${who} 다 냈다 (${e.n}등)`;
    case 'sbust':
      return `🚧 ${who} 패스를 다 써서 빠짐`;
    case 'swin':
      return `🏆 ${who} 세븐 1등 +${e.n} 🪙`;
    case 'pbig':
      return `♠️ ${who} ${['', '', '', '', '', '', '풀하우스', '포카드', '스트레이트 플러시'][e.n ?? 0] ?? ''}!`;
    case 'dfwin':
      return `👑 ${who} 대부호!`;
    case 'dfrev':
      return e.n ? `✊ ${who} 혁명! 세기가 뒤집혔다` : `✊ ${who} 혁명 되돌리기!`;
    case 'dfout':
      return `🎉 ${who} 다 냈다 (${e.n}등)`;
    case 'uwin':
      return `🏆 ${who} 윷놀이 승리${e.n ? ` +${e.n} 🪙` : ''}`;
    case 'ubig':
      return `🐴 ${who} ${e.n === 5 ? '모' : '윷'}!`;
    case 'ucatch':
      return `⚔️ ${iga(names[e.seats?.[0] ?? ''] ?? '?')} ${(e.seats ?? []).slice(1).map((x) => names[x] ?? '?').join(' · ')} 말 ${e.n}개를 잡음`;
    case 'uout':
      return `🏁 ${who} 말 ${e.n}개 났다`;
    case 'unak':
      return `🌀 ${who} 낙!`;
    case 'cqround':
      return null;
    case 'cq':
      return who ? `💡 ${e.n}번 문제: ${iga(who)} 먼저 맞힘` : `💡 ${e.n}번 문제: 아무도 못 맞힘`;
    case 'cqwin':
      return who ? `🏆 ${who} 초성 퀴즈 1등 (${e.n}점)` : null;
    case 'jjround':
      return null;
    case 'jjhit':
      return `💘 ${iga(who)} ${e.n === 1 ? '첫 번에' : '한 번 더 해서'} 통함`;
    case 'jjall':
      return `⚡ ${e.n}번째 판에서 온 가족 실이 다 이어짐`;
    case 'jjwin':
      return who ? `🏆 ${who} 찌릿! 통했다 1등 (${e.n}점)` : null;
    case 'mw':
      return who ? `🤫 ${iga(who)} 가장 먼저 맞힘 (모두 ${e.n}명)` : '🤫 아무도 못 맞힌 그림';
    case 'mwwin':
      return who ? `🏆 ${who} 내 낱말을 그려 줘 1등 (${e.n}점)` : null;
    case 'bgnear':
      return `🔥 ${who} 빙고까지 한 칸!`;
    case 'bgwin':
      return `🏆 ${who} 빙고!${e.n ? ` +${e.n} 🪙` : ''}`;
    case 'gbig':
      return `🎴 ${who} ${e.n === 50 ? '삼팔광땡' : e.n === 40 ? '광땡' : '장땡'}!`;
    case 'gagain':
      return e.n ? `🎴 구사! ${who} 다시` : `🎴 비겨서 ${who} 다시`;
    case 'rlpass':
      return null;
    case 'rlhit':
      return `🖍️ ${who} 통했다!`;
    case 'rlwin':
      return who ? `🏆 ${who} 이어 그리기 1등 (${e.n}점)` : null;
    case 'gswin':
      return `🎴 ${who} 고스톱 승리 +${e.n} 🪙`;
    case 'gsgo':
      return `🔥 ${who} ${e.n}고!`;
    case 'gsnone':
      return '🎴 나가리! 아무도 못 이겼어요';
    case 'dtwin':
      return `🏆 ${who} 땅따먹기 승리${e.n ? ` +${e.n} 🪙` : ''}`;
    case 'ulost':
      return null;
    case 'mfgone':
      return `🌙 ${e.n}일째 밤에 ${who} 떠남`;
    case 'mfquiet':
      return `🌅 ${e.n}일째 밤은 조용했어요`;
    case 'mfout':
      return `🗳 ${e.n}일째 투표로 ${who} 떠남`;
    case 'mfnone':
      return `🗳 ${e.n}일째 투표는 표가 갈렸어요`;
    case 'tday':
      return `🗺️ ${e.n}일째 여행`;
    case 'tgoal':
      return `🎆 ${iga(who)} ${e.n}번째로 축제 섬에 도착`;
    case 'tride':
      return `🚀 ${iga(who)} 탈것을 탔어요`;
    case 'tev': { const ev = EVS[e.n ?? -1]; return ev ? `${ev.e} ${who}: ${ev.t}` : null; }
    case 'tplay':
      return who ? `🎮 놀이 1등 ${who}` : '🎮 놀이 한 판 끝';
    case 'tripwin':
      return `🗺️ ${who} 우승! 사진 ${e.n}장`;
    case 'kartgoal':
      return `🏁 ${who} ${e.n}번째로 골인`;
    case 'blout':
      return e.seats?.[1] ? `🌸 ${names[e.seats[0]] ?? '?'} 나감 (${names[e.seats[1]] ?? '?'}의 꽃잎)` : `🌸 ${who} 나감`;
    case 'blwin':
      return `💐 ${who} 1등!`;
    case 'bsday':
      return `🍢 분식집 하루 끝! 별 ${e.n ?? 0}개`;
    case 'kjday':
      return `🏺 장독대 지키기 끝! 별 ${e.n ?? 0}개`;
    case 'ckleg':
      return `🚢 항해 끝! 별 ${e.n ?? 0}개`;
    case 'bttold':
      return e.n ? `🤸 ${who} 몸짓이 ${e.n}개 통했다!` : null;
    case 'btwin':
      return who ? `🏆 ${(e.seats ?? []).map((x) => names[x] ?? '?').join(' · ')} 몸으로 말해요 승리 (${e.n}점)` : null;
    case 'kgwave':
      return `🌱 물결 ${e.n ?? 0} 막았다!`;
    case 'kghold':
      return `🌱 콩밭을 지켰다! 대왕을 놓쳐서 별 ${e.n ?? 0}개`;
    case 'kgend':
      return e.n === 3 ? '🌱 콩밭을 지켰다!' : `🌱 콩알총 대소동 끝! 별 ${e.n ?? 0}개`;
    case 'rddown':
      return `🆘 ${who} 탱크가 뒤집혔어요`;
    case 'rdlayer':
      return `🛡️ 대장 갑옷 ${e.n ?? 0}겹 벗김!${e.seats?.length ? ` 마지막 조각은 ${who}` : ''}`;
    case 'rdaid':
      return e.seats?.[1] ? `🤝 ${names[e.seats[0]] ?? '?'} ▶ ${names[e.seats[1]] ?? '?'} 일으킴` : null;
    case 'rdjoin':
      return `🚙 ${who} 도착! 같이 싸워요`;
    case 'rdend':
      return (e.n ?? 0) >= 2 ? `🏰 대장을 물리쳤다! 별 ${e.n}개` : '🏰 대장이 돌아갔어요. 다음에는 꼭!';
    case 'tkko':
      return e.seats && e.seats.length > 1 ? `💥 ${names[e.seats[1]] ?? '?'} ▶ ${names[e.seats[0]] ?? '?'}` : `🌊 ${who} 퐁당!`;
    case 'rgko':
      return e.seats && e.seats.length > 1 ? `${e.n ? '🪂' : '💫'} ${names[e.seats[1]] ?? '?'} ▶ ${names[e.seats[0]] ?? '?'}` : `🪂 ${who} 번지!`;
    case 'rgwin':
      return `🥊 ${who} 1등!`;
    case 'tkwin':
      return `💥 ${who} 1등!`;
    case 'kartwin':
      return `🛒 ${who} 1등!`;
    case 'mfgood':
      return `🎉 시민 승리! ${who}`;
    case 'mfbad':
      return `🕶️ 마피아 승리! ${who}`;
    case 'fwin':
      return e.n ? `🕵️ 라이어 ${who} 승리!` : `🕵️ 라이어를 찾았다! ${who} +1`;
    case 'iwin':
      return `🙈 ${(e.seats ?? []).map((x) => names[x] ?? '?').join(' · ')} 인디언 포커 판돈 ${e.n} 🪙`;
    case 'ifine':
      return `💸 ${who} 가장 높은 카드를 들고 폴드! 벌금 ${e.n} 🪙`;
    case 'pwin':
      return `🏆 ${(e.seats ?? []).map((x) => names[x] ?? '?').join(' · ')} 판돈 ${e.n} 🪙`;
    case 'yyacht':
      return `⛵ ${who} 요트! (${e.n}점)`;
    case 'ywin':
      return `🏆 ${who} 요트 주사위 1등 (${e.n}점)`;
    case 'ostuck':
      return '🂠 카드가 다 떨어져서 손패가 가장 적은 사람이 1등';
    case 'mround':
      return `⚡ ${e.n}판 시작`;
    case 'mres':
      return who ? `🏆 ${who} (${e.n}판)` : null;
    case 'mfalse':
      return `🚦 ${who} 부정출발!`;
    case 'mboom':
      return `💣 ${who} 펑!`;
    case 'mask':
      return `✍️ ${who} 질문을 바꿈`;
    case 'mmiss':
      return null;
    case 'mfinal':
      return who ? `🏁 미니게임 1등 ${who}` : null;
    case 'card': {
      const c = RULE_CARDS[e.n ?? -1];
      return c ? `🃏 ${who} 룰 카드: ${c.title}` : null;
    }
    case 'final':
      return '🏁 게임 끝!';
    default:
      return null;
  }
}

/** since(서버 시각) 뒤의 기록 중 마지막 max 개 */
export function missedSince(log: LogEntry[] | undefined, since: number, names: Record<string, string>, max = 5): string[] {
  return (log ?? [])
    .filter((e) => e.at > since)
    .map((e) => describe(e, names))
    .filter((t): t is string => !!t)
    .slice(-max);
}

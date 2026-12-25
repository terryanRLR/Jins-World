// 규칙 설명: 모든 게임이 같이 쓰는 큰 판. 길면 안에서만 넘기고 닫기 단추는 늘 보인다
import { GameLabel } from './GameIcon';
import { LobbySheet } from './LobbyParts';

export function HelpSheet(props: { title: string; lines: string[]; onClose: () => void }) {
  return (
    <LobbySheet title={props.title} done="알겠어" onClose={props.onClose}>
      <ul class="rule-text">{props.lines.map((t, i) => <li key={i}><GameLabel text={t} /></li>)}</ul>
    </LobbySheet>
  );
}

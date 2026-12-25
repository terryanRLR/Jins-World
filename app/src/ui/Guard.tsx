// 오류 막이: 화면 한 조각이 터져도 나머지는 그대로 돌게 한다.
// Preact 는 아무도 안 받은 오류가 하나 나면 화면 전체의 갱신이 꼬여서 단추까지 안 눌린다 (0.73.0 전의 연승 소화기 버그).
// 장식(연출 · 불꽃 · 알림)은 quiet 로 감싸서 조용히 사라지게 하고, 게임 판과 앱은 「다시 그리기」를 보여 준다.
import { Component, type ComponentChildren } from 'preact';

interface Props { /** 무엇을 감쌌나 (오류 기록에 남는다) */ name: string; /** 조용히 사라지기 */ quiet?: boolean; /** 이 값이 바뀌면 스스로 다시 그려 본다 */ on?: string; children: ComponentChildren }
interface State { bad: boolean; on?: string }

export class Guard extends Component<Props, State> {
  state: State = { bad: false, on: this.props.on };
  static getDerivedStateFromProps(p: Props, s: State): Partial<State> | null { return p.on !== s.on ? { on: p.on, bad: false } : null; }
  componentDidCatch(e: unknown) { console.error(`[막음] ${this.props.name}`, e); this.setState({ bad: true }); }
  render() {
    if (!this.state.bad) return this.props.children;
    if (this.props.quiet) return null;
    return (
      <div class="guard" role="alert">
        <b>화면이 잠깐 꼬였어요</b>
        <p>게임은 그대로 있어요. 다시 그리면 이어서 할 수 있어요.</p>
        <button class="btn primary big" onClick={() => this.setState({ bad: false })}>🔄 다시 그리기</button>
        <button class="btn" onClick={() => location.reload()}>새로고침</button>
      </div>
    );
  }
}

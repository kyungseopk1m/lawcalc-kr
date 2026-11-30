import { Component, type ErrorInfo, type ReactNode } from "react";

import { Button } from "./ui/button";
import { Notice } from "./ui/notice";

interface Props {
  /** 오류 안내에 쓰는 화면 이름. 예: "손해배상". */
  label: string;
  children: ReactNode;
}

interface State {
  error: Error | null;
  /** 다시 열기 때 자식을 새로 마운트하려고 key 로 쓴다. */
  generation: number;
}

/**
 * 한 화면의 렌더 오류가 앱 전체를 흰 화면으로 만들지 않게 막는다.
 * 탭마다 두면 다른 탭의 미저장 입력은 그대로 남는다.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null, generation: 0 };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error(`[${this.props.label}] 화면 오류`, error, info.componentStack);
  }

  override render(): ReactNode {
    const { error, generation } = this.state;
    if (error) {
      return (
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
          <Notice tone="error">
            {this.props.label} 화면을 그리다 오류가 났습니다. 불러온 파일이 손상됐거나 이 버전이
            읽지 못하는 형식일 수 있습니다. ({error.message})
          </Notice>
          <Button
            className="mt-3"
            onClick={() => this.setState({ error: null, generation: generation + 1 })}
          >
            이 화면 다시 열기
          </Button>
        </div>
      );
    }
    return <ErrorBoundaryContent key={generation}>{this.props.children}</ErrorBoundaryContent>;
  }
}

function ErrorBoundaryContent({ children }: { children: ReactNode }): ReactNode {
  return children;
}

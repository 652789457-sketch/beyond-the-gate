import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[ErrorBoundary]", error.message, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div role="alert" style={{ padding: "48px 24px", textAlign: "center", color: "var(--text)" }}>
          <h1 style={{ fontSize: 24, marginBottom: 12 }}>页面出了点问题</h1>
          <p style={{ color: "var(--text-2)", marginBottom: 24 }}>
            刷新通常可以恢复；若反复出现，请通过关于页反馈。
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: "10px 24px",
              borderRadius: 10,
              border: "1px solid var(--line-strong)",
              background: "var(--glass-strong)",
              color: "var(--brand-1)",
              cursor: "pointer",
            }}
          >
            刷新页面
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
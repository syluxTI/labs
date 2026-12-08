import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  retryKey: number;
}

/**
 * Catches DOM manipulation errors (commonly caused by browser extensions
 * injecting nodes into forms) and recovers by re-mounting children.
 */
export class FormErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, retryKey: 0 };

  static getDerivedStateFromError(): Partial<State> {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    // Only auto-recover from DOM manipulation errors (browser extensions)
    if (error.name === "NotFoundError" || error.message?.includes("insertBefore")) {
      // Re-mount children on next tick to clear corrupted DOM
      setTimeout(() => {
        this.setState((s) => ({ hasError: false, retryKey: s.retryKey + 1 }));
      }, 0);
    }
  }

  render() {
    if (this.state.hasError) {
      return null; // Brief flash while re-mounting
    }
    return <div key={this.state.retryKey}>{this.props.children}</div>;
  }
}

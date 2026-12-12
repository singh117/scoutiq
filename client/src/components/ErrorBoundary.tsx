import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || "Unexpected rendering error" };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[ScoutIQ UI ErrorBoundary]", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-lg my-12 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-sq-surface p-6 shadow-sm text-center space-y-4">
          <div className="mx-auto h-10 w-10 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-sq-error flex items-center justify-center">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-navy-900 dark:text-sq-primary">Unable to render this view</h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-sq-secondary">{this.state.message}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: "" });
              window.location.href = "/";
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 dark:bg-sq-accent-hover px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 dark:hover:bg-sq-accent transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Return to Dashboard
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

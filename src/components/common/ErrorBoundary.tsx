import React from 'react';
import { RefreshCw, Home, AlertTriangle, Copy, Check, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
  fallbackMessage?: string;
  onReset?: () => void;
  isRoot?: boolean;
}

export interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
  copied: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      copied: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('[Application ErrorBoundary Caught Exception]:', error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  handleGoDashboard = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (typeof window !== 'undefined') {
      window.location.hash = '#/overview';
    }
  };

  handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  handleCopyDiagnostics = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      const details = `Error: ${this.state.error?.message || 'Unknown'}\nStack: ${this.state.error?.stack || 'No stack'}\nComponent Stack: ${this.state.errorInfo?.componentStack || 'None'}`;
      navigator.clipboard.writeText(details).then(() => {
        this.setState({ copied: true });
        setTimeout(() => this.setState({ copied: false }), 2000);
      });
    }
  };

  render() {
    if (this.state.hasError) {
      const isRoot = this.props.isRoot ?? false;
      const title = this.props.fallbackTitle || 'Sorry for the inconvenience!';
      const message =
        this.props.fallbackMessage ||
        "Something went a bit sideways on our end, but don't worry — all your billing records and data are completely safe. Please try again in a moment.";

      return (
        <div
          role="alert"
          className={`flex w-full flex-col items-center justify-center p-4 sm:p-8 text-center text-foreground transition-all duration-300 ${
            isRoot ? 'min-h-screen bg-background' : 'min-h-[460px] my-auto'
          }`}
        >
          {/* Friendly Cool Card */}
          <div className="relative w-full max-w-lg rounded-2xl border border-border/80 bg-card/90 backdrop-blur-md p-6 sm:p-8 shadow-xl text-center space-y-5 animate-in fade-in zoom-in-95 duration-200">
            {/* Ambient Decorative Badge */}
            <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/25 text-amber-600 dark:text-amber-400 shadow-sm">
              <span className="text-2xl select-none">☕</span>
              <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground text-[10px] shadow-xs">
                <Sparkles className="h-3 w-3" />
              </span>
            </div>

            {/* Header Text */}
            <div className="space-y-2">
              <h2 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                {title}
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-md mx-auto">
                {message}
              </p>
            </div>

            {/* Recovery Action Buttons (adhering to theme & customizable button styles) */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <Button
                size="sm"
                onClick={this.handleReset}
                className="btn-save h-9 px-4 text-xs font-semibold gap-1.5 shadow-xs cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Try Again</span>
              </Button>

              <Button
                size="sm"
                variant="outline"
                onClick={this.handleGoDashboard}
                className="h-9 px-4 text-xs font-medium gap-1.5 cursor-pointer hover:bg-muted"
              >
                <Home className="h-3.5 w-3.5" />
                <span>Go to Dashboard</span>
              </Button>

              <Button
                size="sm"
                variant="ghost"
                onClick={this.handleReload}
                className="h-9 px-3 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <span>Reload Page</span>
              </Button>
            </div>

            {/* Collapsible Technical Details (for support, hidden from customers by default) */}
            <details className="text-left w-full border-t border-border/70 pt-3 group">
              <summary className="text-[11px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer select-none flex items-center justify-between">
                <span>Diagnostics &amp; Support Info</span>
                <span className="text-[10px] text-muted-foreground group-open:rotate-180 transition-transform">
                  ▼
                </span>
              </summary>
              <div className="mt-2.5 space-y-2 bg-muted/50 rounded-xl p-3 border border-border/60 text-left">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold text-muted-foreground truncate max-w-[280px]">
                    {this.state.error?.name || 'Error'}: {this.state.error?.message || 'No details'}
                  </span>
                  <button
                    type="button"
                    onClick={this.handleCopyDiagnostics}
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-primary hover:underline cursor-pointer ml-2 shrink-0"
                    title="Copy details to clipboard"
                  >
                    {this.state.copied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy Info</span>
                      </>
                    )}
                  </button>
                </div>
                {this.state.error?.stack && (
                  <pre className="max-h-28 overflow-auto font-mono text-[10px] text-muted-foreground/80 leading-normal select-all whitespace-pre-wrap break-all">
                    {this.state.error.stack.split('\n').slice(0, 5).join('\n')}
                  </pre>
                )}
              </div>
            </details>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
export default ErrorBoundary;

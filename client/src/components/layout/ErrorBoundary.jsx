import { Component } from "react";
import { AlertTriangle, RotateCcw, Home } from "lucide-react";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || "Đã xảy ra lỗi không mong muốn",
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Application ErrorBoundary caught:", error, errorInfo);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-paper p-6 text-ink">
        <div className="w-full max-w-md rounded-card border border-ink bg-paper-2 p-6 text-center shadow-lg">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-pill border border-error-rule bg-error-soft text-error">
            <AlertTriangle className="size-6" />
          </div>

          <h1 className="font-display text-xl font-semibold text-ink">
            Giao diện gặp sự cố tạm thời
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            Hệ thống đã ghi nhận lỗi và bảo vệ phiên làm việc của bạn. Hãy tải
            lại trang để tiếp tục.
          </p>

          {import.meta.env.DEV && this.state.errorMessage && (
            <pre className="mt-3 max-h-28 overflow-auto rounded-lg border border-rule bg-paper p-2 text-left text-xs text-error">
              {this.state.errorMessage}
            </pre>
          )}

          <div className="mt-5 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="furrow-key-primary inline-flex h-9 items-center gap-1.5 px-4 text-xs font-medium"
            >
              <RotateCcw className="size-3.5" />
              Tải lại trang
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = "/dashboard";
              }}
              className="furrow-key inline-flex h-9 items-center gap-1.5 px-4 text-xs font-medium hover:bg-paper-3"
            >
              <Home className="size-3.5" />
              Về trang chủ
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;

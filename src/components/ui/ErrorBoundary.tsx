import { Component, type ErrorInfo, type ReactNode } from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Intentionally avoid logging personal data to console in production
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: "100dvh",
            display: "grid",
            placeItems: "center",
            padding: 24,
            position: "relative",
            zIndex: 1,
          }}
        >
          <div
            className="glass-elevated"
            style={{
              maxWidth: 400,
              width: "100%",
              padding: "32px 24px",
              textAlign: "center",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 14,
            }}
          >
            <div className="me-empty-icon">
              <ShieldAlert size={22} style={{ color: "var(--warning)" }} />
            </div>
            <h1 style={{ margin: 0, fontSize: "var(--text-xl)", letterSpacing: "-0.025em" }}>
              Algo se ha interrumpido
            </h1>
            <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)", lineHeight: 1.5 }}>
              ME encontró un error inesperado al renderizar esta vista. Tus datos en Supabase están seguros.
            </p>
            <button
              type="button"
              className="me-btn me-btn-primary"
              onClick={() => window.location.reload()}
            >
              <RefreshCw size={15} /> Recargar ME
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

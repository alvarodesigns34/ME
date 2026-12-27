import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

interface GlassModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}

export function GlassModal({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  wide = false,
}: GlassModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="me-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`me-sheet glass-elevated ${wide ? "me-sheet-wide" : ""}`}>
        <div className="me-sheet-handle" aria-hidden="true" />
        <div className="me-sheet-header">
          <div>
            <h2 style={{ margin: 0, fontSize: "var(--text-lg)", letterSpacing: "-0.02em" }}>
              {title}
            </h2>
            {subtitle && (
              <p style={{ margin: "2px 0 0", fontSize: "var(--text-xs)", color: "var(--ink-secondary)" }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            className="me-icon-btn"
            onClick={onClose}
            aria-label="Cerrar"
          >
            <X size={18} />
          </button>
        </div>
        <div className="me-sheet-body">{children}</div>
        {footer && <div className="me-sheet-footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { triggerHaptic } from "../lib/haptics";

type ToastTone = "info" | "success" | "error";

interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, tone: ToastTone = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (tone === "success") triggerHaptic("success");
    else if (tone === "error") triggerHaptic("warning");
    else triggerHaptic("light");

    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="me-toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="me-toast glass-elevated">
            {t.tone === "success" && (
              <CheckCircle2 size={16} style={{ color: "var(--positive)", flexShrink: 0 }} />
            )}
            {t.tone === "error" && (
              <AlertCircle size={16} style={{ color: "var(--danger)", flexShrink: 0 }} />
            )}
            {t.tone === "info" && (
              <Info size={16} style={{ color: "var(--accent)", flexShrink: 0 }} />
            )}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

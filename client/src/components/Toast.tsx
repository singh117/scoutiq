import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type ToastKind = "success" | "error" | "info";

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

interface ToastContextValue {
  notify: (message: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastContextValue>({ notify: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, kind: ToastKind = "info") => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, kind, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const dismiss = (id: number) => setToasts((prev) => prev.filter((t) => t.id !== id));

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-live="polite"
        className="no-print fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm shadow-md dark:shadow-xl bg-white dark:bg-sq-elevated ${
              t.kind === "success"
                ? "border-emerald-200 text-emerald-900 dark:border-emerald-500/30 dark:text-sq-primary"
                : t.kind === "error"
                ? "border-rose-200 text-rose-900 dark:border-rose-500/30 dark:text-sq-primary"
                : "border-slate-200 text-slate-800 dark:border-sq-border dark:text-sq-primary"
            }`}
          >
            <div className="flex items-center gap-2">
              {t.kind === "success" && <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-sq-success shrink-0" />}
              {t.kind === "error" && <XCircle className="h-4 w-4 text-rose-600 dark:text-sq-error shrink-0" />}
              {t.kind === "info" && <Info className="h-4 w-4 text-indigo-600 dark:text-sq-accent shrink-0" />}
              <span>{t.message}</span>
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-600 dark:text-sq-muted dark:hover:text-sq-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

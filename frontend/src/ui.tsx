// Small shared pieces. Class strings follow DESIGN.md.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import type { RoomStatus } from "./api";

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

// ------------------------------------------------------------------ buttons

const BUTTON = {
  primary:
    "min-h-11 rounded-full bg-gray-900 px-5 text-sm font-medium text-white hover:bg-gray-800",
  secondary:
    "min-h-11 rounded-full border border-gray-200 bg-white px-5 text-sm font-medium text-gray-700 hover:bg-gray-50",
  onDark:
    "min-h-9 rounded-lg border border-white/15 px-3 text-xs font-medium text-gray-200 hover:bg-white/10",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof BUTTON;
  pending?: boolean;
}

/** While pending, the button keeps its width, shows a spinner and is disabled. */
export function Button({
  variant = "primary",
  pending = false,
  disabled,
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={cx(
        "relative inline-flex items-center justify-center gap-2 transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        BUTTON[variant],
        className,
      )}
    >
      <span className={cx("inline-flex items-center gap-2", pending && "invisible")}>
        {children}
      </span>
      {pending && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Spinner />
        </span>
      )}
    </button>
  );
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={cx("animate-spin", className)} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

// ------------------------------------------------------------------ status

const PILL: Record<RoomStatus, string> = {
  occupied: "bg-gray-100 text-gray-700",
  dirty: "bg-amber-100 text-amber-800",
  ready: "bg-emerald-100 text-emerald-800",
};

export const CARD_BORDER: Record<RoomStatus, string> = {
  occupied: "border-gray-200",
  dirty: "border-amber-200",
  ready: "border-emerald-200",
};

export function StatusPill({ status }: { status: RoomStatus }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        PILL[status],
      )}
    >
      {status}
    </span>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cx("text-xs font-semibold uppercase tracking-[0.2em] text-gray-500", className)}>
      {children}
    </p>
  );
}

// ------------------------------------------------------------------ sheet

/** A bottom sheet on phones, a centred dialog from md up. */
export function Sheet({
  open,
  onClose,
  labelledBy,
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  // Kept in a ref so re-renders (the board polls) never re-run the effect and steal focus.
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center md:items-center md:p-6">
      <div className="animate-fade absolute inset-0 bg-gray-950/40" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className="animate-sheet relative max-h-[88dvh] w-full overflow-y-auto rounded-t-2xl border-t border-gray-200 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none sm:p-6 md:max-w-lg md:rounded-2xl md:border"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
        >
          <XIcon />
        </button>
        {children}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ toast

interface ToastState {
  id: number;
  message: string;
  retry?: () => void;
}

const ToastContext = createContext<(message: string, retry?: () => void) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

/** One toast at a time, at the bottom. Used for failed actions only: success needs no toast. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const show = useCallback((message: string, retry?: () => void) => {
    setToast({ id: Date.now(), message, retry });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="assertive"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {toast && (
          <div
            key={toast.id}
            role="alert"
            className="animate-fade pointer-events-auto flex max-w-md items-center gap-3 rounded-full bg-gray-900 py-2 pl-4 pr-2 text-sm text-white shadow-sm"
          >
            <span className="py-1">{toast.message}</span>
            {toast.retry && (
              <button
                type="button"
                className="min-h-9 shrink-0 rounded-full px-3 font-medium text-white underline-offset-2 hover:bg-white/10"
                onClick={() => {
                  const retry = toast.retry;
                  setToast(null);
                  retry?.();
                }}
              >
                Retry
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-400 hover:bg-white/10 hover:text-white"
              onClick={() => setToast(null)}
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

// ------------------------------------------------------------------ brand and icons (Heroicons v2 outline)

export function Logo() {
  return (
    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gray-900 text-white">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 16.5h15M6 16.5v-3.75a6 6 0 0 1 12 0v3.75M12 6.75V5.25" />
      </svg>
    </span>
  );
}

function Icon({ d, className = "h-5 w-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}

export const XIcon = ({ className }: { className?: string }) => (
  <Icon className={className} d="M6 18 18 6M6 6l12 12" />
);
export const PlusIcon = ({ className }: { className?: string }) => (
  <Icon className={className} d="M12 4.5v15m7.5-7.5h-15" />
);
export const CheckIcon = ({ className }: { className?: string }) => (
  <Icon className={className} d="m4.5 12.75 6 6 9-13.5" />
);
export const ArrowRightIcon = ({ className }: { className?: string }) => (
  <Icon className={className} d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
);
export const ArrowLeftIcon = ({ className }: { className?: string }) => (
  <Icon className={className} d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
);

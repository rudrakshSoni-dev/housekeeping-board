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
  primary: "min-h-11 rounded-full bg-ink px-5 text-sm font-medium text-paper hover:bg-ink-soft",
  secondary:
    "min-h-11 rounded-full border border-line-strong bg-card px-5 text-sm font-medium text-ink-soft hover:border-ink-muted hover:text-ink",
  quiet: "min-h-11 rounded-full px-4 text-sm font-medium text-ink-soft hover:bg-ink/5 hover:text-ink",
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

/**
 * Each status has a shape as well as a tone, so colour is never the only signal:
 * a full disc is a room with a guest in it, a half disc is empty but not clean yet,
 * an open ring is empty and ready.
 */
export const STATUS: Record<
  RoomStatus,
  { label: string; gist: string; text: string; tint: string; line: string; mark: string }
> = {
  occupied: {
    label: "Occupied",
    gist: "Guest in",
    text: "text-occupied-text",
    tint: "bg-occupied-tint",
    line: "border-occupied-line",
    mark: "text-occupied-mark",
  },
  dirty: {
    label: "Dirty",
    gist: "To clean",
    text: "text-dirty-text",
    tint: "bg-dirty-tint",
    line: "border-dirty-line",
    mark: "text-dirty-mark",
  },
  ready: {
    label: "Ready",
    gist: "To let",
    text: "text-ready-text",
    tint: "bg-ready-tint",
    line: "border-ready-line",
    mark: "text-ready-mark",
  },
};

export function StatusMark({ status, className = "h-4 w-4" }: { status: RoomStatus; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={cx("shrink-0", STATUS[status].mark, className)} aria-hidden>
      {status === "occupied" && <circle cx="8" cy="8" r="6" fill="currentColor" />}
      {status !== "occupied" && (
        <circle cx="8" cy="8" r="5.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      )}
      {status === "dirty" && <path d="M8 2.75a5.25 5.25 0 0 0 0 10.5z" fill="currentColor" />}
    </svg>
  );
}

/** The mark plus the word, on the status tint. */
export function StatusTag({ status }: { status: RoomStatus }) {
  const s = STATUS[status];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full py-0.5 pl-1.5 pr-2.5 text-xs font-medium",
        s.tint,
        s.text,
      )}
    >
      <StatusMark status={status} className="h-3.5 w-3.5" />
      {s.label}
    </span>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cx("text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-ink-muted", className)}>
      {children}
    </p>
  );
}

// ------------------------------------------------------------------ page frame

export const HOTEL = "The Linden";

/** The hotel's letterhead: name on the left, anything on the right, a double rule under it. */
export function Masthead({ subtitle, children }: { subtitle: string; children?: ReactNode }) {
  return (
    <header className="mx-auto max-w-6xl px-4 pt-5 sm:px-6">
      <div className="flex items-center justify-between gap-3 pb-3">
        <a href="/" className="flex min-h-11 items-center gap-3">
          <Logo />
          <span className="leading-tight">
            <span className="block font-serif text-xl text-ink">{HOTEL}</span>
            <span className="block text-[0.65rem] font-semibold uppercase tracking-[0.24em] text-ink-muted">
              {subtitle}
            </span>
          </span>
        </a>
        {children && <div className="flex items-center gap-1">{children}</div>}
      </div>
      <div className="rule-double" aria-hidden />
    </header>
  );
}

/** A quiet text link in the masthead or under a heading. */
export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
    >
      {children}
    </a>
  );
}

export function ErrorPanel({
  message,
  onRetry,
  retrying,
}: {
  message: string;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <div
      role="alert"
      className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-alert-line bg-alert-tint p-4 text-sm text-alert-text"
    >
      <span>{message}</span>
      <Button variant="secondary" onClick={onRetry} pending={retrying}>
        Try again
      </Button>
    </div>
  );
}

/** An empty state: a dashed outline with one calm line. */
export function Empty({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cx(
        "rounded-2xl border border-dashed border-line-strong px-5 py-6 font-serif text-lg italic text-ink-muted",
        className,
      )}
    >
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
      <div className="animate-fade absolute inset-0 bg-ink/30" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className="animate-sheet relative max-h-[88dvh] w-full overflow-y-auto rounded-t-[1.75rem] border-t border-line bg-card px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 outline-none sm:px-7 md:max-w-lg md:rounded-[1.75rem] md:border md:pt-7"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line-strong md:hidden" aria-hidden />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-ink-faint transition-colors hover:bg-ink/5 hover:text-ink md:right-4 md:top-4"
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
            className="animate-fade pointer-events-auto flex max-w-md items-center gap-3 rounded-full bg-ink py-2 pl-4 pr-2 text-sm text-paper shadow-sm"
          >
            <span className="py-1">{toast.message}</span>
            {toast.retry && (
              <button
                type="button"
                className="min-h-9 shrink-0 rounded-full px-3 font-medium text-paper hover:bg-white/10"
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
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-faint hover:bg-white/10 hover:text-paper"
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

/** A key fob with its punched hole: the app's own mark. */
export function Logo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M3 16a9 9 0 0 1 9-9h15a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H12a9 9 0 0 1-9-9z" fill="#1d1b18" />
      <circle cx="11" cy="16" r="2.6" fill="#f3efe7" />
      <path
        d="M18 12.5v7m4.5-7v7m-4.5-3.5h4.5"
        stroke="#f3efe7"
        strokeWidth="1.6"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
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

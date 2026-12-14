import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  api,
  ApiError,
  type GuestRequest,
  type GuestRequestStatus,
} from "./api";
import { useGuestRequestCounts, useGuestRequests } from "./queries";
import { ReviewQueue } from "./ReviewQueue";
import { ArrowLeftIcon, Button, cx, Empty, ErrorPanel, Eyebrow, Masthead, TextLink } from "./ui";

/**
 * Every guest request and what happened to it. Read-only, apart from opening review.
 * Behind one shared password (ADMIN_PASSWORD on the server), kept in an HttpOnly cookie.
 */

const STATUS: Record<GuestRequestStatus, { label: string; pill: string }> = {
  received: { label: "Processing", pill: "border border-dashed border-ink-muted text-ink-soft" },
  needs_review: { label: "Needs review", pill: "border border-ink text-ink" },
  processed: { label: "Added by AI", pill: "bg-ready-tint text-ready-text" },
  resolved: { label: "Handled by staff", pill: "bg-occupied-tint text-occupied-text" },
};

const FILTERS: (GuestRequestStatus | undefined)[] = [
  undefined,
  "needs_review",
  "processed",
  "resolved",
  "received",
];

export function AdminPage() {
  const queryClient = useQueryClient();
  const session = useQuery({
    queryKey: ["admin-session"],
    queryFn: api.adminSession,
  });
  const signOut = useMutation({
    mutationFn: api.adminLogout,
    onSuccess: (data) => {
      queryClient.removeQueries({ queryKey: ["guest-requests"] });
      queryClient.setQueryData(["admin-session"], data);
    },
  });

  return (
    <div className="min-h-dvh pb-16">
      <Masthead subtitle="Admin">
        {session.data?.signed_in && (
          <button
            type="button"
            onClick={() => signOut.mutate()}
            disabled={signOut.isPending}
            className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
          >
            Sign out
          </button>
        )}
        <TextLink href="/">
          <ArrowLeftIcon className="hidden h-4 w-4 sm:block" />
          Board
        </TextLink>
      </Masthead>

      <main className="mx-auto mt-7 max-w-6xl px-4 sm:px-6">
        {session.isError ? (
          <ErrorPanel
            message={`We couldn't reach the server. ${session.error.message}`}
            onRetry={() => session.refetch()}
            retrying={session.isFetching}
          />
        ) : session.isPending ? (
          <div className="h-64 animate-pulse rounded-2xl bg-line/70" />
        ) : !session.data.configured ? (
          <Gate title="Admin isn't set up">
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Set{" "}
              <code className="rounded bg-occupied-tint px-1.5 py-0.5 font-mono text-[0.85em] text-ink">ADMIN_PASSWORD</code>{" "}
              on the server to turn this page on.
            </p>
          </Gate>
        ) : !session.data.signed_in ? (
          <SignIn />
        ) : (
          <Dashboard />
        )}
      </main>
    </div>
  );
}

function Gate({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto mt-6 max-w-sm rounded-sm border border-line bg-card p-7 shadow-sm">
      <Eyebrow>Admin</Eyebrow>
      <h1 className="mt-2 font-serif text-3xl text-ink">
        {title}
      </h1>
      {children}
    </div>
  );
}

function SignIn() {
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const signIn = useMutation({
    mutationFn: () => api.adminLogin(password),
    onSuccess: (data) => queryClient.setQueryData(["admin-session"], data),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (password) signIn.mutate();
  };

  return (
    <Gate title="Guest requests">
      <p className="mt-1 text-sm text-ink-soft">
        Enter the admin password to continue.
      </p>
      <form onSubmit={submit} className="mt-5">
        <label className="block">
          <span className="text-sm font-medium text-ink">Password</span>
          <input
            type="password"
            value={password}
            autoComplete="current-password"
            autoFocus
            maxLength={200}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={signIn.isError}
            aria-describedby={signIn.isError ? "sign-in-error" : undefined}
            className="mt-2 min-h-11 w-full rounded-xl border border-line-strong bg-card px-3 text-base text-ink"
          />
        </label>
        {signIn.isError && (
          <p
            id="sign-in-error"
            role="alert"
            className="mt-2 text-sm text-alert-text"
          >
            {signIn.error.message}
          </p>
        )}
        <Button
          type="submit"
          className="mt-5 w-full"
          pending={signIn.isPending}
          disabled={!password}
        >
          Sign in
        </Button>
      </form>
    </Gate>
  );
}

function Dashboard() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<GuestRequestStatus | undefined>(
    undefined,
  );
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim(), 300);
  const [reviewOpen, setReviewOpen] = useState(false);

  const counts = useGuestRequestCounts();
  const list = useGuestRequests(status, q);
  const requests = list.data?.pages.flat() ?? [];
  const total = counts.data
    ? Object.values(counts.data).reduce((a, b) => a + b, 0)
    : undefined;
  const toReview = counts.data?.needs_review ?? 0;

  // The session ran out (or the password changed): back to the sign-in form.
  const expired = [list.error, counts.error].some(
    (e) => e instanceof ApiError && e.status === 401,
  );
  useEffect(() => {
    if (expired)
      void queryClient.invalidateQueries({ queryKey: ["admin-session"] });
  }, [expired, queryClient]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-[2rem] leading-tight text-ink text-balance md:text-5xl">
            Guest requests
          </h1>
          <p className="mt-2 text-sm text-ink-soft">
            Every message guests have sent, newest first, and what it became.
          </p>
        </div>
        {toReview > 0 && (
          <Button onClick={() => setReviewOpen(true)}>
            Review {toReview} {toReview === 1 ? "request" : "requests"}
          </Button>
        )}
      </div>

      <div
        className="mt-7 grid grid-cols-2 gap-px border-y border-ink bg-line sm:grid-cols-5"
        role="group"
        aria-label="Filter by status"
      >
        {FILTERS.map((value) => {
          const count = value ? counts.data?.[value] : total;
          return (
            <button
              key={value ?? "all"}
              type="button"
              aria-pressed={status === value}
              onClick={() => setStatus(value)}
              className={cx(
                "relative px-4 py-4 text-left transition-colors first:col-span-2 sm:first:col-span-1",
                status === value ? "bg-card text-ink" : "bg-paper text-ink-soft hover:bg-card",
              )}
            >
              {status === value && (
                <span aria-hidden className="absolute inset-x-4 bottom-0 h-0.5 bg-ink" />
              )}
              <span className="block text-sm">
                {value ? STATUS[value].label : "All requests"}
              </span>
              <span className="mt-1 block font-serif text-4xl leading-none tabular-nums text-ink">
                {count ?? "–"}
              </span>
            </button>
          );
        })}
      </div>

      <label className="mt-5 block">
        <span className="sr-only">Search requests</span>
        <input
          type="search"
          value={search}
          maxLength={100}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search the guest's words, or a room number"
          className="min-h-11 w-full rounded-full border border-line-strong bg-card px-5 text-base text-ink placeholder:text-ink-faint sm:max-w-md"
        />
      </label>

      {list.isError && list.data && (
        <ErrorPanel
          message="Couldn't refresh the list. Showing the last update."
          onRetry={() => list.refetch()}
          retrying={list.isFetching}
        />
      )}

      <section aria-label="Requests" className="mt-5">
        {list.isError && !list.data ? (
          <ErrorPanel
            message={`We couldn't load the requests. ${list.error.message}`}
            onRetry={() => list.refetch()}
            retrying={list.isFetching}
          />
        ) : list.isPending ? (
          <div className="grid gap-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-32 animate-pulse rounded-2xl bg-line/70"
              />
            ))}
          </div>
        ) : requests.length === 0 ? (
          <Empty>
            {q || status ? "No requests match." : "No guest requests yet."}
          </Empty>
        ) : (
          <>
            <ul className="divide-y divide-line border-y border-line">
              {requests.map((request) => (
                <RequestRow key={request.id} request={request} />
              ))}
            </ul>
            {list.hasNextPage && (
              <div className="mt-5 flex justify-center">
                <Button
                  variant="secondary"
                  pending={list.isFetchingNextPage}
                  onClick={() => list.fetchNextPage()}
                >
                  Load older requests
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      <ReviewQueue open={reviewOpen} onClose={() => setReviewOpen(false)} />
    </>
  );
}

function RequestRow({ request }: { request: GuestRequest }) {
  const { label, pill } = STATUS[request.status];
  const suggested = request.suggestion?.items ?? [];

  return (
    <li className="py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-ink-muted">
          #{request.id} · {formatTime(request.created_at)} ·{" "}
          {request.room_hint
            ? `Room field: ${request.room_hint}`
            : "No room given"}
        </p>
        <span
          className={cx(
            "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
            pill,
          )}
        >
          {label}
        </span>
      </div>

      <blockquote className="mt-2 font-serif text-xl italic leading-snug text-ink">
        “{request.raw_text}”
      </blockquote>

      <div className="mt-3 text-sm leading-relaxed text-ink-soft">
        <Outcome request={request} />
      </div>

      {suggested.length > 0 && request.status !== "processed" && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer select-none font-medium text-ink-soft">
            AI suggestion
          </summary>
          <ul className="mt-2 grid gap-1.5 text-ink-soft">
            {suggested.map((item, i) => (
              <li key={i}>
                <span className="font-medium capitalize text-ink">
                  {item.kind}:
                </span>{" "}
                {item.text}{" "}
                <span className="text-ink-muted">from “{item.quote}”</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

function Outcome({ request }: { request: GuestRequest }) {
  if (request.status === "received") {
    return <p>The AI is reading this request.</p>;
  }
  if (request.status === "needs_review") {
    return (
      <p>
        <span className="font-medium text-ink">Why it's in review: </span>
        {request.review_reason ?? "Flagged for review."}
      </p>
    );
  }
  if (request.outcome.length === 0) {
    return (
      <p>
        Closed by staff with nothing to do
        {request.resolved_at ? ` · ${formatTime(request.resolved_at)}` : ""}.
      </p>
    );
  }
  return (
    <>
      {request.status === "resolved" && request.review_reason && (
        <p className="mb-2">
          <span className="font-medium text-ink">Reviewed because: </span>
          {request.review_reason}
        </p>
      )}
      <ul className="grid gap-1.5">
        {request.outcome.map((item, i) => (
          <li key={i} className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium capitalize text-ink">
              {item.kind} · Room {item.room_number}
            </span>
            <span className={cx(item.done && "text-ink-muted line-through")}>
              {item.text}
            </span>
            {item.done && (
              <span className="text-xs text-ink-muted">
                {item.kind === "task" ? "done" : "archived"}
              </span>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

import { useEffect, useState } from "react";
import type { GuestRequest, GuestRequestStatus } from "./api";
import { ErrorPanel } from "./Board";
import { useGuestRequestCounts, useGuestRequests } from "./queries";
import { ReviewQueue } from "./ReviewQueue";
import { ArrowLeftIcon, Button, cx, Eyebrow, Logo } from "./ui";

/** Every guest request and what happened to it. Read-only, apart from opening review. */

const STATUS: Record<GuestRequestStatus, { label: string; pill: string }> = {
  received: { label: "Processing", pill: "bg-sky-100 text-sky-800" },
  needs_review: { label: "Needs review", pill: "bg-amber-100 text-amber-800" },
  processed: { label: "Added by AI", pill: "bg-emerald-100 text-emerald-800" },
  resolved: { label: "Handled by staff", pill: "bg-gray-100 text-gray-700" },
};

const FILTERS: (GuestRequestStatus | undefined)[] = [
  undefined,
  "needs_review",
  "processed",
  "resolved",
  "received",
];

export function AdminPage() {
  const [status, setStatus] = useState<GuestRequestStatus | undefined>(undefined);
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim(), 300);
  const [reviewOpen, setReviewOpen] = useState(false);

  const counts = useGuestRequestCounts();
  const list = useGuestRequests(status, q);
  const requests = list.data?.pages.flat() ?? [];
  const total = counts.data ? Object.values(counts.data).reduce((a, b) => a + b, 0) : undefined;
  const toReview = counts.data?.needs_review ?? 0;

  return (
    <div className="min-h-dvh pb-16">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-5 sm:px-6">
        <a href="/" className="flex items-center gap-2.5">
          <Logo />
          <span className="text-lg font-semibold text-gray-900">Housekeeping</span>
        </a>
        <a
          href="/"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Room board
        </a>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Eyebrow>Admin</Eyebrow>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-gray-900 text-balance md:text-4xl">
              Guest requests
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              Every message guests have sent, newest first, and what it became.
            </p>
          </div>
          {toReview > 0 && (
            <Button onClick={() => setReviewOpen(true)}>
              Review {toReview} {toReview === 1 ? "request" : "requests"}
            </Button>
          )}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" role="group" aria-label="Filter by status">
          {FILTERS.map((value) => {
            const count = value ? counts.data?.[value] : total;
            return (
              <button
                key={value ?? "all"}
                type="button"
                aria-pressed={status === value}
                onClick={() => setStatus(value)}
                className={cx(
                  "rounded-2xl border p-4 text-left transition-colors",
                  status === value
                    ? "border-gray-900 bg-gray-900 text-white"
                    : "border-gray-200 bg-white text-gray-900 hover:bg-gray-50",
                )}
              >
                <span className={cx("block text-sm", status === value ? "text-gray-300" : "text-gray-600")}>
                  {value ? STATUS[value].label : "All requests"}
                </span>
                <span className="mt-1 block text-2xl font-semibold tabular-nums">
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
            className="min-h-11 w-full rounded-xl border border-gray-200 bg-white px-4 text-base text-gray-900 placeholder:text-gray-400 sm:max-w-md"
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
                <div key={i} className="h-32 animate-pulse rounded-2xl bg-gray-100" />
              ))}
            </div>
          ) : requests.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-gray-300 p-6 text-sm text-gray-500">
              {q || status ? "No requests match." : "No guest requests yet."}
            </p>
          ) : (
            <>
              <ul className="grid gap-3">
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
      </main>

      <ReviewQueue open={reviewOpen} onClose={() => setReviewOpen(false)} />
    </div>
  );
}

function RequestRow({ request }: { request: GuestRequest }) {
  const { label, pill } = STATUS[request.status];
  const suggested = request.suggestion?.items ?? [];

  return (
    <li className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-gray-500">
          #{request.id} · {formatTime(request.created_at)} ·{" "}
          {request.room_hint ? `Room field: ${request.room_hint}` : "No room given"}
        </p>
        <span className={cx("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", pill)}>
          {label}
        </span>
      </div>

      <blockquote className="mt-2 font-editorial text-lg italic leading-snug text-gray-700">
        “{request.raw_text}”
      </blockquote>

      <div className="mt-3 text-sm leading-relaxed text-gray-600">
        <Outcome request={request} />
      </div>

      {suggested.length > 0 && request.status !== "processed" && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer select-none font-medium text-gray-700">
            AI suggestion
          </summary>
          <ul className="mt-2 grid gap-1.5 text-gray-600">
            {suggested.map((item, i) => (
              <li key={i}>
                <span className="font-medium capitalize text-gray-900">{item.kind}:</span> {item.text}{" "}
                <span className="text-gray-400">from “{item.quote}”</span>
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
        <span className="font-medium text-gray-900">Why it's in review: </span>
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
          <span className="font-medium text-gray-900">Reviewed because: </span>
          {request.review_reason}
        </p>
      )}
      <ul className="grid gap-1.5">
        {request.outcome.map((item, i) => (
          <li key={i} className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium capitalize text-gray-900">
              {item.kind} · Room {item.room_number}
            </span>
            <span className={cx(item.done && "text-gray-400 line-through")}>{item.text}</span>
            {item.done && (
              <span className="text-xs text-gray-400">{item.kind === "task" ? "done" : "archived"}</span>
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

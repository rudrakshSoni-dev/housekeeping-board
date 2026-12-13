import { useState } from "react";
import type { Room, RoomStatus } from "./api";
import { useReviewQueue, useRooms } from "./queries";
import { ReviewQueue } from "./ReviewQueue";
import { RoomSheet } from "./RoomSheet";
import { ArrowRightIcon, Button, CARD_BORDER, cx, Eyebrow, Logo, StatusPill } from "./ui";

// In lifecycle order, so a card moves left to right as the room goes round.
const COLUMNS: { status: RoomStatus; label: string; empty: string }[] = [
  { status: "occupied", label: "Occupied", empty: "No guests in their rooms right now." },
  { status: "dirty", label: "Dirty", empty: "No rooms to clean. Nice work." },
  { status: "ready", label: "Ready", empty: "No rooms ready yet." },
];

const TODAY = new Date().toLocaleDateString(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
});

export function Board() {
  const rooms = useRooms();
  const review = useReviewQueue();
  // On a phone one status shows at a time. Dirty is where the work is.
  const [tab, setTab] = useState<RoomStatus>("dirty");
  const [openRoom, setOpenRoom] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);

  const byStatus = (status: RoomStatus) => rooms.data?.filter((r) => r.status === status) ?? [];
  const toClean = byStatus("dirty").length;
  const arriving = rooms.data?.filter((r) => r.arriving_today).length ?? 0;
  const reviewCount = review.data?.length ?? 0;

  return (
    <div className="min-h-dvh pb-16">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-5 sm:px-6">
        <a href="/" className="flex items-center gap-2.5">
          <Logo />
          <span className="text-lg font-semibold text-gray-900">Housekeeping</span>
        </a>
        <span className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs font-medium text-gray-600">
          The Linden · {TODAY}
        </span>
      </header>

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Eyebrow>Today</Eyebrow>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-gray-900 text-balance md:text-4xl">
              Rooms
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              {rooms.data
                ? `${toClean} to clean · ${arriving} ${arriving === 1 ? "guest" : "guests"} arriving today`
                : " "}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="/admin"
              className="inline-flex min-h-11 items-center rounded-full border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
            >
              All guest requests
            </a>
            <a
              href="/guest"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
            >
              Try a guest request
              <ArrowRightIcon className="h-4 w-4" />
            </a>
          </div>
        </div>

        {reviewCount > 0 && (
          <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl bg-gray-950 px-4 py-3 text-sm text-gray-200">
            <span>
              <span className="font-semibold text-white">
                {reviewCount} guest {reviewCount === 1 ? "request" : "requests"}
              </span>{" "}
              {reviewCount === 1 ? "needs" : "need"} review
            </span>
            <Button variant="onDark" onClick={() => setReviewOpen(true)}>
              Review
            </Button>
          </div>
        )}

        {rooms.isError && rooms.data && (
          <ErrorPanel
            message="Couldn't refresh the board. Showing the last update."
            onRetry={() => rooms.refetch()}
            retrying={rooms.isFetching}
          />
        )}
      </div>

      <nav
        aria-label="Room status"
        className="sticky top-0 z-30 mt-5 border-b border-gray-100 bg-white/90 backdrop-blur lg:hidden"
      >
        <ul className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-2.5 sm:px-6">
          {COLUMNS.map(({ status, label }) => (
            <li key={status}>
              <button
                type="button"
                aria-pressed={tab === status}
                onClick={() => setTab(status)}
                className={cx(
                  "min-h-11 rounded-full px-4 text-sm transition-colors",
                  tab === status
                    ? "bg-gray-900 text-white"
                    : "text-gray-600 hover:bg-gray-100 hover:text-gray-900",
                )}
              >
                {label}
                {rooms.data && ` · ${byStatus(status).length}`}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <main className="mx-auto mt-5 max-w-6xl px-4 sm:px-6 lg:mt-8">
        {rooms.isError && !rooms.data ? (
          <ErrorPanel
            message={`We couldn't load the rooms. ${rooms.error.message}`}
            onRetry={() => rooms.refetch()}
            retrying={rooms.isFetching}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">
            {COLUMNS.map(({ status, label, empty }) => (
              <section
                key={status}
                aria-label={label}
                className={cx(status !== tab && "hidden", "lg:block")}
              >
                <Eyebrow className="hidden lg:block">
                  {label}
                  {rooms.data && ` · ${byStatus(status).length}`}
                </Eyebrow>
                <div className="grid gap-3 lg:mt-3">
                  {rooms.isPending ? (
                    [0, 1, 2].map((i) => (
                      <div key={i} className="h-[72px] animate-pulse rounded-xl bg-gray-100" />
                    ))
                  ) : byStatus(status).length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-gray-300 p-6 text-sm text-gray-500">
                      {empty}
                    </p>
                  ) : (
                    byStatus(status).map((room) => (
                      <RoomCard key={room.number} room={room} onOpen={() => setOpenRoom(room.number)} />
                    ))
                  )}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      <RoomSheet roomNumber={openRoom} onClose={() => setOpenRoom(null)} />
      <ReviewQueue open={reviewOpen} onClose={() => setReviewOpen(false)} />
    </div>
  );
}

function summary(room: Room): string {
  if (room.status === "dirty") {
    const cleaning = room.tasks.find((t) => t.kind === "cleaning");
    return `Cleaning · ${cleaning?.assignee ? `Assigned to ${cleaning.assignee.name}` : "Unassigned"}`;
  }
  return room.status === "ready" ? "Clean and ready to let" : "Guest in room";
}

function RoomCard({ room, onOpen }: { room: Room; onOpen: () => void }) {
  const requests = room.tasks.filter((t) => t.kind === "guest_request").length;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cx(
        "w-full rounded-xl border bg-white px-4 py-3 text-left transition-colors hover:bg-gray-50",
        CARD_BORDER[room.status],
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-base font-semibold text-gray-900">Room {room.number}</span>
        <StatusPill status={room.status} />
      </div>
      <p className="mt-1.5 text-sm text-gray-600">{summary(room)}</p>
      {(room.arriving_today || requests > 0) && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {room.arriving_today && (
            <span className="rounded-full bg-gray-900 px-2 py-0.5 text-xs text-white">
              Arriving today
            </span>
          )}
          {requests > 0 && (
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
              {requests} guest {requests === 1 ? "request" : "requests"}
            </span>
          )}
        </div>
      )}
    </button>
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
      className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
    >
      <span>{message}</span>
      <Button variant="secondary" onClick={onRetry} pending={retrying}>
        Try again
      </Button>
    </div>
  );
}

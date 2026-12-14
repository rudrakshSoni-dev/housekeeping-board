import { Fragment, useState } from "react";
import type { Room, RoomStatus } from "./api";
import { useReviewQueue, useRooms } from "./queries";
import { ReviewQueue } from "./ReviewQueue";
import { RoomSheet } from "./RoomSheet";
import {
  ArrowRightIcon,
  Button,
  cx,
  Empty,
  ErrorPanel,
  Masthead,
  STATUS,
  StatusMark,
  TextLink,
} from "./ui";

// In lifecycle order: a room goes round this loop, so the board is drawn as one.
const COLUMNS: { status: RoomStatus; hint: string; empty: string }[] = [
  { status: "occupied", hint: "Guest in the room. Check out when they leave.", empty: "No guests in right now." },
  { status: "dirty", hint: "Empty and waiting for a cleaner.", empty: "No rooms to clean. Nice work." },
  { status: "ready", hint: "Clean and waiting for the next guest.", empty: "No rooms ready yet." },
];

const TODAY = new Date().toLocaleDateString(undefined, {
  weekday: "long",
  day: "numeric",
  month: "long",
});

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The board's headline, as one sentence. */
function headline(rooms: Room[]): string {
  const toClean = rooms.filter((r) => r.status === "dirty").length;
  const arriving = rooms.filter((r) => r.arriving_today).length;
  const clean = toClean === 0 ? "Every room is clean" : `${plural(toClean, "room", "rooms")} to clean`;
  return arriving === 0 ? `${clean}.` : `${clean}, ${plural(arriving, "guest", "guests")} arriving.`;
}

export function Board() {
  const rooms = useRooms();
  const review = useReviewQueue();
  // On a phone one status shows at a time. Dirty is where the work is.
  const [tab, setTab] = useState<RoomStatus>("dirty");
  const [openRoom, setOpenRoom] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);

  const byStatus = (status: RoomStatus) => rooms.data?.filter((r) => r.status === status) ?? [];
  const reviewCount = review.data?.length ?? 0;

  return (
    <div className="min-h-dvh pb-16">
      <Masthead subtitle="Housekeeping">
        <TextLink href="/admin">Requests</TextLink>
        <TextLink href="/guest">
          Guest page
          <ArrowRightIcon className="hidden h-4 w-4 sm:block" />
        </TextLink>
      </Masthead>

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <p className="mt-7 text-sm text-ink-muted">{TODAY}</p>
        <h1 className="mt-1 max-w-2xl font-serif text-[2rem] leading-[1.15] text-ink text-balance md:text-5xl">
          {rooms.data ? headline(rooms.data) : "Today's rooms"}
        </h1>

        {reviewCount > 0 && (
          <div className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-ink bg-card py-3 pl-5 pr-3">
            <p className="text-sm leading-snug text-ink-soft">
              <span className="font-serif text-lg italic text-ink">
                {plural(reviewCount, "guest request", "guest requests")}
              </span>{" "}
              {reviewCount === 1 ? "needs" : "need"} review
            </p>
            <Button className="shrink-0" onClick={() => setReviewOpen(true)}>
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

      {/* On a phone the lifecycle is the filter: tap a stage to see its rooms. */}
      <nav
        aria-label="Room status"
        className="sticky top-0 z-30 mt-6 border-b border-line bg-paper/90 backdrop-blur lg:hidden"
      >
        <ul className="mx-auto flex max-w-6xl items-center gap-1 px-4 py-2 sm:px-6">
          {COLUMNS.map(({ status }, i) => (
            <Fragment key={status}>
              {i > 0 && (
                <li aria-hidden className="text-ink-faint">
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </li>
              )}
              <li className="flex-1">
                <button
                  type="button"
                  aria-pressed={tab === status}
                  onClick={() => setTab(status)}
                  className={cx(
                    "flex min-h-14 w-full flex-col items-start justify-center rounded-2xl px-3 transition-colors",
                    tab === status ? "bg-card text-ink ring-1 ring-ink" : "text-ink-muted hover:bg-ink/5",
                  )}
                >
                  <span className="flex items-center gap-1.5">
                    <StatusMark status={status} className="h-3.5 w-3.5" />
                    <span className="font-serif text-2xl leading-none tabular-nums">
                      {rooms.data ? byStatus(status).length : "–"}
                    </span>
                  </span>
                  <span className="mt-1 text-xs font-medium">{STATUS[status].label}</span>
                </button>
              </li>
            </Fragment>
          ))}
        </ul>
      </nav>

      <main className="mx-auto mt-5 max-w-6xl px-4 sm:px-6 lg:mt-10">
        {rooms.isError && !rooms.data ? (
          <ErrorPanel
            message={`We couldn't load the rooms. ${rooms.error.message}`}
            onRetry={() => rooms.refetch()}
            retrying={rooms.isFetching}
          />
        ) : (
          <div className="grid lg:grid-cols-3 lg:gap-12">
            {COLUMNS.map(({ status, hint, empty }, i) => (
              <section
                key={status}
                aria-labelledby={`col-${status}`}
                className={cx("relative", status !== tab && "hidden", "lg:block")}
              >
                <ColumnHeader status={status} count={rooms.data ? byStatus(status).length : undefined} last={i === 2} />
                <p className="text-sm text-ink-muted lg:mt-1">{hint}</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                  {rooms.isPending ? (
                    [0, 1, 2].map((n) => (
                      <div key={n} className="h-[76px] animate-pulse rounded-l-full rounded-r-2xl bg-line/70" />
                    ))
                  ) : byStatus(status).length === 0 ? (
                    <Empty className="sm:col-span-2 lg:col-span-1">{empty}</Empty>
                  ) : (
                    byStatus(status).map((room) => (
                      <RoomFob key={room.number} room={room} onOpen={() => setOpenRoom(room.number)} />
                    ))
                  )}
                </div>
              </section>
            ))}
          </div>
        )}

        <p className="mt-10 text-center text-xs text-ink-muted">The board updates by itself every few seconds.</p>
      </main>

      <RoomSheet roomNumber={openRoom} onClose={() => setOpenRoom(null)} />
      <ReviewQueue open={reviewOpen} onClose={() => setReviewOpen(false)} />
    </div>
  );
}

/**
 * Column title from lg up (on a phone the nav names the stage; the hidden heading still labels
 * the section for screen readers). An arrow in the gutter points to the next stage. */
function ColumnHeader({ status, count, last }: { status: RoomStatus; count?: number; last: boolean }) {
  return (
    <div className="hidden items-baseline gap-3 border-b border-ink pb-3 lg:flex">
      <StatusMark status={status} className="h-4 w-4 self-center" />
      <h2 id={`col-${status}`} className="font-serif text-3xl text-ink">
        {STATUS[status].label}
      </h2>
      <span className="ml-auto font-serif text-3xl tabular-nums text-ink-muted">{count ?? "–"}</span>
      {!last && (
        <span aria-hidden className="absolute -right-9 top-2 text-ink-faint">
          <ArrowRightIcon className="h-5 w-5" />
        </span>
      )}
    </div>
  );
}

function summary(room: Room): string {
  if (room.status === "dirty") {
    const cleaning = room.tasks.find((t) => t.kind === "cleaning");
    return cleaning?.assignee ? `${cleaning.assignee.name} is cleaning` : "No cleaner yet";
  }
  return room.status === "ready" ? "Clean, ready to let" : "Guest in room";
}

/** A room, drawn as a hotel key fob: a rounded end with a punched hole, then the number. */
function RoomFob({ room, onOpen }: { room: Room; onOpen: () => void }) {
  const requests = room.tasks.filter((t) => t.kind === "guest_request").length;
  const s = STATUS[room.status];
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cx(
        "flex min-h-[76px] w-full items-center gap-4 rounded-l-full rounded-r-2xl border bg-card py-3 pl-5 pr-4 text-left transition-colors hover:bg-white",
        s.line,
      )}
    >
      <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-full border border-line-strong bg-paper" />
      <span className="font-serif text-[2.1rem] leading-none tabular-nums text-ink">
        <span className="sr-only">Room </span>
        {room.number}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm text-ink-soft">
          <StatusMark status={room.status} className="h-3.5 w-3.5" />
          <span className="sr-only">{s.label}: </span>
          {summary(room)}
        </span>
        {(room.arriving_today || requests > 0) && (
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            {room.arriving_today && (
              <span className="rounded-full bg-ink px-2 py-0.5 text-xs text-paper">Arriving today</span>
            )}
            {requests > 0 && (
              <span className="rounded-full border border-line-strong px-2 py-0.5 text-xs text-ink-soft">
                {plural(requests, "request", "requests")}
              </span>
            )}
          </span>
        )}
      </span>
    </button>
  );
}

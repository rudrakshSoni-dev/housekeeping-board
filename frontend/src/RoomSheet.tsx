import { useEffect } from "react";
import { api, type Room } from "./api";
import { useRoomAction, useRooms, useStaff } from "./queries";
import { Button, CheckIcon, cx, Empty, Eyebrow, Sheet, Spinner, StatusTag } from "./ui";

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

export function RoomSheet({ roomNumber, onClose }: { roomNumber: string | null; onClose: () => void }) {
  const rooms = useRooms();
  const room = rooms.data?.find((r) => r.number === roomNumber);

  // If the room vanishes from the data, there is nothing to show.
  useEffect(() => {
    if (roomNumber && rooms.data && !room) onClose();
  }, [roomNumber, rooms.data, room, onClose]);

  return (
    <Sheet open={!!room} onClose={onClose} labelledBy="room-title">
      {room && <RoomDetails room={room} />}
    </Sheet>
  );
}

function RoomDetails({ room }: { room: Room }) {
  const cleaning = room.tasks.find((t) => t.kind === "cleaning");
  const requests = room.tasks.filter((t) => t.kind === "guest_request");

  return (
    <div>
      {/* The room number is the headline, as on a key card. */}
      <div className="flex items-end gap-4 pr-10">
        <h2 id="room-title" className="font-serif text-7xl leading-[0.85] tabular-nums text-ink">
          <span className="sr-only">Room </span>
          {room.number}
        </h2>
        <div className="flex flex-wrap gap-1.5 pb-1">
          <StatusTag status={room.status} />
          {room.arriving_today && (
            <span className="rounded-full bg-ink px-2.5 py-0.5 text-xs text-paper">Arriving today</span>
          )}
        </div>
      </div>

      <div className="mt-6">
        <PrimaryAction room={room} cleaningTaskId={cleaning?.id} />
      </div>

      {cleaning && <CleanerChips taskId={cleaning.id} assigneeId={cleaning.assignee?.id ?? null} />}

      <div className="mt-7">
        <Eyebrow>From the guest</Eyebrow>
        {requests.length === 0 && room.notes.length === 0 ? (
          <Empty className="mt-3 py-4 text-base">Nothing from the guest.</Empty>
        ) : (
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {requests.map((task) => (
              <TaskRow key={task.id} taskId={task.id} text={task.description} at={task.created_at} />
            ))}
            {room.notes.map((note) => (
              <li key={note.id} className="py-3">
                <p className="text-[0.95rem] text-ink">{note.text}</p>
                <p className="mt-0.5 text-xs text-ink-muted">Note · {time(note.created_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** One obvious action, chosen by the room's state. */
function PrimaryAction({ room, cleaningTaskId }: { room: Room; cleaningTaskId?: number }) {
  const checkout = useRoomAction(api.checkout);
  const checkin = useRoomAction(api.checkin);
  const markCleaned = useRoomAction(api.complete);
  const wide = "w-full min-h-12 text-base";

  if (room.status === "occupied") {
    return (
      <Button className={wide} pending={checkout.isPending} onClick={() => checkout.mutate(room.number)}>
        Check out
      </Button>
    );
  }
  if (room.status === "ready") {
    return (
      <Button className={wide} pending={checkin.isPending} onClick={() => checkin.mutate(room.number)}>
        Check in
      </Button>
    );
  }
  if (cleaningTaskId === undefined) {
    return <p className="text-sm text-ink-soft">This room has no open cleaning task.</p>;
  }
  return (
    <Button className={wide} pending={markCleaned.isPending} onClick={() => markCleaned.mutate(cleaningTaskId)}>
      <CheckIcon className="h-4 w-4" />
      Mark cleaned
    </Button>
  );
}

/** Assign with one tap; tap the assigned cleaner again to unassign. */
function CleanerChips({ taskId, assigneeId }: { taskId: number; assigneeId: number | null }) {
  const staff = useStaff();
  const assign = useRoomAction((staffId: number | null) => api.assign(taskId, staffId));

  return (
    <div className="mt-7">
      <Eyebrow>Cleaner</Eyebrow>
      {staff.isPending ? (
        <div className="mt-3 h-11 w-64 animate-pulse rounded-full bg-line/70" />
      ) : staff.isError ? (
        <p className="mt-3 text-sm text-alert-text">Couldn't load the cleaners. Close and reopen to try again.</p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {staff.data.map((person) => {
            const selected = person.id === assigneeId;
            const pending = assign.isPending && assign.variables === (selected ? null : person.id);
            return (
              <button
                key={person.id}
                type="button"
                aria-pressed={selected}
                disabled={assign.isPending}
                onClick={() => assign.mutate(selected ? null : person.id)}
                className={cx(
                  "inline-flex min-h-11 items-center gap-2 rounded-full py-1 pl-1 pr-3.5 text-sm transition-colors disabled:cursor-not-allowed",
                  selected
                    ? "bg-ink text-paper"
                    : "border border-line-strong bg-card text-ink-soft hover:border-ink-muted hover:text-ink",
                  assign.isPending && !pending && "opacity-50",
                )}
              >
                {/* A monogram, like the initials on a uniform. */}
                <span
                  aria-hidden
                  className={cx(
                    "flex h-8 w-8 items-center justify-center rounded-full font-serif text-base",
                    selected ? "bg-paper/15" : "bg-paper",
                  )}
                >
                  {pending ? (
                    <Spinner className="h-3.5 w-3.5" />
                  ) : selected ? (
                    <CheckIcon className="h-4 w-4" />
                  ) : (
                    person.name[0]
                  )}
                </span>
                {person.name}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TaskRow({ taskId, text, at }: { taskId: number; text: string; at: string }) {
  const done = useRoomAction(api.complete);
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <div>
        <p className="text-[0.95rem] text-ink">{text}</p>
        <p className="mt-0.5 text-xs text-ink-muted">Task · {time(at)}</p>
      </div>
      <Button variant="secondary" className="shrink-0 px-4" pending={done.isPending} onClick={() => done.mutate(taskId)}>
        Done
      </Button>
    </li>
  );
}

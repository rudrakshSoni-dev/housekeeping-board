import { useEffect } from "react";
import { api, type Room } from "./api";
import { useRoomAction, useRooms, useStaff } from "./queries";
import { Button, CheckIcon, cx, Eyebrow, Sheet, Spinner, StatusPill } from "./ui";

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
      <div className="flex items-center gap-3 pr-10">
        <h2 id="room-title" className="text-2xl font-semibold tracking-tight text-gray-900">
          Room {room.number}
        </h2>
        <StatusPill status={room.status} />
        {room.arriving_today && (
          <span className="rounded-full bg-gray-900 px-2 py-0.5 text-xs text-white">Arriving today</span>
        )}
      </div>

      <div className="mt-5">
        <PrimaryAction room={room} cleaningTaskId={cleaning?.id} />
      </div>

      {cleaning && <CleanerChips taskId={cleaning.id} assigneeId={cleaning.assignee?.id ?? null} />}

      <div className="mt-6">
        <Eyebrow>Guest requests and notes</Eyebrow>
        {requests.length === 0 && room.notes.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-gray-300 p-4 text-sm text-gray-500">
            Nothing from the guest.
          </p>
        ) : (
          <ul className="mt-3 grid gap-2">
            {requests.map((task) => (
              <TaskRow key={task.id} taskId={task.id} text={task.description} at={task.created_at} />
            ))}
            {room.notes.map((note) => (
              <li key={note.id} className="rounded-xl border border-gray-200 px-4 py-3">
                <p className="text-sm text-gray-700">{note.text}</p>
                <p className="mt-0.5 text-xs font-medium text-gray-500">Note · {time(note.created_at)}</p>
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
  const wide = "w-full sm:w-auto";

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
    return <p className="text-sm text-gray-600">This room has no open cleaning task.</p>;
  }
  return (
    <Button
      className={wide}
      pending={markCleaned.isPending}
      onClick={() => markCleaned.mutate(cleaningTaskId)}
    >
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
    <div className="mt-6">
      <Eyebrow>Cleaner</Eyebrow>
      {staff.isPending ? (
        <div className="mt-3 h-11 w-64 animate-pulse rounded-full bg-gray-100" />
      ) : staff.isError ? (
        <p className="mt-3 text-sm text-red-700">Couldn't load the cleaners. Close and reopen to try again.</p>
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
                  "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-sm transition-colors disabled:cursor-not-allowed",
                  selected
                    ? "bg-gray-900 text-white"
                    : "border border-gray-200 text-gray-700 hover:bg-gray-50",
                  assign.isPending && !pending && "opacity-50",
                )}
              >
                {person.name}
                {pending ? <Spinner className="h-3.5 w-3.5" /> : selected && <CheckIcon className="h-4 w-4" />}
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
    <li className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 px-4 py-3">
      <div>
        <p className="text-sm text-gray-700">{text}</p>
        <p className="mt-0.5 text-xs font-medium text-gray-500">Task · {time(at)}</p>
      </div>
      <Button variant="secondary" className="px-4" pending={done.isPending} onClick={() => done.mutate(taskId)}>
        Done
      </Button>
    </li>
  );
}

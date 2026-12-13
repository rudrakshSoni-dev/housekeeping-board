import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, ApiError, type GuestRequest, type ItemDraft } from "./api";
import { ErrorPanel } from "./Board";
import { useReviewQueue, useRooms } from "./queries";
import { Button, cx, Eyebrow, PlusIcon, Sheet, useToast, XIcon } from "./ui";

/** Guest requests the AI couldn't safely handle. Staff confirm or correct them here. */
export function ReviewQueue({ open, onClose }: { open: boolean; onClose: () => void }) {
  const review = useReviewQueue();

  return (
    <Sheet open={open} onClose={onClose} labelledBy="review-title">
      <Eyebrow>Guest requests</Eyebrow>
      <h2 id="review-title" className="mt-2 pr-10 text-2xl font-semibold tracking-tight text-gray-900">
        Needs review
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-gray-600">
        These weren't added to the board automatically. Check the room and items, then confirm.
      </p>

      {review.isError && !review.data ? (
        <ErrorPanel
          message="Couldn't load the requests."
          onRetry={() => review.refetch()}
          retrying={review.isFetching}
        />
      ) : review.isPending ? (
        <div className="mt-5 h-64 animate-pulse rounded-2xl bg-gray-100" />
      ) : review.data.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-dashed border-gray-300 p-6 text-sm text-gray-500">
          All caught up. Nothing needs review.
        </p>
      ) : (
        <ul className="mt-5 grid gap-4">
          {review.data.map((request) => (
            <ReviewItem key={request.id} request={request} />
          ))}
        </ul>
      )}
    </Sheet>
  );
}

function ReviewItem({ request }: { request: GuestRequest }) {
  const rooms = useRooms();
  const queryClient = useQueryClient();
  const toast = useToast();
  const roomNumbers = rooms.data?.map((r) => r.number) ?? [];

  // Start from the AI's suggestion; staff can change anything.
  const [room, setRoom] = useState(() => {
    const candidates = [request.suggestion?.room_number, request.room_hint];
    return candidates.find((r) => r && roomNumbers.includes(r)) ?? "";
  });
  const [items, setItems] = useState<ItemDraft[]>(
    () => request.suggestion?.items.map(({ kind, text }) => ({ kind, text })) ?? [],
  );

  const resolve = useMutation({
    mutationFn: (drafts: ItemDraft[]) => api.resolve(request.id, room, drafts),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["review"] });
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      queryClient.invalidateQueries({ queryKey: ["guest-requests"] });
    },
    onError: (error, drafts) => {
      if (error instanceof ApiError && error.status === 409) {
        // Someone else handled it first.
        queryClient.invalidateQueries({ queryKey: ["review"] });
      }
      toast(error.message, () => resolve.mutate(drafts));
    },
  });

  const update = (index: number, change: Partial<ItemDraft>) =>
    setItems(items.map((item, i) => (i === index ? { ...item, ...change } : item)));
  const cleanItems = items.map((i) => ({ ...i, text: i.text.trim() }));
  const canConfirm = room !== "" && cleanItems.length > 0 && cleanItems.every((i) => i.text);
  const received = new Date(request.created_at).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <li className="rounded-2xl border border-gray-200 p-5">
      <p className="text-xs font-medium text-gray-500">
        Received {received} · {request.room_hint ? `Room field: ${request.room_hint}` : "No room given"}
      </p>
      <blockquote className="mt-2 font-editorial text-lg italic leading-snug text-gray-700">
        “{request.raw_text}”
      </blockquote>
      <p className="mt-3 text-sm leading-relaxed text-gray-600">
        <span className="font-medium text-gray-900">Why it's here: </span>
        {request.review_reason ?? "Flagged for review."}
      </p>

      <label className="mt-5 block">
        <Eyebrow>Room</Eyebrow>
        <select
          value={room}
          onChange={(e) => setRoom(e.target.value)}
          className="mt-2 min-h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-base text-gray-900 sm:w-48"
        >
          <option value="">Choose a room</option>
          {roomNumbers.map((n) => (
            <option key={n} value={n}>
              Room {n}
            </option>
          ))}
        </select>
      </label>

      <div className="mt-5">
        <Eyebrow>{request.suggestion?.items.length ? "Items (suggested by AI)" : "Items"}</Eyebrow>
        <ul className="mt-2 grid gap-2">
          {items.map((item, index) => (
            <li key={index} className="flex items-center gap-2">
              <div className="flex shrink-0 rounded-full border border-gray-200 p-0.5" role="group" aria-label="Type">
                {(["task", "note"] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={item.kind === kind}
                    onClick={() => update(index, { kind })}
                    className={cx(
                      "min-h-10 rounded-full px-3 text-sm capitalize transition-colors",
                      item.kind === kind ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100",
                    )}
                  >
                    {kind}
                  </button>
                ))}
              </div>
              <input
                value={item.text}
                maxLength={200}
                onChange={(e) => update(index, { text: e.target.value })}
                aria-label="Item text"
                placeholder="What should staff know or do?"
                className="min-h-11 w-full min-w-0 rounded-xl border border-gray-200 px-3 text-base text-gray-900 placeholder:text-gray-400"
              />
              <button
                type="button"
                aria-label="Remove item"
                onClick={() => setItems(items.filter((_, i) => i !== index))}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
              >
                <XIcon />
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setItems([...items, { kind: "task", text: "" }])}
          className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100"
        >
          <PlusIcon className="h-4 w-4" />
          Add item
        </button>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Button
          disabled={!canConfirm || resolve.isPending}
          pending={resolve.isPending && resolve.variables.length > 0}
          onClick={() => resolve.mutate(cleanItems)}
        >
          Confirm and add to room
        </Button>
        <Button
          variant="secondary"
          disabled={resolve.isPending}
          pending={resolve.isPending && resolve.variables.length === 0}
          onClick={() => resolve.mutate([])}
        >
          Nothing to do
        </Button>
      </div>
    </li>
  );
}

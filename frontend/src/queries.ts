import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type GuestRequestStatus, type Room } from "./api";
import { useToast } from "./ui";

// Polling keeps the board current: tasks from guest requests appear without a refresh.
const POLL_MS = 5000;

export const useRooms = () =>
  useQuery({ queryKey: ["rooms"], queryFn: api.rooms, refetchInterval: POLL_MS });

export const useStaff = () =>
  useQuery({ queryKey: ["staff"], queryFn: api.staff, staleTime: Infinity });

export const useReviewQueue = () =>
  useQuery({ queryKey: ["review"], queryFn: api.reviewQueue, refetchInterval: POLL_MS });

const PAGE_SIZE = 25;

/** Every guest request, newest first, a page at a time. Polls, so new requests appear. */
export const useGuestRequests = (status: GuestRequestStatus | undefined, q: string) =>
  useInfiniteQuery({
    queryKey: ["guest-requests", status, q],
    queryFn: ({ pageParam }) =>
      api.guestRequests({ status, q, before: pageParam, limit: PAGE_SIZE }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => (page.length === PAGE_SIZE ? page[page.length - 1].id : undefined),
    refetchInterval: POLL_MS,
    placeholderData: (previous) => previous,
  });

export const useGuestRequestCounts = () =>
  useQuery({
    queryKey: ["guest-requests", "counts"],
    queryFn: api.guestRequestCounts,
    refetchInterval: POLL_MS,
  });

/**
 * An action that returns the updated room. The room is swapped into the board as soon as
 * the server answers, so its card moves column: that move is the confirmation.
 * A failure shows the server's message in a toast with Retry.
 */
export function useRoomAction<V>(action: (vars: V) => Promise<Room>) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const mutation = useMutation({
    mutationFn: action,
    // Stop a poll that started before the action from overwriting its result.
    onMutate: () => queryClient.cancelQueries({ queryKey: ["rooms"] }),
    onSuccess: (room) =>
      queryClient.setQueryData<Room[]>(["rooms"], (rooms) =>
        rooms?.map((r) => (r.number === room.number ? room : r)),
      ),
    onError: (error, vars) => toast(error.message, () => mutation.mutate(vars)),
    // Not returned: the action is done when the server answers, not when the refetch is.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["rooms"] });
    },
  });
  return mutation;
}

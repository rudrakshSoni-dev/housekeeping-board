// Types mirror backend/app/schemas.py. Every API error is {"detail": "<sentence>"}.

export type RoomStatus = "occupied" | "dirty" | "ready";

export interface Staff {
  id: number;
  name: string;
}

export interface Task {
  id: number;
  kind: "cleaning" | "guest_request";
  description: string;
  status: "open" | "done";
  assignee: Staff | null;
  guest_request_id: number | null;
  created_at: string;
}

export interface Note {
  id: number;
  text: string;
  guest_request_id: number | null;
  created_at: string;
}

export interface Room {
  number: string;
  status: RoomStatus;
  arriving_today: boolean;
  tasks: Task[];
  notes: Note[];
}

export interface ItemDraft {
  kind: "task" | "note";
  text: string;
}

export interface Suggestion {
  room_number: string | null;
  items: (ItemDraft & { quote: string })[];
  unclear: boolean;
  unclear_reason: string | null;
}

export type GuestRequestStatus = "received" | "needs_review" | "processed" | "resolved";

/** A task or note that a guest request put on a room. */
export interface OutcomeItem {
  kind: "task" | "note";
  room_number: string;
  text: string;
  done: boolean;
}

export interface GuestRequest {
  id: number;
  raw_text: string;
  room_hint: string | null;
  status: GuestRequestStatus;
  review_reason: string | null;
  suggestion: Suggestion | null;
  created_at: string;
  resolved_at: string | null;
  outcome: OutcomeItem[];
}

export interface AdminSession {
  configured: boolean;
  signed_in: boolean;
}

export type GuestRequestCounts = Record<GuestRequestStatus, number>;

export interface GuestRequestFilter {
  status?: GuestRequestStatus;
  q?: string;
  before?: number;
  limit?: number;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection.", 0);
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const detail = typeof data?.detail === "string" ? data.detail : null;
    throw new ApiError(detail ?? `Something went wrong (${response.status}).`, response.status);
  }
  return response.json() as Promise<T>;
}

export const api = {
  rooms: () => request<Room[]>("GET", "/api/rooms"),
  staff: () => request<Staff[]>("GET", "/api/staff"),
  checkout: (room: string) => request<Room>("POST", `/api/rooms/${room}/checkout`),
  checkin: (room: string) => request<Room>("POST", `/api/rooms/${room}/checkin`),
  assign: (taskId: number, staffId: number | null) =>
    request<Room>("POST", `/api/tasks/${taskId}/assign`, { staff_id: staffId }),
  complete: (taskId: number) => request<Room>("POST", `/api/tasks/${taskId}/complete`),
  reviewQueue: () => request<GuestRequest[]>("GET", "/api/guest-requests?status=needs_review"),
  guestRequests: (filter: GuestRequestFilter) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filter)) {
      if (value !== undefined && value !== "") params.set(key, String(value));
    }
    return request<GuestRequest[]>("GET", `/api/guest-requests?${params}`);
  },
  guestRequestCounts: () => request<GuestRequestCounts>("GET", "/api/guest-requests/counts"),
  adminSession: () => request<AdminSession>("GET", "/api/admin/session"),
  adminLogin: (password: string) => request<AdminSession>("POST", "/api/admin/login", { password }),
  adminLogout: () => request<AdminSession>("POST", "/api/admin/logout"),
  sendGuestRequest: (text: string, room: string) =>
    request<GuestRequest>("POST", "/api/guest-requests", { text, room: room || null }),
  resolve: (id: number, roomNumber: string, items: ItemDraft[]) =>
    request<GuestRequest>("POST", `/api/guest-requests/${id}/resolve`, {
      room_number: roomNumber,
      items,
    }),
};

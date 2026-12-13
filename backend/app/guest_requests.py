"""Guest requests: free text in, tasks and notes on the board out.

The rule is that nothing gets silently lost or invented:
1. The raw text is saved before the model sees it.
2. The model's answer is checked in code (check_suggestion). Anything doubtful,
   and any failure, goes to staff review with the reason.
3. The guest gets an answer as soon as the text is saved; the model runs after
   that, in the background. A request that never finishes processing (the
   server restarted mid-call, say) shows up for review.
"""

import logging
import re
import threading
import time
from collections import defaultdict, deque
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, Request
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from . import llm
from .db import DB, SessionLocal, utcnow
from .models import GuestRequest, Note, Room, Task
from .rooms import Conflict, get_room
from .schemas import (
    GuestRequestIn,
    GuestRequestOut,
    GuestRequestStatus,
    ItemIn,
    OutcomeItem,
    ResolveIn,
    normalise_room,
)

router = APIRouter(prefix="/api/guest-requests")
log = logging.getLogger(__name__)

# Longer than the slowest model call, so a request still being processed isn't taken over.
STUCK_AFTER = timedelta(seconds=llm.TIMEOUT + 30)
REVIEWABLE = ("received", "needs_review")


# ---------------------------------------------------------------- checking the model's answer


def _normalise(text: str) -> str:
    text = text.lower().replace("’", "'").replace("‘", "'")
    text = text.replace("“", '"').replace("”", '"')
    return re.sub(r"\s+", " ", text).strip()


def check_suggestion(
    parsed: llm.Parsed, raw_text: str, room_hint: str | None, room_numbers: set[str]
) -> tuple[str | None, list[str]]:
    """Returns (room number, reasons for review). No reasons means it is safe to apply."""
    reasons: list[str] = []
    model_room = normalise_room(parsed.room_number)

    if room_hint and model_room and model_room != room_hint:
        reasons.append(f"The room field says {room_hint} but the message says {model_room}.")
    room = room_hint or model_room
    if room is None:
        reasons.append("No room number was given.")
    elif room not in room_numbers:
        reasons.append(f"There is no room {room}.")

    if parsed.unclear:
        reasons.append(parsed.unclear_reason or "The AI marked the request as unclear.")
    if not parsed.items:
        reasons.append("No request was found in the message.")

    source = _normalise(raw_text)
    for item in parsed.items:
        quote = _normalise(item.quote)
        if not item.text.strip() or not quote or quote not in source:
            # The model produced something it can't point to in the guest's words.
            reasons.append(f'"{item.text}" doesn\'t match anything the guest wrote.')

    return room, reasons


# ---------------------------------------------------------------- abuse limits for the public link


class RateLimiter:
    """Sliding-window limits kept in memory. Enough for one small instance."""

    def __init__(self, limits: list[tuple[int, float]]):
        self.limits = limits  # (max requests, window in seconds)
        self.hits: dict[str, deque[float]] = defaultdict(deque)
        self.lock = threading.Lock()

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        longest = max(window for _, window in self.limits)
        with self.lock:
            hits = self.hits[key]
            while hits and now - hits[0] > longest:
                hits.popleft()
            for limit, window in self.limits:
                if sum(1 for t in hits if now - t <= window) >= limit:
                    return False
            hits.append(now)
            return True

    def reset(self) -> None:
        with self.lock:
            self.hits.clear()


per_device = RateLimiter([(5, 60), (40, 86_400)])
everyone = RateLimiter([(300, 86_400)])  # caps total model calls a day, whoever sends them


def _check_limits(request: Request) -> None:
    ip = request.client.host if request.client else "unknown"
    if not per_device.allow(ip):
        raise HTTPException(429, "Too many requests from this device. Please wait a minute.")
    if not everyone.allow("*"):
        raise HTTPException(429, "We're receiving a lot of requests. Please call the front desk.")


# ---------------------------------------------------------------- routes


@router.post("", response_model=GuestRequestOut, status_code=201)
def create_guest_request(
    body: GuestRequestIn, request: Request, db: DB, background: BackgroundTasks
):
    _check_limits(request)

    # 1. Save first, so the request exists whatever happens next.
    gr = GuestRequest(raw_text=body.text, room_hint=body.room, status="received")
    db.add(gr)
    db.commit()

    # 2. Answer the guest now; the model can take tens of seconds on the free tier.
    background.add_task(process_guest_request, gr.id)
    return gr


def process_guest_request(request_id: int) -> None:
    """Runs after the response is sent, with its own database session."""
    with SessionLocal() as db:
        gr = db.get(GuestRequest, request_id)
        if gr is None or gr.status != "received":
            return
        try:
            _process(db, gr)
        except Exception:  # a bug here must not leave the request hidden
            log.exception("Guest request %s went to review: processing failed", gr.id)
            db.rollback()
            _finish(db, gr, "needs_review", "The request couldn't be processed.", None)


def _process(db: Session, gr: GuestRequest) -> None:
    # Ask the model, then check its answer.
    room_numbers = set(db.scalars(select(Room.number)))
    try:
        parsed = llm.parse_guest_request(gr.raw_text, gr.room_hint)
    except Exception as exc:  # any failure, including bugs, goes to review rather than vanishing
        log.exception("Guest request %s went to review: the model call failed", gr.id)
        reason = str(exc) if isinstance(exc, llm.LLMError) else "The request couldn't be processed."
        _finish(db, gr, "needs_review", reason, None)
        return

    room, reasons = check_suggestion(parsed, gr.raw_text, gr.room_hint, room_numbers)
    if reasons:
        _finish(db, gr, "needs_review", " ".join(reasons), parsed.model_dump())
        return

    # Everything checks out: put it on the board.
    if _finish(db, gr, "processed", None, parsed.model_dump(), commit=False):
        _add_items(db, gr, room, [ItemIn(kind=i.kind, text=i.text) for i in parsed.items])
    db.commit()


def _finish(
    db: Session,
    gr: GuestRequest,
    status: str,
    reason: str | None,
    output: dict | None,
    commit: bool = True,
) -> bool:
    """Record the outcome, unless staff already took the request over while it was stuck."""
    result = db.execute(
        update(GuestRequest)
        .where(GuestRequest.id == gr.id, GuestRequest.status == "received")
        .values(status=status, review_reason=reason, llm_output=output)
    )
    if commit:
        db.commit()
    db.refresh(gr)
    return result.rowcount == 1


def _add_items(db: Session, gr: GuestRequest, room_number: str, items: list[ItemIn]) -> None:
    for item in items:
        text = item.text.strip()
        if item.kind == "task":
            db.add(
                Task(
                    room_number=room_number,
                    kind="guest_request",
                    description=text,
                    guest_request_id=gr.id,
                )
            )
        else:
            db.add(Note(room_number=room_number, text=text, guest_request_id=gr.id))


@router.get("", response_model=list[GuestRequestOut])
def list_guest_requests(
    db: DB,
    status: GuestRequestStatus | None = None,
    q: Annotated[str | None, Query(max_length=100)] = None,
    before: int | None = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
):
    """Newest first. `before` is the last id of the previous page; `q` searches the
    guest's words or matches the room they typed."""
    _surface_stuck_requests(db)
    query = select(GuestRequest).order_by(GuestRequest.id.desc()).limit(limit)
    if status is not None:
        query = query.where(GuestRequest.status == status)
    if before is not None:
        query = query.where(GuestRequest.id < before)
    if q and q.strip():
        term = q.strip()
        pattern = "%" + re.sub(r"([\\%_])", r"\\\1", term) + "%"
        query = query.where(
            or_(
                GuestRequest.raw_text.ilike(pattern, escape="\\"),
                GuestRequest.room_hint == normalise_room(term),
            )
        )
    requests = db.scalars(query).all()
    return _with_outcomes(db, requests)


@router.get("/counts")
def count_guest_requests(db: DB) -> dict[str, int]:
    """How many requests are in each status, for the dashboard tiles."""
    _surface_stuck_requests(db)
    counts = dict.fromkeys(("received", "needs_review", "processed", "resolved"), 0)
    rows = db.execute(select(GuestRequest.status, func.count()).group_by(GuestRequest.status))
    for status, count in rows:
        counts[status] = count
    return counts


def _with_outcomes(db: Session, requests: list[GuestRequest]) -> list[GuestRequestOut]:
    """Attach the tasks and notes each request put on the board."""
    ids = [r.id for r in requests]
    outcomes: dict[int, list[OutcomeItem]] = defaultdict(list)
    if ids:
        for task in db.scalars(
            select(Task).where(Task.guest_request_id.in_(ids)).order_by(Task.id)
        ):
            outcomes[task.guest_request_id].append(
                OutcomeItem(
                    kind="task",
                    room_number=task.room_number,
                    text=task.description,
                    done=task.status == "done",
                )
            )
        for note in db.scalars(
            select(Note).where(Note.guest_request_id.in_(ids)).order_by(Note.id)
        ):
            outcomes[note.guest_request_id].append(
                OutcomeItem(
                    kind="note",
                    room_number=note.room_number,
                    text=note.text,
                    done=note.archived_at is not None,
                )
            )
    return [
        GuestRequestOut.model_validate(r).model_copy(update={"outcome": outcomes[r.id]})
        for r in requests
    ]


def _surface_stuck_requests(db: Session) -> None:
    db.execute(
        update(GuestRequest)
        .where(GuestRequest.status == "received", GuestRequest.created_at < utcnow() - STUCK_AFTER)
        .values(status="needs_review", review_reason="Processing didn't finish.")
    )
    db.commit()


@router.post("/{request_id}/resolve", response_model=GuestRequestOut)
def resolve_guest_request(request_id: int, body: ResolveIn, db: DB):
    """Staff confirm or correct the room and items. An empty list closes it with nothing to do."""
    gr = db.get(GuestRequest, request_id)
    if gr is None:
        raise HTTPException(404, f"Guest request {request_id} doesn't exist.")
    if gr.status not in REVIEWABLE:
        raise Conflict(f"Guest request {request_id} has already been handled.")
    room_number = normalise_room(body.room_number)
    if body.items and room_number is None:
        raise HTTPException(422, "room_number: Choose a room for these items.")
    room = get_room(db, room_number) if room_number else None

    claimed = db.execute(
        update(GuestRequest)
        .where(GuestRequest.id == gr.id, or_(*(GuestRequest.status == s for s in REVIEWABLE)))
        .values(status="resolved", resolved_at=utcnow())
    )
    if claimed.rowcount != 1:
        raise Conflict(f"Guest request {request_id} has already been handled.")
    if room is not None:
        _add_items(db, gr, room.number, body.items)
    db.commit()
    db.refresh(gr)
    return gr

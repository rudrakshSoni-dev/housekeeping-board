"""Booking events from outside (e.g. a property management system).

Events may repeat or arrive out of order. Two rules keep rooms correct:
- event_id is a primary key, so a repeated event changes nothing;
- an event older than the room's latest known change is recorded but not applied.
"""

import json

from fastapi import APIRouter, HTTPException, Request
from pydantic import ValidationError
from sqlalchemy.orm import Session

from .db import DB, to_naive_utc
from .models import Event, Room
from .rooms import apply_booking_event
from .schemas import EventIn, EventResult

router = APIRouter(prefix="/api")

MAX_EVENTS = 1000


def parse_body(raw: str) -> list:
    """Accepts a JSON array, a single JSON object, or JSON Lines."""
    raw = raw.strip()
    if not raw:
        return []
    try:
        data = json.loads(raw)
        return data if isinstance(data, list) else [data]
    except json.JSONDecodeError:
        pass
    lines = []
    for line in raw.splitlines():
        if line.strip():
            try:
                lines.append(json.loads(line))
            except json.JSONDecodeError:
                lines.append(line)  # reported back as rejected, not dropped
    return lines


def ingest(db: Session, items: list) -> list[EventResult]:
    """Applies events in the order received and says what happened to each."""
    results = []
    for item in items:
        try:
            event = EventIn.model_validate(item)
        except ValidationError as exc:
            event_id = item.get("event_id") if isinstance(item, dict) else None
            problem = exc.errors()[0]
            where = ".".join(str(p) for p in problem["loc"]) or "line"
            results.append(
                EventResult(
                    event_id=event_id, outcome="rejected", detail=f"{where}: {problem['msg']}"
                )
            )
            continue

        if db.get(Event, event.event_id) is not None:
            results.append(
                EventResult(
                    event_id=event.event_id,
                    outcome="duplicate",
                    detail="Already received; ignored.",
                )
            )
            continue
        room = db.get(Room, event.room)
        if room is None:
            results.append(
                EventResult(
                    event_id=event.event_id,
                    outcome="rejected",
                    detail=f"Room {event.room} doesn't exist.",
                )
            )
            continue

        occurred_at = to_naive_utc(event.occurred_at)
        applied = apply_booking_event(db, room, event.type, occurred_at)
        db.add(
            Event(
                event_id=event.event_id,
                room_number=room.number,
                type=event.type,
                occurred_at=occurred_at,
                applied=applied,
            )
        )
        db.flush()
        results.append(
            EventResult(
                event_id=event.event_id,
                outcome="applied" if applied else "stale",
                detail=f"Room {room.number} is {room.status}."
                if applied
                else f"Older than room {room.number}'s latest change; recorded, not applied.",
            )
        )
    db.commit()
    return results


@router.post("/events", response_model=list[EventResult])
async def post_events(request: Request, db: DB):
    items = parse_body((await request.body()).decode("utf-8", errors="replace"))
    if len(items) > MAX_EVENTS:
        raise HTTPException(413, f"Send at most {MAX_EVENTS} events at a time.")
    return ingest(db, items)

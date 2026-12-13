"""Request and response shapes for the API."""

import re
from datetime import UTC, datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, field_validator

RoomStatus = Literal["occupied", "dirty", "ready"]


def normalise_room(value: str | None) -> str | None:
    """'Room 101', '#101' and ' 101 ' all mean room 101."""
    value = re.sub(r"^\s*(room|rm)?\s*#?\s*", "", value or "", flags=re.IGNORECASE).strip()
    return value or None


# Stored as naive UTC; sent with the zone so browsers convert to local time.
UTCDateTime = Annotated[datetime, AfterValidator(lambda d: d.replace(tzinfo=d.tzinfo or UTC))]


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class StaffOut(Out):
    id: int
    name: str


class TaskOut(Out):
    id: int
    kind: Literal["cleaning", "guest_request"]
    description: str
    status: Literal["open", "done"]
    assignee: StaffOut | None
    guest_request_id: int | None
    created_at: UTCDateTime


class NoteOut(Out):
    id: int
    text: str
    guest_request_id: int | None
    created_at: UTCDateTime


class RoomOut(Out):
    number: str
    status: RoomStatus
    arriving_today: bool
    tasks: list[TaskOut]  # open tasks only
    notes: list[NoteOut]  # notes for the current stay


class AssignIn(BaseModel):
    staff_id: int | None  # null unassigns


class GuestRequestIn(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    room: str | None = Field(default=None, max_length=10)

    @field_validator("text")
    @classmethod
    def text_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Please write what you need.")
        return value

    @field_validator("room")
    @classmethod
    def blank_room_is_none(cls, value: str | None) -> str | None:
        return normalise_room(value)


GuestRequestStatus = Literal["received", "needs_review", "processed", "resolved"]


class OutcomeItem(BaseModel):
    """A task or note that a guest request put on a room."""

    kind: Literal["task", "note"]
    room_number: str
    text: str
    done: bool  # task completed, or note archived at checkout


class GuestRequestOut(Out):
    id: int
    raw_text: str
    room_hint: str | None
    status: GuestRequestStatus
    review_reason: str | None
    suggestion: dict | None = Field(validation_alias="llm_output")
    created_at: UTCDateTime
    resolved_at: UTCDateTime | None = None
    outcome: list[OutcomeItem] = []


class ItemIn(BaseModel):
    kind: Literal["task", "note"]
    text: str = Field(min_length=1, max_length=200)


class ResolveIn(BaseModel):
    room_number: str | None = None  # required when there are items
    items: list[ItemIn]  # empty means "nothing to do": the request is closed without items


class EventIn(BaseModel):
    event_id: str = Field(min_length=1, max_length=100)
    type: Literal["checkout", "checkin"]
    room: str
    occurred_at: datetime


class EventResult(BaseModel):
    event_id: str | None
    outcome: Literal["applied", "duplicate", "stale", "rejected"]
    detail: str

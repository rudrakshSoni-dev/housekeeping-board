"""Tables. Statuses are plain strings; only rooms.py changes a room's status."""

from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base, utcnow


class Room(Base):
    __tablename__ = "rooms"

    number: Mapped[str] = mapped_column(String(10), primary_key=True)
    status: Mapped[str] = mapped_column(String(20))  # occupied | dirty | ready
    arriving_today: Mapped[bool] = mapped_column(Boolean, default=False)
    # Time of the latest change we know about. Booking events older than this are ignored.
    last_event_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    tasks: Mapped[list["Task"]] = relationship(back_populates="room", order_by="Task.id")
    notes: Mapped[list["Note"]] = relationship(back_populates="room", order_by="Note.id")


class Staff(Base):
    __tablename__ = "staff"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(80))


class GuestRequest(Base):
    __tablename__ = "guest_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    raw_text: Mapped[str] = mapped_column(Text)
    room_hint: Mapped[str | None] = mapped_column(String(10), nullable=True)
    status: Mapped[str] = mapped_column(String(20))  # needs_review | processed | resolved
    review_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    llm_output: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class Task(Base):
    __tablename__ = "tasks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    room_number: Mapped[str] = mapped_column(ForeignKey("rooms.number"))
    kind: Mapped[str] = mapped_column(String(20))  # cleaning | guest_request
    description: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), default="open")  # open | done
    assignee_id: Mapped[int | None] = mapped_column(ForeignKey("staff.id"), nullable=True)
    guest_request_id: Mapped[int | None] = mapped_column(
        ForeignKey("guest_requests.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    room: Mapped[Room] = relationship(back_populates="tasks")
    assignee: Mapped[Staff | None] = relationship()


class Note(Base):
    __tablename__ = "notes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    room_number: Mapped[str] = mapped_column(ForeignKey("rooms.number"))
    text: Mapped[str] = mapped_column(Text)
    guest_request_id: Mapped[int | None] = mapped_column(
        ForeignKey("guest_requests.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    # Notes describe one stay ("skip cleaning today"), so checkout archives them.
    archived_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    room: Mapped[Room] = relationship(back_populates="notes")


class Event(Base):
    """A booking event as received. event_id is the key, so a repeat is a no-op."""

    __tablename__ = "events"

    event_id: Mapped[str] = mapped_column(String(100), primary_key=True)
    room_number: Mapped[str] = mapped_column(String(10))
    type: Mapped[str] = mapped_column(String(20))
    occurred_at: Mapped[datetime] = mapped_column(DateTime)
    applied: Mapped[bool] = mapped_column(Boolean)
    received_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

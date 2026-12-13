"""Rooms and their tasks. This file is the only place a room's status changes.

    occupied --checkout--> dirty --clean--> ready --checkin--> occupied

Checkout opens a cleaning task. Completing that task is the only way to "clean",
so there is a single path to ready.
"""

from datetime import datetime

from fastapi import APIRouter, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .db import DB, utcnow
from .models import Room, Staff, Task
from .schemas import AssignIn, RoomOut, StaffOut

router = APIRouter(prefix="/api")


class Conflict(Exception):
    """An action that doesn't fit the room's current state. Served as 409."""


# action -> (required status, new status, how the error message describes the action)
TRANSITIONS = {
    "checkout": ("occupied", "dirty", "checked out"),
    "clean": ("dirty", "ready", "marked cleaned"),
    "checkin": ("ready", "occupied", "checked in"),
}

# Booking events state a fact rather than ask for a change: the room is now in this status.
EVENT_STATUS = {"checkout": "dirty", "checkin": "occupied"}


def transition(db: Session, room: Room, action: str, at: datetime | None = None) -> Room:
    """A staff action. Refuses anything that isn't the next step in the cycle."""
    required, new_status, verb = TRANSITIONS[action]
    if room.status != required:
        raise Conflict(f"Room {room.number} is {room.status}; only {required} rooms can be {verb}.")
    _enter(db, room, new_status, at or utcnow())
    return room


def apply_booking_event(db: Session, room: Room, event_type: str, occurred_at: datetime) -> bool:
    """A booking event, which may arrive late. Returns False if it is older than what we know."""
    if room.last_event_at is not None and occurred_at <= room.last_event_at:
        return False
    _enter(db, room, EVENT_STATUS[event_type], occurred_at)
    return True


def _enter(db: Session, room: Room, status: str, at: datetime) -> None:
    """Side effects of a room entering a status, shared by staff actions and booking events."""
    if status == "dirty" and room.status != "dirty":
        for note in room.notes:
            if note.archived_at is None:
                note.archived_at = at
        if _open_cleaning_task(room) is None:
            db.add(Task(room=room, kind="cleaning", description="Clean after checkout"))
    elif status == "ready":
        task = _open_cleaning_task(room)
        if task is not None:
            task.status, task.completed_at = "done", utcnow()
    elif status == "occupied":
        room.arriving_today = False
    room.status = status
    room.last_event_at = at


def _open_cleaning_task(room: Room) -> Task | None:
    return next((t for t in room.tasks if t.kind == "cleaning" and t.status == "open"), None)


# ---------------------------------------------------------------- reads


def _room_query():
    return select(Room).options(
        selectinload(Room.tasks).selectinload(Task.assignee), selectinload(Room.notes)
    )


def get_room(db: Session, number: str) -> Room:
    room = db.scalar(_room_query().where(Room.number == number))
    if room is None:
        raise HTTPException(404, f"Room {number} doesn't exist.")
    return room


def room_out(room: Room) -> RoomOut:
    return RoomOut(
        number=room.number,
        status=room.status,
        arriving_today=room.arriving_today,
        tasks=[t for t in room.tasks if t.status == "open"],
        notes=[n for n in room.notes if n.archived_at is None],
    )


def _sort_key(room: Room):
    # Guests arriving today first, then room number in numeric order.
    return (not room.arriving_today, int(room.number) if room.number.isdigit() else 0, room.number)


@router.get("/rooms", response_model=list[RoomOut])
def list_rooms(db: DB):
    rooms = sorted(db.scalars(_room_query()).all(), key=_sort_key)
    return [room_out(r) for r in rooms]


@router.get("/rooms/{number}", response_model=RoomOut)
def read_room(number: str, db: DB):
    return room_out(get_room(db, number))


# ---------------------------------------------------------------- staff actions


@router.post("/rooms/{number}/checkout", response_model=RoomOut)
def checkout(number: str, db: DB):
    return _act(db, number, "checkout")


@router.post("/rooms/{number}/checkin", response_model=RoomOut)
def checkin(number: str, db: DB):
    return _act(db, number, "checkin")


def _act(db: Session, number: str, action: str) -> RoomOut:
    transition(db, get_room(db, number), action)
    db.commit()
    return room_out(get_room(db, number))


@router.get("/staff", response_model=list[StaffOut])
def list_staff(db: DB):
    return db.scalars(select(Staff).order_by(Staff.name)).all()


def _open_task(db: Session, task_id: int) -> Task:
    task = db.get(Task, task_id)
    if task is None:
        raise HTTPException(404, f"Task {task_id} doesn't exist.")
    if task.status != "open":
        raise Conflict(f"Task {task_id} is already done.")
    return task


@router.post("/tasks/{task_id}/assign", response_model=RoomOut)
def assign_task(task_id: int, body: AssignIn, db: DB):
    task = _open_task(db, task_id)
    if body.staff_id is not None and db.get(Staff, body.staff_id) is None:
        raise HTTPException(404, f"Staff member {body.staff_id} doesn't exist.")
    task.assignee_id = body.staff_id
    db.commit()
    return room_out(get_room(db, task.room_number))


@router.post("/tasks/{task_id}/complete", response_model=RoomOut)
def complete_task(task_id: int, db: DB):
    """Completing a dirty room's cleaning task makes the room ready ("Mark cleaned")."""
    task = _open_task(db, task_id)
    room = get_room(db, task.room_number)
    if task.kind == "cleaning" and room.status == "dirty":
        transition(db, room, "clean")
    else:
        # A guest-request task, or a cleaning task left over after a booking event
        # moved the room on. Closing it doesn't change the room.
        task.status, task.completed_at = "done", utcnow()
    db.commit()
    return room_out(get_room(db, room.number))

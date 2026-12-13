"""Made-up starting data: 10 rooms and 4 cleaners. Runs only on an empty database."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Room, Staff, Task

STAFF = ["Maria", "Ahmed", "Priya", "Tomasz"]

# number, status, guest arriving today
ROOMS = [
    ("101", "occupied", False),
    ("102", "occupied", False),
    ("103", "dirty", False),
    ("104", "ready", True),
    ("105", "occupied", False),
    ("201", "dirty", True),
    ("202", "ready", False),
    ("203", "occupied", False),
    ("204", "dirty", False),
    ("205", "ready", True),
]


def seed(db: Session) -> None:
    if db.scalar(select(Room.number).limit(1)) is not None:
        return
    staff = [Staff(name=name) for name in STAFF]
    db.add_all(staff)
    for number, status, arriving in ROOMS:
        db.add(Room(number=number, status=status, arriving_today=arriving))
        if status == "dirty":
            db.add(Task(room_number=number, kind="cleaning", description="Clean after checkout"))
    db.flush()
    # One room already has a cleaner, so the board shows both cases.
    db.scalar(select(Task).where(Task.room_number == "103")).assignee_id = staff[0].id
    db.commit()

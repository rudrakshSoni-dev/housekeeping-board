from pathlib import Path

from conftest import room

SAMPLE = Path(__file__).parents[2] / "events.sample.jsonl"


def test_the_sample_file_leaves_rooms_correct(client):
    response = client.post("/api/events", content=SAMPLE.read_text())
    assert response.status_code == 200
    assert [r["outcome"] for r in response.json()] == ["applied", "duplicate", "applied", "stale"]

    # 101: checked out once, despite the duplicate.
    r101 = room(client, "101")
    assert r101["status"] == "dirty"
    assert len([t for t in r101["tasks"] if t["kind"] == "cleaning"]) == 1

    # 102: the checkout arrived last but happened before the check-in.
    r102 = room(client, "102")
    assert r102["status"] == "occupied"
    assert r102["tasks"] == []


def test_sending_the_file_again_changes_nothing(client):
    client.post("/api/events", content=SAMPLE.read_text())
    again = client.post("/api/events", content=SAMPLE.read_text()).json()
    assert {r["outcome"] for r in again} == {"duplicate"}


def test_bad_lines_are_reported_not_dropped(client):
    unknown_room = (
        '{"event_id": "x", "type": "checkout", "room": "999", "occurred_at": "2027-01-10T10:00Z"}'
    )
    body = "not json\n" + unknown_room
    results = client.post("/api/events", content=body).json()
    assert [r["outcome"] for r in results] == ["rejected", "rejected"]

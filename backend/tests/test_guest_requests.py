"""The AI feature, with the model replaced by a stub. Nothing may be lost or invented."""

import pytest
from conftest import room, sign_in

from app import llm
from app.llm import Item, Parsed


@pytest.fixture
def model(monkeypatch):
    """Set model.answer to a Parsed or an exception; the next request gets it."""

    class Stub:
        answer: Parsed | Exception

        def __call__(self, text, room_hint):
            if isinstance(self.answer, Exception):
                raise self.answer
            return self.answer

    stub = Stub()
    monkeypatch.setattr(llm, "parse_guest_request", stub)
    return stub


def towels_and_skip(room_number="101", towel_quote="extra towels"):
    return Parsed(
        room_number=room_number,
        items=[
            Item(kind="task", text="Bring extra towels", quote=towel_quote),
            Item(kind="note", text="Skip cleaning today", quote="skip cleaning today"),
        ],
        unclear=False,
        unclear_reason=None,
    )


def send(client, text="Could we have extra towels? Please skip cleaning today.", room_hint="101"):
    response = client.post("/api/guest-requests", json={"text": text, "room": room_hint})
    assert response.status_code == 201
    created = response.json()
    assert created["status"] == "received"  # the guest isn't kept waiting for the model
    # TestClient runs background tasks before returning, so processing is done by now.
    sign_in(client)
    listed = client.get("/api/guest-requests").json()
    return next(r for r in listed if r["id"] == created["id"])


def test_a_clear_request_becomes_a_task_and_a_note_on_the_room(client, model):
    model.answer = towels_and_skip()
    request = send(client)

    assert request["status"] == "processed"
    board_room = room(client, "101")
    assert [t["description"] for t in board_room["tasks"]] == ["Bring extra towels"]
    assert [n["text"] for n in board_room["notes"]] == ["Skip cleaning today"]
    assert board_room["tasks"][0]["guest_request_id"] == request["id"]


def test_an_unknown_room_goes_to_review_and_creates_nothing(client, model):
    model.answer = towels_and_skip(room_number="999")
    request = send(client, room_hint=None)

    assert request["status"] == "needs_review"
    assert "no room 999" in request["review_reason"]
    queue = client.get("/api/guest-requests", params={"status": "needs_review"}).json()
    assert [r["id"] for r in queue] == [request["id"]]


def test_a_model_failure_goes_to_review_with_the_raw_text_kept(client, model):
    model.answer = llm.LLMError("The AI service didn't answer (APITimeoutError).")
    text = "Could we have extra towels? Please skip cleaning today."
    request = send(client, text=text)

    assert request["status"] == "needs_review"
    assert request["raw_text"] == text
    assert "didn't answer" in request["review_reason"]
    assert room(client, "101")["tasks"] == []


def test_an_unexpected_error_also_goes_to_review(client, model):
    model.answer = RuntimeError("bug")
    assert send(client)["status"] == "needs_review"


def test_an_invented_item_goes_to_review(client, model):
    # The model claims the guest asked for champagne; the guest's words don't say so.
    model.answer = towels_and_skip(towel_quote="a bottle of champagne")
    request = send(client)

    assert request["status"] == "needs_review"
    assert "doesn't match anything the guest wrote" in request["review_reason"]
    assert room(client, "101")["tasks"] == []
    assert room(client, "101")["notes"] == []


def test_a_room_that_disagrees_with_the_form_goes_to_review(client, model):
    model.answer = towels_and_skip(room_number="102")
    assert send(client, room_hint="101")["status"] == "needs_review"


def test_staff_resolve_a_request_once(client, model):
    model.answer = llm.LLMError("down")
    request = send(client, room_hint=None)
    body = {"room_number": "102", "items": [{"kind": "task", "text": "Bring extra towels"}]}

    response = client.post(f"/api/guest-requests/{request['id']}/resolve", json=body)
    assert response.status_code == 200
    assert response.json()["status"] == "resolved"
    assert [t["description"] for t in room(client, "102")["tasks"]] == ["Bring extra towels"]

    again = client.post(f"/api/guest-requests/{request['id']}/resolve", json=body)
    assert again.status_code == 409


def test_staff_can_close_a_request_with_nothing_to_do(client, model):
    model.answer = llm.LLMError("down")
    request = send(client, text="hello?", room_hint=None)
    url = f"/api/guest-requests/{request['id']}/resolve"

    assert client.post(url, json={"items": [{"kind": "task", "text": "x"}]}).status_code == 422
    response = client.post(url, json={"items": []})
    assert response.status_code == 200
    assert response.json()["status"] == "resolved"
    assert client.get("/api/guest-requests", params={"status": "needs_review"}).json() == []


@pytest.mark.parametrize("text", ["", "   ", "x" * 501])
def test_empty_or_long_requests_are_refused_before_the_model(client, model, text):
    model.answer = AssertionError("the model should not be called")
    response = client.post("/api/guest-requests", json={"text": text, "room": "101"})
    assert response.status_code == 422


def test_the_dashboard_list_shows_what_each_request_became(client, model):
    model.answer = towels_and_skip()
    added = send(client)
    assert [(i["kind"], i["room_number"], i["text"], i["done"]) for i in added["outcome"]] == [
        ("task", "101", "Bring extra towels", False),
        ("note", "101", "Skip cleaning today", False),
    ]

    model.answer = llm.LLMError("The AI service didn't answer (APITimeoutError).")
    flagged = send(client, text="Is the pool open late?")
    assert flagged["outcome"] == []

    counts = client.get("/api/guest-requests/counts").json()
    assert counts == {"received": 0, "needs_review": 1, "processed": 1, "resolved": 0}


def test_the_dashboard_list_filters_searches_and_pages(client, model):
    model.answer = llm.LLMError("no answer")
    for text in ["Towels please", "100% need a fan_heater", "Late checkout?"]:
        send(client, text=text, room_hint="102")

    def get(**params):
        return [r["raw_text"] for r in client.get("/api/guest-requests", params=params).json()]

    assert get() == ["Late checkout?", "100% need a fan_heater", "Towels please"]
    assert get(status="processed") == []
    assert get(status="needs_review", q="towels") == ["Towels please"]
    assert get(q="%") == ["100% need a fan_heater"]  # wildcards are matched literally
    assert get(q="Room 102") == get()  # a room number matches the room the guest typed

    first = client.get("/api/guest-requests", params={"limit": 2}).json()
    rest = get(before=first[-1]["id"])
    assert [r["raw_text"] for r in first] + rest == get()

from conftest import room


def test_checkout_makes_room_dirty_with_one_cleaning_task_and_completing_it_makes_it_ready(client):
    response = client.post("/api/rooms/101/checkout")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "dirty"
    cleaning = [t for t in body["tasks"] if t["kind"] == "cleaning"]
    assert len(cleaning) == 1

    response = client.post(f"/api/tasks/{cleaning[0]['id']}/complete")
    assert response.status_code == 200
    assert response.json()["status"] == "ready"
    assert response.json()["tasks"] == []


def test_invalid_transition_is_409_with_a_helpful_message(client):
    response = client.post("/api/rooms/103/checkout")  # 103 starts dirty
    assert response.status_code == 409
    assert response.json() == {
        "detail": "Room 103 is dirty; only occupied rooms can be checked out."
    }
    assert room(client, "103")["status"] == "dirty"


def test_unknown_room_is_404(client):
    assert client.get("/api/rooms/999").status_code == 404
    assert client.post("/api/rooms/999/checkout").status_code == 404


def test_check_in_closes_the_loop_and_clears_the_arrival(client):
    assert room(client, "104")["arriving_today"] is True
    body = client.post("/api/rooms/104/checkin").json()
    assert body["status"] == "occupied"
    assert body["arriving_today"] is False


def test_assign_a_cleaner(client):
    task = client.post("/api/rooms/101/checkout").json()["tasks"][0]
    staff = client.get("/api/staff").json()[0]
    body = client.post(f"/api/tasks/{task['id']}/assign", json={"staff_id": staff["id"]}).json()
    assert body["tasks"][0]["assignee"] == staff


def test_a_task_cannot_be_completed_twice(client):
    task = client.post("/api/rooms/101/checkout").json()["tasks"][0]
    client.post(f"/api/tasks/{task['id']}/complete")
    response = client.post(f"/api/tasks/{task['id']}/complete")
    assert response.status_code == 409

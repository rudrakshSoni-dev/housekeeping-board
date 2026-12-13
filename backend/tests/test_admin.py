"""The admin page's password guards the full request history, not the review queue."""

from conftest import ADMIN_PASSWORD, sign_in

from app import admin

HISTORY = "/api/guest-requests"


def test_the_history_and_counts_need_the_password(client):
    assert client.get(HISTORY).status_code == 401
    assert client.get(HISTORY, params={"status": "processed"}).status_code == 401
    assert client.get(f"{HISTORY}/counts").status_code == 401
    assert client.get("/api/admin/session").json() == {"configured": True, "signed_in": False}

    sign_in(client)
    assert client.get(HISTORY).status_code == 200
    assert client.get(f"{HISTORY}/counts").status_code == 200
    assert client.get("/api/admin/session").json()["signed_in"] is True


def test_the_review_queue_on_the_board_stays_open(client):
    assert client.get(HISTORY, params={"status": "needs_review"}).status_code == 200


def test_a_wrong_password_is_refused(client):
    response = client.post("/api/admin/login", json={"password": "wrong"})
    assert response.status_code == 401
    assert response.json() == {"detail": "That password isn't right."}
    assert client.get(HISTORY).status_code == 401


def test_the_session_cookie_is_httponly_and_cannot_be_forged(client):
    response = client.post("/api/admin/login", json={"password": ADMIN_PASSWORD})
    cookie = response.headers["set-cookie"]
    assert "HttpOnly" in cookie and "samesite=strict" in cookie.lower()

    expires = client.cookies[admin.COOKIE].split(".")[0]
    client.cookies.clear()
    client.cookies.set(admin.COOKIE, f"{expires}.{'0' * 64}")
    assert client.get(HISTORY).status_code == 401


def test_signing_out_ends_the_session(client):
    sign_in(client)
    client.post("/api/admin/logout")
    assert client.get(HISTORY).status_code == 401


def test_changing_the_password_signs_everyone_out(client, monkeypatch):
    sign_in(client)
    monkeypatch.setenv("ADMIN_PASSWORD", "a new password")
    assert client.get(HISTORY).status_code == 401


def test_guessing_is_rate_limited(client):
    codes = [
        client.post("/api/admin/login", json={"password": f"guess {i}"}).status_code
        for i in range(6)
    ]
    assert codes == [401] * 5 + [429]


def test_without_a_password_set_the_admin_page_is_closed(client, monkeypatch):
    monkeypatch.delenv("ADMIN_PASSWORD")
    assert client.get(HISTORY).status_code == 503
    assert client.post("/api/admin/login", json={"password": ""}).status_code == 503
    assert client.get("/api/admin/session").json()["configured"] is False

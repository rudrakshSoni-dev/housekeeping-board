import os
import tempfile

# Point the app at a throwaway database before it is imported.
os.environ["DATABASE_URL"] = f"sqlite:///{tempfile.mkdtemp()}/test.db"
os.environ["ADMIN_PASSWORD"] = ADMIN_PASSWORD = "correct horse"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import admin, guest_requests  # noqa: E402
from app.db import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import seed  # noqa: E402


@pytest.fixture
def client():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed(db)
    guest_requests.per_device.reset()
    guest_requests.everyone.reset()
    admin.login_attempts.reset()
    with TestClient(app) as c:
        yield c


def room(client, number):
    response = client.get(f"/api/rooms/{number}")
    assert response.status_code == 200
    return response.json()


def sign_in(client):
    response = client.post("/api/admin/login", json={"password": ADMIN_PASSWORD})
    assert response.status_code == 200

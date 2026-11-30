import os
import tempfile
import pytest

# Use an isolated temporary database for tests
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["DATABASE_PATH"] = _tmp_db.name

from app import app, init_db  # noqa: E402


@pytest.fixture(autouse=True)
def reset_database():
    if os.path.exists(_tmp_db.name):
        os.remove(_tmp_db.name)
    init_db()
    yield


@pytest.fixture
def client():
    app.config["TESTING"] = True
    with app.test_client() as client:
        yield client


def get_admin_headers(client):
    res = client.post("/api/auth/login", json={"username": "admin", "password": "admin123"})
    assert res.status_code == 200
    token = res.get_json()["token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_initial_seed(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.get_json()
    assert data["status"] == "ok"
    assert data["summary"]["total"] == 30
    assert data["summary"]["occupied"] == 7
    assert data["summary"]["vacant"] == 23


def test_admin_login_and_auth_guard(client):
    bad = client.post("/api/auth/login", json={"username": "admin", "password": "wrong"})
    assert bad.status_code == 401

    unauth = client.post("/api/spots/S2/free")
    assert unauth.status_code == 401

    headers = get_admin_headers(client)
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.get_json()["user"]["username"] == "admin"


def test_allot_vacate_and_qr_checkin(client):
    headers = get_admin_headers(client)

    # Public QR check-in on vacant spot S1
    qr = client.post(
        "/api/spots/S1/assign",
        json={"vehicle_number": "KA-01-XY-9999", "driver_name": "Test Driver"},
    )
    assert qr.status_code == 200
    assert qr.get_json()["spot"]["occupied"] is True
    assert qr.get_json()["spot"]["assigned_by"] == "user_qr"

    # Double assign fails with 409
    dup = client.post("/api/spots/S1/assign", json={})
    assert dup.status_code == 409

    # Admin vacates S1
    free = client.post("/api/spots/S1/free", headers=headers)
    assert free.status_code == 200
    assert free.get_json()["spot"]["occupied"] is False

    # Admin assigns next available spot
    nxt = client.post(
        "/api/spots/assign-next",
        headers=headers,
        json={"zone": "Zone A (Ground)", "vehicle_number": "MH-02-AB-1111"},
    )
    assert nxt.status_code == 200
    assert nxt.get_json()["spot"]["id"] == "S1"
    assert nxt.get_json()["spot"]["assigned_by"] == "admin"


def test_create_delete_spot_and_demo_reset(client):
    headers = get_admin_headers(client)

    created = client.post(
        "/api/spots",
        headers=headers,
        json={"id": "V1", "name": "VIP Spot V1", "zone": "Zone C (EV & VIP)", "spot_type": "VIP"},
    )
    assert created.status_code == 201
    assert created.get_json()["spot"]["id"] == "V1"

    deleted = client.delete("/api/spots/V1", headers=headers)
    assert deleted.status_code == 200

    logs = client.get("/api/activity", headers=headers)
    assert logs.status_code == 200
    assert len(logs.get_json()["logs"]) > 0

    reset = client.post("/api/demo/reset", headers=headers)
    assert reset.status_code == 200
    assert reset.get_json()["summary"]["total"] == 30

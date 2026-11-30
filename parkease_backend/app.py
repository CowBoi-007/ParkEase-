import base64
from datetime import datetime, timedelta, timezone
from functools import wraps
import hashlib
import hmac
import json
import logging
import os
import re
import sqlite3
import time
from flask import Flask, g, jsonify, request
from flask_cors import CORS

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("parkease")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE_PATH = os.environ.get("DATABASE_PATH", os.path.join(BASE_DIR, "parkease.db"))
SECRET_KEY = os.environ.get("SECRET_KEY", "parkease-showcase-secret-2026")
ADMIN_USERNAME = os.environ.get("ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "admin123")
TOKEN_TTL_SECONDS = int(os.environ.get("TOKEN_TTL_SECONDS", 86400))

DEMO_USERS = {
    ADMIN_USERNAME: {
        "password": ADMIN_PASSWORD,
        "role": "Administrator",
        "display_name": "Parking Admin",
    },
    "operator": {
        "password": os.environ.get("OPERATOR_PASSWORD", "park123"),
        "role": "Gate Operator",
        "display_name": "Gate Operator",
    },
}

app = Flask(__name__)
cors_origins = os.environ.get("CORS_ORIGINS", "*")
CORS(
    app,
    resources={r"/api/*": {"origins": cors_origins.split(",") if cors_origins != "*" else "*"}},
    allow_headers=["Content-Type", "Authorization", "X-Admin-Token"],
)


def utc_now_iso(offset_minutes: int = 0) -> str:
    dt = datetime.now(timezone.utc) - timedelta(minutes=offset_minutes)
    return dt.isoformat(timespec="seconds")


def get_db() -> sqlite3.Connection:
    if "db" not in g:
        db_dir = os.path.dirname(os.path.abspath(DATABASE_PATH))
        if db_dir and not os.path.exists(db_dir):
            os.makedirs(db_dir, exist_ok=True)
        conn = sqlite3.connect(DATABASE_PATH)
        conn.row_factory = sqlite3.Row
        g.db = conn
    return g.db


@app.teardown_appcontext
def close_db(exception=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def create_token(username: str, role: str, display_name: str) -> str:
    payload = {
        "sub": username,
        "role": role,
        "name": display_name,
        "exp": int(time.time()) + TOKEN_TTL_SECONDS,
    }
    payload_bytes = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    payload_b64 = base64.urlsafe_b64encode(payload_bytes).decode("ascii").rstrip("=")
    sig = hmac.new(SECRET_KEY.encode("utf-8"), payload_b64.encode("ascii"), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")
    return f"{payload_b64}.{sig_b64}"


def verify_token(token: str):
    if not token or "." not in token:
        return None
    try:
        payload_b64, sig_b64 = token.split(".", 1)
        expected_sig = hmac.new(
            SECRET_KEY.encode("utf-8"), payload_b64.encode("ascii"), hashlib.sha256
        ).digest()
        expected_b64 = base64.urlsafe_b64encode(expected_sig).decode("ascii").rstrip("=")
        if not hmac.compare_digest(sig_b64, expected_b64):
            return None
        padded = payload_b64 + "=" * (-len(payload_b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if payload.get("exp", 0) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def extract_token() -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip()
    return request.headers.get("X-Admin-Token")


def get_current_admin():
    token = extract_token()
    if not token:
        return None
    return verify_token(token)


def require_admin(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        admin = get_current_admin()
        if not admin:
            return jsonify({"error": "Admin authentication required. Please log in."}), 401
        g.admin = admin
        return fn(*args, **kwargs)

    return wrapper


def row_to_spot(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "zone": row["zone"],
        "spot_type": row["spot_type"],
        "occupied": bool(row["occupied"]),
        "vehicle_number": row["vehicle_number"] or "",
        "driver_name": row["driver_name"] or "",
        "assigned_by": row["assigned_by"] or "",
        "occupied_at": row["occupied_at"] or "",
        "notes": row["notes"] or "",
    }


def log_activity(db: sqlite3.Connection, spot_id: str, action: str, actor: str, details: str = ""):
    db.execute(
        """
        INSERT INTO activity_logs (spot_id, action, actor, details, created_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (spot_id, action, actor, details, utc_now_iso()),
    )


def seed_demo_data(db: sqlite3.Connection):
    db.execute("DELETE FROM spots")
    db.execute("DELETE FROM activity_logs")

    pre_occupied = {
        "S2": ("KA-01-MJ-4821", "Aarav Sharma", "admin", 95, "Visitor pass"),
        "S5": ("MH-12-PQ-9034", "Priya Nair", "user_qr", 48, "QR self check-in"),
        "S9": ("DL-04-CX-1178", "Rohan Verma", "admin", 130, "Daily pass"),
        "S12": ("TN-09-AZ-7740", "Sneha Iyer", "admin", 62, "Covered slot"),
        "S16": ("KA-05-TR-3319", "Vikram Rao", "user_qr", 24, "QR self check-in"),
        "S22": ("MH-01-EV-2026", "Meera Joshi", "admin", 40, "EV fast charge"),
        "S28": ("KA-03-VP-9901", "Kabir Mehta", "admin", 15, "VIP reserved"),
    }

    for i in range(1, 31):
        spot_id = f"S{i}"
        if i <= 10:
            zone = "Zone A (Ground)"
            spot_type = "Standard"
        elif i <= 20:
            zone = "Zone B (Covered)"
            spot_type = "Standard"
        elif i <= 26:
            zone = "Zone C (EV & VIP)"
            spot_type = "EV Charging"
        else:
            zone = "Zone C (EV & VIP)"
            spot_type = "VIP"

        occ = pre_occupied.get(spot_id)
        db.execute(
            """
            INSERT INTO spots (
                id, name, zone, spot_type, occupied,
                vehicle_number, driver_name, assigned_by, occupied_at, notes, sort_order
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                spot_id,
                f"Spot {i}",
                zone,
                spot_type,
                1 if occ else 0,
                occ[0] if occ else None,
                occ[1] if occ else None,
                occ[2] if occ else None,
                utc_now_iso(occ[3]) if occ else None,
                occ[4] if occ else None,
                i,
            ),
        )

    demo_logs = [
        ("S9", "ALLOTTED", "admin", "Vehicle DL-04-CX-1178 (Rohan Verma)", 130),
        ("S2", "ALLOTTED", "admin", "Vehicle KA-01-MJ-4821 (Aarav Sharma)", 95),
        ("S12", "ALLOTTED", "admin", "Vehicle TN-09-AZ-7740 (Sneha Iyer)", 62),
        ("S5", "QR_CHECKIN", "user_qr", "Vehicle MH-12-PQ-9034 (Priya Nair)", 48),
        ("S22", "ALLOTTED", "admin", "Vehicle MH-01-EV-2026 (Meera Joshi)", 40),
        ("S16", "QR_CHECKIN", "user_qr", "Vehicle KA-05-TR-3319 (Vikram Rao)", 24),
        ("S28", "ALLOTTED", "admin", "Vehicle KA-03-VP-9901 (Kabir Mehta)", 15),
    ]
    for spot_id, action, actor, details, offset in demo_logs:
        db.execute(
            """
            INSERT INTO activity_logs (spot_id, action, actor, details, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (spot_id, action, actor, details, utc_now_iso(offset)),
        )
    db.commit()


def init_db():
    db_dir = os.path.dirname(os.path.abspath(DATABASE_PATH))
    if db_dir and not os.path.exists(db_dir):
        os.makedirs(db_dir, exist_ok=True)
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS spots (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            zone TEXT NOT NULL,
            spot_type TEXT NOT NULL DEFAULT 'Standard',
            occupied INTEGER NOT NULL DEFAULT 0,
            vehicle_number TEXT,
            driver_name TEXT,
            assigned_by TEXT,
            occupied_at TEXT,
            notes TEXT,
            sort_order INTEGER NOT NULL DEFAULT 0
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS activity_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            spot_id TEXT NOT NULL,
            action TEXT NOT NULL,
            actor TEXT NOT NULL,
            details TEXT,
            created_at TEXT NOT NULL
        )
        """
    )
    count = conn.execute("SELECT COUNT(*) FROM spots").fetchone()[0]
    if count == 0:
        seed_demo_data(conn)
    else:
        conn.commit()
    conn.close()


init_db()


def compute_summary(all_rows: list[sqlite3.Row]) -> dict:
    total = len(all_rows)
    occupied = sum(1 for r in all_rows if r["occupied"])
    vacant = total - occupied
    occupancy_rate = round((occupied / total) * 100, 1) if total else 0.0

    zone_map: dict[str, dict] = {}
    for row in all_rows:
        z = row["zone"]
        if z not in zone_map:
            zone_map[z] = {"zone": z, "total": 0, "occupied": 0, "vacant": 0}
        zone_map[z]["total"] += 1
        if row["occupied"]:
            zone_map[z]["occupied"] += 1
        else:
            zone_map[z]["vacant"] += 1

    return {
        "total": total,
        "occupied": occupied,
        "vacant": vacant,
        "occupancy_rate": occupancy_rate,
        "zones": list(zone_map.values()),
    }


@app.route("/", methods=["GET"])
@app.route("/api/health", methods=["GET"])
def health():
    db = get_db()
    rows = db.execute("SELECT * FROM spots ORDER BY sort_order ASC, id ASC").fetchall()
    return jsonify(
        {
            "status": "ok",
            "service": "ParkEase Backend API",
            "summary": compute_summary(rows),
        }
    )


@app.route("/api/auth/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip()
    password = str(data.get("password", ""))

    user = DEMO_USERS.get(username)
    if not user or not hmac.compare_digest(user["password"], password):
        return jsonify({"error": "Invalid username or password"}), 401

    token = create_token(username, user["role"], user["display_name"])
    logger.info("Admin login succeeded for %s", username)
    return jsonify(
        {
            "token": token,
            "user": {
                "username": username,
                "role": user["role"],
                "display_name": user["display_name"],
            },
        }
    )


@app.route("/api/auth/me", methods=["GET"])
@require_admin
def auth_me():
    return jsonify(
        {
            "user": {
                "username": g.admin["sub"],
                "role": g.admin["role"],
                "display_name": g.admin["name"],
            }
        }
    )


@app.route("/api/auth/logout", methods=["POST"])
def auth_logout():
    return jsonify({"message": "Logged out"})


@app.route("/api/spots", methods=["GET"])
def get_all_spots():
    db = get_db()
    all_rows = db.execute("SELECT * FROM spots ORDER BY sort_order ASC, id ASC").fetchall()

    zone_filter = request.args.get("zone", "").strip()
    status_filter = request.args.get("status", "").strip().lower()
    query_filter = request.args.get("q", "").strip().lower()

    filtered = []
    for row in all_rows:
        spot = row_to_spot(row)
        if zone_filter and zone_filter.lower() != "all" and spot["zone"] != zone_filter:
            continue
        if status_filter == "vacant" and spot["occupied"]:
            continue
        if status_filter == "occupied" and not spot["occupied"]:
            continue
        if query_filter:
            haystack = " ".join(
                [
                    spot["id"],
                    spot["name"],
                    spot["zone"],
                    spot["spot_type"],
                    spot["vehicle_number"],
                    spot["driver_name"],
                ]
            ).lower()
            if query_filter not in haystack:
                continue
        filtered.append(spot)

    return jsonify(
        {
            "spots": filtered,
            "summary": compute_summary(all_rows),
        }
    )


@app.route("/api/spots/<spot_id>", methods=["GET"])
def get_spot(spot_id):
    db = get_db()
    row = db.execute("SELECT * FROM spots WHERE UPPER(id) = UPPER(?)", (spot_id.strip(),)).fetchone()
    if not row:
        return jsonify({"error": f"Spot '{spot_id}' not found"}), 404
    return jsonify(row_to_spot(row))


@app.route("/api/spots/<spot_id>/assign", methods=["POST"])
def assign_spot(spot_id):
    db = get_db()
    row = db.execute("SELECT * FROM spots WHERE UPPER(id) = UPPER(?)", (spot_id.strip(),)).fetchone()
    if not row:
        return jsonify({"error": f"Spot '{spot_id}' not found"}), 404
    if row["occupied"]:
        return (
            jsonify(
                {
                    "error": f"Spot {row['id']} is already occupied",
                    "spot": row_to_spot(row),
                }
            ),
            409,
        )

    data = request.get_json(silent=True) or {}
    vehicle_number = str(data.get("vehicle_number", "")).strip().upper()
    driver_name = str(data.get("driver_name", "")).strip()
    notes = str(data.get("notes", "")).strip()

    admin = get_current_admin()
    actor = admin["sub"] if admin else "user_qr"
    action = "ALLOTTED" if admin else "QR_CHECKIN"
    now_iso = utc_now_iso()

    db.execute(
        """
        UPDATE spots
        SET occupied = 1,
            vehicle_number = ?,
            driver_name = ?,
            assigned_by = ?,
            occupied_at = ?,
            notes = ?
        WHERE id = ?
        """,
        (
            vehicle_number or None,
            driver_name or None,
            actor,
            now_iso,
            notes or ("Allotted by admin" if admin else "QR self check-in"),
            row["id"],
        ),
    )

    detail_parts = []
    if vehicle_number:
        detail_parts.append(f"Vehicle {vehicle_number}")
    if driver_name:
        detail_parts.append(f"({driver_name})")
    details = " ".join(detail_parts) or ("Admin allotment" if admin else "Driver QR check-in")
    log_activity(db, row["id"], action, actor, details)
    db.commit()

    updated = db.execute("SELECT * FROM spots WHERE id = ?", (row["id"],)).fetchone()
    logger.info("Spot %s assigned by %s", row["id"], actor)
    return jsonify({"message": f"Spot {row['id']} allotted", "spot": row_to_spot(updated)}), 200


@app.route("/api/spots/<spot_id>/free", methods=["POST"])
@require_admin
def free_spot(spot_id):
    db = get_db()
    row = db.execute("SELECT * FROM spots WHERE UPPER(id) = UPPER(?)", (spot_id.strip(),)).fetchone()
    if not row:
        return jsonify({"error": f"Spot '{spot_id}' not found"}), 404
    if not row["occupied"]:
        return jsonify({"error": f"Spot {row['id']} is already vacant"}), 400

    prev_vehicle = row["vehicle_number"] or "Unlisted vehicle"
    db.execute(
        """
        UPDATE spots
        SET occupied = 0,
            vehicle_number = NULL,
            driver_name = NULL,
            assigned_by = NULL,
            occupied_at = NULL,
            notes = NULL
        WHERE id = ?
        """,
        (row["id"],),
    )
    log_activity(db, row["id"], "VACATED", g.admin["sub"], f"Cleared {prev_vehicle}")
    db.commit()

    updated = db.execute("SELECT * FROM spots WHERE id = ?", (row["id"],)).fetchone()
    logger.info("Spot %s vacated by %s", row["id"], g.admin["sub"])
    return jsonify({"message": f"Spot {row['id']} is now vacant", "spot": row_to_spot(updated)}), 200


@app.route("/api/spots/assign-next", methods=["POST"])
@require_admin
def assign_next_spot():
    db = get_db()
    data = request.get_json(silent=True) or {}
    zone = str(data.get("zone", "")).strip()
    vehicle_number = str(data.get("vehicle_number", "")).strip().upper()
    driver_name = str(data.get("driver_name", "")).strip()
    notes = str(data.get("notes", "")).strip()

    if zone and zone.lower() != "all":
        row = db.execute(
            "SELECT * FROM spots WHERE occupied = 0 AND zone = ? ORDER BY sort_order ASC, id ASC LIMIT 1",
            (zone,),
        ).fetchone()
    else:
        row = db.execute(
            "SELECT * FROM spots WHERE occupied = 0 ORDER BY sort_order ASC, id ASC LIMIT 1"
        ).fetchone()

    if not row:
        return jsonify({"error": "No vacant parking spots available"}), 409

    now_iso = utc_now_iso()
    actor = g.admin["sub"]
    db.execute(
        """
        UPDATE spots
        SET occupied = 1,
            vehicle_number = ?,
            driver_name = ?,
            assigned_by = ?,
            occupied_at = ?,
            notes = ?
        WHERE id = ?
        """,
        (
            vehicle_number or None,
            driver_name or None,
            actor,
            now_iso,
            notes or "Quick-allotted by admin",
            row["id"],
        ),
    )
    detail_parts = []
    if vehicle_number:
        detail_parts.append(f"Vehicle {vehicle_number}")
    if driver_name:
        detail_parts.append(f"({driver_name})")
    log_activity(db, row["id"], "ALLOTTED", actor, " ".join(detail_parts) or "Quick allotment")
    db.commit()

    updated = db.execute("SELECT * FROM spots WHERE id = ?", (row["id"],)).fetchone()
    return jsonify({"message": f"Allotted {row['id']}", "spot": row_to_spot(updated)}), 200


@app.route("/api/spots", methods=["POST"])
@require_admin
def create_spot():
    db = get_db()
    data = request.get_json(silent=True) or {}

    zone = str(data.get("zone", "Zone A (Ground)")).strip() or "Zone A (Ground)"
    spot_type = str(data.get("spot_type", "Standard")).strip() or "Standard"
    raw_id = str(data.get("id", "")).strip().upper()

    max_order_row = db.execute("SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM spots").fetchone()
    next_order = int(max_order_row["max_order"]) + 1

    if not raw_id:
        existing_ids = {r["id"].upper() for r in db.execute("SELECT id FROM spots").fetchall()}
        num = len(existing_ids) + 1
        while f"S{num}" in existing_ids:
            num += 1
        spot_id = f"S{num}"
    else:
        if not re.fullmatch(r"[A-Z0-9_-]{1,12}", raw_id):
            return jsonify({"error": "Spot ID must be 1-12 alphanumeric characters"}), 400
        spot_id = raw_id

    existing = db.execute("SELECT id FROM spots WHERE UPPER(id) = UPPER(?)", (spot_id,)).fetchone()
    if existing:
        return jsonify({"error": f"Spot '{spot_id}' already exists"}), 409

    name = str(data.get("name", "")).strip() or f"Spot {spot_id}"

    db.execute(
        """
        INSERT INTO spots (id, name, zone, spot_type, occupied, sort_order)
        VALUES (?, ?, ?, ?, 0, ?)
        """,
        (spot_id, name, zone, spot_type, next_order),
    )
    log_activity(db, spot_id, "CREATED", g.admin["sub"], f"Added to {zone} ({spot_type})")
    db.commit()

    created = db.execute("SELECT * FROM spots WHERE id = ?", (spot_id,)).fetchone()
    return jsonify({"message": f"Created {spot_id}", "spot": row_to_spot(created)}), 201


@app.route("/api/spots/<spot_id>", methods=["DELETE"])
@require_admin
def delete_spot(spot_id):
    db = get_db()
    row = db.execute("SELECT * FROM spots WHERE UPPER(id) = UPPER(?)", (spot_id.strip(),)).fetchone()
    if not row:
        return jsonify({"error": f"Spot '{spot_id}' not found"}), 404
    if row["occupied"]:
        return jsonify({"error": f"Vacate spot {row['id']} before deleting it"}), 409

    db.execute("DELETE FROM spots WHERE id = ?", (row["id"],))
    log_activity(db, row["id"], "DELETED", g.admin["sub"], f"Removed from {row['zone']}")
    db.commit()
    return jsonify({"message": f"Deleted {row['id']}"}), 200


@app.route("/api/activity", methods=["GET"])
@require_admin
def get_activity():
    db = get_db()
    rows = db.execute(
        "SELECT id, spot_id, action, actor, details, created_at FROM activity_logs ORDER BY id DESC LIMIT 50"
    ).fetchall()
    return jsonify(
        {
            "logs": [
                {
                    "id": r["id"],
                    "spot_id": r["spot_id"],
                    "action": r["action"],
                    "actor": r["actor"],
                    "details": r["details"] or "",
                    "created_at": r["created_at"],
                }
                for r in rows
            ]
        }
    )


@app.route("/api/demo/reset", methods=["POST"])
@require_admin
def reset_demo():
    db = get_db()
    seed_demo_data(db)
    log_activity(db, "ALL", "DEMO_RESET", g.admin["sub"], "Restored initial 30-spot demo state")
    db.commit()
    rows = db.execute("SELECT * FROM spots ORDER BY sort_order ASC, id ASC").fetchall()
    return jsonify(
        {
            "message": "Demo parking lot reset",
            "spots": [row_to_spot(r) for r in rows],
            "summary": compute_summary(rows),
        }
    )


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(debug=os.environ.get("FLASK_DEBUG", "false").lower() == "true", host="0.0.0.0", port=port)

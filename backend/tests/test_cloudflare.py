import json
import sqlite3
import time
from contextlib import closing
from pathlib import Path
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException
from sqlalchemy import select

from app import d1
from app.config import settings
from app.models import AccountSettings, User
from app.services import cloudflare_access
from d1_schema import generate
from seed import seed


def test_d1_schema():
    root = Path(__file__).resolve().parents[2] / "cloudflare"
    tables, schemas = generate()
    assert json.loads((root / "tables.json").read_text()) == tables
    for name, sql in schemas.items():
        assert (root / "migrations" / name).read_text() == sql
    with closing(sqlite3.connect(":memory:")) as db:
        db.execute("PRAGMA foreign_keys = ON")
        for migration in sorted((root / "migrations").glob("*.sql")):
            db.executescript(migration.read_text())
        for table, columns in tables.items():
            cursor = db.execute(f'SELECT * FROM "{table}"')
            assert {column[0] for column in cursor.description} == set(columns)


def test_d1_commit_and_conflict(monkeypatch):
    state = {"revision": 0, "tables": {name: [] for name in d1.Base.metadata.tables}}

    def call(path, body):
        if path == "snapshot":
            return json.loads(json.dumps(state))
        if body["revision"] != state["revision"]:
            raise HTTPException(409)
        state["revision"] += 1
        state["tables"].update(body["save"])
        return {"revision": state["revision"]}

    monkeypatch.setattr(d1, "call", call)
    with d1.d1_session() as first, d1.d1_session() as stale:
        seed(first)
        with pytest.raises(HTTPException) as error:
            seed(stale)
        assert error.value.status_code == 409
    with d1.d1_session() as db:
        assert len(db.scalars(select(User)).all()) == 3


@pytest.mark.parametrize("role", ["student", "technician", "admin"])
def test_role_login(browser, role):
    credentials = {"username": role, "password": "LabTrace-Demo2026!"}
    wrong = "student" if role == "admin" else "admin"
    assert browser.post("/api/auth/login", json={**credentials, "role": wrong}).status_code == 403
    assert browser.get("/api/auth/me").status_code == 401
    response = browser.post("/api/auth/login", json={**credentials, "role": role})
    assert response.status_code == 200
    assert browser.get("/api/auth/me").json()["role"] == role


def test_access(browser, test_database, monkeypatch):
    with test_database() as db:
        uid = db.scalar(select(User.id).where(User.role == "student"))
    config = settings()
    monkeypatch.setattr(config, "access_team", "synthetic")
    monkeypatch.setattr(config, "access_aud", "labtrace")
    monkeypatch.setattr(config, "access_users", {"student@example.invalid": uid})
    private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setattr(cloudflare_access, "keys", lambda issuer: SimpleNamespace(
        get_signing_key_from_jwt=lambda token: SimpleNamespace(key=private.public_key())))

    def login(**changes):
        claims = dict(iss="https://synthetic.cloudflareaccess.com", sub="test", email="student@example.invalid",
                      aud="labtrace", exp=int(time.time()) + 120, iat=int(time.time()), role="admin")
        token = jwt.encode({**claims, **changes}, private, algorithm="RS256")
        return browser.get("/api/auth/cloudflare", headers={"Cf-Access-Jwt-Assertion": token}, follow_redirects=False)

    assert browser.get("/api/auth/cloudflare").status_code == 401
    assert login(aud="other").status_code == 401
    assert login(iss="https://other.cloudflareaccess.com").status_code == 401
    assert login(exp=1).status_code == 401
    assert login(email="unknown@example.invalid").status_code == 403
    assert login().status_code == 303
    assert browser.get("/api/auth/me").json()["role"] == "student"
    with test_database() as db:
        db.merge(AccountSettings(user_id=uid, active=False))
        db.commit()
    assert login().status_code == 403

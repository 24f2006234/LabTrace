"""D1 persistence for small demo workspaces, with a per-request SQLite transaction."""
from contextlib import contextmanager
from urllib.parse import urlsplit

import httpx
from fastapi import HTTPException
from sqlalchemy import event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from .config import settings
from .database import Base, make_engine


def call(path, body):
    config = settings()
    url = config.d1_worker_url.rstrip("/")
    parsed = urlsplit(url)
    secret = config.d1_secret.get_secret_value()
    if len(secret) < 32 or not (parsed.scheme == "https" or
                               (parsed.scheme == "http" and parsed.hostname in {"127.0.0.1", "localhost"})):
        raise RuntimeError("Configure a secure D1 Worker URL and shared secret.")
    try:
        response = httpx.post(f"{url}/{path}", json=body, timeout=15, trust_env=False,
                              headers={"Authorization": f"Bearer {secret}"})
        if response.status_code == 409:
            raise HTTPException(409, "Workspace changed. Refresh and retry.")
        response.raise_for_status()
        return response.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "D1 workspace unavailable.") from None


def indexed(table, rows):
    key, = table.primary_key.columns.keys()
    return {row[key]: row for row in rows}


@contextmanager
def d1_session():
    snapshot = call("snapshot", {})
    tables = Base.metadata.sorted_tables
    if set(snapshot["tables"]) != set(Base.metadata.tables):
        raise RuntimeError("D1 schema mismatch.")
    engine = make_engine("sqlite://", poolclass=StaticPool)
    try:
        Base.metadata.create_all(engine)
        previous = {}
        with engine.begin() as conn:
            for table in tables:
                rows = snapshot["tables"][table.name]
                previous[table.name] = indexed(table, rows)
                if rows:
                    columns = table.columns.keys()
                    sql = f'INSERT INTO "{table.name}" ({",".join(columns)}) VALUES ({",".join("?" for _ in columns)})'
                    conn.exec_driver_sql(sql, [tuple(row[c] for c in columns) for row in rows])

        with Session(engine, expire_on_commit=False) as db:
            @event.listens_for(db, "before_commit")
            def persist(session):
                session.flush()
                current, remove, save = {}, {}, {}
                for table in tables:
                    name = table.name
                    rows = session.connection().exec_driver_sql(f'SELECT * FROM "{name}"').mappings()
                    data = current[name] = indexed(table, map(dict, rows))
                    old = previous[name]
                    if deleted := old.keys() - data.keys():
                        remove[name] = list(deleted)
                    if changed := [row for key, row in data.items() if old.get(key) != row]:
                        save[name] = changed
                if save or remove:
                    result = call("commit", {"revision": snapshot["revision"], "save": save, "remove": remove})
                    snapshot["revision"] = result["revision"]
                    previous.update(current)

            yield db
    finally:
        engine.dispose()

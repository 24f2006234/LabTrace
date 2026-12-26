"""Self-service student sign-up stored in the configured database (SQLite or Cloudflare D1)."""
import time
from collections import defaultdict, deque

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from ..auth import passwords
from ..config import settings
from ..models import AccountSettings, Laboratory, User

WINDOW = 15 * 60
PER_CLIENT = 5
OVERALL = 30
attempts: dict[str, deque] = defaultdict(deque)


def throttle(client: str):
    now = time.monotonic()
    for key, limit in ((client, PER_CLIENT), ("*", OVERALL)):
        recent = attempts[key]
        while recent and now - recent[0] > WINDOW:
            recent.popleft()
        if len(recent) >= limit:
            raise HTTPException(429, "Too many sign-up attempts. Try again later.")
    attempts[client].append(now)
    attempts["*"].append(now)


def organisation(db):
    found = db.scalars(select(Laboratory.organisation_id).distinct()).all()
    if len(found) != 1:
        raise HTTPException(503, "Sign-up is unavailable. Ask an administrator for an account.")
    return found[0]


def register(db, body, client: str):
    mode = settings().self_signup
    if mode == "off":
        raise HTTPException(404, "Sign-up is disabled. Ask an administrator for an account.")
    throttle(client)
    person = User(organisation_id=organisation(db), name=body.name, username=body.username.lower(),
                  role="student", password_hash=passwords.hash(body.password))
    db.add(person)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "That username is taken. Choose another.") from None
    active = mode == "open"
    db.add(AccountSettings(user_id=person.id, active=active))
    db.commit()
    return {"status": "active" if active else "pending"}

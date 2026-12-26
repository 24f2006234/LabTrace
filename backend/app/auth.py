import hashlib
import hmac
import secrets
from datetime import timedelta
from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, Response
from pwdlib import PasswordHash
from sqlalchemy import delete
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import AccountSettings, LoginSession, User, utcnow

COOKIE = "labtrace_session"
passwords = PasswordHash.recommended()
DUMMY_HASH = passwords.hash(secrets.token_urlsafe())
SIGNING_KEY = settings().secret_key.get_secret_value().encode() or secrets.token_bytes(32)
Db = Annotated[Session, Depends(get_db)]


def token_hash(token: str) -> str:
    return hmac.new(SIGNING_KEY, token.encode(), hashlib.sha256).hexdigest()


def enabled(db, user):
    settings = db.get(AccountSettings, user.id)
    return not settings or settings.active


def current_user(db: Db, labtrace_session: Annotated[str | None, Cookie()] = None):
    login = db.get(LoginSession, token_hash(labtrace_session)) if labtrace_session else None
    user = db.get(User, login.user_id) if login and login.expires_at.replace(tzinfo=utcnow().tzinfo) > utcnow() else None
    if not user or not enabled(db, user):
        raise HTTPException(401, "Sign in to LabTrace.")
    return user


Actor = Annotated[User, Depends(current_user)]


def require(user: User, *roles: str):
    if user.role not in roles:
        raise HTTPException(403, "Your role cannot perform this action.")


def sign_in(db: Session, user: User, response: Response, expires: int | None = None, *, role: str | None = None):
    if role is not None and user.role != role:
        raise HTTPException(403, "This account has a different role. Choose the role assigned to your account.")
    lifetime = 8 * 3600
    if expires is not None:
        lifetime = min(lifetime, expires - int(utcnow().timestamp()))
        if lifetime <= 0:
            raise HTTPException(401, "Access assertion expired.")
    token = secrets.token_urlsafe(32)
    db.execute(delete(LoginSession).where(LoginSession.expires_at < utcnow()))
    db.add(LoginSession(token_hash=token_hash(token), user_id=user.id, expires_at=utcnow() + timedelta(seconds=lifetime)))
    db.commit()
    response.set_cookie(COOKIE, token, httponly=True, secure=settings().frontend_origin.startswith("https://"),
                        samesite="strict", max_age=lifetime, path="/api")


def public_user(user: User):
    return {"id": user.id, "name": user.name, "username": user.username, "role": user.role}

import re
from functools import lru_cache

import jwt
from fastapi import HTTPException

from ..auth import enabled
from ..config import settings
from ..models import User


def configured():
    config = settings()
    return bool(config.access_users and config.access_aud and
                re.fullmatch(r"[a-z0-9][a-z0-9-]{0,62}", config.access_team))


@lru_cache(maxsize=4)
def keys(issuer):
    return jwt.PyJWKClient(f"{issuer}/cdn-cgi/access/certs", timeout=5)


def identify(db, token):
    if not configured():
        raise HTTPException(404, "Cloudflare Access is unavailable.")
    config = settings()
    issuer = f"https://{config.access_team}.cloudflareaccess.com"
    if not token or len(token) > 16384:
        raise HTTPException(401, "Missing Access assertion.")
    try:
        key = keys(issuer).get_signing_key_from_jwt(token)
        claims = jwt.decode(token, key.key, algorithms=["RS256"], issuer=issuer,
                            audience=config.access_aud, options={"require": ["exp", "sub", "email", "iat"]})
    except jwt.PyJWKClientConnectionError:
        raise HTTPException(503, "Access verification unavailable.") from None
    except jwt.PyJWTError:
        raise HTTPException(401, "Invalid Access assertion.") from None
    email = claims["email"]
    uid = config.access_users.get(email.strip().lower()) if isinstance(email, str) else None
    user = db.get(User, uid) if uid else None
    if not user or not enabled(db, user):
        raise HTTPException(403, "No active LabTrace account linked to this email.")
    return user, int(claims["exp"])

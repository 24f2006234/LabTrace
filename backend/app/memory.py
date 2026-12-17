"""Geniffy boundary. Callers pass identities derived from authorised database records."""
import logging
from functools import lru_cache

from geniffy import Geniffy, GeniffyError

from .config import settings

log = logging.getLogger(__name__)


class MemoryUnavailable(Exception):
    pass


def space_name(scope, scope_id):
    if scope == "user":
        return f"user_{scope_id}"
    org_id, resource_id = scope_id
    if scope == "equipment":
        return f"org_{org_id}_equipment_{resource_id}"
    if scope == "lab":
        return f"org_{org_id}_lab_{resource_id}_shared"
    raise ValueError("Unrecognised memory scope")


@lru_cache
def client():
    key = settings().geniffy_api_key.get_secret_value().strip()
    if not key:
        raise MemoryUnavailable("Geniffy API key is not configured.")
    return Geniffy(api_key=key, timeout=12, max_retries=0)


def space_for(scope, scope_id):
    return client().space(space_name(scope, scope_id))


def invoke(operation, call):
    try:
        return call()
    except GeniffyError as exc:
        log.warning("Geniffy %s failed (%s), X-Request-ID=%s", operation, type(exc).__name__,
                    getattr(exc, "request_id", None))
        raise MemoryUnavailable("Geniffy is currently unavailable.") from exc


def recall(scope, scope_id, cue):
    return invoke("briefing", lambda: space_for(scope, scope_id).briefing(cue=cue)) or ""


def remember(scope, scope_id, content, *, event_id=None):
    options = {"external_id": event_id} if event_id else {}
    return invoke("add source", lambda: space_for(scope, scope_id).memories.add(content, **options))


def forget(scope, scope_id):
    return invoke("forget space", lambda: client().forget_space(space_name(scope, scope_id)))


def get_context(scope, scope_id, question):
    return invoke("context", lambda: space_for(scope, scope_id).context_full(question))


def correct_memory(scope, scope_id, memory_id, text):
    return invoke("correct memory", lambda: space_for(scope, scope_id).memories.correct(memory_id, text))


def source_status(scope, scope_id, source_id):
    return invoke("source status", lambda: space_for(scope, scope_id).sources.get(source_id)).status


def wait_for_source(scope, scope_id, source_id):
    return invoke("wait for source", lambda: space_for(scope, scope_id).sources.wait(source_id))


def health():
    if not settings().geniffy_api_key.get_secret_value().strip():
        return "unconfigured"
    try:
        invoke("usage", lambda: client().usage())
        return "connected"
    except MemoryUnavailable:
        return "unavailable"

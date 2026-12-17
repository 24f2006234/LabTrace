from sqlalchemy import select

from .. import memory
from ..models import MemoryEvent, TroubleshootingOutcome, TroubleshootingSession
from .planner import equipment_scope, lab_scope, observation_text

PENDING = {"queued", "pending", "processing", "reading", "learning", "waiting", "retry"}


def scope_id(event, user, asset):
    if event.scope == "user":
        return user.id
    return lab_scope(user, asset) if event.scope == "lab" else equipment_scope(user, asset)


def queue(db, incident, outcome, share, lab=False, *, private=False):
    if outcome.result not in {"worked", "failed"}:
        return []
    scopes = ["equipment"] if share else []
    if share and lab and outcome.result == "worked":
        scopes.append("lab")
    if private:
        scopes.append("user")
    events = [MemoryEvent(equipment_id=incident.equipment_id, incident_id=incident.id, outcome_id=outcome.id,
                          scope=scope, status="queued") for scope in scopes]
    db.add_all(events)
    return events


def publish(db, event, user, asset, incident, outcome):
    try:
        source = memory.remember(event.scope, scope_id(event, user, asset),
                                 observation_text(incident, asset, outcome, event.scope), event_id=event.id)
        event.source_id, event.status = str(source.id), source.status
    except memory.MemoryUnavailable:
        event.status = "retry"
    db.commit()


def refresh(db, events, user, asset):
    for event in events:
        if not event.source_id or event.status not in PENDING:
            continue
        try:
            event.status = memory.source_status(event.scope, scope_id(event, user, asset), event.source_id)
        except memory.MemoryUnavailable:
            continue
    db.commit()


def for_equipment(db, asset):
    return list(db.scalars(select(MemoryEvent).where(MemoryEvent.equipment_id == asset.id, MemoryEvent.scope != "user")
                           .order_by(MemoryEvent.created_at.desc()).limit(20)))


def for_user(user):
    return (select(MemoryEvent).join(TroubleshootingOutcome, MemoryEvent.outcome_id == TroubleshootingOutcome.id)
            .join(TroubleshootingSession, TroubleshootingOutcome.session_id == TroubleshootingSession.id)
            .where(MemoryEvent.scope == "user", TroubleshootingSession.user_id == user.id))

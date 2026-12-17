from fastapi import APIRouter, HTTPException

from .. import memory
from ..auth import Actor, Db, require
from ..models import MemoryEvent, TroubleshootingOutcome, TroubleshootingSession
from ..schemas import Correction, Query
from ..services import access, events, planner
from .workflows import event_view

router = APIRouter(prefix="/memory")


@router.get("/status")
def status(user: Actor):
    return {"status": memory.health()}


@router.get("/equipment/{asset_id}")
def equipment_memory(asset_id: str, db: Db, user: Actor):
    asset = access.equipment(db, user, asset_id)
    saved = events.for_equipment(db, asset)
    events.refresh(db, saved, user, asset)
    try:
        briefing = memory.recall("equipment", planner.equipment_scope(user, asset),
                                 f"Verified observations and troubleshooting outcomes for {asset.asset_code}")
        return {"status": "retrieved" if briefing.strip() else "empty", "briefing": briefing,
                "events": [event_view(event) for event in saved]}
    except memory.MemoryUnavailable:
        return {"status": "unavailable", "briefing": "", "events": [event_view(event) for event in saved]}


@router.post("/equipment/{asset_id}/query")
def query(asset_id: str, body: Query, db: Db, user: Actor):
    asset = access.equipment(db, user, asset_id)
    try:
        return {"scope": "equipment", "context": memory.get_context("equipment", planner.equipment_scope(user, asset), body.question)}
    except memory.MemoryUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc


@router.post("/correct", status_code=204)
def correct(body: Correction, db: Db, user: Actor):
    require(user, "technician", "admin")
    asset = access.equipment(db, user, body.equipment_id)
    try:
        memory.correct_memory("equipment", planner.equipment_scope(user, asset), body.memory_id, body.text)
    except memory.MemoryUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc


@router.get("/me")
def private_memory(db: Db, user: Actor):
    saved = list(db.scalars(events.for_user(user).where(MemoryEvent.status != "deleted")
                            .order_by(MemoryEvent.created_at.desc()).limit(20)))
    events.refresh(db, saved, user, None)
    try:
        briefing = memory.recall("user", user.id, "My own confirmed laboratory troubleshooting actions and outcomes")
        return {"status": "retrieved" if briefing.strip() else "empty", "briefing": briefing,
                "events": [event_view(event) for event in saved]}
    except memory.MemoryUnavailable:
        return {"status": "unavailable", "briefing": "", "events": [event_view(event) for event in saved]}


@router.delete("/me", status_code=204)
def forget_private(db: Db, user: Actor):
    try:
        memory.forget("user", user.id)
    except memory.MemoryUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    for event in db.scalars(events.for_user(user)):
        event.source_id, event.status = None, "deleted"
    db.commit()


@router.post("/events/{event_id}/retry")
def retry(event_id: str, db: Db, user: Actor):
    event = db.get(MemoryEvent, event_id)
    if not event:
        raise HTTPException(404, "Memory event not found.")
    asset = access.equipment(db, user, event.equipment_id)
    outcome = db.get(TroubleshootingOutcome, event.outcome_id)
    session = db.get(TroubleshootingSession, outcome.session_id)
    if (event.scope == "user" or user.role == "student") and session.user_id != user.id:
        raise HTTPException(404, "Memory event not found.")
    if event.status in {"queued", "retry"} and not event.source_id:
        incident = access.incident(db, user, event.incident_id)
        events.publish(db, event, user, asset, incident, outcome)
    return event_view(event)

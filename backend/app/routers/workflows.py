from fastapi import APIRouter, HTTPException
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from ..auth import Actor, Db, require
from ..models import IncidentDetails, MemoryEvent, TroubleshootingOutcome, TroubleshootingSession, utcnow
from ..schemas import Compare, OutcomeInput, RepairInput, Start
from ..services import access, events, planner, setups

router = APIRouter()


@router.post("/demo/pc07")
def public_comparison(db: Db):
    from .. import memory
    from ..services import public_demo
    try:
        return public_demo.run(db)
    except memory.MemoryUnavailable as exc:
        raise HTTPException(503, "Live comparison unavailable. Try again later.") from exc


def event_view(event):
    return access.export(event, "id", "incident_id", "scope", "source_id", "status", "created_at")


def session_view(db, row, user, report):
    outcomes = db.scalars(select(TroubleshootingOutcome).where(TroubleshootingOutcome.session_id == row.id)
                          .order_by(TroubleshootingOutcome.created_at))
    outcomes = list(outcomes)
    query = select(MemoryEvent).where(MemoryEvent.outcome_id.in_([item.id for item in outcomes]))
    if row.user_id != user.id:
        query = query.where(MemoryEvent.scope != "user")
    saved = db.scalars(query)
    setup_changed = row.state == "active" and setups.session_changed(row.workflow, setups.for_incident(db, report))
    return {**access.export(row, "id", "incident_id", "memory_enabled", "state", "created_at", "workflow"),
            "setup_changed": setup_changed,
            "outcomes": [access.outcome_view(outcome) for outcome in outcomes], "memory_events": [event_view(event) for event in saved]}


@router.post("/troubleshooting/start", status_code=201)
def start(body: Start, db: Db, user: Actor):
    report = access.incident(db, user, body.incident_id)
    if report.status == "resolved":
        raise HTTPException(409, "Report a new incident to troubleshoot a recurring symptom.")
    details = db.get(IncidentDetails, report.id)
    if user.role == "student" and details and details.details.get("category") == "Safety":
        raise HTTPException(403, "Safety reports require a technician.")
    asset = access.equipment(db, user, report.equipment_id)
    setup = setups.for_incident(db, report)
    workflow = planner.plan(report, asset, user, body.memory_enabled, db=db, setup=setup)
    row = TroubleshootingSession(incident_id=report.id, user_id=user.id, memory_enabled=body.memory_enabled,
                                 workflow=workflow.model_dump(mode="json"))
    db.add(row)
    db.commit()
    return session_view(db, row, user, report)


@router.post("/troubleshooting/compare")
def compare(body: Compare, db: Db, user: Actor):
    report = access.incident(db, user, body.incident_id)
    asset = access.equipment(db, user, report.equipment_id)
    off, on = planner.comparison(report, asset, user, db=db, setup=setups.for_incident(db, report))
    return {"off": off, "on": on, "changed": [step.id for step in off.steps] != [step.id for step in on.steps]}


@router.get("/troubleshooting/{session_id}")
def detail(session_id: str, db: Db, user: Actor):
    row, report = access.session(db, user, session_id)
    return session_view(db, row, user, report)


@router.post("/troubleshooting/{session_id}/outcomes")
def record(session_id: str, body: OutcomeInput, db: Db, user: Actor):
    row, report = access.session(db, user, session_id)
    if row.user_id != user.id:
        raise HTTPException(403, "Only the troubleshooting session owner may record its steps.")
    if row.state != "active" or report.status == "resolved":
        raise HTTPException(409, "This workflow is closed.")
    setup = setups.for_incident(db, report)
    if setups.session_changed(row.workflow, setup):
        raise HTTPException(409, setups.SETUP_CHANGED)
    step = next((step for step in row.workflow["steps"] if step["id"] == body.action_id), None)
    if step is None:
        raise HTTPException(409, "This step is no longer available.")
    if step["requires_technician"] and user.role == "student" and body.result in {"worked", "failed"}:
        raise HTTPException(403, "A technician must perform this step.")
    asset = access.equipment(db, user, report.equipment_id)
    outcome = TroubleshootingOutcome(session_id=row.id, action_id=body.action_id, action=step["title"],
                                     result=body.result, feedback=body.feedback,
                                     verification="user_confirmed" if user.role == "student" else "technician_verified")
    db.add(outcome)
    try:
        db.flush()
    except IntegrityError as exc:
        raise HTTPException(409, "This action already has an outcome.") from exc
    setups.record(db, outcome, setup)
    saved = events.queue(db, report, outcome, body.share_technical_outcome, private=body.save_private)
    remaining = [item for item in row.workflow["steps"] if item["id"] != body.action_id]
    if body.result == "worked":
        report.status, report.resolved_at = "resolved", utcnow()
        db.execute(update(TroubleshootingSession).where(TroubleshootingSession.incident_id == report.id,
                   TroubleshootingSession.state == "active").values(state="completed", completed_at=utcnow()))
    elif body.result == "technician" or not remaining:
        report.status, row.state, row.completed_at = "escalated", "escalated", utcnow()
    row.workflow = {**row.workflow, "steps": remaining, "escalation_required": not remaining or
                    all(item["requires_technician"] for item in remaining)}
    db.commit()
    for event in saved:
        events.publish(db, event, user, asset, report, outcome)
    return session_view(db, row, user, report)


@router.post("/maintenance/{incident_id}/repair")
def repair(incident_id: str, body: RepairInput, db: Db, user: Actor):
    require(user, "technician", "admin")
    report = access.incident(db, user, incident_id)
    if report.status == "resolved":
        raise HTTPException(409, "This incident is already resolved.")
    if body.action_id not in planner.baseline(report):
        raise HTTPException(422, "Choose an approved action for this incident.")
    asset = access.equipment(db, user, report.equipment_id)
    setup = setups.for_incident(db, report)
    if body.setup_version is not None and body.setup_version != (setup.version if setup else 0):
        raise HTTPException(409, setups.SETUP_CHANGED)
    workflow = planner.plan(report, asset, user, True, db=db, setup=setup)
    row = TroubleshootingSession(incident_id=report.id, user_id=user.id, memory_enabled=True, state="completed",
                                 completed_at=utcnow(), workflow=workflow.model_dump(mode="json"))
    db.add(row)
    db.flush()
    outcome = TroubleshootingOutcome(session_id=row.id, action_id=body.action_id,
                                     action=planner.ACTIONS[body.action_id].title, result=body.result,
                                     feedback=body.feedback, verification="technician_verified")
    db.add(outcome)
    db.flush()
    setups.record(db, outcome, setup)
    saved = events.queue(db, report, outcome, body.share_technical_outcome, body.publish_to_lab)
    if body.result == "worked":
        report.status, report.resolved_at = "resolved", utcnow()
        db.execute(update(TroubleshootingSession).where(TroubleshootingSession.incident_id == report.id,
                   TroubleshootingSession.state == "active").values(state="completed", completed_at=utcnow()))
    db.commit()
    for event in saved:
        events.publish(db, event, user, asset, report, outcome)
    return session_view(db, row, user, report)

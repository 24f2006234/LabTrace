from datetime import UTC

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from ..models import Incident, MemoryEvent, OutcomeSetup, SoftwareSetup, TroubleshootingOutcome
from ..schemas import Observation, SoftwareSetupView


SETUP_CHANGED = "The workstation software setup has changed. Start a new workflow to use the current setup."


def current(db, equipment_id):
    return db.scalar(select(SoftwareSetup).where(SoftwareSetup.equipment_id == equipment_id)
                     .order_by(SoftwareSetup.version.desc()).limit(1))


def for_incident(db, incident):
    return current(db, incident.equipment_id) if incident.category == "software" else None


def as_utc(value):
    return value.astimezone(UTC) if value.tzinfo else value.replace(tzinfo=UTC)


def view(setup):
    if setup is None:
        return None
    return SoftwareSetupView(version=setup.version, environment=setup.environment, python_version=setup.python_version,
                             packages=setup.packages, verified_at=as_utc(setup.verified_at))


def save(db, asset, body):
    setup = current(db, asset.id)
    version = setup.version if setup else 0
    if version != body.expected_version:
        raise HTTPException(409, "The software setup changed while you were editing it. Reload it and try again.")
    packages = sorted(set(body.packages), key=lambda package: (package.casefold(), package))
    fields = {"environment": body.environment, "python_version": body.python_version, "packages": packages}
    if setup and all(getattr(setup, key) == value for key, value in fields.items()):
        return setup
    setup = SoftwareSetup(equipment_id=asset.id, version=version + 1, **fields)
    db.add(setup)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "The software setup changed while you were editing it. Reload it and try again.") from exc
    return setup


def session_changed(workflow, setup):
    recorded = workflow.get("software_setup")
    return (recorded["version"] if recorded else None) != (setup.version if setup else None)


def record(db, outcome, setup):
    if setup and outcome.result in {"worked", "failed"}:
        db.add(OutcomeSetup(outcome_id=outcome.id, setup_id=setup.id))


def observations(db, incident, setup, actions):
    """Look up shared records using the workstation and incident already authorised by the router."""
    rows = db.execute(select(TroubleshootingOutcome, SoftwareSetup)
                      .join(MemoryEvent, MemoryEvent.outcome_id == TroubleshootingOutcome.id)
                      .join(Incident, Incident.id == MemoryEvent.incident_id)
                      .outerjoin(OutcomeSetup, OutcomeSetup.outcome_id == TroubleshootingOutcome.id)
                      .outerjoin(SoftwareSetup, SoftwareSetup.id == OutcomeSetup.setup_id)
                      .where(MemoryEvent.equipment_id == setup.equipment_id, MemoryEvent.scope == "equipment",
                             MemoryEvent.status != "deleted", Incident.category == incident.category,
                             TroubleshootingOutcome.action_id.in_(actions),
                             TroubleshootingOutcome.result.in_(("worked", "failed")),
                             TroubleshootingOutcome.verification.in_(("user_confirmed", "technician_verified")))
                      .order_by(TroubleshootingOutcome.created_at.desc(), TroubleshootingOutcome.id.desc()))
    applicable = {}
    previous = {}
    for outcome, recorded_setup in rows:
        matches = recorded_setup is not None and recorded_setup.id == setup.id
        bucket = applicable if matches else previous
        if outcome.action_id in bucket or (not matches and outcome.result != "worked"):
            continue
        result = "worked" if outcome.result == "worked" else "did not work"
        context = "on this software setup" if matches else "in an earlier report"
        bucket[outcome.action_id] = Observation(
            action_id=outcome.action_id, result=outcome.result,
            observation=f"{outcome.action} previously {result} {context}.", source="equipment_memory",
            verification=outcome.verification, outcome_id=outcome.id,
            recorded_at=as_utc(outcome.created_at),
            setup_version=recorded_setup.version if recorded_setup else None,
            environment=recorded_setup.environment if recorded_setup else None,
        )
    return applicable, [item for action, item in previous.items() if action not in applicable]

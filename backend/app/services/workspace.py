from fastapi import HTTPException
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from ..auth import enabled, passwords, public_user, require
from ..models import (AccountSettings, Activity, ArchivedAsset, Equipment, Incident, IncidentDetails,
                      Laboratory, LabLayout, LoginSession, MemoryEvent, TroubleshootingOutcome,
                      TroubleshootingSession, User, WorkOrder)
from . import access


def commit(db):
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "Duplicate or conflicting record.") from exc


def settings_for(db, user):
    row = db.get(AccountSettings, user.id)
    if row is None:
        row = AccountSettings(user_id=user.id)
        db.add(row)
        db.flush()
    return row


def member(db, actor, key):
    return access.matching(db, select(User).where(User.organisation_id == actor.organisation_id), User, key)


def technician(db, actor, key, supervisor=False):
    person = member(db, actor, key)
    if not enabled(db, person) or not (person.role == "technician" or
                                       (person.role == "admin" and (supervisor or person.id == actor.id))):
        raise HTTPException(422, "Choose an active technician.")
    return person


def active_lab(db, actor, key):
    lab = access.matching(db, access.labs(db, actor), Laboratory, key)
    layout = db.get(LabLayout, key)
    if layout and layout.archived:
        raise HTTPException(409, "This laboratory was archived.")
    return lab


def active_asset(db, actor, key):
    asset = access.equipment(db, actor, key)
    if db.get(ArchivedAsset, key):
        raise HTTPException(409, "This device was archived.")
    return asset


def account(db, actor, body, key=None):
    require(actor, "admin")
    if body.lab_id:
        active_lab(db, actor, body.lab_id)
    if key:
        person = member(db, actor, key)
        if key == actor.id and (not body.active or body.role != actor.role):
            raise HTTPException(409, "Cannot disable or change your own role.")
        if person.role != body.role or not body.active:
            db.execute(delete(LoginSession).where(LoginSession.user_id == key))
    else:
        secret = (body.password or "").strip()
        if len(secret) < 8:
            raise HTTPException(422, "An initial password of at least eight characters is required.")
        person = User(organisation_id=actor.organisation_id, password_hash=passwords.hash(secret))
        db.add(person)
    person.name, person.username, person.role = body.name, body.username.lower(), body.role
    try:
        db.flush()
    except IntegrityError as exc:
        raise HTTPException(409, "Username already registered.") from exc
    prefs = settings_for(db, person)
    prefs.active, prefs.lab_id = body.active, body.lab_id
    commit(db)
    return public_user(person)


def laboratory(db, actor, body, key=None):
    require(actor, "admin")
    if body.supervisor:
        technician(db, actor, body.supervisor, supervisor=True)
    if key:
        lab = active_lab(db, actor, key)
        if body.archived:
            others = access.labs(db, actor).where(Laboratory.id != key, Laboratory.id.not_in(
                select(LabLayout.lab_id).where(LabLayout.archived)))
            devices = select(Equipment).where(Equipment.laboratory_id == key,
                                               Equipment.id.not_in(select(ArchivedAsset.equipment_id)))
            if db.scalar(others) is None or db.scalar(devices):
                raise HTTPException(409, "Keep one active laboratory and move active devices first.")
    else:
        lab = Laboratory(organisation_id=actor.organisation_id, floor="", description="", name=body.name,
                         building=body.location)
        db.add(lab)
        db.flush()
    lab.name = body.name
    if body.location != " · ".join(filter(None, (lab.building, lab.floor))):
        lab.building, lab.floor = body.location, ""
    db.merge(LabLayout(lab_id=lab.id, cols=body.cols, supervisor=body.supervisor, archived=body.archived))
    commit(db)
    return {"id": lab.id}


def edit_asset(db, actor, key, body):
    require(actor, "admin")
    asset = active_asset(db, actor, key)
    active_lab(db, actor, body.laboratory_id)
    if body.archived:
        pending = select(WorkOrder).where(WorkOrder.equipment_id == key,
                                          WorkOrder.status.in_(["Scheduled", "In progress"]))
        if db.scalar(select(Incident).where(Incident.equipment_id == key, Incident.status != "resolved")) or db.scalar(pending):
            raise HTTPException(409, "Finish pending work before archiving.")
        db.add(ArchivedAsset(equipment_id=key))
    else:
        asset.name, asset.status, asset.equipment_type = body.name, body.status, body.equipment_type
        asset.laboratory_id = body.laboratory_id
        if body.description is not None:
            asset.specifications = {**asset.specifications, "Description": body.description}
    commit(db)
    return access.asset_view(asset)


def update_report(db, actor, key, body):
    report = access.incident(db, actor, key)
    fields = body.model_fields_set
    changes = []
    if fields & {"status", "severity", "technician_id"}:
        require(actor, "technician", "admin")
        if report.status == "resolved":
            raise HTTPException(409, "The incident is resolved.")
        meta = db.get(IncidentDetails, key)
        if not meta:
            meta = IncidentDetails(incident_id=key, details={})
            db.add(meta)
        if "technician_id" in fields:
            person = technician(db, actor, body.technician_id) if body.technician_id else None
            meta.technician_id = person.id if person else None
            changes.append("Assigned to " + person.name if person else "Unassigned")
        if body.status:
            report.status = body.status
            changes.append(body.status.replace("_", " ").title())
        if body.severity:
            report.severity = "high" if body.severity == "critical" else body.severity
            meta.details = {**meta.details, "critical": body.severity == "critical"}
            changes.append("Severity · " + body.severity)
    if body.comment:
        changes.append(body.comment)
    if body.evidence:
        changes.append("Additional evidence supplied for review")
    if not changes:
        raise HTTPException(422, "Choose an update.")
    db.add(Activity(incident_id=key, user_id=actor.id, text=" · ".join(changes),
                    evidence=body.evidence.model_dump() if body.evidence else None))
    commit(db)
    return access.incident_view(report)


def save_job(db, actor, body, key=None):
    require(actor, "technician", "admin")
    asset = active_asset(db, actor, body.equipment_id)
    technician(db, actor, body.technician_id)
    if body.status in ("Verified", "Completed") and not body.note.strip():
        raise HTTPException(422, "Enter inspection findings.")
    previous = None
    if key:
        job = access.matching(db, select(WorkOrder).where(WorkOrder.equipment_id == asset.id), WorkOrder, key)
        previous = job.status
    else:
        job = WorkOrder(equipment_id=asset.id)
        db.add(job)
    job.technician_id, job.date = body.technician_id, body.date.isoformat()
    job.status, job.note = body.status, body.note.strip()
    if job.status == "In progress":
        asset.status = "maintenance"
    elif previous == "In progress" and asset.status == "maintenance" and not db.scalar(select(WorkOrder).where(
            WorkOrder.equipment_id == asset.id, WorkOrder.status == "In progress")):
        pending = db.scalar(select(Incident).where(Incident.equipment_id == asset.id, Incident.status != "resolved"))
        asset.status = "attention" if pending else "operational"
    commit(db)
    return {"id": job.id}


def workspace(db, actor):
    # Supplement the original catalog with scoped data used by the multi-page console.
    people = select(User).where(User.organisation_id == actor.organisation_id)
    if actor.role == "student":
        people = people.where((User.id == actor.id) | (User.role != "student"))
    users = []
    for person, prefs in db.execute(people.outerjoin(AccountSettings).add_columns(AccountSettings)):
        item = public_user(person)
        if actor.role != "admin" and person.id != actor.id:
            item["username"] = ""
        users.append({**item, "active": prefs.active if prefs else True, "lab_id": prefs.lab_id if prefs else None})
    own = db.get(AccountSettings, actor.id)
    assets = access.assets(db, actor).with_only_columns(Equipment.id)
    reports = access.incidents(db, actor).with_only_columns(Incident.id)
    sessions = select(TroubleshootingSession).where(TroubleshootingSession.incident_id.in_(reports))
    if actor.role == "student":
        sessions = sessions.where(TroubleshootingSession.user_id == actor.id)
    attempts = (select(TroubleshootingOutcome, TroubleshootingSession.incident_id)
                .join(TroubleshootingSession).where(TroubleshootingSession.id.in_(
                    sessions.with_only_columns(TroubleshootingSession.id))).order_by(TroubleshootingOutcome.created_at))
    shared = select(MemoryEvent.outcome_id).where(MemoryEvent.scope == "equipment")
    shared_ids = set(db.scalars(shared.where(MemoryEvent.equipment_id.in_(assets))))
    return {
        "users": users, "preferences": access.export(own, "mute", "private", "read_ids") if own else {},
        "layouts": list(db.scalars(select(LabLayout).where(LabLayout.lab_id.in_(
            access.labs(db, actor).with_only_columns(Laboratory.id))))),
        "archived": sorted(access.archived_assets(db, actor)),
        "jobs": list(db.scalars(select(WorkOrder).where(WorkOrder.equipment_id.in_(assets)))) if actor.role != "student" else [],
        "details": list(db.scalars(select(IncidentDetails).where(IncidentDetails.incident_id.in_(reports)))),
        "activities": list(db.scalars(select(Activity).where(Activity.incident_id.in_(reports)))),
        "sessions": [{**access.export(row, "id", "state", "incident_id", "created_at", "memory_enabled"),
                      "equipment_successes": [
                          item["action_id"] for item in row.workflow.get("relevant_observations", [])
                          if row.memory_enabled and item.get("source") == "equipment_memory"
                          and item.get("result") == "worked" and item.get("action_id")
                      ],
                      "mine": row.user_id == actor.id} for row in db.scalars(
                          sessions.order_by(TroubleshootingSession.created_at.desc()))],
        "attempts": [{**access.outcome_view(row), "incident_id": incident_id, "session_id": row.session_id,
                      "feedback": row.feedback,
                      "shared": row.id in shared_ids} for row, incident_id in db.execute(attempts)],
    }

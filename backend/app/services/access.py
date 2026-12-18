from fastapi import HTTPException
from sqlalchemy import select

from ..models import ArchivedAsset, Equipment, Incident, Laboratory, TroubleshootingSession


def labs(db, user):
    return select(Laboratory).where(Laboratory.organisation_id == user.organisation_id)


def assets(db, user):
    return select(Equipment).join(Laboratory).where(Laboratory.organisation_id == user.organisation_id)


def archived_assets(db, user):
    return set(db.scalars(select(ArchivedAsset.equipment_id).where(
        ArchivedAsset.equipment_id.in_(assets(db, user).with_only_columns(Equipment.id)))))


def incidents(db, user, *, personal=True):
    query = select(Incident).join(Equipment).join(Laboratory).where(Laboratory.organisation_id == user.organisation_id)
    if personal and user.role == "student":
        query = query.where(Incident.user_id == user.id)
    return query


def matching(db, query, model, identifier):
    record = db.scalar(query.where(model.id == identifier))
    if record is None:
        raise HTTPException(404, "Record not found.")
    return record


def equipment(db, user, identifier):
    return matching(db, assets(db, user), Equipment, identifier)


def incident(db, user, identifier):
    return matching(db, incidents(db, user), Incident, identifier)


def session(db, user, identifier):
    record = db.get(TroubleshootingSession, identifier)
    if record is None:
        raise HTTPException(404, "Session not found.")
    linked = incident(db, user, record.incident_id)
    if record.user_id != user.id and user.role == "student":
        raise HTTPException(404, "Session not found.")
    return record, linked


def export(record, *fields):
    return {field: getattr(record, field) for field in fields}


def asset_view(record):
    return export(record, "id", "laboratory_id", "asset_code", "name", "equipment_type", "manufacturer",
                  "model", "operating_system", "specifications", "status", "position")


def incident_view(record):
    return export(record, "id", "user_id", "equipment_id", "symptoms", "category", "severity", "status", "created_at", "resolved_at")


def outcome_view(record):
    return export(record, "id", "action_id", "action", "result", "verification", "created_at")

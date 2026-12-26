from collections import Counter
from typing import Annotated

from fastapi import APIRouter, Cookie, Header, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from ..auth import Actor, COOKIE, DUMMY_HASH, Db, enabled, passwords, public_user, require, sign_in, token_hash
from ..config import settings
from ..models import Equipment, Incident, IncidentDetails, Laboratory, LoginSession, MemoryEvent, TroubleshootingOutcome, TroubleshootingSession, User, utcnow
from ..schemas import (
    AccountRole, EquipmentInput, HealthUpdate, IncidentInput, Login, Registration, SoftwareSetupInput, SoftwareSetupView,
)
from ..services import access, cloudflare_access, registration, setups, workspace

router = APIRouter()


@router.get("/auth/options")
def options():
    return {"cloudflare": cloudflare_access.configured(), "signup": settings().self_signup}


@router.post("/auth/register", status_code=201)
def register(body: Registration, db: Db, request: Request):
    return registration.register(db, body, request.client.host if request.client else "unknown")


@router.get("/auth/cloudflare")
def cloudflare_login(db: Db, cf_access_jwt_assertion: Annotated[str | None, Header()] = None,
                     role: AccountRole | None = None):
    user, expires = cloudflare_access.identify(db, cf_access_jwt_assertion)
    response = RedirectResponse("/dashboard?live", status_code=303, headers={"Cache-Control": "no-store"})
    sign_in(db, user, response, expires, role=role)
    response.set_cookie("lt_access", "1", secure=True, samesite="lax", max_age=28800)
    return response


@router.post("/auth/login")
def login(body: Login, db: Db, response: Response):
    user = db.scalar(select(User).where(User.username == body.username.lower()))
    valid = passwords.verify(body.password, user.password_hash if user else DUMMY_HASH)
    if not user or not valid:
        raise HTTPException(401, "Incorrect username or password.")
    if not enabled(db, user):
        raise HTTPException(401, "This account isn't active yet. An administrator needs to approve it.")
    sign_in(db, user, response, role=body.role)
    response.delete_cookie("lt_access")
    return public_user(user)


@router.post("/auth/logout", status_code=204)
def logout(db: Db, response: Response, labtrace_session: Annotated[str | None, Cookie()] = None):
    record = db.get(LoginSession, token_hash(labtrace_session)) if labtrace_session else None
    if record:
        db.delete(record)
        db.commit()
    response.delete_cookie(COOKIE, path="/api", samesite="strict")
    response.delete_cookie("lt_access")


@router.get("/auth/me")
def me(user: Actor):
    return public_user(user)


@router.get("/laboratories")
def list_labs(db: Db, user: Actor):
    return [access.export(lab, "id", "name", "building", "floor", "description")
            for lab in db.scalars(access.labs(db, user).order_by(Laboratory.name))]


@router.get("/equipment")
def list_assets(db: Db, user: Actor, lab_id: str | None = None):
    query = access.assets(db, user)
    if lab_id:
        query = query.where(Equipment.laboratory_id == lab_id)
    return [access.asset_view(asset) for asset in db.scalars(query.order_by(Equipment.asset_code))]


@router.get("/laboratories/{lab_id}/equipment")
def lab_assets(lab_id: str, db: Db, user: Actor):
    access.matching(db, access.labs(db, user), Laboratory, lab_id)
    return list_assets(db, user, lab_id)


@router.get("/equipment/{asset_id}")
def asset_detail(asset_id: str, db: Db, user: Actor):
    asset = access.equipment(db, user, asset_id)
    reports = list(db.scalars(access.incidents(db, user).where(Incident.equipment_id == asset_id)
                              .order_by(Incident.created_at.desc()).limit(30)))
    outcomes = db.scalars(select(TroubleshootingOutcome).join(TroubleshootingSession)
                          .where(TroubleshootingSession.incident_id.in_([item.id for item in reports]))
                          .order_by(TroubleshootingOutcome.created_at.desc()).limit(20))
    return {**access.asset_view(asset), "incidents": [access.incident_view(report) for report in reports],
            "outcomes": [access.outcome_view(outcome) for outcome in outcomes]}


@router.post("/laboratories/{lab_id}/equipment", status_code=201)
def create_equipment(lab_id: str, body: EquipmentInput, db: Db, user: Actor):
    require(user, "admin")
    workspace.active_lab(db, user, lab_id)
    asset = Equipment(laboratory_id=lab_id, **body.model_dump())
    db.add(asset)
    try:
        db.commit()
    except IntegrityError as exc:
        raise HTTPException(409, "This asset code already exists in the laboratory.") from exc
    return access.asset_view(asset)


@router.patch("/equipment/{asset_id}/status")
def set_health(asset_id: str, body: HealthUpdate, db: Db, user: Actor):
    require(user, "technician", "admin")
    asset = workspace.active_asset(db, user, asset_id)
    asset.status = body.status
    db.commit()
    return access.asset_view(asset)


@router.get("/equipment/{asset_id}/software-setup", response_model=SoftwareSetupView | None)
def software_setup(asset_id: str, db: Db, user: Actor):
    asset = access.equipment(db, user, asset_id)
    return setups.view(setups.current(db, asset.id))


@router.patch("/equipment/{asset_id}/software-setup", response_model=SoftwareSetupView)
def update_software_setup(asset_id: str, body: SoftwareSetupInput, db: Db, user: Actor):
    require(user, "technician", "admin")
    asset = workspace.active_asset(db, user, asset_id)
    return setups.view(setups.save(db, asset, body))


@router.get("/incidents")
def list_incidents(db: Db, user: Actor, lab_id: str | None = None, offset: int = 0):
    query = access.incidents(db, user)
    if lab_id:
        query = query.where(Equipment.laboratory_id == lab_id)
    return [access.incident_view(row) for row in db.scalars(query.order_by(Incident.created_at.desc(), Incident.id).offset(max(0, offset)).limit(100))]


@router.post("/incidents", status_code=201)
def create_incident(body: IncidentInput, db: Db, user: Actor):
    asset = workspace.active_asset(db, user, body.equipment_id)
    incident = Incident(user_id=user.id, **body.model_dump(exclude={"details"}))
    if body.details:
        if body.details.category == "Safety":
            incident.status = "escalated"
            incident.category = "other"
        if body.details.critical:
            incident.severity = "high"
        db.add(incident)
        db.flush()
        db.add(IncidentDetails(incident_id=incident.id, details=body.details.model_dump(mode="json")))
    if asset.status == "operational":
        asset.status = "attention"
    db.add(incident)
    db.commit()
    return access.incident_view(incident)


@router.get("/incidents/{incident_id}")
def incident_detail(incident_id: str, db: Db, user: Actor):
    incident = access.incident(db, user, incident_id)
    asset = access.equipment(db, user, incident.equipment_id)
    query = select(TroubleshootingSession).where(TroubleshootingSession.incident_id == incident.id)
    if user.role == "student":
        query = query.where(TroubleshootingSession.user_id == user.id)
    sessions = db.scalars(query.order_by(TroubleshootingSession.created_at.desc()))
    return {**access.incident_view(incident), "equipment": access.asset_view(asset),
            "sessions": [access.export(row, "id", "state", "created_at", "memory_enabled") for row in sessions]}


@router.post("/incidents/{incident_id}/escalate")
def escalate(incident_id: str, db: Db, user: Actor):
    incident = access.incident(db, user, incident_id)
    if incident.status == "resolved":
        raise HTTPException(409, "The incident is already resolved.")
    incident.status = "escalated"
    db.commit()
    return access.incident_view(incident)


@router.post("/incidents/{incident_id}/resolve")
def resolve(incident_id: str, db: Db, user: Actor):
    require(user, "technician", "admin")
    incident = access.incident(db, user, incident_id)
    if incident.status != "resolved":
        incident.status, incident.resolved_at = "resolved", utcnow()
        for row in db.scalars(select(TroubleshootingSession).where(
            TroubleshootingSession.incident_id == incident.id, TroubleshootingSession.state == "active"
        )):
            row.state, row.completed_at = "completed", utcnow()
        db.commit()
    return access.incident_view(incident)


@router.get("/dashboard/stats")
def dashboard(db: Db, user: Actor, lab_id: str | None = None):
    archived = access.archived_assets(db, user)
    cards = [r for r in list_assets(db, user, lab_id) if r["id"] not in archived]
    reports = list_incidents(db, user, lab_id)
    distribution = Counter(asset["status"] for asset in cards)
    statuses = access.incidents(db, user).with_only_columns(Incident.status, func.count()).group_by(Incident.status)
    if lab_id:
        statuses = statuses.where(Equipment.laboratory_id == lab_id)
    counts = dict(db.execute(statuses).all())
    query = select(MemoryEvent).where(MemoryEvent.equipment_id.in_([asset["id"] for asset in cards]), MemoryEvent.scope != "user",
                                      MemoryEvent.status.in_(["learned", "ready", "done", "processed"]))
    recent = db.scalars(query.order_by(MemoryEvent.created_at.desc()).limit(6))
    return {"total": len(cards), "distribution": dict(distribution),
            "active": sum(count for status, count in counts.items() if status != "resolved"),
            "resolved": counts.get("resolved", 0), "recent": reports[:6],
            "attention": [asset for asset in cards if asset["status"] != "operational"][:8],
            "memories": [access.export(event, "id", "equipment_id", "scope", "status", "created_at") for event in recent]}


@router.get("/maintenance/queue")
def maintenance_queue(db: Db, user: Actor, lab_id: str | None = None):
    require(user, "technician", "admin")
    reports = list_incidents(db, user, lab_id)
    verified = (select(TroubleshootingOutcome.id).join(TroubleshootingSession)
                .where(TroubleshootingSession.incident_id == Incident.id, TroubleshootingOutcome.result == "worked")
                .exists())
    recurring_query = access.incidents(db, user).with_only_columns(
        Incident.equipment_id, Incident.category, func.count()
    ).where(verified).group_by(Incident.equipment_id, Incident.category).having(func.count() > 1)
    if lab_id:
        recurring_query = recurring_query.where(Equipment.laboratory_id == lab_id)
    archived = access.archived_assets(db, user)
    open_rows = [row for row in reports if row["status"] != "resolved"]
    open_rows.sort(key=lambda row: (row["status"] != "escalated", {"high": 0, "medium": 1, "low": 2}[row["severity"]]))
    return {"incidents": open_rows,
            "equipment": [asset for asset in list_assets(db, user, lab_id) if asset["status"] != "operational" and asset["id"] not in archived],
            "recurring": [{"equipment_id": equipment, "category": category, "count": count}
                          for equipment, category, count in db.execute(recurring_query)]}

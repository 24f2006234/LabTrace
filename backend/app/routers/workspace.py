from fastapi import APIRouter

from ..auth import Actor, Db, public_user
from ..schemas import Account, AssetEdit, IncidentUpdate, Job, Layout, Profile, Receipts
from ..services import workspace as service

router = APIRouter()


@router.get("/workspace")
def workspace(db: Db, user: Actor):
    return service.workspace(db, user)


@router.patch("/profile")
def profile(body: Profile, db: Db, user: Actor):
    prefs = service.settings_for(db, user)
    user.name, user.username = body.name, body.username.lower()
    prefs.mute, prefs.private = body.mute, body.private
    service.commit(db)
    return public_user(user)


@router.post("/notifications/read", status_code=204)
def read(body: Receipts, db: Db, user: Actor):
    prefs = service.settings_for(db, user)
    prefs.read_ids = list(dict.fromkeys([*prefs.read_ids, *body.ids]))[-5000:]
    service.commit(db)


@router.post("/users", status_code=201)
def create_user(body: Account, db: Db, user: Actor):
    return service.account(db, user, body)


@router.patch("/users/{key}")
def edit_user(key: str, body: Account, db: Db, user: Actor):
    return service.account(db, user, body, key)


@router.post("/laboratories", status_code=201)
def create_lab(body: Layout, db: Db, user: Actor):
    return service.laboratory(db, user, body)


@router.patch("/laboratories/{key}")
def edit_lab(key: str, body: Layout, db: Db, user: Actor):
    return service.laboratory(db, user, body, key)


@router.patch("/equipment/{key}")
def edit_equipment(key: str, body: AssetEdit, db: Db, user: Actor):
    return service.edit_asset(db, user, key, body)


@router.patch("/incidents/{key}")
def edit_incident(key: str, body: IncidentUpdate, db: Db, user: Actor):
    return service.update_report(db, user, key, body)


@router.post("/maintenance/jobs", status_code=201)
def create_job(body: Job, db: Db, user: Actor):
    return service.save_job(db, user, body)


@router.patch("/maintenance/jobs/{key}")
def edit_job(key: str, body: Job, db: Db, user: Actor):
    return service.save_job(db, user, body, key)

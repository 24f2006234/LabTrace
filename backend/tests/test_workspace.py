from sqlalchemy import inspect, select
from sqlalchemy.orm import Session

from app.database import Base, make_engine
from app.models import User
from conftest import report, sign_in
from migrate import ADDITIONS, migrate
from seed import seed


def test_additive_migration_preserves_existing_schema(tmp_path):
    engine = make_engine(f"sqlite:///{(tmp_path / 'original.db').as_posix()}")
    original = [t for t in Base.metadata.sorted_tables if t not in {m.__table__ for m in ADDITIONS}]
    Base.metadata.create_all(engine, tables=original)
    with Session(engine) as db:
        seed(db)
        before = {t.name: db.execute(t.select()).all() for t in original}
    migrate(engine)
    migrate(engine)
    assert set(inspect(engine).get_table_names()) == set(Base.metadata.tables)
    with Session(engine) as db:
        assert before == {t.name: db.execute(t.select()).all() for t in original}
    engine.dispose()


def test_incident_extension_and_ownership(browser, test_database):
    student = sign_in(browser)
    asset, incident = report(browser)
    route = "/api/incidents/" + incident["id"]
    assert browser.patch(route, json={"status": "in_progress"}).status_code == 403
    assert browser.patch(route, json={"comment": "Test cable", "evidence": {"log": "USB disconnected"}}).is_success
    assert browser.patch(route, json={"evidence": {"image": "fake|javascript:alert()"}}).status_code == 422
    assert browser.get("/api/workspace").json()["activities"][0]["evidence"]["log"] == "USB disconnected"
    tech = sign_in(browser, "technician")
    assert browser.patch(route, json={"technician_id": student["id"]}).status_code == 422
    assert browser.patch(route, json={"technician_id": tech["id"], "severity": "critical",
                                      "status": "in_progress"}).is_success
    data = browser.get("/api/workspace").json()
    assert data["details"][0]["technician_id"] == tech["id"]
    assert data["details"][0]["details"]["critical"]
    assert browser.post(route + "/resolve").is_success
    assert browser.patch(route, json={"status": "open"}).status_code == 409
    with test_database() as db:
        owner = db.get(User, student["id"])
        db.add(User(name="Another", username="other", password_hash=owner.password_hash,
                    role="student", organisation_id=owner.organisation_id))
        db.commit()
    sign_in(browser, "other")
    data = browser.get("/api/workspace").json()
    assert not data["details"] and not data["activities"] and not data["attempts"]
    assert browser.patch(route, json={"comment": "No access"}).status_code == 404


def test_jobs_and_archiving(browser):
    sign_in(browser)
    asset = browser.get("/api/equipment").json()[0]
    assert browser.get("/api/workspace").json()["jobs"] == []
    tech = sign_in(browser, "technician")
    job = {"technician_id": tech["id"], "equipment_id": asset["id"], "date": "2026-12-01",
           "status": "In progress", "note": ""}
    row = browser.post("/api/maintenance/jobs", json=job).json()
    path = "/api/equipment/" + asset["id"]
    assert browser.get(path).json()["status"] == "maintenance"
    sign_in(browser, "admin")
    assert browser.patch(path, json={**asset, "archived": True}).status_code == 409
    saved = "/api/maintenance/jobs/" + row["id"]
    assert browser.patch(saved, json={**job, "status": "Completed"}).status_code == 422
    assert browser.patch(saved, json={**job, "status": "Completed", "note": "Verified cable"}).is_success
    assert browser.get(path).json()["status"] == "operational"
    assert browser.patch(path, json={**asset, "archived": True}).is_success
    assert asset["id"] in browser.get("/api/workspace").json()["archived"]
    assert browser.post("/api/incidents", json={"equipment_id": asset["id"], "category": "usb",
                                                "symptoms": "USB disconnected"}).status_code == 409
    sign_in(browser)
    assert browser.patch(saved, json=job).status_code == 403
    assert browser.get("/api/workspace").json()["jobs"] == []


def test_administration_and_preferences(browser, test_database):
    student = sign_in(browser)
    data = {**student, "active": True, "role": "admin"}
    assert browser.patch("/api/users/" + student["id"], json=data).status_code == 403
    assert browser.patch("/api/profile", json={**data, "private": True, "mute": True}).json()["role"] == "student"
    assert browser.post("/api/notifications/read", json={"ids": ["synthetic"]}).status_code == 204
    assert browser.get("/api/workspace").json()["preferences"] == {"read_ids": ["synthetic"], "private": True, "mute": True}
    actor = sign_in(browser, "admin")
    assert browser.patch("/api/users/" + actor["id"], json={**actor, "active": False}).status_code == 409
    user = browser.post("/api/users", json={**data, "name": "Test", "username": "fixture",
                        "password": "synthetic-pass", "role": "technician"})
    assert user.status_code == 201
    new = user.json()
    assert "password" not in new
    assert browser.patch("/api/users/" + new["id"], json={**new, "active": False}).is_success
    assert browser.post("/api/auth/login", json={"username": "fixture", "password": "synthetic-pass"}).status_code == 401
    with test_database() as db:
        person = db.scalar(select(User).where(User.username == "fixture"))
        person.organisation_id = "foreign"
        db.commit()
    assert browser.patch("/api/users/" + new["id"], json={**new, "active": True}).status_code == 404
    assert new["id"] not in [u["id"] for u in browser.get("/api/workspace").json()["users"]]


def test_catalog_and_validation(browser):
    admin = sign_in(browser, "admin")
    lab = {"name": "Fixture lab", "location": "North", "cols": 4, "supervisor": admin["id"]}
    created = browser.post("/api/laboratories", json=lab).json()["id"]
    original = browser.get("/api/equipment").json()[0]
    device = {**original, "asset_code": "LAB-TEST", "position": 1}
    route = "/api/laboratories/" + created
    new = browser.post(route + "/equipment", json=device).json()
    assert new["laboratory_id"] == created
    assert browser.patch(route, json={**lab, "archived": True}).status_code == 409
    assert browser.patch("/api/equipment/" + new["id"], json={**new, "laboratory_id": original["laboratory_id"],
                         "description": "New specification"}).json()["specifications"]["Description"] == "New specification"
    assert browser.patch(route, json={**lab, "archived": True}).is_success
    assert browser.post(route + "/equipment", json=device).status_code == 409
    assert browser.get("/api/laboratories").is_success
    assert browser.post("/api/laboratories", json=lab, headers={"origin": "https://example.invalid"}).status_code == 403



def test_incident_image_and_safety_gate(browser):
    sign_in(browser)
    asset = browser.get("/api/equipment").json()[0]
    image = ("fixture.png|data:image/png;base64,"
             "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=")
    payload = {"equipment_id": asset["id"], "symptoms": "Synthetic visible damage", "category": "other",
               "details": {"title": "Visible damage", "category": "Safety", "critical": True,
                           "start": "2026-01-01T00:00:00Z", "inputs": {"image": image}}}
    response = browser.post("/api/incidents", json=payload)
    assert response.status_code == 201
    row = response.json()
    assert row["status"] == "escalated" and row["severity"] == "high"
    assert browser.get("/api/workspace").json()["details"][0]["details"]["inputs"]["image"] == image
    start = {"incident_id": row["id"], "memory_enabled": False}
    assert browser.post("/api/troubleshooting/start", json=start).status_code == 403
    sign_in(browser, "technician")
    assert browser.post("/api/troubleshooting/start", json=start).status_code == 201


def test_scoped_context_and_correction(browser, monkeypatch):
    from app import memory

    calls = []
    monkeypatch.setattr(memory, "get_context", lambda kind, scope, question:
                        {"context": "Synthetic observation", "memories": [{"id": 123}]})
    monkeypatch.setattr(memory, "correct_memory", lambda *args: calls.append(args))
    sign_in(browser)
    key = browser.get("/api/equipment").json()[0]["id"]
    context = browser.post(f"/api/memory/equipment/{key}/query", json={"question": "USB history?"})
    assert context.json()["context"]["memories"][0]["id"] == 123
    body = {"equipment_id": key, "memory_id": 123, "text": "Confirmed rear port check",
            "confirmed_technical": True}
    assert browser.post("/api/memory/correct", json=body).status_code == 403
    sign_in(browser, "technician")
    assert browser.post("/api/memory/correct", json={**body, "confirmed_technical": False}).status_code == 422
    assert browser.post("/api/memory/correct", json=body).status_code == 204
    assert len(calls) == 1 and calls[0][0] == "equipment" and calls[0][1][1] == key

def test_workspace_preserves_equipment_recall_after_resolution(browser, monkeypatch):
    from app import memory

    def recall(scope, *_):
        return "[LabTrace usb usb_rear worked user_confirmed]" if scope == "equipment" else ""

    monkeypatch.setattr(memory, "recall", recall)
    sign_in(browser)
    for enabled in (False, True):
        _, incident = report(browser)
        start = {"incident_id": incident["id"], "memory_enabled": enabled}
        session = browser.post("/api/troubleshooting/start", json=start).json()
        response = browser.post(f"/api/troubleshooting/{session['id']}/outcomes",
                                json={"action_id": "usb_rear", "result": "worked"})
        assert response.is_success
        data = browser.get("/api/workspace").json()
        summary = next(s for s in data["sessions"] if s["id"] == session["id"])
        assert summary["equipment_successes"] == (["usb_rear"] if enabled else [])
        assert data["attempts"][-1]["session_id"] == session["id"]
        assert "workflow" not in summary

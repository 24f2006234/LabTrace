from types import SimpleNamespace

from fastapi.testclient import TestClient
from sqlalchemy import select

from app import memory
from app.main import app
from app.models import Equipment, Laboratory
from app.services import planner
from conftest import report, sign_in


def test_gemini_ranking_and_local_fallback(browser, monkeypatch):
    sign_in(browser)
    _, incident = report(browser)
    replies = iter([
        '{"ordered_action_ids":["support","usb_driver","usb_rear","usb_reconnect","usb_cable"]}',
        '{"ordered_action_ids":["unknown"]}',
        None,
    ])
    models = SimpleNamespace(generate_content=lambda **kwargs: SimpleNamespace(text=next(replies)))
    monkeypatch.setattr(planner, "gemini_client", lambda: SimpleNamespace(models=models))
    assert planner.CHECK_INSIGHTS.keys() == planner.ACTIONS.keys()
    for engine, first in [("gemini", "usb_rear"), ("local", "usb_reconnect"), ("local", "usb_reconnect")]:
        plan = browser.post("/api/troubleshooting/start", json={
            "incident_id": incident["id"], "memory_enabled": False,
        }).json()["workflow"]
        assert plan["engine"] == engine
        assert plan["steps"][0]["id"] == first
        assert plan["steps"][0]["reason"] == planner.CHECK_INSIGHTS[first]
        assert all(step["requires_technician"] for step in plan["steps"][-2:])


def test_auth_and_role_boundaries(browser):
    assert browser.get("/api/equipment").status_code == 401
    assert browser.post("/api/auth/login", json={"username": "student", "password": "wrong"}).status_code == 401
    assert sign_in(browser)["role"] == "student"
    assert browser.get("/api/auth/me").json()["role"] == "student"
    assert browser.get("/api/maintenance/queue").status_code == 403
    assert browser.post("/api/memory/correct", json={
        "equipment_id": "anything", "memory_id": 42, "text": "Synthetic correction", "confirmed_technical": True,
    }).status_code == 403
    assert browser.post("/api/auth/logout").status_code == 204
    assert browser.get("/api/auth/me").status_code == 401
    assert sign_in(browser, "technician")["role"] == "technician"
    assert browser.get("/api/maintenance/queue").status_code == 200


def test_equipment_and_incident_access(browser, test_database):
    user = sign_in(browser)
    equipment, incident = report(browser)
    assert len(browser.get("/api/equipment").json()) == 24
    assert browser.get(f"/api/equipment/{equipment['id']}").json()["incidents"][0]["id"] == incident["id"]
    assert browser.get(f"/api/incidents/{incident['id']}").status_code == 200
    assert browser.patch(f"/api/equipment/{equipment['id']}/status", json={"status": "maintenance"}).status_code == 403
    with test_database() as db:
        lab = Laboratory(organisation_id="another-organisation", name="Other", description="", building="", floor="")
        db.add(lab)
        db.flush()
        sample = db.scalar(select(Equipment).where(Equipment.id == equipment["id"]))
        foreign = Equipment(laboratory_id=lab.id, asset_code="PC-X", name="Other workstation",
                            manufacturer=sample.manufacturer, model=sample.model, operating_system=sample.operating_system,
                            equipment_type=sample.equipment_type, specifications={}, position=0, status="operational")
        db.add(foreign)
        db.commit()
        foreign_id = foreign.id
    assert browser.get(f"/api/equipment/{foreign_id}").status_code == 404
    assert browser.get(f"/api/memory/equipment/{foreign_id}").status_code == 404
    assert len(user["id"]) == 32


def test_memory_return_changes_actual_order(browser, monkeypatch):
    saved = {}
    calls = []

    def briefing(scope, identifier, cue):
        calls.append((scope, identifier, cue))
        return saved.get((scope, identifier), "")

    def remember(scope, identifier, text, *, event_id):
        saved[scope, identifier] = text
        return SimpleNamespace(id=event_id, status="reading")

    monkeypatch.setattr(memory, "recall", briefing)
    monkeypatch.setattr(memory, "remember", remember)
    sign_in(browser)
    asset, incident = report(browser)
    workflow = browser.post("/api/troubleshooting/start", json={
        "incident_id": incident["id"], "memory_enabled": False,
    }).json()
    assert not calls
    assert workflow["workflow"]["steps"][0]["id"] == "usb_reconnect"
    submitted = browser.post(f"/api/troubleshooting/{workflow['id']}/outcomes", json={
        "action_id": "usb_rear", "result": "worked", "feedback": "Private local comment", "share_technical_outcome": True,
    })
    assert submitted.status_code == 200
    assert submitted.json()["state"] == "completed"
    assert submitted.json()["memory_events"][0]["status"] == "reading"
    assert len(saved) == 1
    assert "Private local comment" not in next(iter(saved.values()))
    record = next(iter(saved))
    assert record[0] == "equipment"
    assert record[1][1] == asset["id"]
    assert browser.get(f"/api/incidents/{incident['id']}").json()["status"] == "resolved"
    with TestClient(app) as returning:
        sign_in(returning)
        _, later = report(returning)
        compared = returning.post("/api/troubleshooting/compare", json={"incident_id": later["id"]}).json()
        assert compared["changed"]
        assert compared["off"]["steps"][0]["id"] == "usb_reconnect"
        assert compared["on"]["steps"][0]["id"] == "usb_rear"
        _, other = report(returning, 8)
        isolated = returning.post("/api/troubleshooting/compare", json={"incident_id": other["id"]}).json()
        assert not isolated["changed"]
    assert len(calls) == 4


def test_failed_step_is_removed_and_service_failure_is_visible(browser, monkeypatch):
    def unavailable(*args, **kwargs):
        raise memory.MemoryUnavailable("Test service is down")

    monkeypatch.setattr(memory, "recall", unavailable)
    monkeypatch.setattr(memory, "remember", unavailable)
    sign_in(browser)
    _, incident = report(browser)
    workflow = browser.post("/api/troubleshooting/start", json={"incident_id": incident["id"]}).json()
    assert workflow["workflow"]["memory_status"] == "unavailable"
    assert workflow["workflow"]["steps"]
    update = browser.post(f"/api/troubleshooting/{workflow['id']}/outcomes", json={
        "action_id": "usb_reconnect", "result": "failed", "share_technical_outcome": True,
    }).json()
    assert update["memory_events"][0]["status"] == "retry"
    assert all(step["id"] != "usb_reconnect" for step in update["workflow"]["steps"])
    assert browser.post(f"/api/troubleshooting/{workflow['id']}/outcomes", json={
        "action_id": "usb_driver", "result": "worked",
    }).status_code == 403
    assert browser.post(f"/api/incidents/{incident['id']}/escalate").json()["status"] == "escalated"
    sign_in(browser, "technician")
    assert browser.post(f"/api/incidents/{incident['id']}/resolve").json()["status"] == "resolved"


def test_private_forget_targets_authenticated_user(browser, monkeypatch):
    actor = sign_in(browser)
    requested = []
    monkeypatch.setattr(memory, "forget", lambda kind, identifier: requested.append((kind, identifier)))
    assert browser.delete("/api/memory/me").status_code == 204
    assert requested == [("user", actor["id"])]
    assert memory.space_name("equipment", ("org42", "a1")) == "org_org42_equipment_a1"
    assert memory.space_name("lab", ("org42", "l1")) == "org_org42_lab_l1_shared"


def test_private_outcome_is_visible_only_to_its_owner(browser, monkeypatch):
    saved = {}

    def remember(scope, identifier, text, *, event_id):
        saved[scope, identifier] = text
        return SimpleNamespace(id=event_id, status="learned")

    monkeypatch.setattr(memory, "remember", remember)
    monkeypatch.setattr(memory, "recall", lambda scope, identifier, _cue: saved.get((scope, identifier), ""))
    monkeypatch.setattr(memory, "forget", lambda scope, identifier: saved.pop((scope, identifier)))
    actor = sign_in(browser)
    asset, incident = report(browser)
    started = browser.post("/api/troubleshooting/start", json={
        "incident_id": incident["id"], "memory_enabled": False,
    }).json()
    recorded = browser.post(f"/api/troubleshooting/{started['id']}/outcomes", json={
        "action_id": "usb_rear", "result": "worked", "save_private": True, "feedback": "Local note",
    })
    assert recorded.status_code == 200
    event = recorded.json()["memory_events"][0]
    assert event["scope"] == "user"
    assert list(saved) == [("user", actor["id"])]
    owner_memory = browser.get("/api/memory/me").json()
    assert "Test a rear USB port" in owner_memory["briefing"]
    assert "Local note" not in owner_memory["briefing"]
    assert browser.get(f"/api/memory/equipment/{asset['id']}").json()["events"] == []
    with TestClient(app) as staff:
        sign_in(staff, "technician")
        assert staff.get("/api/memory/me").json()["events"] == []
        assert staff.get(f"/api/troubleshooting/{started['id']}").json()["memory_events"] == []
        assert staff.post(f"/api/memory/events/{event['id']}/retry").status_code == 404
    assert browser.delete("/api/memory/me").status_code == 204
    assert browser.get("/api/memory/me").json()["events"] == []

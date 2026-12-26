from fastapi.testclient import TestClient

from app import memory
from app.main import app
from conftest import sign_in


def profile(environment, python_version, expected_version):
    return {"environment": environment, "python_version": python_version,
            "packages": ["opencv-python==4.10.0.84"], "expected_version": expected_version}


def software_report(client, asset):
    response = client.post("/api/incidents", json={"equipment_id": asset["id"], "category": "software",
        "symptoms": "Python in VS Code: ModuleNotFoundError: No module named 'cv2'"})
    assert response.status_code == 201
    return response.json()["id"]


def start(client, incident, *, enabled=False):
    response = client.post("/api/troubleshooting/start", json={"incident_id": incident, "memory_enabled": enabled})
    assert response.status_code == 201
    return response.json()["id"]


def confirm(client, session, *, share=True):
    return client.post(f"/api/troubleshooting/{session}/outcomes", json={"action_id": "python_interpreter",
        "result": "worked", "share_technical_outcome": share, "feedback": "Private notes stay in the incident"})


def compare(client, incident):
    response = client.post("/api/troubleshooting/compare", json={"incident_id": incident})
    assert response.status_code == 200
    return response.json()


def test_workstation_setup_change_excludes_old_fix_and_allows_reverification(browser, monkeypatch):
    def offline(*args, **kwargs):
        raise memory.MemoryUnavailable("Offline test")

    def unexpected_recall(*args, **kwargs):
        raise AssertionError("Versioned software ranking must not use unversioned provider evidence")

    monkeypatch.setattr(memory, "remember", offline)
    monkeypatch.setattr(memory, "recall", unexpected_recall)
    sign_in(browser)
    asset = browser.get("/api/equipment").json()[2]
    path = f"/api/equipment/{asset['id']}/software-setup"
    original = profile("lab-cv-v1", "3.11", 0)
    assert browser.get(path).json() is None
    assert browser.patch(path, json=original).status_code == 403

    with TestClient(app) as staff, TestClient(app) as returning:
        sign_in(staff, "admin")
        assert staff.post("/api/users", json={"name": "Student B", "username": "student_b", "role": "student",
            "active": True, "password": "LabTrace-Demo2026!"}).status_code == 201
        sign_in(returning, "student_b")
        sign_in(staff, "technician")
        created = staff.patch(path, json=original)
        assert created.status_code == 200
        assert created.json()["version"] == 1
        assert returning.get(path).json() == created.json()
        assert staff.patch(path, json={**original, "expected_version": 1}).json() == created.json()

        saved = confirm(browser, start(browser, software_report(browser, asset)))
        assert saved.status_code == 200
        assert saved.json()["memory_events"][0]["status"] == "retry"
        second_incident = software_report(returning, asset)
        comparison = compare(returning, second_incident)
        assert comparison["off"]["steps"][0]["id"] == "software_restart"
        assert comparison["off"]["relevant_observations"] == []
        assert comparison["on"]["steps"][0]["id"] == "python_interpreter"
        current = comparison["on"]["relevant_observations"][0]
        assert current["setup_version"] == 1
        assert current["environment"] == "lab-cv-v1"
        assert current["outcome_id"] == saved.json()["outcomes"][0]["id"]
        assert current["verification"] == "user_confirmed"
        assert "Private notes" not in str(comparison)
        older_session = start(returning, second_incident, enabled=True)

        assert staff.patch(path, json=profile("lab-cv-v2", "3.12", 0)).status_code == 409
        changed = staff.patch(path, json=profile("lab-cv-v2", "3.12", 1))
        assert changed.status_code == 200
        assert changed.json()["version"] == 2
        assert returning.get(f"/api/troubleshooting/{older_session}").json()["setup_changed"]
        assert confirm(returning, older_session).status_code == 409

        comparison = compare(returning, second_incident)
        assert not comparison["changed"]
        assert comparison["off"]["outdated_observations"] == []
        assert comparison["on"]["relevant_observations"] == []
        assert comparison["on"]["outdated_observations"] == [
            {**current, "observation": "Select the project interpreter previously worked in an earlier report."}
        ]
        interpreter = next(s for s in comparison["on"]["steps"] if s["id"] == "python_interpreter")
        assert interpreter["source"] == "current_issue"
        assert "lab-cv-v2" in interpreter["description"]
        assert "lab-cv-v1" not in interpreter["description"]

        response = confirm(returning, start(returning, second_incident))
        assert response.status_code == 200
        refreshed = compare(browser, software_report(browser, asset))["on"]
        assert refreshed["relevant_observations"][0]["setup_version"] == 2
        assert not refreshed["outdated_observations"]


def test_software_history_preserves_consent_and_workstation_scope(browser, monkeypatch):
    def offline(*args, **kwargs):
        raise memory.MemoryUnavailable("Offline test")

    monkeypatch.setattr(memory, "remember", offline)
    sign_in(browser)
    first, other = browser.get("/api/equipment").json()[2:4]
    assert confirm(browser, start(browser, software_report(browser, first))).status_code == 200
    assert confirm(browser, start(browser, software_report(browser, other)), share=False).status_code == 200
    with TestClient(app) as staff:
        sign_in(staff, "admin")
        for asset in (first, other):
            path = f"/api/equipment/{asset['id']}/software-setup"
            assert staff.patch(path, json=profile("lab-cv-v1", "3.11", 0)).status_code == 200

    comparison = compare(browser, software_report(browser, first))["on"]
    assert not comparison["relevant_observations"]
    assert comparison["outdated_observations"][0]["setup_version"] is None
    comparison = compare(browser, software_report(browser, other))["on"]
    assert not comparison["relevant_observations"]
    assert not comparison["outdated_observations"]

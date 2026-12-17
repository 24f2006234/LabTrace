import os
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app import memory
from app.config import settings
from app.main import app
from conftest import report, sign_in


@pytest.mark.skipif(os.getenv("LABTRACE_LIVE_GENIFFY") != "1", reason="Opt-in live Geniffy test")
def test_live_round_trip():
    if not settings().geniffy_api_key.get_secret_value().strip():
        pytest.skip("No backend Geniffy API key")
    identifier = f"labtrace_test_{uuid4().hex}"
    cue = "What stopped the fictional USB device disconnecting during upload?"
    source = None
    try:
        source = memory.remember("user", identifier,
            "On fictional workstation PC-TEST, testing a rear USB port stopped USB disconnects during upload. "
            "This was confirmed in a synthetic test. [LabTrace usb usb_rear worked user_confirmed]")
        memory.wait_for_source("user", identifier, source.id)
        briefing = memory.recall("user", identifier, cue)
        assert "rear usb port" in briefing.lower()
    finally:
        if source is not None:
            memory.forget("user", identifier)


@pytest.mark.skipif(os.getenv("LABTRACE_LIVE_GENIFFY") != "1", reason="Opt-in live Geniffy test")
def test_live_product_return(browser, test_database):
    if not settings().geniffy_api_key.get_secret_value().strip():
        pytest.skip("No backend Geniffy API key")
    from sqlalchemy import select
    from app.models import User

    user = sign_in(browser)
    asset, first = report(browser)
    with test_database() as db:
        org_id = db.scalar(select(User.organisation_id).where(User.username == "student"))
    scope_id = (org_id, asset["id"])
    run = browser.post("/api/troubleshooting/start", json={"incident_id": first["id"], "memory_enabled": False}).json()
    try:
        saved = browser.post(f"/api/troubleshooting/{run['id']}/outcomes", json={
            "action_id": "usb_rear", "result": "worked", "share_technical_outcome": True, "save_private": True,
        })
        assert saved.status_code == 200
        sources = {event["scope"]: event["source_id"] for event in saved.json()["memory_events"]}
        source_id = sources["equipment"]
        assert source_id
        assert memory.wait_for_source("equipment", scope_id, source_id).status == "learned"
        assert sources["user"]
        assert memory.wait_for_source("user", user["id"], sources["user"]).status == "learned"
        with TestClient(app) as returning:
            sign_in(returning)
            private = returning.get("/api/memory/me").json()
            assert "rear usb port" in private["briefing"].lower()
            _, second = report(returning)
            comparison = returning.post("/api/troubleshooting/compare", json={"incident_id": second["id"]}).json()
            assert comparison["off"]["steps"][0]["id"] == "usb_reconnect"
            assert comparison["on"]["memory_status"] == "retrieved"
            assert comparison["on"]["steps"][0]["id"] == "usb_rear", memory.recall(
                "equipment", scope_id, "USB disconnects during upload and a rear USB port"
            )
            assert comparison["changed"]
            assert comparison["on"]["relevant_observations"]
    finally:
        try:
            memory.forget("equipment", scope_id)
        finally:
            memory.forget("user", user["id"])

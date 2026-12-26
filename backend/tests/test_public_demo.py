from types import SimpleNamespace

from app import memory
from app.services import planner, public_demo


def test_public_demo_uses_fixed_evidence_and_shares_results(browser, monkeypatch):
    clock = [1000]
    monkeypatch.setattr(public_demo, "time", lambda: clock[0])
    stored, rankings = {}, []

    def remember(scope, key, content, *, event_id):
        assert scope == "equipment" and key == ("public_demo", event_id)
        assert "private" not in content
        stored[key] = content

    def order(incident, asset, available, briefs, progress):
        assert asset.asset_code == "PC-07"
        rankings.append(briefs)
        return available

    monkeypatch.setattr(memory, "remember", remember)
    monkeypatch.setattr(memory, "recall", lambda scope, key, cue: stored[key])
    monkeypatch.setattr(planner, "gemini_order", order)
    url = "/api/demo/pc07"
    assert browser.post(url, json={"symptoms": "private"}).json()["retry"]
    assert browser.post(url).json()["retry"]
    assert not rankings
    clock[0] += 15
    result = browser.post(url).json()
    assert not result["cached"]
    assert result["off"]["steps"][0]["id"] == "usb_reconnect"
    assert result["on"]["steps"][0]["id"] == "usb_rear"
    assert result["on"]["engine"] == result["off"]["engine"] == "gemini"
    assert browser.post(url).json()["cached"]
    assert len(rankings) == 2 and not rankings[0] and rankings[1]
    assert len(stored) == 1
    clock[0] += public_demo.CACHE_SECONDS + 1
    monkeypatch.setattr(planner, "gemini_order", lambda *args: None)
    assert browser.post(url).status_code == 503
    assert browser.post(url).json()["cached"]


def test_no_simulated_provider_success(browser, monkeypatch):
    def unavailable(*args, **kwargs):
        raise memory.MemoryUnavailable()

    monkeypatch.setattr(memory, "remember", unavailable)
    assert browser.post("/api/demo/pc07").status_code == 503
    assert browser.post("/api/demo/pc07").json()["retry"]

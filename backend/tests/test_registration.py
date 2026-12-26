import pytest

from app.config import settings
from app.services import registration
from conftest import sign_in

NEW = {"name": "Synthetic Learner", "username": "Learner.One", "password": "synthetic-pass-123"}


@pytest.fixture(autouse=True)
def fresh_limits():
    registration.attempts.clear()
    yield
    registration.attempts.clear()


def test_signup_waits_for_admin_approval(browser):
    assert browser.get("/api/auth/options").json()["signup"] == "approval"
    created = browser.post("/api/auth/register", json=NEW)
    assert created.status_code == 201
    assert created.json() == {"status": "pending"}
    login = {"username": "learner.one", "password": NEW["password"]}
    pending = browser.post("/api/auth/login", json=login)
    assert pending.status_code == 401
    assert "approve" in pending.json()["detail"]
    wrong = browser.post("/api/auth/login", json={**login, "password": "not-the-password"})
    assert wrong.json()["detail"] == "Incorrect username or password."

    sign_in(browser, "admin")
    person = next(u for u in browser.get("/api/workspace").json()["users"] if u["username"] == "learner.one")
    assert person["role"] == "student" and person["active"] is False
    assert browser.patch("/api/users/" + person["id"], json={
        "name": person["name"], "username": person["username"], "role": "student", "active": True,
    }).is_success
    browser.post("/api/auth/logout")
    assert browser.post("/api/auth/login", json=login).json()["role"] == "student"


def test_signup_rejects_duplicates_and_weak_input(browser):
    assert browser.post("/api/auth/register", json={**NEW, "username": "student"}).status_code == 409
    assert browser.post("/api/auth/register", json={**NEW, "password": "short"}).status_code == 422
    assert browser.post("/api/auth/register", json={**NEW, "username": "a b"}).status_code == 422
    assert browser.post("/api/auth/register", json={**NEW, "name": " "}).status_code == 422


def test_signup_cannot_choose_a_role(browser):
    created = browser.post("/api/auth/register", json={**NEW, "role": "admin"})
    assert created.status_code == 201
    sign_in(browser, "admin")
    person = next(u for u in browser.get("/api/workspace").json()["users"] if u["username"] == "learner.one")
    assert person["role"] == "student"


def test_signup_modes(browser, monkeypatch):
    config = settings()
    monkeypatch.setattr(config, "self_signup", "open")
    assert browser.post("/api/auth/register", json=NEW).json() == {"status": "active"}
    assert browser.post("/api/auth/login", json={"username": "learner.one", "password": NEW["password"]}).is_success
    monkeypatch.setattr(config, "self_signup", "off")
    assert browser.post("/api/auth/register", json={**NEW, "username": "learner.two"}).status_code == 404


def test_signup_is_rate_limited(browser):
    for n in range(registration.PER_CLIENT):
        assert browser.post("/api/auth/register", json={**NEW, "username": f"learner{n}"}).status_code == 201
    assert browser.post("/api/auth/register", json={**NEW, "username": "learner9"}).status_code == 429

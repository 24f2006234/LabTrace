import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db, make_engine
from app.main import app
from app.services import planner
from seed import seed


@pytest.fixture
def test_database(tmp_path, monkeypatch):
    engine = make_engine(f"sqlite:///{(tmp_path / 'test.db').as_posix()}")
    Base.metadata.create_all(engine)
    session = sessionmaker(engine, expire_on_commit=False)
    with session() as db:
        seed(db)

    def override_db():
        with session() as db:
            yield db

    app.dependency_overrides[get_db] = override_db
    monkeypatch.setattr(planner, "gemini_client", lambda: None)
    yield session
    app.dependency_overrides.clear()
    engine.dispose()


@pytest.fixture
def browser(test_database):
    with TestClient(app) as client:
        yield client


def sign_in(browser, role="student"):
    response = browser.post("/api/auth/login", json={"username": role, "password": "LabTrace-Demo2026!"})
    assert response.status_code == 200
    return response.json()


def report(browser, index=6):
    asset = browser.get("/api/equipment").json()[index]
    response = browser.post("/api/incidents", json={
        "equipment_id": asset["id"], "symptoms": "A fictional USB board disconnects during upload.",
        "category": "usb", "severity": "medium",
    })
    assert response.status_code == 201
    return asset, response.json()

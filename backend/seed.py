from uuid import uuid4

from sqlalchemy import select

from app.auth import passwords
from app.database import Base, SessionLocal, engine
from app.models import Equipment, Laboratory, User


def seed(db, *, credentials=None):
    if db.scalar(select(User.id).limit(1)):
        return
    org = uuid4().hex
    for role in ("student", "technician", "admin"):
        db.add(User(name=f"Demo {role.title()}", username=role, role=role, organisation_id=org,
                    password_hash=passwords.hash(credentials[role] if credentials is not None else "LabTrace-Demo2026!")))
    lab = Laboratory(organisation_id=org, name="Computer Science Laboratory 01", building="Engineering Block",
                     floor="Ground floor", description="Fictional teaching lab with 24 general-purpose workstations.")
    db.add(lab)
    db.flush()
    statuses = {4: "attention", 7: "attention", 11: "faulty", 18: "maintenance", 22: "attention"}
    for index in range(1, 25):
        db.add(Equipment(laboratory_id=lab.id, asset_code=f"PC-{index:02}", name=f"Workstation {index:02}",
                         equipment_type="Desktop workstation", manufacturer="Dell", model="OptiPlex 7010",
                         operating_system="Windows 11 Education", specifications={
                             "Processor": "Intel Core i5-13500", "Memory": "16 GB DDR4", "Storage": "512 GB NVMe SSD",
                             "Connectivity": "Gigabit Ethernet · front and rear USB-A",
                         }, status=statuses.get(index, "operational"), position=index - 1))
    db.commit()


if __name__ == "__main__":
    from app.config import settings
    if settings().d1_worker_url:
        from app.d1 import d1_session
        from urllib.parse import urlsplit
        if urlsplit(settings().d1_worker_url).hostname != "127.0.0.1":
            raise SystemExit("Demo passwords are restricted to local D1.")
        with d1_session() as session:
            seed(session)
        raise SystemExit(0)
    Base.metadata.create_all(engine)
    with SessionLocal() as session:
        seed(session)
    print("Demo data ready.")

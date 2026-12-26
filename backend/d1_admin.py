"""Provision only the first administrator in a fresh D1 workspace."""
from getpass import getpass
from uuid import uuid4

from sqlalchemy import select

from app.auth import passwords
from app.d1 import d1_session
from app.models import Laboratory, User


def main():
    password = getpass("New admin password (at least 16 characters): ")
    if not 16 <= len(password) <= 500 or password != password.strip() or password != getpass("Confirm password: "):
        raise SystemExit("Invalid or mismatched password.")
    org = uuid4().hex
    with d1_session() as db:
        if db.scalar(select(User.id).limit(1)) or db.scalar(select(Laboratory.id).limit(1)):
            raise SystemExit("This workspace has already been provisioned.")
        admin = User(name="Lab administrator", username="admin", organisation_id=org,
                     role="admin", password_hash=passwords.hash(password))
        db.add_all([admin, Laboratory(name="Lab 01", organisation_id=org, building="", floor="", description="")])
        db.commit()
        print("Admin ID for ACCESS_USERS:", admin.id)


if __name__ == "__main__":
    main()

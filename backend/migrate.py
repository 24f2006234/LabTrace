"""Add workspace tables to an existing LabTrace database without modifying rows."""
from pathlib import Path

from sqlalchemy import inspect

from app.database import Base, engine
from app.models import (
    AccountSettings, Activity, ArchivedAsset, IncidentDetails, LabLayout, OutcomeSetup, PublicDemo, SoftwareSetup, WorkOrder,
)

ADDITIONS = (AccountSettings, Activity, ArchivedAsset, IncidentDetails, LabLayout, WorkOrder, PublicDemo,
             SoftwareSetup, OutcomeSetup)


def migrate(target):
    if target.dialect.name == "sqlite" and not Path(target.url.database).is_file():
        raise RuntimeError("No existing SQLite database. Check DATABASE_URL before starting.")
    tables = [model.__table__ for model in ADDITIONS]
    original = set(Base.metadata.tables) - {table.name for table in tables}
    if not original.issubset(inspect(target).get_table_names()):
        raise RuntimeError("Expected the original LabTrace schema. Check DATABASE_URL.")
    Base.metadata.create_all(target, tables=tables, checkfirst=True)


if __name__ == "__main__":
    from app.config import settings
    if settings().d1_worker_url:
        from app.d1 import d1_session
        with d1_session():
            pass
    else:
        migrate(engine)
    print("LabTrace workspace schema ready.")

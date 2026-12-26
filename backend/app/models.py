from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import JSON, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


def utcnow():
    return datetime.now(UTC)


class Identity:
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: uuid4().hex)


class PublicDemo(Base):
    __tablename__ = "public_demo"
    scenario: Mapped[str] = mapped_column(primary_key=True)
    space: Mapped[str] = mapped_column(default=lambda: uuid4().hex)
    published: Mapped[bool] = mapped_column(default=False)
    next_run: Mapped[int] = mapped_column(default=0)
    result: Mapped[dict | None] = mapped_column(JSON)


class User(Identity, Base):
    __tablename__ = "users"
    name: Mapped[str]
    username: Mapped[str] = mapped_column(unique=True)
    password_hash: Mapped[str]
    role: Mapped[str]
    organisation_id: Mapped[str] = mapped_column(index=True)


class LoginSession(Base):
    __tablename__ = "login_sessions"
    token_hash: Mapped[str] = mapped_column(primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Laboratory(Identity, Base):
    __tablename__ = "laboratories"
    organisation_id: Mapped[str] = mapped_column(index=True)
    name: Mapped[str]
    building: Mapped[str]
    floor: Mapped[str]
    description: Mapped[str]


class Equipment(Identity, Base):
    __tablename__ = "equipment"
    __table_args__ = (UniqueConstraint("laboratory_id", "asset_code"),)
    laboratory_id: Mapped[str] = mapped_column(ForeignKey("laboratories.id"), index=True)
    asset_code: Mapped[str]
    name: Mapped[str]
    equipment_type: Mapped[str]
    manufacturer: Mapped[str]
    model: Mapped[str]
    operating_system: Mapped[str]
    specifications: Mapped[dict] = mapped_column(JSON)
    status: Mapped[str]
    position: Mapped[int]


class SoftwareSetup(Identity, Base):
    __tablename__ = "software_setups"
    __table_args__ = (UniqueConstraint("equipment_id", "version"),)

    equipment_id: Mapped[str] = mapped_column(ForeignKey("equipment.id"))
    version: Mapped[int]
    environment: Mapped[str]
    python_version: Mapped[str]
    packages: Mapped[list[str]] = mapped_column(JSON)
    verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Incident(Identity, Base):
    __tablename__ = "incidents"
    equipment_id: Mapped[str] = mapped_column(ForeignKey("equipment.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    symptoms: Mapped[str]
    category: Mapped[str]
    severity: Mapped[str]
    status: Mapped[str] = mapped_column(default="open")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class TroubleshootingSession(Identity, Base):
    __tablename__ = "troubleshooting_sessions"
    incident_id: Mapped[str] = mapped_column(ForeignKey("incidents.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    memory_enabled: Mapped[bool]
    workflow: Mapped[dict] = mapped_column(JSON)
    state: Mapped[str] = mapped_column(default="active")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class TroubleshootingOutcome(Identity, Base):
    __tablename__ = "outcomes"
    __table_args__ = (UniqueConstraint("session_id", "action_id"),)
    session_id: Mapped[str] = mapped_column(ForeignKey("troubleshooting_sessions.id"), index=True)
    action_id: Mapped[str]
    action: Mapped[str]
    result: Mapped[str]
    feedback: Mapped[str]
    verification: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class OutcomeSetup(Base):
    __tablename__ = "outcome_software_setups"

    outcome_id: Mapped[str] = mapped_column(ForeignKey("outcomes.id"), primary_key=True)
    setup_id: Mapped[str] = mapped_column(ForeignKey("software_setups.id"))


class MemoryEvent(Identity, Base):
    __tablename__ = "memory_events"
    __table_args__ = (UniqueConstraint("outcome_id", "scope"),)
    equipment_id: Mapped[str] = mapped_column(ForeignKey("equipment.id"), index=True)
    incident_id: Mapped[str] = mapped_column(ForeignKey("incidents.id"))
    outcome_id: Mapped[str] = mapped_column(ForeignKey("outcomes.id"))
    scope: Mapped[str]
    source_id: Mapped[str | None]
    status: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AccountSettings(Base):
    __tablename__ = "account_settings"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    active: Mapped[bool] = mapped_column(default=True)
    lab_id: Mapped[str | None] = mapped_column(ForeignKey("laboratories.id"))
    mute: Mapped[bool] = mapped_column(default=False)
    private: Mapped[bool] = mapped_column(default=False)
    read_ids: Mapped[list] = mapped_column(JSON, default=list)


class LabLayout(Base):
    __tablename__ = "lab_layouts"
    lab_id: Mapped[str] = mapped_column(ForeignKey("laboratories.id"), primary_key=True)
    supervisor: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    cols: Mapped[int] = mapped_column(default=6)
    archived: Mapped[bool] = mapped_column(default=False)


class ArchivedAsset(Base):
    __tablename__ = "archived_assets"
    equipment_id: Mapped[str] = mapped_column(ForeignKey("equipment.id"), primary_key=True)


class IncidentDetails(Base):
    __tablename__ = "incident_details"
    incident_id: Mapped[str] = mapped_column(ForeignKey("incidents.id"), primary_key=True)
    technician_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    details: Mapped[dict] = mapped_column(JSON, default=dict)


class Activity(Identity, Base):
    __tablename__ = "incident_activity"
    incident_id: Mapped[str] = mapped_column(ForeignKey("incidents.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    text: Mapped[str]
    evidence: Mapped[dict | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class WorkOrder(Identity, Base):
    __tablename__ = "work_orders"
    equipment_id: Mapped[str] = mapped_column(ForeignKey("equipment.id"), index=True)
    technician_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    date: Mapped[str]
    status: Mapped[str]
    note: Mapped[str]
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

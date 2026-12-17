from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import JSON, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


def utcnow():
    return datetime.now(UTC)


class Identity:
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: uuid4().hex)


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

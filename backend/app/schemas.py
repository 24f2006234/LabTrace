import base64
import re
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, AfterValidator, StringConstraints

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
Category = Literal["usb", "software", "network", "display", "other"]
Severity = Literal["low", "medium", "high"]
EquipmentStatus = Literal["operational", "attention", "faulty", "maintenance"]


AccountRole = Literal["student", "technician", "admin"]


class Login(BaseModel):
    username: Text
    password: Text
    role: AccountRole | None = None


class Registration(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    username: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[A-Za-z0-9][A-Za-z0-9._-]{2,39}$")]
    password: str = Field(min_length=10, max_length=500)


def validate_attachment(value: str):
    if not value:
        return value
    match = re.fullmatch(
        r"([^|/\\\r\n]{1,200})\|data:(image/png|image/jpeg|image/webp|text/plain|application/octet-stream|);base64,([A-Za-z0-9+/=]+)",
        value,
    )
    if not match:
        raise ValueError("Invalid attachment format.")
    name, mime, encoded = match.groups()
    raw = base64.b64decode(encoded, validate=True)
    if not 0 < len(raw) <= 500000:
        raise ValueError("Use a file under 500 KB.")
    suffix = name.lower().split(".")[-1]
    if mime == "image/png":
        valid = suffix == "png" and raw.startswith(b"\x89PNG\r\n\x1a\n")
    elif mime == "image/jpeg":
        valid = suffix in ("jpeg", "jpg") and raw.startswith(b"\xff\xd8\xff")
    elif mime == "image/webp":
        valid = suffix == "webp" and raw.startswith(b"RIFF") and raw[8:12] == b"WEBP"
    else:
        valid = suffix in ("txt", "log") and "\0" not in raw.decode("utf-8")
    if not valid:
        raise ValueError("Invalid file type.")
    return value


Attachment = Annotated[str, Field(max_length=668000), AfterValidator(validate_attachment)]
Short = Annotated[str, Field(max_length=500)]


class Evidence(BaseModel):
    image: Attachment = ""
    log: str = Field(default="", max_length=50000)
    transcript: str = Field(default="", max_length=5000)
    language: Short = ""
    text: str = Field(default="", max_length=5000)


class ReportDetails(BaseModel):
    title: Text
    start: datetime
    category: Text
    critical: bool = False
    file: Attachment = ""
    inputs: Evidence | None = None
    specialization: Short = ""
    hypotheses: Short = ""


class IncidentInput(BaseModel):
    details: ReportDetails | None = None
    equipment_id: str
    symptoms: Text
    category: Category
    severity: Severity = "medium"


class Start(BaseModel):
    incident_id: str
    memory_enabled: bool = True


class Compare(BaseModel):
    incident_id: str


class OutcomeInput(BaseModel):
    action_id: str
    result: Literal["worked", "failed", "unable", "technician"]
    feedback: str = Field(default="", max_length=500)
    share_technical_outcome: bool = False
    save_private: bool = False


class RepairInput(BaseModel):
    action_id: str
    result: Literal["worked", "failed"]
    feedback: str = Field(default="", max_length=500)
    share_technical_outcome: bool = False
    publish_to_lab: bool = False
    setup_version: int | None = Field(default=None, ge=0)


class Query(BaseModel):
    question: Text


class Correction(BaseModel):
    equipment_id: str
    memory_id: int = Field(gt=0)
    text: Text
    confirmed_technical: Literal[True]


class HealthUpdate(BaseModel):
    status: EquipmentStatus


class EquipmentInput(HealthUpdate):
    asset_code: Text
    name: Text
    equipment_type: Text
    manufacturer: Text
    model: Text
    operating_system: Text
    specifications: dict[str, str]
    position: int = Field(ge=0, le=99)


Package = Annotated[str, StringConstraints(
    strip_whitespace=True, max_length=100, pattern=r"^[A-Za-z0-9][A-Za-z0-9_.-]*(==[A-Za-z0-9][A-Za-z0-9+_.!-]*)?$",
)]


class SoftwareSetupFields(BaseModel):
    environment: Annotated[str, StringConstraints(
        strip_whitespace=True, max_length=80, pattern=r"^[A-Za-z0-9.][A-Za-z0-9_.-]*$",
    )]
    python_version: Annotated[str, StringConstraints(
        strip_whitespace=True, max_length=32, pattern=r"^[0-9]+\.[0-9]+(\.[0-9]+)?$",
    )]
    packages: list[Package] = Field(default_factory=list, max_length=20)


class SoftwareSetupInput(SoftwareSetupFields):
    expected_version: int = Field(ge=0)


class SoftwareSetupView(SoftwareSetupFields):
    version: int
    verified_at: datetime


class Observation(BaseModel):
    action_id: str
    result: Literal["worked", "failed"]
    observation: str
    source: Literal["equipment_memory", "lab_memory"]
    verification: Literal["user_confirmed", "technician_verified", "historical_observation"]
    outcome_id: str | None = None
    recorded_at: datetime | None = None
    setup_version: int | None = None
    environment: str | None = None


class Step(BaseModel):
    id: str
    title: str
    description: str
    reason: str
    source: Literal["current_issue", "equipment_memory", "lab_memory", "current_session"]
    requires_technician: bool = False


class Workflow(BaseModel):
    issue_summary: str
    memory_status: Literal["off", "empty", "retrieved", "partial", "unavailable"]
    engine: Literal["local", "gemini"]
    relevant_observations: list[Observation]
    steps: list[Step]
    escalation_required: bool
    software_setup: SoftwareSetupView | None = None
    outdated_observations: list[Observation] = Field(default_factory=list)


class ReasoningOrder(BaseModel):
    ordered_action_ids: list[str]


class Profile(BaseModel):
    name: Text
    username: Text
    mute: bool = False
    private: bool = False


class Account(BaseModel):
    name: Text
    username: Text
    role: AccountRole
    active: bool
    lab_id: str | None = None
    password: str | None = Field(default=None, min_length=8, max_length=500)


class Layout(BaseModel):
    name: Text
    location: Text
    supervisor: str | None = None
    cols: int = Field(ge=3, le=10)
    archived: bool = False


class AssetEdit(HealthUpdate):
    name: Text
    equipment_type: Text
    laboratory_id: str
    description: Short | None = None
    archived: bool = False


class IncidentUpdate(BaseModel):
    technician_id: str | None = None
    status: Literal["open", "diagnosing", "in_progress", "awaiting_verification"] | None = None
    severity: Literal["low", "medium", "high", "critical"] | None = None
    comment: Text | None = None
    evidence: Evidence | None = None


class Job(BaseModel):
    equipment_id: str
    technician_id: str
    date: date
    note: Short
    status: Literal["Scheduled", "In progress", "Completed", "Verified"]


class Receipts(BaseModel):
    ids: list[Annotated[str, Field(max_length=120)]] = Field(max_length=5000)

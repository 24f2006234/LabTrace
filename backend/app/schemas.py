from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
Category = Literal["usb", "software", "network", "display", "other"]
Severity = Literal["low", "medium", "high"]
EquipmentStatus = Literal["operational", "attention", "faulty", "maintenance"]


class Login(BaseModel):
    username: Text
    password: Text


class IncidentInput(BaseModel):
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


class Observation(BaseModel):
    observation: str
    source: Literal["equipment_memory", "lab_memory"]
    verification: Literal["user_confirmed", "technician_verified", "historical_observation"]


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


class ReasoningOrder(BaseModel):
    ordered_action_ids: list[str]

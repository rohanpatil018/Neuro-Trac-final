from typing import Literal
from pydantic import BaseModel, Field

Role = Literal["participant", "researcher"]
ModuleName = Literal["speech", "eyes", "text"]


class QualitySchema(BaseModel):
    ok: bool
    reasons: list[str] = Field(default_factory=list)


class ModuleOutput(BaseModel):
    module: ModuleName
    version: str
    features: dict[str, float | None]
    quality: QualitySchema


class AttributionItem(BaseModel):
    feature: str
    value: float
    usual: float
    z: float
    points: float
    share_pct: int


class SessionResultResponse(BaseModel):
    module: ModuleName
    version: str
    features: dict[str, float | None]
    quality: QualitySchema
    status: str
    z: dict[str, float]
    score: float | None
    persistent: list[str] = Field(default_factory=list)
    why: list[AttributionItem] = Field(default_factory=list)
    prompt_id: str | None = None


class HistoryItem(SessionResultResponse):
    ts: float


class ReportResponse(BaseModel):
    overall: float | None
    status: str
    modules_used: int
    explanation: list[str]
    history: list[HistoryItem]


class DeleteResponse(BaseModel):
    deleted: str


class QualityLogItem(BaseModel):
    id: int
    pid: str
    module: ModuleName
    version: str
    ts: float
    ok: bool
    reasons: list[str] = Field(default_factory=list)


class QualityReportResponse(BaseModel):
    participant: str
    total: int
    accepted: int
    rejected: int
    items: list[QualityLogItem]


class ParticipantSummaryItem(BaseModel):
    participant_id: str
    session_count: int
    accepted_count: int
    rejected_count: int
    modules_present: list[ModuleName]
    latest_ts: float | None
    latest_prompt_id: str | None = None


class ParticipantsResponse(BaseModel):
    participants: list[ParticipantSummaryItem]


class ExperimentalShapItem(BaseModel):
    feature: str
    value: float
    shap_value: float
    direction: Literal["increases", "decreases"]


class ExperimentalModelResponse(BaseModel):
    available: bool
    experimental: bool = True
    label: str = "experimental"
    status: str
    reason: str | None = None
    model_name: str | None = None
    probability: float | None = None
    intercept: float | None = None
    logit: float | None = None
    contribution_method: str = "linear_log_odds"
    contribution_note: str = (
        "Linear feature contributions in log-odds (coef * scaled_x). "
        "These are NOT exact SHAP values."
    )
    shap: list[ExperimentalShapItem] = Field(default_factory=list)
    note: str


class TypingRequest(BaseModel):
    participant: str
    consent: bool
    text: str
    keys: list[tuple[float, float, int]]
    seconds: float
    prompt_id: str | None = None


class RegisterRequest(BaseModel):
    email: str
    password: str = Field(min_length=8)
    role: Role = "participant"


class ResearcherSendCodeRequest(BaseModel):
    email: str


class ResearcherSendCodeResponse(BaseModel):
    message: str


class ResearcherVerifyCodeRequest(BaseModel):
    email: str
    password: str = Field(min_length=8)
    code: str = Field(min_length=6, max_length=6)


class LoginRequest(BaseModel):
    email: str
    password: str


class UserPublic(BaseModel):
    id: int
    email: str
    role: Role


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic

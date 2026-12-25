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


class TypingRequest(BaseModel):
    participant: str
    consent: bool
    text: str
    keys: list[tuple[float, float, int]]
    seconds: float


class RegisterRequest(BaseModel):
    email: str
    password: str = Field(min_length=8)
    role: Role = "participant"
    invite_code: str | None = None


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

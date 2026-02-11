from pydantic import BaseModel


class CriticalAlert(BaseModel):
    id: str
    title: str
    severity: int
    affected_stack: list[str]
    reason: str
    recommended_action: str
    score: int
    category: str
    cves: list[str]
    published_at: str | None = None
    source: str


class CriticalAlertsResponse(BaseModel):
    alerts: list[CriticalAlert]

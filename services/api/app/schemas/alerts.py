from pydantic import BaseModel


class UserAlertOut(BaseModel):
    id: str
    article_id: str
    title: str
    severity: int
    reason: str
    recommended_action: str
    acknowledged: bool
    created_at: str | None = None
    category: str


class UserAlertsResponse(BaseModel):
    alerts: list[UserAlertOut]
    unread_count: int

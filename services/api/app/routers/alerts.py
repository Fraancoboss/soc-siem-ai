import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies.auth_user import require_authenticated_user
from app.models.user import PlanTier, User
from app.schemas.alerts import UserAlertsResponse
from app.services.alert_service import (
    acknowledge_alert,
    generate_user_alerts,
    get_active_alerts,
)

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=UserAlertsResponse)
async def list_alerts(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    if current_user.plan not in {PlanTier.premium, PlanTier.pro}:
        raise HTTPException(status_code=403, detail="Premium or Pro plan required")

    await generate_user_alerts(db, current_user, limit=5)
    alerts = await get_active_alerts(db, current_user)
    unread = sum(1 for alert in alerts if not alert["acknowledged"])
    return UserAlertsResponse(alerts=alerts, unread_count=unread)


@router.post("/{alert_id}/ack")
async def ack_alert(
    alert_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    success = await acknowledge_alert(db, current_user, alert_id)
    if not success:
        raise HTTPException(status_code=404, detail="Alert not found")
    return {"status": "acknowledged"}

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies.auth_user import get_optional_authenticated_user
from app.models.user import User
from app.schemas.dashboard import (
    AIBenchmarksResponse,
    DashboardAlertsResponse,
    HardwarePricesResponse,
    MitreSummaryResponse,
    ThreatPostureResponse,
)
from app.services.dashboard_data_service import (
    get_ai_benchmarks_dashboard,
    get_dashboard_alerts,
    get_hardware_prices_dashboard,
    get_mitre_summary,
    get_threat_posture_dashboard,
)

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/threat-posture", response_model=ThreatPostureResponse)
async def threat_posture(
    days: int = Query(30, ge=7, le=365),
    db: AsyncSession = Depends(get_db),
):
    return await get_threat_posture_dashboard(db, days=days)


@router.get("/ai-benchmarks", response_model=AIBenchmarksResponse)
async def ai_benchmarks(db: AsyncSession = Depends(get_db)):
    return await get_ai_benchmarks_dashboard(db)


@router.get("/alerts", response_model=DashboardAlertsResponse)
async def alerts(
    db: AsyncSession = Depends(get_db),
    current_user: User | None = Depends(get_optional_authenticated_user),
):
    return await get_dashboard_alerts(db, user=current_user)


@router.get("/mitre-summary", response_model=MitreSummaryResponse)
async def mitre_summary(
    days: int = Query(30, ge=7, le=120),
    db: AsyncSession = Depends(get_db),
):
    return await get_mitre_summary(db, days=days)


@router.get("/hardware-prices", response_model=HardwarePricesResponse)
async def hardware_prices(
    range: str = Query("24m"),
    db: AsyncSession = Depends(get_db),
):
    return await get_hardware_prices_dashboard(db, range_value=range)

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies.auth_user import require_authenticated_user
from app.models import User, UserProfile
from app.schemas.profile import UserProfileOut, UserProfileUpsertRequest

router = APIRouter(prefix="/profile", tags=["profile"])


def _clean(value: str) -> str:
    return value.strip()


@router.get("", response_model=UserProfileOut)
async def get_profile(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    profile = (
        await db.execute(
            select(UserProfile).where(UserProfile.user_id == current_user.id)
        )
    ).scalar_one_or_none()

    if profile is None:
        return UserProfileOut(user_id=current_user.id)

    return UserProfileOut.model_validate(profile)


@router.post("", response_model=UserProfileOut)
async def upsert_profile(
    payload: UserProfileUpsertRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    profile = (
        await db.execute(
            select(UserProfile).where(UserProfile.user_id == current_user.id)
        )
    ).scalar_one_or_none()

    if profile is None:
        profile = UserProfile(
            user_id=current_user.id,
            role=_clean(payload.role),
            stack=_clean(payload.stack),
            sector=_clean(payload.sector),
            interests=_clean(payload.interests),
        )
        db.add(profile)
    else:
        profile.role = _clean(payload.role)
        profile.stack = _clean(payload.stack)
        profile.sector = _clean(payload.sector)
        profile.interests = _clean(payload.interests)

    await db.flush()
    await db.refresh(profile)

    return UserProfileOut.model_validate(profile)

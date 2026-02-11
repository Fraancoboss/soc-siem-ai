import uuid

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import User


async def get_optional_authenticated_user(
    request: Request, db: AsyncSession = Depends(get_db)
) -> User | None:
    payload = getattr(request.state, "jwt_payload", None)
    if not payload or "sub" not in payload:
        return None

    try:
        user_id = uuid.UUID(str(payload["sub"]))
    except (ValueError, TypeError):
        return None

    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    return user


async def require_authenticated_user(
    current_user: User | None = Depends(get_optional_authenticated_user),
) -> User:
    if not current_user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return current_user

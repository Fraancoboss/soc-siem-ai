from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies.auth_user import require_authenticated_user
from app.database import get_db
from app.models.user import PlanTier, User
from app.schemas.auth import AuthResponse, LoginRequest, RegisterRequest, UserOut
from app.security.passwords import hash_password, verify_password
from app.security.tokens import create_access_token

router = APIRouter(prefix="/auth", tags=["auth"])


def _normalize_email(email: str) -> str:
    return email.strip().lower()


def _build_auth_response(user: User) -> AuthResponse:
    token = create_access_token(
        subject=str(user.id),
        email=user.email,
        plan=user.plan.value,
    )
    return AuthResponse(
        access_token=token,
        user=UserOut.model_validate(user),
    )


@router.post("/register", response_model=AuthResponse)
async def register(payload: RegisterRequest, db: AsyncSession = Depends(get_db)):
    email = _normalize_email(payload.email)

    existing = (
        await db.execute(
            select(User).where(User.email == email)
        )
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=409, detail="Email already registered")

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        plan=PlanTier.free,
    )
    db.add(user)
    await db.flush()
    await db.refresh(user)

    return _build_auth_response(user)


@router.post("/login", response_model=AuthResponse)
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    email = _normalize_email(payload.email)

    user = (
        await db.execute(
            select(User).where(User.email == email)
        )
    ).scalar_one_or_none()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    return _build_auth_response(user)


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(require_authenticated_user)):
    return UserOut.model_validate(user)

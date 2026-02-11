from datetime import datetime, timezone
from uuid import UUID

import stripe
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.dependencies.auth_user import require_authenticated_user
from app.models import PlanTier, Subscription, User
from app.schemas.billing import CreateCheckoutSessionResponse

router = APIRouter(prefix="/billing", tags=["billing"])


def _require_stripe_config() -> None:
    if not settings.stripe_secret_key or not settings.stripe_price_id:
        raise HTTPException(status_code=500, detail="Stripe is not configured")


def _frontend_url(request: Request) -> str:
    origin = request.headers.get("origin")
    return (origin or "http://localhost:5173").rstrip("/")


@router.post("/create-checkout-session", response_model=CreateCheckoutSessionResponse)
async def create_checkout_session(
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    _require_stripe_config()
    stripe.api_key = settings.stripe_secret_key

    subscription = (
        await db.execute(select(Subscription).where(Subscription.user_id == current_user.id))
    ).scalar_one_or_none()

    customer_id = subscription.stripe_customer_id if subscription else None
    if not customer_id:
        try:
            customer = stripe.Customer.create(
                email=current_user.email,
                metadata={"user_id": str(current_user.id)},
            )
        except stripe.error.StripeError:
            raise HTTPException(status_code=502, detail="Unable to create Stripe customer")
        customer_id = customer["id"]

    base_url = _frontend_url(request)
    try:
        checkout_session = stripe.checkout.Session.create(
            mode="subscription",
            customer=customer_id,
            line_items=[{"price": settings.stripe_price_id, "quantity": 1}],
            success_url=f"{base_url}/dashboard?billing=success",
            cancel_url=f"{base_url}/pricing?billing=cancelled",
            metadata={"user_id": str(current_user.id)},
            client_reference_id=str(current_user.id),
            subscription_data={"metadata": {"user_id": str(current_user.id)}},
        )
    except stripe.error.StripeError:
        raise HTTPException(status_code=502, detail="Unable to create checkout session")

    if not checkout_session.get("url"):
        raise HTTPException(status_code=500, detail="Unable to create checkout session")

    if subscription is None:
        subscription = Subscription(
            user_id=current_user.id,
            stripe_customer_id=customer_id,
            status="checkout_created",
        )
        db.add(subscription)
    else:
        subscription.stripe_customer_id = customer_id
        if not subscription.status:
            subscription.status = "checkout_created"

    await db.flush()

    return CreateCheckoutSessionResponse(checkout_url=checkout_session["url"])


@router.post("/webhook")
async def stripe_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    if not settings.stripe_secret_key or not settings.stripe_webhook_secret:
        raise HTTPException(status_code=500, detail="Stripe webhook is not configured")

    stripe.api_key = settings.stripe_secret_key
    payload = await request.body()
    signature = request.headers.get("stripe-signature", "")

    try:
        event = stripe.Webhook.construct_event(
            payload=payload,
            sig_header=signature,
            secret=settings.stripe_webhook_secret,
        )
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid webhook payload")
    except stripe.error.SignatureVerificationError:
        raise HTTPException(status_code=400, detail="Invalid webhook signature")

    if event["type"] == "checkout.session.completed":
        session = event["data"]["object"]
        metadata = session.get("metadata") or {}
        user_id_raw = metadata.get("user_id")

        try:
            user_id = UUID(str(user_id_raw))
        except (TypeError, ValueError):
            return JSONResponse(status_code=200, content={"received": True})

        user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if user is None:
            return JSONResponse(status_code=200, content={"received": True})

        stripe_customer_id = session.get("customer")
        stripe_subscription_id = session.get("subscription")
        status = session.get("status") or "active"
        current_period_end = None

        if stripe_subscription_id:
            try:
                stripe_subscription = stripe.Subscription.retrieve(stripe_subscription_id)
                status = stripe_subscription.get("status", status)
                period_end = stripe_subscription.get("current_period_end")
                if period_end:
                    current_period_end = datetime.fromtimestamp(period_end, tz=timezone.utc)
            except stripe.error.StripeError:
                pass

        sub_row = (
            await db.execute(select(Subscription).where(Subscription.user_id == user.id))
        ).scalar_one_or_none()

        if sub_row is None:
            sub_row = Subscription(
                user_id=user.id,
                stripe_customer_id=stripe_customer_id,
                stripe_subscription_id=stripe_subscription_id,
                status=status,
                current_period_end=current_period_end,
            )
            db.add(sub_row)
        else:
            sub_row.stripe_customer_id = stripe_customer_id
            sub_row.stripe_subscription_id = stripe_subscription_id
            sub_row.status = status
            sub_row.current_period_end = current_period_end

        user.plan = PlanTier.premium
        await db.flush()

    return JSONResponse(status_code=200, content={"received": True})

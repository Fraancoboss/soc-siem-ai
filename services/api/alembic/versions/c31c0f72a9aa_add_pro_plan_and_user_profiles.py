"""add pro plan tier and user profiles

Revision ID: c31c0f72a9aa
Revises: f2a9d1e6c4b8
Create Date: 2026-02-11 16:25:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "c31c0f72a9aa"
down_revision: Union[str, None] = "f2a9d1e6c4b8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TYPE plan_tier ADD VALUE IF NOT EXISTS 'pro'")

    op.create_table(
        "user_profiles",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("role", sa.String(length=120), nullable=False, server_default=""),
        sa.Column("stack", sa.Text(), nullable=False, server_default=""),
        sa.Column("sector", sa.String(length=120), nullable=False, server_default=""),
        sa.Column("interests", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id"),
    )


def downgrade() -> None:
    op.drop_table("user_profiles")

    op.execute("UPDATE users SET plan = 'premium' WHERE plan = 'pro'")
    op.execute("ALTER TABLE users ALTER COLUMN plan DROP DEFAULT")

    plan_tier_old = postgresql.ENUM("free", "premium", name="plan_tier_old")
    plan_tier_old.create(op.get_bind(), checkfirst=False)

    op.execute(
        "ALTER TABLE users ALTER COLUMN plan TYPE plan_tier_old USING plan::text::plan_tier_old"
    )
    op.execute("DROP TYPE plan_tier")
    op.execute("ALTER TYPE plan_tier_old RENAME TO plan_tier")
    op.execute("ALTER TABLE users ALTER COLUMN plan SET DEFAULT 'free'::plan_tier")

"""add freemium usage tracking and premium sources

Revision ID: b7d3f6c912ab
Revises: 8c5a2c9f1d2a
Create Date: 2026-02-11 14:15:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "b7d3f6c912ab"
down_revision: Union[str, None] = "8c5a2c9f1d2a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "sources",
        sa.Column("is_premium", sa.Boolean(), nullable=False, server_default=sa.false()),
    )

    op.create_table(
        "user_ai_usage",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("article_id", sa.UUID(), nullable=False),
        sa.Column("message_count", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["article_id"], ["articles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "article_id", name="uq_user_ai_usage_user_article"),
    )


def downgrade() -> None:
    op.drop_table("user_ai_usage")
    op.drop_column("sources", "is_premium")

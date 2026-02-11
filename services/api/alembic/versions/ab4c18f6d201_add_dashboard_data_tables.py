"""add dashboard data tables

Revision ID: ab4c18f6d201
Revises: c31c0f72a9aa
Create Date: 2026-02-11 17:05:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "ab4c18f6d201"
down_revision: Union[str, None] = "c31c0f72a9aa"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "kev_items",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("cve_id", sa.String(length=32), nullable=False),
        sa.Column("vendor_product", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("date_added", sa.Date(), nullable=False),
        sa.Column("due_date", sa.Date(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
        sa.Column("cvss_score", sa.Float(), nullable=True),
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
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("cve_id", name="uq_kev_items_cve_id"),
    )
    op.create_index("ix_kev_items_cve_id", "kev_items", ["cve_id"], unique=False)

    op.create_table(
        "epss_scores",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("cve_id", sa.String(length=32), nullable=False),
        sa.Column("epss", sa.Float(), nullable=False),
        sa.Column("percentile", sa.Float(), nullable=False),
        sa.Column("score_date", sa.Date(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("cve_id", "score_date", name="uq_epss_scores_cve_date"),
    )
    op.create_index("ix_epss_scores_cve_id", "epss_scores", ["cve_id"], unique=False)
    op.create_index("ix_epss_scores_score_date", "epss_scores", ["score_date"], unique=False)

    op.create_table(
        "ai_benchmarks",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("model", sa.String(length=255), nullable=False),
        sa.Column("elo", sa.Float(), nullable=False),
        sa.Column("category_tags", sa.Text(), nullable=True),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_ai_benchmarks_model", "ai_benchmarks", ["model"], unique=False)
    op.create_index("ix_ai_benchmarks_updated_at", "ai_benchmarks", ["updated_at"], unique=False)

    op.create_table(
        "price_series_points",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("series_key", sa.String(length=120), nullable=False),
        sa.Column("point_date", sa.Date(), nullable=False),
        sa.Column("value", sa.Float(), nullable=False),
        sa.Column("source", sa.String(length=120), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("series_key", "point_date", name="uq_price_series_key_date"),
    )
    op.create_index(
        "ix_price_series_points_series_key",
        "price_series_points",
        ["series_key"],
        unique=False,
    )
    op.create_index(
        "ix_price_series_points_point_date",
        "price_series_points",
        ["point_date"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_price_series_points_point_date", table_name="price_series_points")
    op.drop_index("ix_price_series_points_series_key", table_name="price_series_points")
    op.drop_table("price_series_points")

    op.drop_index("ix_ai_benchmarks_updated_at", table_name="ai_benchmarks")
    op.drop_index("ix_ai_benchmarks_model", table_name="ai_benchmarks")
    op.drop_table("ai_benchmarks")

    op.drop_index("ix_epss_scores_score_date", table_name="epss_scores")
    op.drop_index("ix_epss_scores_cve_id", table_name="epss_scores")
    op.drop_table("epss_scores")

    op.drop_index("ix_kev_items_cve_id", table_name="kev_items")
    op.drop_table("kev_items")

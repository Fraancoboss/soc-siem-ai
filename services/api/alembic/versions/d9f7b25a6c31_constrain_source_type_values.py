"""constrain source type values

Revision ID: d9f7b25a6c31
Revises: ab4c18f6d201
Create Date: 2026-02-11 18:10:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "d9f7b25a6c31"
down_revision: Union[str, None] = "ab4c18f6d201"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("UPDATE sources SET source_type = lower(source_type)")
    op.create_check_constraint(
        "ck_sources_source_type",
        "sources",
        "source_type IN ('rss', 'json', 'csv')",
    )
    op.create_index("ix_sources_source_type", "sources", ["source_type"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_sources_source_type", table_name="sources")
    op.drop_constraint("ck_sources_source_type", "sources", type_="check")

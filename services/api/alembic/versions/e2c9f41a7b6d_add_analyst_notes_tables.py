"""add analyst notes tables

Revision ID: e2c9f41a7b6d
Revises: d9f7b25a6c31
Create Date: 2026-02-11 19:55:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "e2c9f41a7b6d"
down_revision: Union[str, None] = "d9f7b25a6c31"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "analyst_notes",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("content_markdown", sa.Text(), nullable=False, server_default=""),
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
    )
    op.create_index("ix_analyst_notes_user_id", "analyst_notes", ["user_id"], unique=False)
    op.create_index(
        "ix_analyst_notes_updated_at",
        "analyst_notes",
        ["updated_at"],
        unique=False,
    )

    op.create_table(
        "note_articles",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("note_id", sa.UUID(), nullable=False),
        sa.Column("article_id", sa.UUID(), nullable=False),
        sa.ForeignKeyConstraint(["article_id"], ["articles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["note_id"], ["analyst_notes.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("note_id", "article_id", name="uq_note_articles_note_article"),
    )
    op.create_index("ix_note_articles_note_id", "note_articles", ["note_id"], unique=False)
    op.create_index(
        "ix_note_articles_article_id",
        "note_articles",
        ["article_id"],
        unique=False,
    )

    op.create_table(
        "note_tags",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("note_id", sa.UUID(), nullable=False),
        sa.Column("tag", sa.String(length=120), nullable=False),
        sa.ForeignKeyConstraint(["note_id"], ["analyst_notes.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("note_id", "tag", name="uq_note_tags_note_tag"),
    )
    op.create_index("ix_note_tags_note_id", "note_tags", ["note_id"], unique=False)
    op.create_index("ix_note_tags_tag", "note_tags", ["tag"], unique=False)

    op.create_table(
        "note_attachments",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("note_id", sa.UUID(), nullable=False),
        sa.Column("file_path", sa.String(length=2048), nullable=False),
        sa.Column("file_name", sa.String(length=255), nullable=False),
        sa.Column("mime_type", sa.String(length=120), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["note_id"], ["analyst_notes.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_note_attachments_note_id",
        "note_attachments",
        ["note_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_note_attachments_note_id", table_name="note_attachments")
    op.drop_table("note_attachments")

    op.drop_index("ix_note_tags_tag", table_name="note_tags")
    op.drop_index("ix_note_tags_note_id", table_name="note_tags")
    op.drop_table("note_tags")

    op.drop_index("ix_note_articles_article_id", table_name="note_articles")
    op.drop_index("ix_note_articles_note_id", table_name="note_articles")
    op.drop_table("note_articles")

    op.drop_index("ix_analyst_notes_updated_at", table_name="analyst_notes")
    op.drop_index("ix_analyst_notes_user_id", table_name="analyst_notes")
    op.drop_table("analyst_notes")

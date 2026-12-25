"""Add researcher_otps table for hashed, expiring, single-use researcher verification codes.

Revision ID: 0004_add_researcher_otps
Revises: 0003_add_prompt_id
Create Date: 2026-12-25
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0004_add_researcher_otps"
down_revision: Union[str, None] = "0003_add_prompt_id"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("researcher_otps"):
        op.create_table(
            "researcher_otps",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("email", sa.String(length=255), nullable=False),
            sa.Column("code_hash", sa.String(length=255), nullable=False),
            sa.Column("expires_at", sa.Float(), nullable=False),
            sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("used", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("created_at", sa.Float(), nullable=False),
        )
        op.create_index("ix_researcher_otps_email", "researcher_otps", ["email"])


def downgrade() -> None:
    op.drop_index("ix_researcher_otps_email", table_name="researcher_otps")
    op.drop_table("researcher_otps")

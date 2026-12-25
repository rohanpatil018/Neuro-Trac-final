"""Add nullable prompt_id column to sessions table.

Revision ID: 0003_add_prompt_id
Revises: 0002_add_quality_logs
Create Date: 2026-12-25
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0003_add_prompt_id"
down_revision: Union[str, None] = "0002_add_quality_logs"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if inspector.has_table("sessions"):
        cols = {col["name"] for col in inspector.get_columns("sessions")}
        if "prompt_id" not in cols:
            op.add_column("sessions", sa.Column("prompt_id", sa.String(length=64), nullable=True))


def downgrade() -> None:
    op.drop_column("sessions", "prompt_id")

"""Add quality_logs table for accepted/rejected sample reasons without storing rejected media.

Revision ID: 0002_add_quality_logs
Revises: 0001_initial_schema
Create Date: 2026-12-25
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0002_add_quality_logs"
down_revision: Union[str, None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("quality_logs"):
        op.create_table(
            "quality_logs",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("pid", sa.String(length=128), nullable=False),
            sa.Column("module", sa.String(length=32), nullable=False),
            sa.Column("version", sa.String(length=32), nullable=False, server_default="1.0.0"),
            sa.Column("ts", sa.Float(), nullable=False),
            sa.Column("ok", sa.Boolean(), nullable=False),
            sa.Column("reasons_json", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("created_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        )
        op.create_index("ix_quality_logs_pid", "quality_logs", ["pid"])
        op.create_index("ix_quality_logs_module", "quality_logs", ["module"])


def downgrade() -> None:
    op.drop_index("ix_quality_logs_module", table_name="quality_logs")
    op.drop_index("ix_quality_logs_pid", table_name="quality_logs")
    op.drop_table("quality_logs")

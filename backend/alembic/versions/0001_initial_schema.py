"""Initial schema with users, consent_records, sessions, and legacy `s` import.

Revision ID: 0001_initial_schema
Revises: None
Create Date: 2026-12-24
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if not inspector.has_table("users"):
        op.create_table(
            "users",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("email", sa.String(length=255), nullable=False),
            sa.Column("password_hash", sa.String(length=255), nullable=False),
            sa.Column("role", sa.String(length=32), nullable=False, server_default="participant"),
            sa.Column("created_at", sa.Float(), nullable=False),
        )
        op.create_index("ix_users_email", "users", ["email"], unique=True)

    if not inspector.has_table("consent_records"):
        op.create_table(
            "consent_records",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("participant_id", sa.String(length=128), nullable=False),
            sa.Column("given", sa.Boolean(), nullable=False),
            sa.Column("recorded_at", sa.Float(), nullable=False),
            sa.Column("recorded_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        )
        op.create_index("ix_consent_records_participant_id", "consent_records", ["participant_id"])

    if not inspector.has_table("sessions"):
        op.create_table(
            "sessions",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("pid", sa.String(length=128), nullable=False),
            sa.Column("module", sa.String(length=32), nullable=False),
            sa.Column("version", sa.String(length=32), nullable=False, server_default="1.0.0"),
            sa.Column("ts", sa.Float(), nullable=False),
            sa.Column("features_json", sa.Text(), nullable=False),
            sa.Column("quality_json", sa.Text(), nullable=False, server_default='{"ok": true, "reasons": []}'),
            sa.Column("result_json", sa.Text(), nullable=False),
            sa.Column("artifact_path", sa.String(length=512), nullable=True),
            sa.Column("created_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        )
        op.create_index("ix_sessions_pid", "sessions", ["pid"])
        op.create_index("ix_sessions_module", "sessions", ["module"])

    # Preserve existing rows from the legacy `s` table without dropping `s`.
    if inspector.has_table("s"):
        existing_count = bind.execute(sa.text("SELECT COUNT(*) FROM sessions")).scalar() or 0
        if existing_count == 0:
            rows = bind.execute(sa.text("SELECT pid, module, ts, f, r FROM s ORDER BY id")).fetchall()
            insert_stmt = sa.text(
                "INSERT INTO sessions (pid, module, version, ts, features_json, quality_json, result_json) "
                "VALUES (:pid, :module, :version, :ts, :features_json, :quality_json, :result_json)"
            )
            for pid, module, ts, f_json, r_json in rows:
                bind.execute(
                    insert_stmt,
                    {
                        "pid": pid,
                        "module": module,
                        "version": "0.1.0",
                        "ts": ts,
                        "features_json": f_json,
                        "quality_json": '{"ok": true, "reasons": []}',
                        "result_json": r_json,
                    },
                )


def downgrade() -> None:
    op.drop_index("ix_sessions_module", table_name="sessions")
    op.drop_index("ix_sessions_pid", table_name="sessions")
    op.drop_table("sessions")
    op.drop_index("ix_consent_records_participant_id", table_name="consent_records")
    op.drop_table("consent_records")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")

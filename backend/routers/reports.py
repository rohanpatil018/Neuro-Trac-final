import json
import re
from collections.abc import Sequence
from typing import cast
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from backend.core.baseline import label
from backend.database import get_db
from backend.ml import predict_keystroke_experimental
from backend.models import ConsentRecord, QualityLog, SessionRecord, User
from backend.pdf_report import build_report_pdf
from backend.schemas import (
    DeleteResponse,
    ExperimentalModelResponse,
    HistoryItem,
    ModuleName,
    ParticipantSummaryItem,
    ParticipantsResponse,
    QualityLogItem,
    QualityReportResponse,
    ReportResponse,
)
from backend.security import get_current_user, require_role
from backend.storage import delete_artifact
from backend.xai.explain import plain

router = APIRouter(prefix="/api", tags=["reports"])


def _check_access(db: Session, user: User, pid: str) -> Sequence[SessionRecord]:
    rows = db.scalars(
        select(SessionRecord).where(SessionRecord.pid == pid).order_by(SessionRecord.id)
    ).all()
    if user.role != "researcher":
        session_owners = {row.created_by_user_id for row in rows}
        quality_owners = set(
            db.scalars(select(QualityLog.created_by_user_id).where(QualityLog.pid == pid)).all()
        )
        all_owners = session_owners | quality_owners
        if all_owners and user.id not in all_owners:
            raise HTTPException(403, "You do not have access to this participant ID")
    return rows


@router.get("/participants", response_model=ParticipantsResponse)
def list_participants(
    _user: User = Depends(require_role("researcher")),
    db: Session = Depends(get_db),
) -> ParticipantsResponse:
    sessions = db.scalars(select(SessionRecord)).all()
    quality_rows = db.scalars(select(QualityLog)).all()

    summary: dict[str, dict] = {}

    def _slot(pid: str) -> dict:
        if pid not in summary:
            summary[pid] = {
                "session_count": 0,
                "accepted_count": 0,
                "rejected_count": 0,
                "modules": set(),
                "latest_ts": None,
                "latest_session_ts": None,
                "latest_prompt_id": None,
            }
        return summary[pid]

    for row in sessions:
        slot = _slot(row.pid)
        slot["session_count"] += 1
        slot["modules"].add(row.module)
        if slot["latest_ts"] is None or row.ts > slot["latest_ts"]:
            slot["latest_ts"] = row.ts
        if slot["latest_session_ts"] is None or row.ts >= slot["latest_session_ts"]:
            slot["latest_session_ts"] = row.ts
            slot["latest_prompt_id"] = row.prompt_id

    for row in quality_rows:
        slot = _slot(row.pid)
        if row.ok:
            slot["accepted_count"] += 1
        else:
            slot["rejected_count"] += 1
        if slot["latest_ts"] is None or row.ts > slot["latest_ts"]:
            slot["latest_ts"] = row.ts

    items = [
        ParticipantSummaryItem(
            participant_id=pid,
            session_count=data["session_count"],
            accepted_count=data["accepted_count"],
            rejected_count=data["rejected_count"],
            modules_present=sorted(cast(set[ModuleName], data["modules"])),
            latest_ts=data["latest_ts"],
            latest_prompt_id=data["latest_prompt_id"],
        )
        for pid, data in sorted(summary.items())
    ]
    return ParticipantsResponse(participants=items)


@router.get("/report/{pid}", response_model=ReportResponse)
def get_report(
    pid: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReportResponse:
    rows = _check_access(db, user, pid)
    hist: list[dict] = []
    for row in rows:
        hist.append(
            {
                "module": row.module,
                "version": row.version,
                "ts": row.ts,
                "prompt_id": row.prompt_id,
                "features": json.loads(row.features_json),
                "quality": json.loads(row.quality_json),
                **json.loads(row.result_json),
            }
        )
    latest = {h["module"]: h for h in hist}
    scores = [h["score"] for h in latest.values() if h["score"] is not None]
    overall = round(sum(scores) / len(scores), 2) if scores else None
    return ReportResponse(
        overall=overall,
        status=label(overall) if scores else "building baseline",
        modules_used=len(scores),
        explanation=[plain(m, h["status"], h["why"]) for m, h in latest.items()],
        history=[HistoryItem(**h) for h in hist],
    )


@router.get("/quality/{pid}", response_model=QualityReportResponse)
def get_quality_report(
    pid: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QualityReportResponse:
    _check_access(db, user, pid)
    rows = db.scalars(
        select(QualityLog).where(QualityLog.pid == pid).order_by(QualityLog.id.desc())
    ).all()
    items = [
        QualityLogItem(
            id=row.id,
            pid=row.pid,
            module=cast(ModuleName, row.module),
            version=row.version,
            ts=row.ts,
            ok=row.ok,
            reasons=json.loads(row.reasons_json),
        )
        for row in rows
    ]
    accepted = sum(1 for item in items if item.ok)
    rejected = len(items) - accepted
    return QualityReportResponse(
        participant=pid,
        total=len(items),
        accepted=accepted,
        rejected=rejected,
        items=items,
    )


def _latest_text_features(rows: Sequence[SessionRecord]) -> dict[str, float | None] | None:
    text_rows = [row for row in rows if row.module == "text"]
    if not text_rows:
        return None
    return json.loads(text_rows[-1].features_json)


@router.get("/researcher/experimental/{pid}", response_model=ExperimentalModelResponse)
def get_experimental_prediction(
    pid: str,
    _user: User = Depends(require_role("researcher")),
    db: Session = Depends(get_db),
) -> ExperimentalModelResponse:
    rows = db.scalars(
        select(SessionRecord).where(SessionRecord.pid == pid).order_by(SessionRecord.id)
    ).all()
    result = predict_keystroke_experimental(_latest_text_features(rows))
    return ExperimentalModelResponse(**result)


@router.get("/report/{pid}/pdf")
def download_report_pdf(
    pid: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    report_obj = get_report(pid=pid, user=user, db=db)
    experimental = None
    if user.role == "researcher":
        rows = db.scalars(
            select(SessionRecord).where(SessionRecord.pid == pid).order_by(SessionRecord.id)
        ).all()
        experimental = predict_keystroke_experimental(_latest_text_features(rows))
    pdf_bytes = build_report_pdf(
        participant_id=pid,
        role=user.role,
        report=report_obj.model_dump(),
        experimental=experimental,
    )
    safe_pid = re.sub(r"[^A-Za-z0-9_-]", "_", pid) or "participant"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="neurotrace_{safe_pid}.pdf"'},
    )


@router.delete("/participant/{pid}", response_model=DeleteResponse)
def delete_participant(
    pid: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DeleteResponse:
    rows = _check_access(db, user, pid)
    for row in rows:
        delete_artifact(row.artifact_path)
    db.execute(delete(SessionRecord).where(SessionRecord.pid == pid))
    db.execute(delete(QualityLog).where(QualityLog.pid == pid))
    db.execute(delete(ConsentRecord).where(ConsentRecord.participant_id == pid))
    db.commit()
    return DeleteResponse(deleted=pid)

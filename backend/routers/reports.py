import json
from collections.abc import Sequence
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from backend.core.baseline import label
from backend.database import get_db
from backend.models import ConsentRecord, SessionRecord, User
from backend.schemas import DeleteResponse, HistoryItem, ReportResponse
from backend.security import get_current_user
from backend.storage import delete_artifact
from backend.xai.explain import plain

router = APIRouter(prefix="/api", tags=["reports"])


def _check_access(db: Session, user: User, pid: str) -> Sequence[SessionRecord]:
    rows = db.scalars(
        select(SessionRecord).where(SessionRecord.pid == pid).order_by(SessionRecord.id)
    ).all()
    if user.role != "researcher" and rows:
        if user.id not in {row.created_by_user_id for row in rows}:
            raise HTTPException(403, "You do not have access to this participant ID")
    return rows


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
    db.execute(delete(ConsentRecord).where(ConsentRecord.participant_id == pid))
    db.commit()
    return DeleteResponse(deleted=pid)

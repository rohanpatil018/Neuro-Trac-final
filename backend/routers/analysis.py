import json
import time
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session
from backend.config import MAX_UPLOAD_BYTES
from backend.core.baseline import compare
from backend.database import get_db
from backend.models import ConsentRecord, QualityLog, SessionRecord, User
from backend.modules import eyes, keystroke, speech
from backend.schemas import SessionResultResponse, TypingRequest
from backend.security import get_current_user
from backend.storage import save_media_artifact
from backend.xai.explain import attribute

router = APIRouter(prefix="/api", tags=["analysis"])


def _check_consent_and_pid(pid: str, consent: bool) -> str:
    if not consent:
        raise HTTPException(403, "Consent is required")
    cleaned = pid.strip()
    if not cleaned:
        raise HTTPException(422, "Participant ID is required")
    return cleaned


def _check_ownership(db: Session, user: User, pid: str) -> None:
    if user.role == "researcher":
        return
    session_owners = set(
        db.scalars(select(SessionRecord.created_by_user_id).where(SessionRecord.pid == pid)).all()
    )
    quality_owners = set(
        db.scalars(select(QualityLog.created_by_user_id).where(QualityLog.pid == pid)).all()
    )
    all_owners = session_owners | quality_owners
    if all_owners and user.id not in all_owners:
        raise HTTPException(403, "You do not have access to this participant ID")


async def _read_body_limited(request: Request, max_bytes: int = MAX_UPLOAD_BYTES) -> bytes:
    buf = bytearray()
    async for chunk in request.stream():
        if len(buf) + len(chunk) > max_bytes:
            raise HTTPException(413, "Recording too large")
        buf.extend(chunk)
    return bytes(buf)


def _run_module(
    db: Session,
    user: User,
    pid: str,
    module_name: str,
    output: dict,
    raw_media: bytes | None = None,
    prompt_id: str | None = None,
) -> SessionResultResponse:
    quality = output["quality"]
    now_ts = time.time()
    if not quality["ok"]:
        # Log only metadata and rejection reasons; never store rejected recordings.
        db.add(
            QualityLog(
                pid=pid,
                module=module_name,
                version=output["version"],
                ts=now_ts,
                ok=False,
                reasons_json=json.dumps(quality["reasons"]),
                created_by_user_id=user.id,
            )
        )
        db.commit()
        raise HTTPException(422, "; ".join(quality["reasons"]) or "Input failed quality checks")

    db.add(ConsentRecord(participant_id=pid, given=True, recorded_by_user_id=user.id))
    db.add(
        QualityLog(
            pid=pid,
            module=module_name,
            version=output["version"],
            ts=now_ts,
            ok=True,
            reasons_json="[]",
            created_by_user_id=user.id,
        )
    )

    old_rows = db.scalars(
        select(SessionRecord)
        .where(SessionRecord.pid == pid, SessionRecord.module == module_name)
        .order_by(SessionRecord.id)
    ).all()
    hist = [json.loads(row.features_json) for row in old_rows]
    quals = [json.loads(row.quality_json) for row in old_rows]
    good_hist = [f for f, q in zip(hist, quals) if q.get("ok", True)]

    r = compare(hist, output["features"], qualities=quals)
    prev = json.loads(old_rows[-1].result_json).get("z", {}) if old_rows else {}
    r["persistent"] = [k for k, v in r["z"].items() if abs(v) >= 2 and abs(prev.get(k, 0)) >= 2]
    r["why"] = attribute(output["features"], good_hist, r["z"]) if r["z"] else []

    clean_prompt_id = (prompt_id or "").strip()[:64] or None
    artifact_path = save_media_artifact(module_name, raw_media) if raw_media is not None else None
    db.add(
        SessionRecord(
            pid=pid,
            module=module_name,
            version=output["version"],
            ts=now_ts,
            features_json=json.dumps(output["features"]),
            quality_json=json.dumps(quality),
            result_json=json.dumps(r),
            artifact_path=artifact_path,
            prompt_id=clean_prompt_id,
            created_by_user_id=user.id,
        )
    )
    db.commit()

    return SessionResultResponse(
        module=output["module"],
        version=output["version"],
        features=output["features"],
        quality=quality,
        prompt_id=clean_prompt_id,
        **r,
    )


@router.post("/text", response_model=SessionResultResponse)
def analyze_text(
    payload: TypingRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionResultResponse:
    pid = _check_consent_and_pid(payload.participant, payload.consent)
    _check_ownership(db, user, pid)
    output = keystroke.extract(payload.text, payload.keys, payload.seconds)
    return _run_module(db, user, pid, "text", output, prompt_id=payload.prompt_id)


@router.post("/{module}", response_model=SessionResultResponse)
async def analyze_media(
    module: str,
    participant: str,
    consent: bool,
    request: Request,
    prompt_id: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionResultResponse:
    fn = {"speech": speech.extract, "eyes": eyes.extract}.get(module)
    if fn is None:
        raise HTTPException(404)
    pid = _check_consent_and_pid(participant, consent)
    _check_ownership(db, user, pid)
    data = await _read_body_limited(request)
    output = fn(data)
    return _run_module(db, user, pid, module, output, raw_media=data, prompt_id=prompt_id)

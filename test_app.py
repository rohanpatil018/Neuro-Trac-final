import asyncio
import base64
import importlib
import io
import json
import os
import random
import re
import sqlite3
import sys
import tempfile
import wave
import zlib
from types import SimpleNamespace
from typing import Any, cast
import cv2
import numpy as np
from alembic import command
from alembic.config import Config
from fastapi import HTTPException, Request
from fastapi.testclient import TestClient
from sqlalchemy import select
import app
from backend.database import get_session_factory, init_db
from backend.models import ConsentRecord, QualityLog, ResearcherOTP, SessionRecord, User
from backend.modules import eyes, keystroke, speech
from backend.rate_limit import reset_rate_limiter
from backend.routers import auth as auth_router
from backend.routers.analysis import _read_body_limited

SAMPLE_TEXT = "i went to the market and bought fruit. " * 9
_SENT_OTPS: dict[str, list[str]] = {}


def _install_email_mock():
    _SENT_OTPS.clear()
    auth_router.send_researcher_otp_email = lambda email, code: _SENT_OTPS.setdefault(email, []).append(code)


def make_client(store_media: bool = False):
    reset_rate_limiter()
    _install_email_mock()
    tmp = tempfile.mkdtemp()
    os.environ["SQLITE_PATH"] = os.path.join(tmp, "t.db")
    os.environ["JWT_SECRET"] = "test-secret-for-unit-tests-only-1234567890"
    os.environ["RESEARCHER_ALLOWED_EMAILS"] = "res@example.org,exp_r@example.org,pr_r@example.org,json_r@example.org,otp_ok@example.org"
    os.environ["MEDIA_STORAGE_DIR"] = os.path.join(tmp, "storage")
    os.environ["STORE_MEDIA"] = "true" if store_media else "false"
    os.environ["LOGIN_RATE_LIMIT_MAX"] = "10"
    os.environ["LOGIN_RATE_LIMIT_WINDOW_SEC"] = "60"
    os.environ["OTP_RESEND_MAX"] = "3"
    os.environ["OTP_RESEND_WINDOW_SEC"] = "300"
    os.environ.pop("DATABASE_URL", None)
    init_db()
    return TestClient(app.app), tmp


def _pdf_text(pdf_bytes: bytes) -> str:
    chunks = [pdf_bytes.decode("latin-1", errors="ignore")]
    for match in re.finditer(rb"stream\r?\n(.*?)endstream", pdf_bytes, re.S):
        raw = match.group(1).strip()
        a85_input = raw if raw.startswith(b"<~") else b"<~" + raw
        try:
            decoded = base64.a85decode(a85_input, adobe=True)
        except ValueError:
            decoded = raw
        try:
            chunks.append(zlib.decompress(decoded).decode("latin-1", errors="ignore"))
        except zlib.error:
            pass
    return "\n".join(chunks)


def register_and_auth(c: TestClient, email: str, role: str = "participant"):
    if role == "researcher":
        send_resp = c.post("/api/auth/researcher/send-code", json={"email": email})
        assert send_resp.status_code == 200, send_resp.text
        code = _SENT_OTPS[email][-1]
        r = c.post(
            "/api/auth/researcher/verify-code",
            json={"email": email, "password": "password123", "code": code},
        )
        assert r.status_code == 201, r.text
        return {"Authorization": f"Bearer {r.json()['access_token']}"}
    r = c.post("/api/auth/register", json={"email": email, "password": "password123", "role": "participant"})
    assert r.status_code == 201, r.text
    token = r.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def typing(c: TestClient, headers: dict, hold, participant="a", consent=True, step=200, count=300, prompt_id=None):
    k = [[i * step, i * step + hold + random.uniform(-5, 5), 0] for i in range(count)]
    body = {"participant": participant, "consent": consent, "text": SAMPLE_TEXT, "keys": k, "seconds": 60}
    if prompt_id is not None:
        body["prompt_id"] = prompt_id
    return c.post("/api/text", headers=headers, json=body)


def wav(sec, channels=1, sampwidth=2):
    sr = 16000
    t = np.arange(sr * sec) / sr
    x = 0.4 * np.sin(2 * np.pi * 150 * t) * ((t % 2) < 1.5)
    if channels > 1:
        x = np.column_stack([x] * channels).ravel()
    if sampwidth == 1:
        raw = ((x + 1.0) * 127.5).clip(0, 255).astype(np.uint8).tobytes()
    elif sampwidth == 2:
        raw = (x * 32767).astype(np.int16).tobytes()
    elif sampwidth == 3:
        vals = (x * 8388607).astype("<i4").tobytes()
        raw = b"".join(vals[i : i + 3] for i in range(0, len(vals), 4))
    else:
        raise ValueError(f"Unsupported sample width in helper: {sampwidth}")
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(channels)
        w.setsampwidth(sampwidth)
        w.setframerate(sr)
        w.writeframes(raw)
    return b.getvalue()


def test_core_flow_with_jwt_and_contract():
    c, tmp = make_client(store_media=True)
    # Unauthenticated requests must fail with 401
    assert c.get("/api/report/a").status_code == 401
    assert c.get("/api/health").status_code == 200

    p1 = register_and_auth(c, "p1@example.org", "participant")
    p2 = register_and_auth(c, "p2@example.org", "participant")
    # Direct researcher signup via /api/auth/register is blocked (requires email OTP)
    bad_res = c.post(
        "/api/auth/register",
        json={"email": "bad@example.org", "password": "password123", "role": "researcher"},
    )
    assert bad_res.status_code == 403
    researcher = register_and_auth(c, "res@example.org", "researcher")

    # Login via JSON and OAuth2 form /token
    assert c.post("/api/auth/login", json={"email": "p1@example.org", "password": "password123"}).status_code == 200
    assert c.post("/api/auth/login", json={"email": "p1@example.org", "password": "wrong"}).status_code == 401
    tok_form = c.post("/api/auth/token", data={"username": "p1@example.org", "password": "password123"})
    assert tok_form.status_code == 200 and tok_form.json()["token_type"] == "bearer"
    assert c.get("/api/auth/me", headers=p1).json()["role"] == "participant"

    # Consent enforcement across all 3 modules
    assert typing(c, p1, 100, consent=False).status_code == 403
    assert c.post("/api/speech?participant=a&consent=false", headers=p1, content=b"x").status_code == 403
    assert c.post("/api/eyes?participant=a&consent=false", headers=p1, content=b"x").status_code == 403

    # First 5 baseline sessions
    for _ in range(5):
        resp = typing(c, p1, 100)
        assert resp.status_code == 200, resp.text
        data = resp.json()
        assert data["score"] is None
        assert data["quality"] == {"ok": True, "reasons": []}
        assert data["version"] == keystroke.VERSION

    usual = typing(c, p1, 100).json()
    assert usual["score"] < 2 and usual["status"] == "usual"

    typing(c, p1, 300)
    r = typing(c, p1, 300).json()
    assert "hold_median_ms" in r["persistent"], r
    assert r["why"][0]["feature"] == "hold_median_ms" and abs(sum(w["points"] for w in r["why"]) - r["score"]) < 0.1

    # Speech + local artifact storage
    sr = c.post("/api/speech?participant=a&consent=true", headers=p1, content=wav(20))
    assert sr.status_code == 200, sr.text
    f = sr.json()["features"]
    assert abs(f["pitch_median_hz"] - 150) < 5 and abs(f["pause_ratio"] - 0.25) < 0.03, f
    assert sr.json()["version"] == speech.VERSION and sr.json()["quality"]["ok"] is True
    stored_files = os.listdir(os.path.join(tmp, "storage"))
    assert len(stored_files) == 1 and stored_files[0].endswith(".wav")

    assert c.post("/api/speech?participant=a&consent=true", headers=p1, content=b"x").status_code == 422

    # Eyes rejection on all-black video
    p = os.path.join(tempfile.mkdtemp(), "b.webm")
    w = cv2.VideoWriter(p, cv2.VideoWriter_fourcc(*"VP80"), 30, (320, 240))
    for _ in range(180):
        w.write(np.zeros((240, 320, 3), np.uint8))
    w.release()
    with open(p, "rb") as fp:
        er = c.post("/api/eyes?participant=a&consent=true", headers=p1, content=fp.read())
    assert er.status_code == 422, er.text
    print("eyes rejection:", er.json()["detail"])

    # Participant isolation vs researcher access (including wrong role + PDF + experimental)
    assert c.get("/api/report/a", headers=p2).status_code == 403
    assert c.get("/api/report/a/pdf", headers=p2).status_code == 403
    assert c.get("/api/quality/a", headers=p2).status_code == 403
    assert c.delete("/api/participant/a", headers=p2).status_code == 403
    assert c.get("/api/participants", headers=p1).status_code == 403
    assert c.get("/api/researcher/experimental/a", headers=p1).status_code == 403
    assert c.get("/api/report/a", headers=researcher).json()["modules_used"] == 1

    # PDF reports: plain language for participant; features + z-scores for researcher
    p_pdf = c.get("/api/report/a/pdf", headers=p1)
    assert p_pdf.status_code == 200 and p_pdf.headers["content-type"] == "application/pdf"
    assert p_pdf.content.startswith(b"%PDF-")
    p_txt = _pdf_text(p_pdf.content)
    assert "Plain-language explanation" in p_txt
    assert "Researcher details" not in p_txt
    assert "Experimental keystroke classifier" not in p_txt

    r_pdf = c.get("/api/report/a/pdf", headers=researcher)
    assert r_pdf.status_code == 200 and r_pdf.content.startswith(b"%PDF-")
    r_txt = _pdf_text(r_pdf.content)
    assert "Researcher details" in r_txt
    assert "z-score" in r_txt
    assert "Experimental keystroke classifier" in r_txt

    # Quality log records accepted and rejected samples (no rejected files stored)
    qr = c.get("/api/quality/a", headers=p1)
    assert qr.status_code == 200, qr.text
    qdata = qr.json()
    assert qdata["accepted"] == 9  # 8 text + 1 speech
    assert qdata["rejected"] == 2  # 1 bad speech + 1 black eyes video
    assert any("WAV" in r for item in qdata["items"] if not item["ok"] for r in item["reasons"])
    assert any("usable frames" in r for item in qdata["items"] if not item["ok"] for r in item["reasons"])
    assert len(os.listdir(os.path.join(tmp, "storage"))) == 1  # only the accepted WAV was saved

    # Researcher participants directory
    pr = c.get("/api/participants", headers=researcher)
    assert pr.status_code == 200, pr.text
    plist = pr.json()["participants"]
    assert len(plist) == 1 and plist[0]["participant_id"] == "a"
    assert plist[0]["session_count"] == 9 and plist[0]["accepted_count"] == 9 and plist[0]["rejected_count"] == 2
    assert plist[0]["modules_present"] == ["speech", "text"]

    # Consent records persisted
    with get_session_factory()() as db:
        consents = db.scalars(select(ConsentRecord).where(ConsentRecord.participant_id == "a")).all()
        assert len(consents) >= 1 and all(rec.given for rec in consents)

    # Delete removes DB rows (including quality logs) AND local artifact files
    assert c.delete("/api/participant/a", headers=p1).status_code == 200
    assert c.get("/api/report/a", headers=p1).json()["history"] == []
    assert c.get("/api/quality/a", headers=p1).json()["total"] == 0
    assert os.listdir(os.path.join(tmp, "storage")) == []
    with get_session_factory()() as db:
        assert db.scalars(select(QualityLog).where(QualityLog.pid == "a")).all() == []


def test_module_output_contract_directly():
    bad_text = keystroke.extract("too short", [], 0)
    assert bad_text["module"] == "text" and bad_text["version"] == keystroke.VERSION
    assert bad_text["quality"]["ok"] is False and bad_text["quality"]["reasons"]
    assert all(v is None for v in bad_text["features"].values())

    bad_speech = speech.extract(b"not-a-wav")
    assert bad_speech["module"] == "speech" and bad_speech["version"] == speech.VERSION
    assert bad_speech["quality"]["ok"] is False and bad_speech["quality"]["reasons"]
    assert all(v is None for v in bad_speech["features"].values())

    bad_eyes = eyes.extract(b"not-a-video")
    assert bad_eyes["module"] == "eyes" and bad_eyes["version"] == eyes.VERSION
    assert bad_eyes["quality"]["ok"] is False and bad_eyes["quality"]["reasons"]
    assert all(v is None for v in bad_eyes["features"].values())


def test_empty_hold_and_gap_rejected():
    c, _ = make_client()
    headers = register_and_auth(c, "empty@example.org")
    r = typing(c, headers, hold=1500, step=200, count=250)
    assert r.status_code == 422, r.text
    r = typing(c, headers, hold=100, step=4000, count=250)
    assert r.status_code == 422, r.text


def test_reject_non_mono_16bit_wav():
    c, _ = make_client()
    headers = register_and_auth(c, "wav@example.org")
    for channels, sampwidth in [(2, 2), (1, 1), (1, 3)]:
        r = c.post(
            "/api/speech?participant=a&consent=true",
            headers=headers,
            content=wav(20, channels=channels, sampwidth=sampwidth),
        )
        assert r.status_code == 422, (channels, sampwidth, r.status_code, r.text)
        assert "mono 16-bit" in r.json()["detail"]


def test_index_served_from_other_cwd():
    c, _ = make_client()
    old_cwd = os.getcwd()
    try:
        os.chdir(tempfile.mkdtemp())
        r = c.get("/")
        assert r.status_code == 200, r.text
        assert "<title>NeuroTrace</title>" in r.text
    finally:
        os.chdir(old_cwd)


def test_streaming_upload_limit():
    class FakeRequest:
        async def stream(self):
            yield b"a" * 600
            yield b"b" * 600

    try:
        asyncio.run(_read_body_limited(cast(Request, FakeRequest()), max_bytes=1000))
        raise AssertionError("Expected HTTPException(413)")
    except HTTPException as exc:
        assert exc.status_code == 413


def test_alembic_migrates_legacy_s_table():
    db_path = os.path.join(tempfile.mkdtemp(), "legacy.db")
    con = sqlite3.connect(db_path)
    with con:
        con.execute("CREATE TABLE s(id integer primary key, pid text, module text, ts double precision, f text, r text)")
        con.execute(
            "INSERT INTO s(pid, module, ts, f, r) VALUES(?,?,?,?,?)",
            (
                "LEGACY1",
                "text",
                1700000000.0,
                json.dumps({"hold_median_ms": 110.0}),
                json.dumps({"status": "building baseline (1/5)", "z": {}, "score": None, "persistent": [], "why": []}),
            ),
        )
    con.close()

    os.environ["SQLITE_PATH"] = db_path
    os.environ.pop("DATABASE_URL", None)
    cfg = Config(os.path.join(os.path.dirname(os.path.abspath(__file__)), "alembic.ini"))
    cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_path.replace(os.sep, '/')}")
    command.upgrade(cfg, "head")

    with get_session_factory()() as db:
        rows = db.scalars(select(SessionRecord).where(SessionRecord.pid == "LEGACY1")).all()
        assert len(rows) == 1
        assert json.loads(rows[0].features_json)["hold_median_ms"] == 110.0
        assert rows[0].version == "0.1.0"
        assert rows[0].prompt_id is None
        assert json.loads(rows[0].quality_json)["ok"] is True
        # Ensure 0002, 0003, and 0004 migrations ran
        assert db.scalars(select(QualityLog)).all() == []
        assert db.scalars(select(ResearcherOTP)).all() == []


def test_researcher_email_otp_flow():
    import time

    c, _ = make_client()
    # Unapproved email: same neutral message, no email sent, no DB row
    r_unapproved = c.post("/api/auth/researcher/send-code", json={"email": "stranger@example.org"})
    r_approved = c.post("/api/auth/researcher/send-code", json={"email": "otp_ok@example.org"})
    assert r_unapproved.status_code == 200 and r_approved.status_code == 200
    assert r_unapproved.json() == r_approved.json()
    assert "stranger@example.org" not in _SENT_OTPS
    assert len(_SENT_OTPS["otp_ok@example.org"]) == 1
    code = _SENT_OTPS["otp_ok@example.org"][0]
    assert code.isdigit() and len(code) == 6

    # Only a hash is stored (never plaintext code)
    with get_session_factory()() as db:
        assert db.scalars(select(ResearcherOTP).where(ResearcherOTP.email == "stranger@example.org")).all() == []
        otp = db.scalar(select(ResearcherOTP).where(ResearcherOTP.email == "otp_ok@example.org"))
        assert otp is not None and code not in otp.code_hash and otp.code_hash.startswith("scrypt$")
        assert db.scalar(select(User).where(User.email == "otp_ok@example.org")) is None

    # Resend rate limiting (applies identically to unapproved emails too)
    assert c.post("/api/auth/researcher/send-code", json={"email": "stranger@example.org"}).status_code == 200
    assert c.post("/api/auth/researcher/send-code", json={"email": "stranger@example.org"}).status_code == 200
    rl = c.post("/api/auth/researcher/send-code", json={"email": "stranger@example.org"})
    assert rl.status_code == 429 and "Retry-After" in rl.headers

    # 5 wrong attempts invalidate the OTP (even correct code fails afterwards)
    for _ in range(5):
        bad = c.post(
            "/api/auth/researcher/verify-code",
            json={"email": "otp_ok@example.org", "password": "password123", "code": "000000" if code != "000000" else "999999"},
        )
        assert bad.status_code == 400
    locked = c.post(
        "/api/auth/researcher/verify-code",
        json={"email": "otp_ok@example.org", "password": "password123", "code": code},
    )
    assert locked.status_code == 400

    # Expired OTP rejected
    reset_rate_limiter()
    assert c.post("/api/auth/researcher/send-code", json={"email": "otp_ok@example.org"}).status_code == 200
    exp_code = _SENT_OTPS["otp_ok@example.org"][-1]
    with get_session_factory()() as db:
        otp = db.scalar(select(ResearcherOTP).where(ResearcherOTP.email == "otp_ok@example.org", ResearcherOTP.used.is_(False)))
        assert otp is not None
        otp.expires_at = time.time() - 1
        db.commit()
    assert c.post(
        "/api/auth/researcher/verify-code",
        json={"email": "otp_ok@example.org", "password": "password123", "code": exp_code},
    ).status_code == 400

    # Valid OTP creates researcher account; single-use prevents replay
    reset_rate_limiter()
    assert c.post("/api/auth/researcher/send-code", json={"email": "otp_ok@example.org"}).status_code == 200
    good_code = _SENT_OTPS["otp_ok@example.org"][-1]
    ok = c.post(
        "/api/auth/researcher/verify-code",
        json={"email": "otp_ok@example.org", "password": "password123", "code": good_code},
    )
    assert ok.status_code == 201 and ok.json()["user"]["role"] == "researcher"
    replay = c.post(
        "/api/auth/researcher/verify-code",
        json={"email": "otp_ok@example.org", "password": "password123", "code": good_code},
    )
    assert replay.status_code == 400


def test_prompt_id_persisted_and_returned():
    from backend.modules import eyes as eyes_mod

    c, _ = make_client()
    p1 = register_and_auth(c, "pr_p@example.org", "participant")
    res = register_and_auth(c, "pr_r@example.org", "researcher")

    t = typing(c, p1, 100, participant="pr1", prompt_id="typing_day")
    assert t.status_code == 200 and t.json()["prompt_id"] == "typing_day"

    s = c.post("/api/speech?participant=pr1&consent=true&prompt_id=speech_room", headers=p1, content=wav(16))
    assert s.status_code == 200 and s.json()["prompt_id"] == "speech_room"

    orig_extract = eyes_mod.extract
    eyes_mod.extract = lambda _data: {
        "module": "eyes",
        "version": eyes_mod.VERSION,
        "features": {"blink_rate_per_min": 16.0, "blink_duration_ms": 150.0, "eye_openness": 0.28, "center_gaze_pct": 85.0},
        "quality": {"ok": True, "reasons": []},
    }
    try:
        e = c.post("/api/eyes?participant=pr1&consent=true&prompt_id=eyes_center_dot", headers=p1, content=b"stub")
        assert e.status_code == 200 and e.json()["prompt_id"] == "eyes_center_dot"
    finally:
        eyes_mod.extract = orig_extract

    rep = c.get("/api/report/pr1", headers=p1).json()
    assert [h["prompt_id"] for h in rep["history"]] == ["typing_day", "speech_room", "eyes_center_dot"]

    plist = c.get("/api/participants", headers=res).json()["participants"]
    row = next(item for item in plist if item["participant_id"] == "pr1")
    assert row["latest_prompt_id"] == "eyes_center_dot"


def test_login_rate_limit():
    c, _ = make_client()
    os.environ["LOGIN_RATE_LIMIT_MAX"] = "3"
    os.environ["LOGIN_RATE_LIMIT_WINDOW_SEC"] = "60"
    register_and_auth(c, "rl@example.org")
    for _ in range(3):
        r = c.post("/api/auth/login", json={"email": "rl@example.org", "password": "wrong"})
        assert r.status_code == 401
    blocked = c.post("/api/auth/login", json={"email": "rl@example.org", "password": "wrong"})
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers


def test_experimental_model_unavailable_and_available():
    c, _ = make_client()
    p1 = register_and_auth(c, "exp_p@example.org", "participant")
    res = register_and_auth(c, "exp_r@example.org", "researcher")
    typing(c, p1, 100, participant="exp1")

    # Wrong role blocked
    assert c.get("/api/researcher/experimental/exp1", headers=p1).status_code == 403

    # Missing model -> "not available"
    old_path = os.environ.get("KEYSTROKE_MODEL_PATH")
    os.environ["KEYSTROKE_MODEL_PATH"] = os.path.join(tempfile.mkdtemp(), "missing.json")
    try:
        r_missing = c.get("/api/researcher/experimental/exp1", headers=res)
        assert r_missing.status_code == 200
        body = r_missing.json()
        assert body["available"] is False and body["status"] == "not available" and body["experimental"] is True
    finally:
        if old_path is None:
            os.environ.pop("KEYSTROKE_MODEL_PATH", None)
        else:
            os.environ["KEYSTROKE_MODEL_PATH"] = old_path

    # If trained JSON artifact exists in repo, verify pure-NumPy probability + contributions output
    repo_model = os.path.join(os.path.dirname(os.path.abspath(__file__)), "keystroke_model.json")
    if os.path.isfile(repo_model):
        r_ok = c.get("/api/researcher/experimental/exp1", headers=res)
        assert r_ok.status_code == 200, r_ok.text
        body = r_ok.json()
        assert body["available"] is True and body["experimental"] is True
        assert 0.0 <= body["probability"] <= 1.0
        assert body["contribution_method"] == "linear_log_odds"
        assert "NOT exact SHAP values" in body["contribution_note"]
        assert len(body["shap"]) == len(keystroke.TIMING_FEATURE_NAMES)


def test_json_logistic_inference_math():
    import math
    from backend.ml import predict_keystroke_experimental

    names = list(keystroke.TIMING_FEATURE_NAMES)
    fixture = {
        "model_name": "LogisticRegression",
        "feature_names": names,
        "scaler_mean": [100.0, 20.0, 200.0, 50.0, 5.0, 0.05],
        "scaler_scale": [10.0, 5.0, 40.0, 10.0, 1.0, 0.02],
        "coefficients": [0.8, -0.4, 0.5, 0.2, -0.6, 0.3],
        "intercept": -0.25,
    }
    sample_features = {
        "hold_median_ms": 110.0,   # scaled = +1.0 -> contrib = +0.8
        "hold_sd_ms": 15.0,        # scaled = -1.0 -> contrib = +0.4
        "gap_median_ms": 220.0,    # scaled = +0.5 -> contrib = +0.25
        "gap_sd_ms": 50.0,         # scaled =  0.0 -> contrib =  0.0
        "keys_per_sec": 4.0,       # scaled = -1.0 -> contrib = +0.6
        "backspace_rate": 0.03,    # scaled = -1.0 -> contrib = -0.3
    }
    expected_logit = -0.25 + (0.8 + 0.4 + 0.25 + 0.0 + 0.6 - 0.3)  # = 1.5
    expected_prob = 1.0 / (1.0 + math.exp(-expected_logit))

    tmp = tempfile.mkdtemp()
    model_path = os.path.join(tmp, "keystroke_model.json")
    with open(model_path, "w", encoding="utf-8") as fp:
        json.dump(fixture, fp)

    old_path = os.environ.get("KEYSTROKE_MODEL_PATH")
    os.environ["KEYSTROKE_MODEL_PATH"] = model_path
    try:
        out = predict_keystroke_experimental(sample_features)
        assert out["available"] is True and out["experimental"] is True
        assert out["model_name"] == "LogisticRegression"
        assert out["contribution_method"] == "linear_log_odds"
        assert "NOT exact SHAP values" in out["contribution_note"]
        assert abs(out["logit"] - expected_logit) < 1e-6
        assert abs(out["probability"] - expected_prob) < 1e-6
        by_name = {item["feature"]: item for item in out["shap"]}
        assert set(by_name.keys()) == set(names)
        assert abs(by_name["hold_median_ms"]["shap_value"] - 0.8) < 1e-6
        assert by_name["hold_median_ms"]["direction"] == "increases"
        assert abs(by_name["backspace_rate"]["shap_value"] - (-0.3)) < 1e-6
        assert by_name["backspace_rate"]["direction"] == "decreases"
        # Sorted by |contribution| descending
        assert out["shap"][0]["feature"] == "hold_median_ms"
        assert out["shap"][1]["feature"] == "keys_per_sec"

        # API check: researcher-only endpoint returns matching pure-NumPy math
        c, _ = make_client()
        p1 = register_and_auth(c, "json_p@example.org", "participant")
        res = register_and_auth(c, "json_r@example.org", "researcher")
        typing(c, p1, 100, participant="j1")
        assert c.get("/api/researcher/experimental/j1", headers=p1).status_code == 403
        api_out = c.get("/api/researcher/experimental/j1", headers=res)
        assert api_out.status_code == 200, api_out.text
        api_body = api_out.json()
        assert api_body["available"] is True and 0.0 <= api_body["probability"] <= 1.0
        assert api_body["contribution_method"] == "linear_log_odds"
        assert "NOT exact SHAP values" in api_body["contribution_note"]

        # Mismatched feature ordering rejected safely
        bad_order = dict(fixture, feature_names=list(reversed(names)))
        with open(model_path, "w", encoding="utf-8") as fp:
            json.dump(bad_order, fp)
        assert predict_keystroke_experimental(sample_features)["status"] == "not available"

        # Zero scaler_scale rejected safely (no divide-by-zero)
        bad_scale = dict(fixture, scaler_scale=[0.0, 5.0, 40.0, 10.0, 1.0, 0.02])
        with open(model_path, "w", encoding="utf-8") as fp:
            json.dump(bad_scale, fp)
        assert predict_keystroke_experimental(sample_features)["status"] == "not available"
    finally:
        if old_path is None:
            os.environ.pop("KEYSTROKE_MODEL_PATH", None)
        else:
            os.environ["KEYSTROKE_MODEL_PATH"] = old_path


def test_six_sessions_and_rejected_excluded_from_baseline():
    from backend.modules import eyes as eyes_mod

    c, _ = make_client()
    p1 = register_and_auth(c, "six@example.org", "participant")

    # Text: 5 good + 2 rejected interleaved + 6th good -> 6th scored
    for i in range(5):
        if i == 2:
            assert typing(c, p1, 1500, participant="s6", step=200, count=250).status_code == 422
            assert c.post("/api/text", headers=p1, json={"participant": "s6", "consent": True, "text": "short", "keys": [], "seconds": 1}).status_code == 422
        assert typing(c, p1, 100, participant="s6").json()["score"] is None
    sixth_text = typing(c, p1, 100, participant="s6").json()
    assert sixth_text["score"] is not None and sixth_text["score"] < 2

    # Speech: 5 good + 1 rejected invalid WAV interleaved + 6th good -> 6th scored
    good_wav = wav(16)
    for i in range(5):
        if i == 1:
            assert c.post("/api/speech?participant=s6&consent=true", headers=p1, content=b"bad").status_code == 422
        assert c.post("/api/speech?participant=s6&consent=true", headers=p1, content=good_wav).json()["score"] is None
    sixth_speech = c.post("/api/speech?participant=s6&consent=true", headers=p1, content=good_wav).json()
    assert sixth_speech["score"] is not None and sixth_speech["score"] < 2

    # Eyes: 5 good (stubbed extractor since no real-face video fixture) + 1 rejected + 6th good -> 6th scored
    orig_extract = eyes_mod.extract
    call_n = {"i": 0}

    def fake_eyes(_data):
        call_n["i"] += 1
        if call_n["i"] == 3:
            return {"module": "eyes", "version": eyes_mod.VERSION, "features": {k: None for k in eyes_mod.FEATURE_NAMES}, "quality": {"ok": False, "reasons": ["simulated low quality"]}}
        return {
            "module": "eyes",
            "version": eyes_mod.VERSION,
            "features": {"blink_rate_per_min": 16.0, "blink_duration_ms": 150.0, "eye_openness": 0.28, "center_gaze_pct": 85.0},
            "quality": {"ok": True, "reasons": []},
        }

    eyes_mod.extract = fake_eyes
    try:
        good_count = 0
        while good_count < 5:
            resp = c.post("/api/eyes?participant=s6&consent=true", headers=p1, content=b"stub")
            if resp.status_code == 200:
                assert resp.json()["score"] is None
                good_count += 1
            else:
                assert resp.status_code == 422
        sixth_eyes = c.post("/api/eyes?participant=s6&consent=true", headers=p1, content=b"stub").json()
        assert sixth_eyes["score"] is not None and sixth_eyes["score"] < 2
    finally:
        eyes_mod.extract = orig_extract

    rep = c.get("/api/report/s6", headers=p1).json()
    assert rep["modules_used"] == 3
    assert len(rep["history"]) == 18  # 6 per module, none of the 4 rejected included

    qual = c.get("/api/quality/s6", headers=p1).json()
    assert qual["accepted"] == 18 and qual["rejected"] == 4


def test_mediapipe_receives_real_timestamps():
    eye_src = os.path.join(os.path.dirname(os.path.abspath(__file__)), "eye_module", "src")
    if eye_src not in sys.path:
        sys.path.insert(0, eye_src)
    eye_capture_model = importlib.import_module("eye_capture_model")
    face_detector = importlib.import_module("face_detector")

    seen = []
    det: Any = object.__new__(face_detector.FaceDetector)
    det._frame_index = 0
    det._last_timestamp_ms = -1
    det._landmarker = SimpleNamespace(
        detect_for_video=lambda mp_img, ts_ms: (seen.append(ts_ms), SimpleNamespace(face_landmarks=[]))[1]
    )
    frame = np.zeros((4, 4, 3), np.uint8)
    det.detect(frame, timestamp_ms=0)
    det.detect(frame, timestamp_ms=67)
    det.detect(frame, timestamp_ms=133)
    det.detect(frame, timestamp_ms=100)  # non-monotonic -> bumped to 134
    assert seen == [0, 67, 133, 134], seen

    forwarded = []
    model: Any = object.__new__(eye_capture_model.EyeCaptureModel)
    model._detector = SimpleNamespace(detect=lambda f, timestamp_ms=None: (forwarded.append(timestamp_ms), None)[1])
    model._total_frame_count = 0
    model._valid_frame_count = 0
    model.process_frame(frame, 1.25)
    model.process_frame(frame, 1.317)
    assert forwarded == [1250, 1317], forwarded


if __name__ == "__main__":
    test_core_flow_with_jwt_and_contract()
    test_module_output_contract_directly()
    test_empty_hold_and_gap_rejected()
    test_reject_non_mono_16bit_wav()
    test_index_served_from_other_cwd()
    test_streaming_upload_limit()
    test_alembic_migrates_legacy_s_table()
    test_researcher_email_otp_flow()
    test_prompt_id_persisted_and_returned()
    test_login_rate_limit()
    test_experimental_model_unavailable_and_available()
    test_json_logistic_inference_math()
    test_six_sessions_and_rejected_excluded_from_baseline()
    test_mediapipe_receives_real_timestamps()
    print("ALL TESTS PASSED")

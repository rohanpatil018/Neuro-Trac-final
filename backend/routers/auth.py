import logging
import secrets
import time
from typing import cast
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select, update
from sqlalchemy.orm import Session
from backend.config import get_researcher_allowed_emails
from backend.database import get_db
from backend.email_service import send_researcher_otp_email
from backend.models import ResearcherOTP, User
from backend.rate_limit import enforce_login_rate_limit, enforce_otp_resend_rate_limit
from backend.schemas import (
    LoginRequest,
    RegisterRequest,
    ResearcherSendCodeRequest,
    ResearcherSendCodeResponse,
    ResearcherVerifyCodeRequest,
    Role,
    TokenResponse,
    UserPublic,
)
from backend.security import create_access_token, get_current_user, hash_password, verify_password

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/auth", tags=["auth"])

OTP_TTL_SECONDS = 600
OTP_MAX_ATTEMPTS = 5
NEUTRAL_SEND_MESSAGE = (
    "If this email is approved for researcher access, a 6-digit verification code has been sent."
)


def _normalize_email(raw: str) -> str:
    email = raw.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=422, detail="A valid email address is required")
    return email


def _token_response(user: User) -> TokenResponse:
    return TokenResponse(
        access_token=create_access_token(user),
        user=UserPublic(id=user.id, email=user.email, role=cast(Role, user.role)),
    )


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> TokenResponse:
    email = _normalize_email(payload.email)
    if payload.role == "researcher":
        raise HTTPException(
            status_code=403,
            detail="Researcher accounts require email verification with a one-time code",
        )

    existing = db.scalar(select(User).where(User.email == email))
    if existing is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists")

    user = User(email=email, password_hash=hash_password(payload.password), role="participant")
    db.add(user)
    db.commit()
    db.refresh(user)
    return _token_response(user)


@router.post("/researcher/send-code", response_model=ResearcherSendCodeResponse)
def send_researcher_code(
    payload: ResearcherSendCodeRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> ResearcherSendCodeResponse:
    email = _normalize_email(payload.email)
    enforce_otp_resend_rate_limit(request, email)

    allowed = get_researcher_allowed_emails()
    existing = db.scalar(select(User).where(User.email == email))
    if email in allowed and existing is None:
        # Invalidate any prior unused codes for this email before issuing a new one.
        db.execute(
            update(ResearcherOTP)
            .where(ResearcherOTP.email == email, ResearcherOTP.used.is_(False))
            .values(used=True)
        )
        code = f"{secrets.randbelow(1_000_000):06d}"
        otp_row = ResearcherOTP(
            email=email,
            code_hash=hash_password(f"{email}:{code}"),
            expires_at=time.time() + OTP_TTL_SECONDS,
            attempts=0,
            used=False,
        )
        db.add(otp_row)
        db.commit()
        try:
            send_researcher_otp_email(email, code)
        except Exception:
            # Never log the verification code or SMTP password.
            logger.error("Failed to deliver researcher verification email.")
            otp_row.used = True
            db.commit()

    # Always return the exact same message regardless of allowlist membership.
    return ResearcherSendCodeResponse(message=NEUTRAL_SEND_MESSAGE)


@router.post(
    "/researcher/verify-code",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
)
def verify_researcher_code(
    payload: ResearcherVerifyCodeRequest,
    db: Session = Depends(get_db),
) -> TokenResponse:
    email = _normalize_email(payload.email)
    code = payload.code.strip()
    if not code.isdigit() or len(code) != 6:
        raise HTTPException(status_code=400, detail="Invalid or expired verification code")

    otp_row = db.scalar(
        select(ResearcherOTP)
        .where(ResearcherOTP.email == email, ResearcherOTP.used.is_(False))
        .order_by(ResearcherOTP.id.desc())
    )
    if otp_row is None:
        raise HTTPException(status_code=400, detail="Invalid or expired verification code")

    if otp_row.expires_at < time.time() or otp_row.attempts >= OTP_MAX_ATTEMPTS:
        otp_row.used = True
        db.commit()
        raise HTTPException(status_code=400, detail="Invalid or expired verification code")

    if not verify_password(f"{email}:{code}", otp_row.code_hash):
        otp_row.attempts += 1
        if otp_row.attempts >= OTP_MAX_ATTEMPTS:
            otp_row.used = True
        db.commit()
        raise HTTPException(status_code=400, detail="Invalid or expired verification code")

    if email not in get_researcher_allowed_emails():
        otp_row.used = True
        db.commit()
        raise HTTPException(status_code=403, detail="Email is not approved for researcher access")

    existing = db.scalar(select(User).where(User.email == email))
    if existing is not None:
        otp_row.used = True
        db.commit()
        raise HTTPException(status_code=409, detail="An account with this email already exists")

    otp_row.used = True
    user = User(email=email, password_hash=hash_password(payload.password), role="researcher")
    db.add(user)
    db.commit()
    db.refresh(user)
    return _token_response(user)


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)) -> TokenResponse:
    email = payload.email.strip().lower()
    enforce_login_rate_limit(request, email)
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return _token_response(user)


@router.post("/token", response_model=TokenResponse)
def oauth2_token(
    request: Request,
    form: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
) -> TokenResponse:
    email = form.username.strip().lower()
    enforce_login_rate_limit(request, email)
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(form.password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return _token_response(user)


@router.get("/me", response_model=UserPublic)
def me(user: User = Depends(get_current_user)) -> UserPublic:
    return UserPublic(id=user.id, email=user.email, role=cast(Role, user.role))

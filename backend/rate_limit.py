import os
import threading
import time
from collections import defaultdict, deque
from fastapi import HTTPException, Request, status

_lock = threading.Lock()
_hits: dict[str, deque[float]] = defaultdict(deque)


def _max_attempts() -> int:
    return int(os.getenv("LOGIN_RATE_LIMIT_MAX", "10"))


def _window_seconds() -> int:
    return int(os.getenv("LOGIN_RATE_LIMIT_WINDOW_SEC", "60"))


def _otp_max_resends() -> int:
    return int(os.getenv("OTP_RESEND_MAX", "3"))


def _otp_window_seconds() -> int:
    return int(os.getenv("OTP_RESEND_WINDOW_SEC", "300"))


def reset_rate_limiter() -> None:
    with _lock:
        _hits.clear()


def enforce_rate_limit(key: str, max_attempts: int, window: int, detail: str) -> None:
    now = time.monotonic()
    cutoff = now - window
    with _lock:
        bucket = _hits[key]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= max_attempts:
            retry_after = max(1, int(window - (now - bucket[0])))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=detail,
                headers={"Retry-After": str(retry_after)},
            )
        bucket.append(now)


def enforce_login_rate_limit(request: Request, identifier: str) -> None:
    client_host = request.client.host if request.client else "unknown"
    enforce_rate_limit(
        f"login:{client_host}:{identifier.strip().lower()}",
        _max_attempts(),
        _window_seconds(),
        "Too many login attempts; please wait before trying again",
    )


def enforce_otp_resend_rate_limit(request: Request, identifier: str) -> None:
    client_host = request.client.host if request.client else "unknown"
    enforce_rate_limit(
        f"otp:{client_host}:{identifier.strip().lower()}",
        _otp_max_resends(),
        _otp_window_seconds(),
        "Too many verification code requests; please wait before trying again",
    )

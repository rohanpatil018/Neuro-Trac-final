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


def reset_rate_limiter() -> None:
    with _lock:
        _hits.clear()


def enforce_login_rate_limit(request: Request, identifier: str) -> None:
    max_attempts = _max_attempts()
    window = _window_seconds()
    client_host = request.client.host if request.client else "unknown"
    key = f"{client_host}:{identifier.strip().lower()}"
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
                detail="Too many login attempts; please wait before trying again",
                headers={"Retry-After": str(retry_after)},
            )
        bucket.append(now)

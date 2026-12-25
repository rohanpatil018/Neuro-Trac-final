"""Backward-compatible entrypoint so `uvicorn app:app` and Dockerfile keep working."""
from backend.main import app  # noqa: F401

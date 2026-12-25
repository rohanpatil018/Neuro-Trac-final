import uuid
from pathlib import Path
from backend.config import get_media_storage_dir, should_store_media

_EXT_MAP = {"speech": ".wav", "eyes": ".webm"}


def save_media_artifact(module: str, data: bytes) -> str | None:
    """Stores raw uploaded media locally when STORE_MEDIA=true; S3-compatible backend comes later."""
    if not should_store_media():
        return None
    storage_dir = get_media_storage_dir()
    storage_dir.mkdir(parents=True, exist_ok=True)
    ext = _EXT_MAP.get(module, ".bin")
    path = storage_dir / f"{uuid.uuid4().hex}{ext}"
    path.write_bytes(data)
    return str(path)


def delete_artifact(artifact_path: str | None) -> None:
    if not artifact_path:
        return
    try:
        path = Path(artifact_path).resolve()
        storage_dir = get_media_storage_dir().resolve()
        if storage_dir in path.parents and path.is_file():
            path.unlink()
    except OSError:
        pass

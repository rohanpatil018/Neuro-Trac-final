import importlib
import os
import sys
import tempfile
import cv2
from backend.config import EYE_MODULE_DIR

VERSION = "1.0.0"
FEATURE_NAMES = (
    "blink_rate_per_min",
    "blink_duration_ms",
    "eye_openness",
    "center_gaze_pct",
)

_EYE_SRC = str(EYE_MODULE_DIR / "src")
if _EYE_SRC not in sys.path:
    sys.path.insert(0, _EYE_SRC)


def _empty(reason: str) -> dict:
    return {
        "module": "eyes",
        "version": VERSION,
        "features": {name: None for name in FEATURE_NAMES},
        "quality": {"ok": False, "reasons": [reason]},
    }


def extract(data: bytes) -> dict:
    eye_capture_model = importlib.import_module("eye_capture_model")
    EyeCaptureModel = eye_capture_model.EyeCaptureModel

    with tempfile.TemporaryDirectory() as d:
        path = os.path.join(d, "v.webm")
        with open(path, "wb") as fp:
            fp.write(data)
        cap = cv2.VideoCapture(path)
        model = EyeCaptureModel(str(EYE_MODULE_DIR / "models" / "face_landmarker.task"))
        try:
            last = -1.0
            count = 0
            while True:
                ok, frame = cap.read()
                if not ok:
                    break
                t = cap.get(cv2.CAP_PROP_POS_MSEC) / 1000
                if t <= last:
                    t = last + 1 / 30
                last = t
                count += 1
                model.process_frame(frame, t)
            if count < 150:
                return _empty("Video too short or unreadable")
            s = model.get_session_features()
        finally:
            cap.release()
            model.close()

    if s.valid_frames_pct < 60:
        return _empty(f"Only {s.valid_frames_pct:.0f}% usable frames; improve light and face the camera")
    return {
        "module": "eyes",
        "version": VERSION,
        "features": {
            "blink_rate_per_min": s.blink_rate_per_min,
            "blink_duration_ms": s.mean_blink_duration_ms,
            "eye_openness": s.mean_ear,
            "center_gaze_pct": s.eye_movement_horizontal_distribution_pct.get("center", 0),
        },
        "quality": {"ok": True, "reasons": []},
    }

"""Pure-NumPy inference for the experimental Logistic Regression keystroke model."""
import json
import os
from pathlib import Path
from typing import Any
import numpy as np
from backend.config import BASE_DIR
from backend.modules.keystroke import TIMING_FEATURE_NAMES

EXPECTED_FEATURES = list(TIMING_FEATURE_NAMES)
CONTRIBUTION_METHOD = "linear_log_odds"
CONTRIBUTION_NOTE = (
    "Linear feature contributions in log-odds (coef * scaled_x). "
    "These are NOT exact SHAP values."
)
NOTE_TEXT = (
    "Experimental research classifier output only. Kept separate from the personal "
    "baseline score. Not a clinical tool and never a diagnosis."
)


def get_model_path() -> Path:
    raw = os.getenv("KEYSTROKE_MODEL_PATH", str(BASE_DIR / "keystroke_model.json"))
    return Path(raw)


def _sigmoid(z: float) -> float:
    if z >= 0:
        return float(1.0 / (1.0 + np.exp(-z)))
    exp_z = np.exp(z)
    return float(exp_z / (1.0 + exp_z))


def _unavailable(reason: str, model_name: str | None = None) -> dict[str, Any]:
    return {
        "available": False,
        "experimental": True,
        "label": "experimental",
        "status": "not available",
        "reason": reason,
        "model_name": model_name,
        "probability": None,
        "intercept": None,
        "logit": None,
        "contribution_method": CONTRIBUTION_METHOD,
        "contribution_note": CONTRIBUTION_NOTE,
        "shap": [],
        "note": NOTE_TEXT,
    }


def predict_keystroke_experimental(
    latest_text_features: dict[str, float | None] | None,
) -> dict[str, Any]:
    """Load keystroke_model.json and compute probability + linear log-odds contributions using NumPy only."""
    path = get_model_path()
    if not path.is_file():
        return _unavailable("not available: no keystroke_model.json artifact found")

    try:
        artifact = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return _unavailable(f"not available: failed to read model JSON ({exc})")

    if not isinstance(artifact, dict):
        return _unavailable("not available: invalid model JSON structure")

    model_name = str(artifact.get("model_name") or "LogisticRegression")
    feature_names = artifact.get("feature_names")
    if feature_names != EXPECTED_FEATURES:
        return _unavailable(
            "not available: feature_names do not match backend/modules/keystroke.py ordering",
            model_name=model_name,
        )

    try:
        mean = np.asarray(artifact["scaler_mean"], dtype=np.float64)
        scale = np.asarray(artifact["scaler_scale"], dtype=np.float64)
        coef = np.asarray(artifact["coefficients"], dtype=np.float64)
        intercept = float(artifact["intercept"])
    except (KeyError, TypeError, ValueError):
        return _unavailable("not available: missing or invalid model parameters", model_name=model_name)

    n_features = len(EXPECTED_FEATURES)
    if mean.shape != (n_features,) or scale.shape != (n_features,) or coef.shape != (n_features,):
        return _unavailable("not available: parameter vector length mismatch", model_name=model_name)
    if np.any(scale == 0):
        return _unavailable("not available: scaler_scale contains zero", model_name=model_name)
    if not (np.all(np.isfinite(mean)) and np.all(np.isfinite(scale)) and np.all(np.isfinite(coef)) and np.isfinite(intercept)):
        return _unavailable("not available: non-finite model parameters", model_name=model_name)

    if not latest_text_features:
        return _unavailable(
            "not available: no accepted typing session for this participant",
            model_name=model_name,
        )

    missing = [name for name in EXPECTED_FEATURES if latest_text_features.get(name) is None]
    if missing:
        return _unavailable(
            f"not available: missing features ({', '.join(missing)})",
            model_name=model_name,
        )

    x = np.array([float(latest_text_features[name]) for name in EXPECTED_FEATURES], dtype=np.float64)
    scaled_x = (x - mean) / scale
    contrib = coef * scaled_x
    logit = float(intercept + np.sum(contrib))
    prob = _sigmoid(logit)

    contributions = sorted(
        (
            {
                "feature": name,
                "value": round(float(x[idx]), 4),
                "shap_value": round(float(contrib[idx]), 4),
                "direction": "increases" if float(contrib[idx]) >= 0 else "decreases",
            }
            for idx, name in enumerate(EXPECTED_FEATURES)
        ),
        key=lambda item: -abs(item["shap_value"]),
    )

    return {
        "available": True,
        "experimental": True,
        "label": "experimental",
        "status": "experimental",
        "reason": None,
        "model_name": model_name,
        "probability": round(prob, 6),
        "intercept": round(intercept, 6),
        "logit": round(logit, 6),
        "contribution_method": CONTRIBUTION_METHOD,
        "contribution_note": CONTRIBUTION_NOTE,
        "shap": contributions,
        "note": NOTE_TEXT,
    }

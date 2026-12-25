import os
from pathlib import Path
from typing import Any
import joblib
import numpy as np
from backend.config import BASE_DIR

NOTE_TEXT = (
    "Experimental research classifier output only. Kept separate from the personal "
    "baseline score. Not a clinical tool and never a diagnosis."
)


def get_model_path() -> Path:
    raw = os.getenv("KEYSTROKE_MODEL_PATH", str(BASE_DIR / "keystroke_model.joblib"))
    return Path(raw)


def _unavailable(reason: str, model_name: str | None = None) -> dict[str, Any]:
    return {
        "available": False,
        "experimental": True,
        "label": "experimental",
        "status": "not available",
        "reason": reason,
        "model_name": model_name,
        "probability": None,
        "shap": [],
        "note": NOTE_TEXT,
    }


def _compute_shap_values(model: Any, x: np.ndarray, background: np.ndarray | None) -> list[float]:
    import shap

    # Pipeline with StandardScaler + linear estimator
    if hasattr(model, "named_steps") and "clf" in model.named_steps and "scaler" in model.named_steps:
        scaler = model.named_steps["scaler"]
        clf = model.named_steps["clf"]
        if hasattr(clf, "coef_"):
            x_scaled = scaler.transform(x)
            bg_scaled = scaler.transform(background) if background is not None and len(background) else x_scaled
            explainer = shap.LinearExplainer(clf, bg_scaled)
            vals = explainer.shap_values(x_scaled)
            arr = np.asarray(vals)
            return [float(v) for v in arr.reshape(-1)[: x.shape[1]]]

    # Tree-based models (RandomForest, XGBoost)
    cls_name = type(model).__name__.lower()
    if "forest" in cls_name or "xgb" in cls_name or "tree" in cls_name:
        explainer = shap.TreeExplainer(model)
        vals = explainer.shap_values(x)
        if isinstance(vals, list):
            arr = np.asarray(vals[-1])
        else:
            arr = np.asarray(vals)
            if arr.ndim == 3:
                arr = arr[:, :, -1]
        return [float(v) for v in arr[0]]

    # Generic fallback (e.g. SVM with RBF kernel) using compact kmeans background
    bg = background if background is not None and len(background) else x
    explainer = shap.KernelExplainer(lambda d: model.predict_proba(d)[:, 1], bg)
    vals = explainer.shap_values(x, nsamples=100, silent=True)
    arr = np.asarray(vals)
    return [float(v) for v in arr.reshape(-1)[: x.shape[1]]]


def predict_keystroke_experimental(latest_text_features: dict[str, float | None] | None) -> dict[str, Any]:
    path = get_model_path()
    if not path.is_file():
        return _unavailable("not available: no trained keystroke model found")

    try:
        artifact = joblib.load(path)
    except Exception as exc:  # pragma: no cover - corrupted artifact guard
        return _unavailable(f"not available: failed to load model ({exc})")

    model = artifact.get("model")
    names: list[str] = list(artifact.get("names") or [])
    model_name: str | None = artifact.get("model_name")
    background = artifact.get("background")
    if model is None or not names:
        return _unavailable("not available: invalid model artifact", model_name=model_name)

    if not latest_text_features:
        return _unavailable("not available: no accepted typing session for this participant", model_name=model_name)

    missing = [n for n in names if latest_text_features.get(n) is None]
    if missing:
        return _unavailable(f"not available: missing features ({', '.join(missing)})", model_name=model_name)

    x = np.array([[float(latest_text_features[n]) for n in names]], dtype=float)
    prob = float(model.predict_proba(x)[0, 1])

    try:
        shap_vals = _compute_shap_values(model, x, np.asarray(background, dtype=float) if background is not None else None)
    except Exception:
        shap_vals = [0.0 for _ in names]

    contributions = sorted(
        (
            {
                "feature": name,
                "value": round(float(x[0, idx]), 4),
                "shap_value": round(float(sv), 4),
                "direction": "increases" if sv >= 0 else "decreases",
            }
            for idx, (name, sv) in enumerate(zip(names, shap_vals))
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
        "probability": round(prob, 4),
        "shap": contributions,
        "note": NOTE_TEXT,
    }

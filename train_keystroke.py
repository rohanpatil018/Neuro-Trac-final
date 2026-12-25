"""Train and evaluate experimental keystroke models on neuroQWERTY using person-disjoint nested CV.

Usage:
    python train_keystroke.py [data_folder]   (defaults to ./data)
"""
from __future__ import annotations

import csv
import sys
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from sklearn.cluster import KMeans
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score, recall_score, roc_auc_score
from sklearn.model_selection import GridSearchCV, StratifiedGroupKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from xgboost import XGBClassifier

from backend.modules.keystroke import TIMING_FEATURE_NAMES, extract_timing_features

NAMES = list(TIMING_FEATURE_NAMES)
OUTER_SPLITS = 5
INNER_SPLITS = 3
RANDOM_STATE = 42


def load_recording_features(path: Path) -> tuple[dict[str, float] | None, int]:
    """Read a neuroQWERTY CSV and compute timing features matching backend/modules/keystroke.py."""
    keys: list[tuple[float, float, int]] = []
    skipped_rows = 0
    with path.open("r", encoding="utf-8", errors="ignore", newline="") as fp:
        for row in csv.reader(fp):
            if len(row) < 4:
                skipped_rows += 1
                continue
            try:
                down_ms = float(row[3]) * 1000.0
                up_ms = float(row[2]) * 1000.0
            except ValueError:
                skipped_rows += 1
                continue
            # Filter corrupted epoch-offset or non-monotonic timestamps (e.g. negative down_ms)
            if down_ms < 0 or up_ms < 0 or up_ms <= down_ms:
                skipped_rows += 1
                continue
            is_backspace = 1 if "backspace" in row[0].lower() else 0
            keys.append((down_ms, up_ms, is_backspace))

    if len(keys) < 2:
        return None, skipped_rows
    keys.sort()
    seconds = (keys[-1][1] - keys[0][0]) / 1000.0
    if seconds <= 0:
        return None, skipped_rows
    return extract_timing_features(keys, seconds), skipped_rows


def load_dataset(data_dir: Path) -> tuple[np.ndarray, np.ndarray, np.ndarray, dict[str, Any]]:
    if not data_dir.exists():
        raise SystemExit(f"Data directory not found: {data_dir}")

    gt_files = sorted(data_dir.rglob("GT_DataPD*.csv"))
    if not gt_files:
        raise SystemExit(f"No GT_DataPD*.csv files found under: {data_dir}")

    X_rows: list[list[float]] = []
    y_rows: list[int] = []
    groups: list[str] = []
    skipped_recordings = 0
    skipped_key_rows = 0
    per_cohort: dict[str, int] = {}

    for gt_path in gt_files:
        csv_lookup = {p.name: p for p in gt_path.parent.rglob("*.csv")}
        cohort_count = 0
        with gt_path.open("r", encoding="utf-8", errors="ignore", newline="") as fp:
            reader = csv.DictReader(fp)
            for row in reader:
                pid = (row.get("pID") or "").strip()
                gt_raw = (row.get("gt") or "").strip().lower()
                if not pid or gt_raw not in ("true", "false", "1", "0"):
                    skipped_recordings += 1
                    continue
                label = 1 if gt_raw in ("true", "1") else 0
                group_id = f"{gt_path.stem}:{pid}"
                for col, name in row.items():
                    if not col or not col.strip().startswith("file"):
                        continue
                    fname = (name or "").strip()
                    if not fname or fname not in csv_lookup:
                        continue
                    feats, bad = load_recording_features(csv_lookup[fname])
                    skipped_key_rows += bad
                    if feats is None:
                        skipped_recordings += 1
                        continue
                    X_rows.append([feats[name_k] for name_k in NAMES])
                    y_rows.append(label)
                    groups.append(group_id)
                    cohort_count += 1
        per_cohort[gt_path.stem] = cohort_count

    if not X_rows:
        raise SystemExit(f"No valid recordings extracted from: {data_dir}")

    X = np.asarray(X_rows, dtype=float)
    y = np.asarray(y_rows, dtype=int)
    g = np.asarray(groups)
    stats = {
        "data_dir": str(data_dir),
        "cohorts": per_cohort,
        "recordings": int(len(y)),
        "people": int(len(set(groups))),
        "positive_recordings": int(y.sum()),
        "negative_recordings": int((y == 0).sum()),
        "positive_people": int(len({grp for grp, lbl in zip(groups, y) if lbl == 1})),
        "negative_people": int(len({grp for grp, lbl in zip(groups, y) if lbl == 0})),
        "skipped_recordings": int(skipped_recordings),
        "skipped_key_rows": int(skipped_key_rows),
    }
    return X, y, g, stats


def build_candidates() -> dict[str, tuple[Any, dict[str, list[Any]]]]:
    return {
        "LogisticRegression": (
            Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(max_iter=2000, class_weight="balanced", random_state=RANDOM_STATE))]),
            {"clf__C": [0.01, 0.1, 1.0, 10.0]},
        ),
        "SVM": (
            Pipeline([("scaler", StandardScaler()), ("clf", SVC(probability=True, class_weight="balanced", random_state=RANDOM_STATE))]),
            {"clf__kernel": ["linear", "rbf"], "clf__C": [0.1, 1.0, 10.0]},
        ),
        "RandomForest": (
            RandomForestClassifier(n_estimators=200, class_weight="balanced", random_state=RANDOM_STATE, n_jobs=1),
            {"max_depth": [3, 5, None], "min_samples_leaf": [2, 4]},
        ),
        "XGBoost": (
            XGBClassifier(eval_metric="logloss", random_state=RANDOM_STATE, n_jobs=1),
            {"n_estimators": [100, 200], "max_depth": [2, 3], "learning_rate": [0.05, 0.1]},
        ),
    }


def _safe_metrics(y_true: np.ndarray, probs: np.ndarray) -> dict[str, float]:
    preds = (probs >= 0.5).astype(int)
    auc = float(roc_auc_score(y_true, probs)) if len(np.unique(y_true)) == 2 else float("nan")
    return {
        "auc": auc,
        "sensitivity": float(recall_score(y_true, preds, pos_label=1, zero_division=0)),
        "specificity": float(recall_score(y_true, preds, pos_label=0, zero_division=0)),
        "f1": float(f1_score(y_true, preds, zero_division=0)),
    }


def evaluate_nested_cv(
    X: np.ndarray, y: np.ndarray, g: np.ndarray
) -> tuple[dict[str, dict[str, Any]], str]:
    outer_cv = StratifiedGroupKFold(n_splits=OUTER_SPLITS, shuffle=True, random_state=RANDOM_STATE)
    candidates = build_candidates()
    results: dict[str, dict[str, Any]] = {}

    for name, (estimator, param_grid) in candidates.items():
        fold_metrics: list[dict[str, float]] = []
        fold_params: list[dict[str, Any]] = []
        oof_probs = np.zeros(len(y), dtype=float)

        for train_idx, test_idx in outer_cv.split(X, y, groups=g):
            inner_cv = StratifiedGroupKFold(n_splits=INNER_SPLITS, shuffle=True, random_state=RANDOM_STATE)
            search = GridSearchCV(
                estimator=estimator,
                param_grid=param_grid,
                scoring="roc_auc",
                cv=inner_cv,
                n_jobs=1,
                refit=True,
            )
            search.fit(X[train_idx], y[train_idx], groups=g[train_idx])
            probs = search.best_estimator_.predict_proba(X[test_idx])[:, 1]
            oof_probs[test_idx] = probs
            m = _safe_metrics(y[test_idx], probs)
            fold_metrics.append(m)
            fold_params.append(search.best_params_)

        summary: dict[str, Any] = {"folds": fold_metrics, "best_params_per_fold": fold_params}
        for key in ("auc", "sensitivity", "specificity", "f1"):
            vals = np.array([fm[key] for fm in fold_metrics], dtype=float)
            summary[f"{key}_mean"] = float(np.nanmean(vals))
            summary[f"{key}_std"] = float(np.nanstd(vals))
            summary[f"{key}_min"] = float(np.nanmin(vals))
            summary[f"{key}_max"] = float(np.nanmax(vals))
        summary["pooled"] = _safe_metrics(y, oof_probs)
        results[name] = summary
        print(
            f"{name:18s} | AUC {summary['auc_mean']:.3f} ± {summary['auc_std']:.3f} "
            f"| Sens {summary['sensitivity_mean']:.3f} ± {summary['sensitivity_std']:.3f} "
            f"| Spec {summary['specificity_mean']:.3f} ± {summary['specificity_std']:.3f} "
            f"| F1 {summary['f1_mean']:.3f} ± {summary['f1_std']:.3f}"
        )

    best_name = max(
        results.keys(),
        key=lambda k: (results[k]["auc_mean"], results[k]["f1_mean"], -results[k]["auc_std"]),
    )
    return results, best_name


def write_report(
    report_path: Path,
    stats: dict[str, Any],
    results: dict[str, dict[str, Any]],
    best_name: str,
    final_params: dict[str, Any],
) -> None:
    lines = [
        "# Keystroke Model Report (Experimental)",
        "",
        "> **Research prototype only — not diagnostic.** Classifier probabilities are experimental, ",
        "> separated from the personal baseline score, and restricted to the `researcher` role.",
        "",
        "## Dataset summary",
        f"- **Directory:** `{stats['data_dir']}`",
        f"- **Cohorts:** " + ", ".join(f"`{k}` ({v} recordings)" for k, v in stats["cohorts"].items()),
        f"- **Usable recordings:** {stats['recordings']} ({stats['positive_recordings']} PD-positive, {stats['negative_recordings']} control)",
        f"- **Unique people (groups):** {stats['people']} ({stats['positive_people']} PD-positive, {stats['negative_people']} control)",
        f"- **Skipped recordings:** {stats['skipped_recordings']}",
        f"- **Skipped malformed/corrupted keystroke rows:** {stats['skipped_key_rows']}",
        f"- **Features (exact match with `backend/modules/keystroke.py`):** {', '.join(f'`{n}`' for n in NAMES)}",
        "",
        "## Evaluation methodology",
        f"- **Outer CV:** {OUTER_SPLITS}-fold `StratifiedGroupKFold` (person-disjoint, `random_state={RANDOM_STATE}`).",
        f"- **Inner CV:** {INNER_SPLITS}-fold `StratifiedGroupKFold` (`GridSearchCV`, scoring=`roc_auc`).",
        "- **Decision threshold:** fixed at `0.5` (not post-hoc tuned).",
        "- **Selection rule:** highest mean outer-fold ROC AUC (ties broken by mean F1, then lower AUC std).",
        "",
        "## Nested CV comparison (mean ± std across 5 outer folds)",
        "",
        "| Model | AUC | Sensitivity | Specificity | F1 | AUC range (min–max) | Pooled OOF AUC |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for name, s in results.items():
        mark = " **(selected)**" if name == best_name else ""
        lines.append(
            f"| {name}{mark} "
            f"| {s['auc_mean']:.3f} ± {s['auc_std']:.3f} "
            f"| {s['sensitivity_mean']:.3f} ± {s['sensitivity_std']:.3f} "
            f"| {s['specificity_mean']:.3f} ± {s['specificity_std']:.3f} "
            f"| {s['f1_mean']:.3f} ± {s['f1_std']:.3f} "
            f"| {s['auc_min']:.3f}–{s['auc_max']:.3f} "
            f"| {s['pooled']['auc']:.3f} |"
        )

    lines.extend([
        "",
        f"## Selected model: `{best_name}`",
        f"- **Final refit inner-CV hyperparameters:** `{final_params}`",
        "",
        "### Outer fold breakdown",
        "",
        "| Fold | AUC | Sensitivity | Specificity | F1 |",
        "|---:|---:|---:|---:|---:|",
    ])
    for idx, fm in enumerate(results[best_name]["folds"], start=1):
        lines.append(
            f"| {idx} | {fm['auc']:.3f} | {fm['sensitivity']:.3f} | {fm['specificity']:.3f} | {fm['f1']:.3f} |"
        )

    lines.extend([
        "",
        "## Limitations & honesty notes",
        f"- Small cohort size ({stats['people']} people across two cohorts); outer-fold spread reflects real variance.",
        "- Timing-only features are used because `neuroQWERTY` does not contain free-text transcripts matching live MATTR/sentence features.",
        "- Cohort, keyboard hardware, and task differences between `MIT-CS1PD`, `MIT-CS2PD`, and live web typing may reduce generalization.",
        "- No clinical validation has been performed. Never present this output as a medical diagnosis.",
    ])

    report_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    data_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("data")
    X, y, g, stats = load_dataset(data_dir)
    print(
        f"Loaded {stats['recordings']} recordings from {stats['people']} people "
        f"(PD+={stats['positive_recordings']}, control={stats['negative_recordings']}; "
        f"skipped {stats['skipped_recordings']} recordings, {stats['skipped_key_rows']} bad key rows)"
    )

    results, best_name = evaluate_nested_cv(X, y, g)
    print(f"Selected best model: {best_name}")

    # Final refit using inner CV over the full dataset
    estimator, param_grid = build_candidates()[best_name]
    inner_cv = StratifiedGroupKFold(n_splits=INNER_SPLITS, shuffle=True, random_state=RANDOM_STATE)
    final_search = GridSearchCV(
        estimator=estimator,
        param_grid=param_grid,
        scoring="roc_auc",
        cv=inner_cv,
        n_jobs=1,
        refit=True,
    )
    final_search.fit(X, y, groups=g)
    best_model = final_search.best_estimator_

    # Compact synthetic centroid background (no raw participant rows stored) for SHAP
    n_bg = min(20, len(X))
    km = KMeans(n_clusters=n_bg, random_state=RANDOM_STATE, n_init=10).fit(X)
    background = km.cluster_centers_

    artifact = {
        "model": best_model,
        "model_name": best_name,
        "names": NAMES,
        "background": background,
        "best_params": final_search.best_params_,
        "metrics": {
            k: {
                "auc_mean": v["auc_mean"],
                "auc_std": v["auc_std"],
                "sensitivity_mean": v["sensitivity_mean"],
                "sensitivity_std": v["sensitivity_std"],
                "specificity_mean": v["specificity_mean"],
                "specificity_std": v["specificity_std"],
                "f1_mean": v["f1_mean"],
                "f1_std": v["f1_std"],
                "pooled_auc": v["pooled"]["auc"],
            }
            for k, v in results.items()
        },
        "dataset": stats,
    }
    joblib.dump(artifact, "keystroke_model.joblib")
    write_report(Path("MODEL_REPORT.md"), stats, results, best_name, final_search.best_params_)
    print("Saved keystroke_model.joblib and MODEL_REPORT.md")


if __name__ == "__main__":
    main()

# Keystroke Model Report (Experimental)

> **Research prototype only — not diagnostic.** Classifier probabilities are experimental, 
> separated from the personal baseline score, and restricted to the `researcher` role.

## Dataset summary
- **Directory:** `data`
- **Cohorts:** `GT_DataPD_MIT-CS1PD` (62 recordings), `GT_DataPD_MIT-CS2PD` (54 recordings)
- **Usable recordings:** 116 (60 PD-positive, 56 control)
- **Unique people (groups):** 85 (42 PD-positive, 43 control)
- **Skipped recordings:** 0
- **Skipped malformed/corrupted keystroke rows:** 820
- **Features (exact match with `backend/modules/keystroke.py`):** `hold_median_ms`, `hold_sd_ms`, `gap_median_ms`, `gap_sd_ms`, `keys_per_sec`, `backspace_rate`

## Evaluation methodology
- **Outer CV:** 5-fold `StratifiedGroupKFold` (person-disjoint, `random_state=42`).
- **Inner CV:** 3-fold `StratifiedGroupKFold` (`GridSearchCV`, scoring=`roc_auc`).
- **Decision threshold:** fixed at `0.5` (not post-hoc tuned).
- **Selection rule:** highest mean outer-fold ROC AUC (ties broken by mean F1, then lower AUC std).

## Nested CV comparison (mean ± std across 5 outer folds)

| Model | AUC | Sensitivity | Specificity | F1 | AUC range (min–max) | Pooled OOF AUC |
|---|---:|---:|---:|---:|---:|---:|
| LogisticRegression | 0.739 ± 0.104 | 0.643 ± 0.064 | 0.719 ± 0.162 | 0.679 ± 0.048 | 0.548–0.833 | 0.746 |
| SVM | 0.762 ± 0.085 | 0.757 ± 0.121 | 0.586 ± 0.148 | 0.698 ± 0.076 | 0.635–0.856 | 0.741 |
| RandomForest **(selected)** | 0.763 ± 0.089 | 0.789 ± 0.048 | 0.623 ± 0.165 | 0.744 ± 0.036 | 0.636–0.875 | 0.735 |
| XGBoost | 0.738 ± 0.097 | 0.789 ± 0.066 | 0.599 ± 0.170 | 0.735 ± 0.019 | 0.615–0.850 | 0.730 |

## Selected model: `RandomForest`
- **Final refit inner-CV hyperparameters:** `{'max_depth': 3, 'min_samples_leaf': 2}`

### Outer fold breakdown

| Fold | AUC | Sensitivity | Specificity | F1 |
|---:|---:|---:|---:|---:|
| 1 | 0.683 | 0.769 | 0.500 | 0.741 |
| 2 | 0.875 | 0.875 | 0.800 | 0.778 |
| 3 | 0.636 | 0.786 | 0.364 | 0.688 |
| 4 | 0.793 | 0.786 | 0.700 | 0.786 |
| 5 | 0.826 | 0.727 | 0.750 | 0.727 |

## Exported pure-NumPy inference artifact: `keystroke_model.json` (`LogisticRegression`)
- **Note:** `LogisticRegression` is exported as JSON for dependency-free NumPy inference only. It is **not** presented as the highest-performing model; `RandomForest` remains the selected experimental model by mean nested-CV ROC AUC.
- **Final refit inner-CV hyperparameters:** `{'clf__C': 10.0}`
- **Nested-CV ROC AUC:** 0.739 ± 0.104 (range 0.548–0.833, pooled OOF 0.746)
- **Sensitivity:** 0.643 ± 0.064
- **Specificity:** 0.719 ± 0.162
- **F1:** 0.679 ± 0.048
- **Feature attribution method:** linear contributions in log-odds (`coef * scaled_x`). These are **not** exact SHAP values.

### `LogisticRegression` outer fold breakdown

| Fold | AUC | Sensitivity | Specificity | F1 |
|---:|---:|---:|---:|---:|
| 1 | 0.548 | 0.615 | 0.625 | 0.667 |
| 2 | 0.758 | 0.625 | 0.800 | 0.625 |
| 3 | 0.727 | 0.714 | 0.455 | 0.667 |
| 4 | 0.829 | 0.714 | 0.800 | 0.769 |
| 5 | 0.833 | 0.545 | 0.917 | 0.667 |

## Limitations & honesty notes
- Small cohort size (85 people across two cohorts); outer-fold spread reflects real variance.
- Timing-only features are used because `neuroQWERTY` does not contain free-text transcripts matching live MATTR/sentence features.
- Cohort, keyboard hardware, and task differences between `MIT-CS1PD`, `MIT-CS2PD`, and live web typing may reduce generalization.
- No clinical validation has been performed. Never present this output as a medical diagnosis.

"""Usage: python train_keystroke.py <unzipped neuroQWERTY folder>  (run inside the project)"""
import sys, csv, statistics as st
from pathlib import Path
import numpy as np, joblib
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import StratifiedGroupKFold, cross_val_predict
from sklearn.metrics import roc_auc_score, recall_score, f1_score

NAMES = ["hold_median_ms","hold_sd_ms","gap_median_ms","gap_sd_ms","keys_per_sec","backspace_rate"]

def feats(path):
    rows = []
    for r in csv.reader(open(path, errors="ignore")):
        try: rows.append((float(r[3])*1000, float(r[2])*1000, "BackSpace" in r[0]))
        except (ValueError, IndexError): pass
    rows.sort()
    hold = [u-d for d,u,_ in rows if 0 < u-d < 1000]
    gap = [b[0]-a[0] for a,b in zip(rows, rows[1:]) if 0 < b[0]-a[0] < 3000]
    return [st.median(hold), st.pstdev(hold), st.median(gap), st.pstdev(gap),
            len(rows)/((rows[-1][1]-rows[0][0])/1000), sum(r[2] for r in rows)/len(rows)]

X, y, g = [], [], []
for gt in Path(sys.argv[1]).rglob("GT_DataPD*.csv"):
    files = {p.name: p for p in gt.parent.rglob("*.csv")}
    for row in csv.DictReader(open(gt)):
        for col, name in row.items():
            if col.strip().startswith("file") and name in files:
                X.append(feats(files[name])); y.append(row["gt"].strip().lower() in ("true","1"))
                g.append(gt.name + row["pID"])
assert X, "No data found: check the folder path"
X, y = np.array(X), np.array(y)
print(len(X), "recordings,", len(set(g)), "people")
cv = StratifiedGroupKFold(5, shuffle=True, random_state=42)
models = {"logistic": make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)),
          "forest": RandomForestClassifier(300, min_samples_leaf=3, random_state=42)}
for name, m in models.items():
    p = cross_val_predict(m, X, y, groups=g, cv=cv, method="predict_proba")[:,1]
    print(f"{name}: AUC {roc_auc_score(y,p):.2f}  sensitivity {recall_score(y,p>=.5):.2f}  "
          f"specificity {recall_score(y,p>=.5,pos_label=False):.2f}  F1 {f1_score(y,p>=.5):.2f}")
joblib.dump({"model": models["logistic"].fit(X,y), "names": NAMES}, "keystroke_model.joblib")
print("saved keystroke_model.joblib")

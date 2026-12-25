# NeuroTrace

> **Research prototype — not a diagnosis.** NeuroTrace tracks behavioural change across speech, eye movements, and typing against a person's **own baseline**. It is not clinically validated and never diagnoses.

## Features
- **Three capture modules** with a standard output contract (`{module, version, features, quality}`):
  - **Speech (20 s, mono 16-bit PCM WAV):** pause ratio, median pitch, pitch SD, loudness variation + 8 non-repeating free-speech `"describe..."` prompts.
  - **Eyes (30 s, WebM via MediaPipe FaceLandmarker):** blink rate, blink duration, eye openness, center gaze % + fixed centre-dot fixation target (`eye_module/` by Kuldeep Patil).
  - **Typing (50+ words / 200+ keys, paste blocked):** hold/gap median & SD, keys/sec, backspace rate, MATTR, words/sentence, repeat rate + 8 non-repeating everyday prompts.
- **Personal baseline & explainability:** First 5 good sessions per module (`N = 5`), robust z-score `0.6745 * (x - median) / max(MAD, 0.05 * |median|)`, labels `<2` usual / `2 to <3` watch / `3+` notable (engineering cut-offs, not clinical), 2-session persistence flags, exact additive feature breakdown, and plain-language non-diagnostic summaries.
- **Data quality tracking:** Logs accepted and rejected samples (outcome and reasons only — **rejected recordings are never saved**).
- **Auth, roles & privacy:** JWT/OAuth2 auth (`scrypt` password hashes), login & OTP resend rate limiting, consent required before capture (`ConsentRecord` audit log), participant data isolation, and **researcher email OTP verification** (`RESEARCHER_ALLOWED_EMAILS` + SMTP over TLS, salted `scrypt` OTP hash, 10-minute expiry, single-use, max 5 wrong attempts).
- **Experimental keystroke classifier (researcher-only):** Nested person-disjoint 5×3 `StratifiedGroupKFold` trainer ([train_keystroke.py](train_keystroke.py)) comparing `LogisticRegression`, `SVM`, `RandomForest`, and `XGBoost` on `neuroQWERTY` (see [MODEL_REPORT.md](MODEL_REPORT.md)). `RandomForest` (`0.763 ± 0.089` AUC) is the selected best experimental model; `LogisticRegression` (`0.739 ± 0.104` AUC) is exported as [keystroke_model.json](keystroke_model.json) for **pure-NumPy** inference with linear log-odds contributions (**not** exact SHAP values), kept separate from the personal baseline score.
- **PDF reports:** Role-aware PDF export (`GET /api/report/{pid}/pdf`) — plain language & baseline progress for participants; adds features, z-scores, persistent flags, and experimental model status for researchers.
- **React frontend (`frontend/`):** React, TypeScript, Vite, Tailwind CSS, React Router, Axios, React Hook Form, Zustand, Recharts, Plotly, Lucide icons.

## Project structure
```text
nt/
├── app.py                  # Compatibility shim -> backend.main:app
├── backend/                # FastAPI routers, SQLAlchemy models, Alembic migrations (0001–0004),
│                           # JWT + email OTP auth, baseline, XAI, pure-NumPy ML, PDF report, storage
├── eye_module/             # OpenCV + MediaPipe FaceLandmarker eye pipeline (Kuldeep Patil)
├── frontend/               # React + TypeScript + Tailwind SPA
├── static/index.html       # Legacy single-file page (kept until live React parity check)
├── train_keystroke.py      # Person-disjoint nested-CV trainer (run on Colab/Linux with data/)
├── keystroke_model.json    # Exported LogisticRegression parameters for NumPy inference
├── MODEL_REPORT.md         # Measured nested-CV results & limitations
├── test_app.py             # Backend pytest suite
├── requirements.txt        # Runtime dependencies
├── requirements-dev.txt    # Runtime + httpx2, pytest
├── alembic.ini
├── Dockerfile
├── docker-compose.yml
└── .env.example
```

## Local setup (Windows PowerShell)

### 1. Environment variables
Copy `.env.example` to `.env` and fill in values (never commit `.env`):
```powershell
Copy-Item .env.example .env
```
Key settings:
- `JWT_SECRET` — strong random secret (required in production)
- `RESEARCHER_ALLOWED_EMAILS` — comma-separated approved researcher emails
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_USE_TLS` — TLS SMTP credentials for researcher OTP delivery
- `DATABASE_URL` — leave empty for local SQLite (`neurotrace.db`), or set PostgreSQL URL

### 2. Backend (Python 3.12)
```powershell
python -m venv venv312
.\venv312\Scripts\python.exe -m pip install -r requirements-dev.txt
.\venv312\Scripts\python.exe -m alembic upgrade head
.\venv312\Scripts\python.exe -m uvicorn app:app --reload --host 127.0.0.1 --port 8000
```
- Health check: `http://127.0.0.1:8000/api/health`
- API docs: `http://127.0.0.1:8000/docs`

### 3. Frontend (Node.js)
```powershell
cd frontend
npm install
npm run dev
```
Open **`http://localhost:5173`** (use `localhost` so browser mic/webcam permissions work without HTTPS).

## Tests & build
```powershell
# Backend
.\venv312\Scripts\python.exe -m pytest test_app.py -v

# Frontend
cd frontend
npm run build
npm test
```

## Known limitations
- Experimental ML model is trained on timing-only `neuroQWERTY` features (85 people across `MIT-CS1PD` and `MIT-CS2PD`) and is **not** clinically validated.
- Inference uses `LogisticRegression` via pure NumPy (`keystroke_model.json`) because Windows Application Control policies may block `scikit-learn`/`xgboost` native DLLs locally; run `train_keystroke.py data` on Linux/Colab to retrain.
- Planned upgrades not yet built: spaCy/NLTK text features, Librosa/SciPy/SoundFile + `faster-whisper` speech features, gaze stability / fixation & saccade metrics, RAG explanations (PyMuPDF + Sentence Transformers + Qdrant + Gemini), Docker Compose `JWT_SECRET`/SMTP update, GitHub Actions CI, HTTPS proxy, and AWS deployment guide.

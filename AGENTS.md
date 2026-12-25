# NeuroTrace: project rules
Research prototype that tracks behavioural change against a person's own baseline. It never diagnoses.

## Stack (do not substitute without asking)
- frontend/: React, TypeScript, Tailwind, React Router, Axios, React Hook Form, Zustand, Recharts, Plotly
- backend/: Python 3.12, FastAPI, Pydantic, SQLAlchemy, Alembic, PostgreSQL, JWT/OAuth2
- analysis: speech (Librosa, SciPy, SoundFile, faster-whisper), eyes (OpenCV, MediaPipe), text (spaCy, NLTK)
- ML: scikit-learn, XGBoost, SHAP, Joblib, MLflow
- RAG: LangChain, Gemini API, Sentence Transformers, Qdrant, PyMuPDF
- storage: local folder first, S3-compatible later
- deploy: Docker Compose, GitHub Actions, AWS (EC2, S3, RDS)

## Rules
- Every module returns: {module, version, features: {name: value or null}, quality: {ok, reasons[]}}
- Baseline: first 5 good sessions; robust z = 0.6745*(x - median)/MAD; scale never below 5% of |median|; if scale is 0, unavailable.
- Module score = mean |z|. Overall = equal-weight mean of available modules. Below 2 usual, 2 to <3 watch, 3+ notable. These are engineering choices, not clinical cut-offs.
- Train only with data split by person. Never invent data, metrics, citations or results. No model means "not available".
- Classifier output is for the researcher role only, labelled experimental. Keep it separate from the baseline score.
- The LLM only explains numbers already computed, cites retrieved passages, and never diagnoses. Send it no names or raw recordings.
- Consent is required before capture. Participant IDs are pseudonymous. Secrets only in .env.
- Every phase ends with passing tests (pytest, Vitest). Report what was not tested.

## Starting point: upgrade the existing code, do not rebuild
This folder is the unzipped app (nt/). Current layout: app.py, modules/, core/, xai/, static/index.html, eye_module/, test_app.py.
- Keep working behaviour; run `python test_app.py` before and after every change.
- Change one layer at a time, and keep the old page until React does everything it does.
- Before replacing a file, say what it does now and what will change.

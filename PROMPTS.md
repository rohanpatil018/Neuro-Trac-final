# Antigravity prompts: upgrade the existing app. One at a time; test and commit after each.

## 0. Understand
Read AGENTS.md and every source file. Run test_app.py. Explain what works, what differs from the stack, and your change plan. Change nothing.

## 1. Fix first
Run the app. Help me test microphone, webcam, typing and 6 sessions under one participant ID. Fix only the errors found.

## 2. React frontend
Add frontend/ (React, TypeScript, Tailwind, Router, Axios, Recharts) that calls the existing API: consent, speech, eyes, typing, results, history, delete. Reuse the WAV and keystroke capture logic from static/index.html. Remove the old page only after parity.

## 3. Backend and database
Move app.py into backend/ with routers and Pydantic schemas. Replace core/db.py with SQLAlchemy and Alembic, keeping existing data. Replace the shared key with JWT login and roles. Update the tests.

## 4. Improve the three modules
Text: add spaCy linguistic features to the keystroke ones. Speech: add MFCC, jitter, shimmer, HNR (ask before adding a library) and faster-whisper transcripts. Eyes: add gaze stability; return null for what the frame rate cannot support.

## 5. ML and SHAP
Start from train_keystroke.py with neuroQWERTY. Compare logistic regression, SVM, random forest and XGBoost with person-disjoint splits. Add the chosen model and SHAP values to the researcher view.

## 6. RAG
Ingest PDFs from research/ with PyMuPDF, Sentence Transformers and Qdrant; explain results with Gemini, citing file and page. It must refuse to diagnose.

## 7. Test and deploy
Verify Docker Compose with PostgreSQL, add CI, HTTPS and an AWS README. List what passed, failed and was not tested.

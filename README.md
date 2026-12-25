# NeuroTrace (research prototype, not diagnostic)
Local: set DB_PASSWORD (letters and digits) and APP_KEY, then `docker compose up --build`, open http://localhost:8000
Without Docker: pip install -r requirements.txt && uvicorn app:app
Cloud: deploy the Dockerfile with HTTPS (needed for mic/camera); set APP_KEY and DATABASE_URL.
Layout: modules/ (speech, eyes, keystroke), core/ (baseline, db), xai/, static/ (web page).
One shared access key; no per-user accounts. Use test participants only.
Eye module (eye_module/) by Kuldeep Patil.

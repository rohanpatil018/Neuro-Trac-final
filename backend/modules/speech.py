import io
import wave
import numpy as np

VERSION = "1.0.0"
FEATURE_NAMES = (
    "pause_ratio",
    "pitch_median_hz",
    "pitch_sd_hz",
    "loudness_variation",
)


def _empty(reason: str) -> dict:
    return {
        "module": "speech",
        "version": VERSION,
        "features": {name: None for name in FEATURE_NAMES},
        "quality": {"ok": False, "reasons": [reason]},
    }


def extract(data: bytes) -> dict:
    try:
        with wave.open(io.BytesIO(data)) as w:
            if w.getnchannels() != 1 or w.getsampwidth() != 2:
                return _empty("WAV recording must be mono 16-bit PCM")
            sr = w.getframerate()
            x = np.frombuffer(w.readframes(w.getnframes()), np.int16) / 32768
    except (wave.Error, EOFError):
        return _empty("Not a valid WAV recording")

    n = int(sr * 0.04)
    if n <= 0 or len(x) < sr * 15:
        return _empty("Record at least 15 seconds")
    fr = x[: len(x) // n * n].reshape(-1, n)
    rms = np.sqrt((fr**2).mean(1))
    voiced = rms > max(0.01, 0.15 * np.percentile(rms, 95))
    pitch = []
    for f in fr[voiced]:
        f = f - f.mean()
        ac = np.fft.irfft(abs(np.fft.rfft(f, 2 * n)) ** 2)[:n]
        lo, hi = int(sr / 400), int(sr / 70)
        i = lo + int(ac[lo:hi].argmax())
        if ac[i] > 0.3 * ac[0]:
            pitch.append(sr / i)
    if len(pitch) < 50:
        return _empty("Too little clear speech; reduce noise and retry")
    return {
        "module": "speech",
        "version": VERSION,
        "features": {
            "pause_ratio": float(1 - voiced.mean()),
            "pitch_median_hz": float(np.median(pitch)),
            "pitch_sd_hz": float(np.std(pitch)),
            "loudness_variation": float(rms[voiced].std() / rms[voiced].mean()),
        },
        "quality": {"ok": True, "reasons": []},
    }

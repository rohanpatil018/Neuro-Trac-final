import re
import statistics as st

VERSION = "1.0.0"
TIMING_FEATURE_NAMES = (
    "hold_median_ms",
    "hold_sd_ms",
    "gap_median_ms",
    "gap_sd_ms",
    "keys_per_sec",
    "backspace_rate",
)
FEATURE_NAMES = TIMING_FEATURE_NAMES + (
    "vocab_mattr",
    "words_per_sentence",
    "repeat_rate",
)


def extract_timing_features(keys: list, seconds: float) -> dict[str, float] | None:
    """Shared timing feature extractor used by both live API and train_keystroke.py."""
    if not keys or seconds <= 0:
        return None
    ordered = sorted(keys)
    hold = [u - d for d, u, _ in ordered if 0 < u - d < 1000]
    gap = [b[0] - a[0] for a, b in zip(ordered, ordered[1:]) if 0 < b[0] - a[0] < 3000]
    if not hold or not gap:
        return None
    return {
        "hold_median_ms": float(st.median(hold)),
        "hold_sd_ms": float(st.pstdev(hold)),
        "gap_median_ms": float(st.median(gap)),
        "gap_sd_ms": float(st.pstdev(gap)),
        "keys_per_sec": float(len(ordered) / seconds),
        "backspace_rate": float(sum(k[2] for k in ordered) / len(ordered)),
    }


def _empty(reason: str) -> dict:
    return {
        "module": "text",
        "version": VERSION,
        "features": {name: None for name in FEATURE_NAMES},
        "quality": {"ok": False, "reasons": [reason]},
    }


def extract(text: str, keys: list, seconds: float) -> dict:
    """keys: [[down_ms, up_ms, is_backspace], ...]"""
    w = re.findall(r"[a-z']+", text.lower())
    if len(w) < 50 or len(keys) < 200 or seconds <= 0:
        return _empty("Type at least 50 words (200 keys) without pasting")
    timing = extract_timing_features(keys, seconds)
    if timing is None:
        return _empty("Not enough valid keystroke timing data")
    n = min(50, len(w))
    sents = [s for s in re.split(r"[.!?]+", text) if s.strip()]
    return {
        "module": "text",
        "version": VERSION,
        "features": {
            **timing,
            "vocab_mattr": st.mean(len(set(w[i : i + n])) / n for i in range(len(w) - n + 1)),
            "words_per_sentence": len(w) / len(sents),
            "repeat_rate": sum(a == b for a, b in zip(w, w[1:])) / len(w),
        },
        "quality": {"ok": True, "reasons": []},
    }

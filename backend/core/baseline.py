from statistics import median

N = 5


def compare(history: list[dict], now: dict, qualities: list[dict] | None = None) -> dict:
    """Compare current feature dict against the first N good baseline sessions."""
    if qualities is not None:
        good_history = [h for h, q in zip(history, qualities) if q.get("ok", True)]
    else:
        good_history = history

    if len(good_history) < N:
        return {"status": f"building baseline ({len(good_history) + 1}/{N})", "z": {}, "score": None}

    z: dict[str, float] = {}
    for k, x in now.items():
        if x is None:
            continue
        ref = [h[k] for h in good_history[:N] if h.get(k) is not None]
        if len(ref) < N:
            continue
        m = median(ref)
        mad = median(abs(v - m) for v in ref)
        # floor (5% of the median) stops near-identical baselines inflating z
        scale = max(mad, 0.05 * abs(m))
        if scale:
            z[k] = round(0.6745 * (x - m) / scale, 2)

    if not z:
        return {"status": "unavailable", "z": {}, "score": None}
    s = round(sum(map(abs, z.values())) / len(z), 2)
    return {"status": label(s), "z": z, "score": s}


def label(s: float) -> str:
    return "usual" if s < 2 else "watch" if s < 3 else "notable"

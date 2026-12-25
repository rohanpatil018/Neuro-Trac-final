from statistics import median
from backend.core.baseline import N


def attribute(features: dict, history: list[dict], z: dict[str, float]) -> list[dict]:
    """Exact additive breakdown: module score = sum of |z| / count."""
    n = len(z)
    total = sum(map(abs, z.values()))
    items = []
    for k, v in z.items():
        val = features.get(k)
        ref = [h[k] for h in history[:N] if h.get(k) is not None]
        if val is None or not ref:
            continue
        items.append(
            {
                "feature": k,
                "value": round(val, 3),
                "usual": round(median(ref), 3),
                "z": v,
                "points": round(abs(v) / n, 2),
                "share_pct": round(100 * abs(v) / total) if total else 0,
            }
        )
    return sorted(items, key=lambda a: -a["points"])


def plain(module: str, status: str, parts: list[dict]) -> str:
    if not parts:
        return f"{module}: {status}."
    top = parts[0]
    way = "higher than" if top["z"] > 0 else "lower than" if top["z"] < 0 else "the same as"
    return (
        f"{module}: {status}. The biggest factor is {top['feature'].replace('_', ' ')}, "
        f"{way} your usual ({top['value']} vs {top['usual']}). This is not a diagnosis."
    )

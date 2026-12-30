"""Compare frame-time samples from matching benchmark configurations."""
import argparse
import json
import math
import statistics
from pathlib import Path

def summarize(samples):
    if not isinstance(samples, list) or not samples or any(type(x) not in (int, float) or not math.isfinite(x) or x <= 0 for x in samples):
        raise ValueError("frame_ms must contain positive finite numbers")
    values = sorted(samples)
    return {"median_ms": statistics.median(values), "p95_ms": values[math.ceil(.95*len(values))-1], "p99_ms": values[math.ceil(.99*len(values))-1], "samples": len(values)}

def compare(before, after):
    keys = ("scene", "hardware", "resolution", "settings", "build_mode", "camera_path", "seed")
    for key in keys:
        if key not in before.get("config", {}) or key not in after.get("config", {}) or before["config"][key] != after["config"][key]:
            raise ValueError("missing or mismatched configuration: " + key)
    if before["config"] != after["config"]:
        raise ValueError("configurations differ")
    b, a = summarize(before["frame_ms"]), summarize(after["frame_ms"])
    return {"before": b, "after": a, "median_reduction_percent": 100*(b["median_ms"]-a["median_ms"])/b["median_ms"], "p95_reduction_percent": 100*(b["p95_ms"]-a["p95_ms"])/b["p95_ms"], "note": "Descriptive comparison only; verify repeatability and visual/gameplay equivalence separately."}

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("before", type=Path)
    p.add_argument("after", type=Path)
    a = p.parse_args()
    try:
        print(json.dumps(compare(json.loads(a.before.read_text()), json.loads(a.after.read_text())), indent=2))
    except (ValueError, KeyError, TypeError, OSError) as exc:
        p.error(str(exc))

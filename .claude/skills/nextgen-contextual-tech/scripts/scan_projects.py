"""Inventory explicitly supplied local projects; no network or repository writes."""
import argparse
import json
from pathlib import Path
from detect_project import detect
from audit_technologies import audit

def scan(roots):
    results = []
    for root in roots:
        root = Path(root).resolve()
        if not root.is_dir():
            results.append({"project": str(root), "error": "directory unavailable"})
            continue
        results.append({"project": str(root), "detection": detect(root), "audit": audit(root)})
    return {"projects": results, "note": "Static leads only; absence is not proof of missing technology."}

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("roots", nargs="+", type=Path)
    a = p.parse_args()
    print(json.dumps(scan(a.roots), indent=2))

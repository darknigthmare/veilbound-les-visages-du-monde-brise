"""Convert static audit results into the shared report schema."""
import argparse
import json
from pathlib import Path
from audit_technologies import audit

def report(root):
    root = Path(root)
    result = audit(root)
    return {"project": str(root), "candidates": [
        {"technology": f["technology"], "status": f["status"],
         "evidence": [f"{e['file']}:{e['line']}" for e in f["evidence"]],
         "next_action": "Inspect runtime integration and feature flags" if f["evidence"] else "Investigate applicability; absence of matches is not proof of absence"}
        for f in result["findings"]],
        "skipped_files": result["skipped_files"], "runtime_verified": False}

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    a = p.parse_args()
    if not a.root.is_dir():
        p.error("root must be a directory")
    print(json.dumps(report(a.root), indent=2))

"""Recommend registry candidates without assuming hardware or runtime support."""
import argparse
import json
from pathlib import Path

def recommend(registry, domains, capabilities, blocked):
    results = []
    for entry in registry["entries"]:
        if domains and entry["domain"] not in domains:
            continue
        required = set(entry["prerequisites"])
        missing = sorted(required - capabilities)
        conflicts = sorted(required & blocked)
        status = "blocked" if conflicts else "investigate" if missing else "candidate"
        results.append({"technology": entry["id"], "status": status,
                        "unknown_prerequisites": missing, "blocked_prerequisites": conflicts,
                        "alternatives": entry["alternatives"], "runtime_verified": False})
    return sorted(results, key=lambda x: ({"candidate":0,"investigate":1,"blocked":2}[x["status"]],x["technology"]))

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--domain", action="append", default=[])
    p.add_argument("--capability", action="append", default=[])
    p.add_argument("--blocked", action="append", default=[])
    a = p.parse_args()
    if set(a.capability) & set(a.blocked):
        p.error("conflicting capability declarations")
    registry = json.loads((Path(__file__).resolve().parents[1]/"assets/technology-registry.json").read_text())
    print(json.dumps(recommend(registry,set(a.domain),set(a.capability),set(a.blocked)),indent=2))

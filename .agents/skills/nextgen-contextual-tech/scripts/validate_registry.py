"""Validate registry structure and internal prerequisite cycles."""
import json
import sys
from pathlib import Path

def validate(data):
    errors = []
    entries = data.get("entries") if isinstance(data, dict) else None
    if not isinstance(entries, list):
        return ["entries must be a list"]
    graph = {}
    for entry in entries:
        if not isinstance(entry, dict):
            errors.append("entry must be an object")
            continue
        key = entry.get("id")
        if not isinstance(key, str) or not key or key in graph:
            errors.append("invalid or duplicate id")
            continue
        for field in ("domain", "maturity", "source"):
            if not isinstance(entry.get(field), str) or not entry[field].strip():
                errors.append(f"{key}: missing {field}")
        for field in ("prerequisites", "alternatives"):
            value = entry.get(field)
            if not isinstance(value, list) or any(not isinstance(x, str) or not x for x in value):
                errors.append(f"{key}: invalid {field}")
        deps = entry.get("prerequisites")
        graph[key] = [x for x in deps if isinstance(x,str)] if isinstance(deps,list) else []
    active, done = set(), set()
    def visit(key):
        if key in active:
            errors.append("dependency cycle: " + key)
            return
        if key in done or key not in graph:
            return
        active.add(key)
        for dep in graph[key]:
            visit(dep)
        active.remove(key)
        done.add(key)
    for key in graph:
        visit(key)
    return errors

if __name__ == "__main__":
    path = Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/"assets/technology-registry.json"
    errors = validate(json.loads(path.read_text(encoding="utf-8")))
    print("\n".join(errors) if errors else "Registry checks passed")
    sys.exit(bool(errors))

"""Plan updates using old upstream, installed copy and new upstream. Never writes."""
import argparse
import hashlib
import json
from pathlib import Path

def inventory(root):
    root = Path(root)
    if not root.is_dir() or root.is_symlink():
        raise ValueError("expected a real directory")
    result = {}
    for p in root.rglob("*"):
        if p.is_symlink():
            raise ValueError("symlink not supported: " + str(p))
        if p.is_file() and "__pycache__" not in p.parts and p.suffix != ".pyc":
            result[p.relative_to(root).as_posix()] = hashlib.sha256(p.read_bytes()).hexdigest()
    return result

def plan(old, installed, new):
    rows = []
    for path in sorted(set(old) | set(installed) | set(new)):
        a,b,c = old.get(path),installed.get(path),new.get(path)
        if b == c:
            status = "unchanged"
        elif a == b:
            status = "delete" if c is None else "add" if b is None else "replace"
        elif a == c:
            status = "preserve_local"
        else:
            status = "conflict"
        rows.append({"path":path,"status":status})
    return {"files":rows,"conflicts":sum(r["status"]=="conflict" for r in rows),"writes_performed":False}

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    for arg in ("old_upstream","installed","new_upstream"):
        p.add_argument(arg,type=Path)
    a = p.parse_args()
    print(json.dumps(plan(inventory(a.old_upstream),inventory(a.installed),inventory(a.new_upstream)),indent=2))

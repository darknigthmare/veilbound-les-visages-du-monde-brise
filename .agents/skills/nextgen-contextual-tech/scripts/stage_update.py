"""Build an updated copy in a new directory; never mutate the installation."""
import argparse
import shutil
from pathlib import Path
from plan_update import inventory, plan

def stage(old, installed, new, output):
    old, installed, new, output = map(Path, (old, installed, new, output))
    if output.exists() or output.is_symlink():
        raise FileExistsError(output)
    for root in (old, installed, new):
        if output.resolve().is_relative_to(root.resolve()):
            raise ValueError("output must be outside input trees")
    snapshots = [inventory(p) for p in (old, installed, new)]
    result = plan(*snapshots)
    if result["conflicts"]:
        raise ValueError("Resolve update conflicts before staging")
    output.mkdir()
    try:
        for row in result["files"]:
            path, status = row["path"], row["status"]
            source = new if status in ("add", "replace") else installed
            if status == "delete" or not (source / path).is_file():
                continue
            target = output / path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source / path, target)
        if [inventory(p) for p in (old, installed, new)] != snapshots:
            raise ValueError("Input changed during staging")
        expected = {}
        for row in result["files"]:
            path, status = row["path"], row["status"]
            source = snapshots[2] if status in ("add", "replace") else snapshots[1]
            if status != "delete" and path in source:
                expected[path] = source[path]
        if inventory(output) != expected:
            raise ValueError("Staged content verification failed")
    except Exception:
        shutil.rmtree(output)
        raise
    return output

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    for arg in ("old", "installed", "new", "output"):
        p.add_argument(arg, type=Path)
    a = p.parse_args()
    print(stage(a.old, a.installed, a.new, a.output))

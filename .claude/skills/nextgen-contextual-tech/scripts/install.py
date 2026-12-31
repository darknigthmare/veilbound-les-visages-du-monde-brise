"""Install a complete skill locally; never overwrite existing files."""
import argparse
import shutil
from pathlib import Path

def install(project, agent):
    source = Path(__file__).resolve().parents[1]
    project = Path(project).resolve()
    if not project.is_dir():
        raise ValueError("project directory must exist")
    folder = {"codex": ".agents", "claude": ".claude"}[agent]
    target = project / folder / "skills" / source.name
    if target.exists() or target.is_symlink():
        raise FileExistsError(target)
    for parent in (project / folder, project / folder / "skills"):
        if parent.is_symlink():
            raise ValueError("symlinked destination is not supported")
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(source, target, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    return target

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("project", type=Path)
    p.add_argument("--agent", choices=["codex", "claude"], required=True)
    a = p.parse_args()
    print(install(a.project, a.agent))

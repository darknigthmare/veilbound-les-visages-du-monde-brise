"""Read-only project detection. Manifest evidence is not runtime proof."""
import argparse
import json
from pathlib import Path

def detect(root):
    root = Path(root)
    evidence = []
    for pattern, engine in [
        ("*.uproject", "Unreal"), ("project.godot", "Godot"),
        ("ProjectSettings/ProjectVersion.txt", "Unity"),
        ("Cargo.toml", "Rust"), ("CMakeLists.txt", "CMake"),
    ]:
        for p in root.glob(pattern):
            if p.is_file():
                evidence.append({"candidate": engine, "file": str(p.relative_to(root))})
    manifest = root / "package.json"
    if manifest.is_file():
        try:
            data = json.loads(manifest.read_text(encoding="utf-8"))
            deps = {**data.get("dependencies", {}), **data.get("devDependencies", {})}
            for name in ("three", "@babylonjs/core", "phaser", "pixi.js", "react", "vite"):
                if name in deps:
                    evidence.append({"candidate": name, "file": "package.json", "declared_version": deps[name]})
        except (ValueError, OSError, TypeError) as exc:
            evidence.append({"error": str(exc), "file": "package.json"})
    return {"root": str(root), "evidence": evidence, "runtime_verified": False}

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    args = parser.parse_args()
    if not args.root.is_dir():
        parser.error("root must be a directory")
    print(json.dumps(detect(args.root), indent=2))

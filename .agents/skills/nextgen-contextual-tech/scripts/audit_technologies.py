"""Read-only static leads; never treats text matches as runtime evidence."""
import argparse
import json
import re
from pathlib import Path

PATTERNS = {
    "lod": r"\b(?:LOD|HLOD|InstancedMesh|MultiMesh)\b",
    "culling": r"\b(?:frustumCulled|occlusionCulling|FrustumCulling)\b",
    "streaming": r"\b(?:WorldPartition|Addressables|loadChunk|streamingManager)\b",
    "webgpu": r"\b(?:WebGPURenderer|navigator\.gpu|GPUDevice)\b",
    "workers": r"\b(?:new Worker|WorkerPool|SharedArrayBuffer)\b",
    "physics": r"\b(?:XPBD|CCD|RigidBody|RigidBody3D)\b",
}
SKIP = {".git", "node_modules", "vendor", "dist", "build", ".venv", "Library"}
EXT = {".ts", ".tsx", ".js", ".jsx", ".cs", ".cpp", ".h", ".gd", ".rs", ".wgsl", ".glsl"}

def audit(root):
    root = Path(root)
    findings = {key: [] for key in PATTERNS}
    skipped = 0
    import os
    for directory, dirs, files in os.walk(root, followlinks=False):
        dirs[:] = sorted(d for d in dirs if d not in SKIP and not d.startswith("."))
        for name in sorted(files):
            p = Path(directory) / name
            if p.suffix not in EXT or p.is_symlink():
                continue
            try:
                if p.stat().st_size > 1000000:
                    skipped += 1
                    continue
                lines = p.read_text(encoding="utf-8").splitlines()
            except (OSError, UnicodeError):
                skipped += 1
                continue
            for i, line in enumerate(lines, 1):
                for key, pattern in PATTERNS.items():
                    if len(findings[key]) < 30 and re.search(pattern, line, re.I):
                        findings[key].append({"file": str(p.relative_to(root)), "line": i})
    return {"findings": [{"technology": k, "status": "static_lead" if v else "not_detected", "evidence": v} for k,v in findings.items()], "skipped_files": skipped, "runtime_verified": False}

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    a = p.parse_args()
    if not a.root.is_dir():
        p.error("root must be a directory")
    print(json.dumps(audit(a.root), indent=2))

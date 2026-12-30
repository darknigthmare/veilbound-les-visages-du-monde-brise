"""Local structural checks for this skill's deliberately simple frontmatter."""
import re
import sys
from pathlib import Path

def validate(root):
    root = Path(root)
    errors = []
    try:
        text = (root / "SKILL.md").read_text(encoding="utf-8")
    except OSError as exc:
        return [str(exc)]
    parts = text.split("---", 2)
    if len(parts) != 3 or parts[0].strip():
        return ["Missing frontmatter"]
    name = re.search(r"^name: (.+)$", parts[1], re.M)
    desc = re.search(r"^description: (.+)$", parts[1], re.M)
    if not name or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", name[1]) or len(name[1]) > 64 or name[1] != root.name:
        errors.append("Invalid skill name")
    if not desc or not 1 <= len(desc[1].strip()) <= 1024:
        errors.append("Invalid description")
    for ref in re.findall(r"(?:references|scripts|assets)/[a-zA-Z0-9_.-]+", parts[2]):
        if not (root / ref).is_file():
            errors.append("Missing resource: " + ref)
    return errors

if __name__ == "__main__":
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
    errors = validate(root)
    print("\n".join(errors) if errors else "Local structural checks passed")
    sys.exit(bool(errors))

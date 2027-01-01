"""Read verified upstream Markdown as data. No installation or writes."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys
from urllib.request import urlopen


HERE = Path(__file__).resolve().parent
PROJECT = HERE.parent.parent
MAX_BYTES = 1024 * 1024


def check():
    lock = json.loads((HERE / "source.json").read_text(encoding="utf-8"))
    commit = lock["commit"]
    if lock["repository"] != "OpenDCAI/GameFactory-3A" or not re.fullmatch("[0-9a-f]{40}", commit):
        raise ValueError("Invalid source or revision")
    for item in lock["guides"].values():
        if not re.fullmatch(r"agent_skills/[a-zA-Z0-9_/-]+\.md", item["path"]):
            raise ValueError("Invalid guide path")
        if not re.fullmatch("[0-9a-f]{64}", item["sha256"]):
            raise ValueError("Invalid digest")
    if lock["guides"]["overview"]["path"] != "agent_skills/setting_overview.md":
        raise ValueError("Missing entry point")
    adapters = [(PROJECT / d / "skills/gamefactory-3a/SKILL.md").read_text(encoding="utf-8")
                for d in (".agents", ".claude")]
    if adapters[0] != adapters[1] or commit not in adapters[0]:
        raise ValueError("Agent adapters differ or refer to another revision")
    return lock


def main():
    lock = check()
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--checkout", type=Path, help="Local GameFactory repository root")
    source.add_argument("--fetch", action="store_true", help="Read one document from GitHub")
    parser.add_argument("guide", nargs="?", choices=sorted(lock["guides"]))
    args = parser.parse_args()
    if args.guide is None:
        if args.fetch or args.checkout:
            parser.error("Choose one guide")
        print("OK", lock["commit"], *sorted(lock["guides"]))
        return
    item = lock["guides"][args.guide]
    path = item["path"]
    if args.checkout:
        with (args.checkout / path).open("rb") as stream:
            data = stream.read(MAX_BYTES + 1)
    elif args.fetch:
        url = "https://raw.githubusercontent.com/OpenDCAI/GameFactory-3A/" + lock["commit"] + "/" + path
        with urlopen(url, timeout=20) as stream:
            data = stream.read(MAX_BYTES + 1)
    else:
        parser.error("Use --checkout PATH or explicitly request --fetch")
    if len(data) > MAX_BYTES or hashlib.sha256(data).hexdigest() != item["sha256"]:
        raise ValueError("Unexpected content for " + path + ". Check the revision and line endings.")
    sys.stdout.buffer.write(data)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError) as error:
        sys.exit("GameFactory: " + str(error))

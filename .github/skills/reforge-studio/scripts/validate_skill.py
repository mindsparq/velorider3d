#!/usr/bin/env python3
"""Validate a skill folder: frontmatter, name/dir match, description length, and relative links."""
import re
import sys
from pathlib import Path

def main(root: Path) -> int:
    errors = []
    skill = root / "SKILL.md"
    if not skill.is_file():
        print(f"FAIL: {skill} missing")
        return 1
    text = skill.read_text(encoding="utf-8")
    m = re.match(r"^---\n(.*?)\n---\n", text, re.S)
    if not m:
        errors.append("SKILL.md has no YAML frontmatter")
    else:
        fm = m.group(1)
        name = re.search(r"^name:\s*(\S+)", fm, re.M)
        desc = re.search(r"^description:\s*(.+)", fm, re.M)
        if not name:
            errors.append("frontmatter missing 'name'")
        elif name.group(1) != root.name:
            errors.append(f"name '{name.group(1)}' != folder '{root.name}'")
        elif not re.fullmatch(r"[a-z0-9-]{1,64}", name.group(1)):
            errors.append("name must be lowercase a-z0-9- and <=64 chars")
        if not desc:
            errors.append("frontmatter missing 'description'")
        elif len(desc.group(1)) > 1024:
            errors.append(f"description is {len(desc.group(1))} chars (>1024)")

    for md in root.rglob("*.md"):
        for link in re.findall(r"\]\(([^)#\s]+)(?:#[^)]*)?\)", md.read_text(encoding="utf-8")):
            if re.match(r"^[a-z]+:", link):
                continue
            if not (md.parent / link).exists():
                errors.append(f"{md.relative_to(root)}: broken link -> {link}")

    for e in errors:
        print("FAIL:", e)
    if not errors:
        files = sum(1 for p in root.rglob("*") if p.is_file())
        print(f"OK: {root.name} valid ({files} files)")
    return 1 if errors else 0

if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
    sys.exit(main(target.resolve()))

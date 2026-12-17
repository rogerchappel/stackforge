#!/usr/bin/env bash
# Local check before opening a pull request. Needs Python 3 only.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
export PYTHONDONTWRITEBYTECODE=1

for file in SKILL.md README.md LICENSE SECURITY.md CONTRIBUTING.md; do
  test -s "$file" || { echo "FAIL: missing or empty $file" >&2; exit 1; }
done

python3 - <<'PY'
import re
import sys

text = open("SKILL.md", encoding="utf-8").read()
match = re.match(r"---\n(.*?)\n---\n", text, re.S)
if not match:
    sys.exit("FAIL: SKILL.md must start with frontmatter")
front = match.group(1)
name = re.search(r"^name: *(\S+) *$", front, re.M)
if not name or len(name.group(1)) > 64 or not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", name.group(1)):
    sys.exit("FAIL: name must be lowercase words joined by hyphens, 64 characters at most")
found = re.search(r"^description:(.*(?:\n[ \t]+.*)*)", front, re.M)
description = re.sub(r"^[>|][+-]?", "", found.group(1).strip()).strip() if found else ""
if not 0 < len(description) <= 1024:
    sys.exit("FAIL: description must be 1 to 1024 characters")
print("PASS: SKILL.md frontmatter")
if "TODO" in text:
    print("NOTE: SKILL.md still has TODOs to fill in")
PY

python3 -m unittest discover tests
echo "PASS: tests"

if command -v agent-qc >/dev/null 2>&1; then
  agent-qc ready
else
  echo "NOTE: agent-qc not installed; skipping optional agent check"
fi

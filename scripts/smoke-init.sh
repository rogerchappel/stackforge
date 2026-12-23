#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT

cd "$repo_root"
pnpm build >/dev/null

cd "$tmp_dir"
cat <<'EOF' > local-prd.md
# Local PRD

This is a copied PRD.
EOF
cat <<'EOF' > local-tasks.md
# Local Tasks

- [ ] Ship it
EOF

node "$repo_root/dist/index.js" init oss-cli smoke-app --dry-run --prd local-prd.md --tasks local-tasks.md > dry-run.json
if [ -e smoke-app ]; then
  echo "dry-run created files" >&2
  exit 1
fi
grep -q 'docs/PRD.md' dry-run.json
grep -q 'docs/TASKS.md' dry-run.json

node "$repo_root/dist/index.js" init oss-cli github-dry-run --dry-run --github-create > github-dry-run.json
[ ! -e github-dry-run ] || { echo "github dry-run created files" >&2; exit 1; }
grep -q '"publish"' github-dry-run.json
grep -q '"push"' github-dry-run.json
grep -q '"origin"' github-dry-run.json
grep -q '"main"' github-dry-run.json

mock_bin="$tmp_dir/mock-bin"
mkdir -p "$mock_bin"
cat <<'EOF' > "$mock_bin/gh"
#!/usr/bin/env bash
set -euo pipefail
printf 'gh %s\n' "$*" >> "$STACKFORGE_MOCK_LOG"
EOF
cat <<'EOF' > "$mock_bin/git"
#!/usr/bin/env bash
set -euo pipefail
printf 'git %s\n' "$*" >> "$STACKFORGE_MOCK_LOG"
EOF
chmod +x "$mock_bin/gh" "$mock_bin/git"
STACKFORGE_MOCK_LOG="$tmp_dir/github-publish.log" PATH="$mock_bin:$PATH" node "$repo_root/dist/index.js" init oss-cli github-app --github-create --github-execute --github-visibility public > github-init.json
test -f github-app/README.md
grep -q 'gh repo create rogerchappel/github-app --public' "$tmp_dir/github-publish.log"
grep -q 'git -C .*/github-app init -b main' "$tmp_dir/github-publish.log"
grep -q 'git -C .*/github-app push -u origin main' "$tmp_dir/github-publish.log"
if STACKFORGE_MOCK_LOG="$tmp_dir/github-existing.log" PATH="$mock_bin:$PATH" node "$repo_root/dist/index.js" init oss-cli github-app --force --github-create --github-execute > github-existing.json 2> github-existing.err; then
  echo "github execute unexpectedly published an existing directory" >&2
  exit 1
fi
grep -q 'Refusing to initialize and push git history for an existing project directory' github-existing.err

taskbrief_bin="$tmp_dir/taskbrief"
cat <<'EOF' > "$taskbrief_bin"
#!/usr/bin/env bash
set -euo pipefail
input=""
output=""
workspace=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    parse)
      shift
      input="$1"
      ;;
    --format)
      shift
      format="$1"
      [ "$format" = "markdown" ] || exit 41
      ;;
    --output)
      shift
      output="$1"
      ;;
    --workspace)
      shift
      workspace="$1"
      ;;
  esac
  shift
done
[ -n "$input" ] || exit 42
[ -n "$output" ] || exit 43
mkdir -p "$(dirname "$output")"
printf '# Generated Tasks\n\n- [ ] From %s\n' "$input" > "$output"
if [ -n "$workspace" ]; then
  printf 'workspace=%s\n' "$workspace" >> "$output"
fi
EOF
chmod +x "$taskbrief_bin"

node "$repo_root/dist/index.js" init oss-cli smoke-app --var AUTHOR_NAME="Smoke Tester" --prd local-prd.md --tasks local-tasks.md > init.json
test -f smoke-app/README.md
test -f smoke-app/package.json
test -f smoke-app/docs/PRD.md
test -f smoke-app/docs/TASKS.md
test -f smoke-app/.github/dependabot.yml
test -f smoke-app/.github/workflows/ci.yml
test -f smoke-app/.github/workflows/release-dry-run.yml
test -f smoke-app/.github/workflows/release.yml
test -f smoke-app/releasebox.config.json
test -f smoke-app/scripts/validate.sh
grep -q "# smoke-app" smoke-app/README.md
grep -q "bash scripts/validate.sh" smoke-app/README.md
grep -q "agent-qc" smoke-app/README.md
grep -q "Smoke Tester" smoke-app/package.json
grep -q "release:check" smoke-app/package.json
grep -q '"publishNpm": false' smoke-app/releasebox.config.json
grep -q "ReleaseBox readiness check" smoke-app/.github/workflows/release-dry-run.yml
grep -q "ReleaseBox readiness check" smoke-app/.github/workflows/release.yml
grep -q "This is a copied PRD" smoke-app/docs/PRD.md
grep -q -- "- \[ \] Ship it" smoke-app/docs/TASKS.md
(
  cd smoke-app
  bash scripts/validate.sh > ../validate-without-agent-qc.log
)
grep -q "agent-qc not installed; skipping optional agent check" validate-without-agent-qc.log
grep -q "PASS: package script: test" validate-without-agent-qc.log
grep -q "PASS: package script: release:check" validate-without-agent-qc.log
cat <<'EOF' > "$tmp_dir/agent-qc"
#!/usr/bin/env bash
set -euo pipefail
printf 'agent-qc %s\n' "$*"
EOF
chmod +x "$tmp_dir/agent-qc"
(
  cd smoke-app
  PATH="$tmp_dir:$PATH" bash scripts/validate.sh > ../validate-with-agent-qc.log
)
grep -q "PASS: optional agent-qc ready" validate-with-agent-qc.log
grep -q "agent-qc ready" validate-with-agent-qc.log
node "$repo_root/dist/index.js" init oss-cli smoke-app --dry-run --prd local-prd.md --tasks local-tasks.md > dry-run-existing.json

taskbrief_workspace="$tmp_dir/taskbrief-workspace"
mkdir -p "$taskbrief_workspace"
node "$repo_root/dist/index.js" init oss-cli brief-app --dry-run --prd local-prd.md --taskbrief --taskbrief-workspace "$taskbrief_workspace" > taskbrief-dry-run.json
grep -q '"mode": "dry-run"' taskbrief-dry-run.json
grep -q 'taskbrief' taskbrief-dry-run.json
grep -q 'docs/TASKS.md' taskbrief-dry-run.json
[ ! -e brief-app ] || { echo "taskbrief dry-run created files" >&2; exit 1; }
PATH="$tmp_dir:$PATH" node "$repo_root/dist/index.js" init oss-cli brief-app --prd local-prd.md --taskbrief --taskbrief-workspace "$taskbrief_workspace" > taskbrief-init.json
test -f brief-app/docs/PRD.md
test -f brief-app/docs/TASKS.md
grep -q 'Generated Tasks' brief-app/docs/TASKS.md
grep -q 'workspace=' brief-app/docs/TASKS.md

missing_taskbrief_bin="$tmp_dir/missing-taskbrief-bin"
mkdir -p "$missing_taskbrief_bin"
ln -s "$(command -v node)" "$missing_taskbrief_bin/node"
if PATH="$missing_taskbrief_bin" command -v taskbrief >/dev/null; then
  echo "taskbrief unexpectedly resolved in isolated PATH" >&2
  exit 1
fi
if PATH="$missing_taskbrief_bin" "$missing_taskbrief_bin/node" "$repo_root/dist/index.js" init oss-cli missing-taskbrief-app --prd local-prd.md --taskbrief > missing-taskbrief.json 2> missing-taskbrief.err; then
  echo "taskbrief unexpectedly succeeded without binary" >&2
  exit 1
fi
grep -q 'taskbrief binary was not found' missing-taskbrief.err

if node "$repo_root/dist/index.js" init oss-cli smoke-app > overwrite.json 2> overwrite.err; then
  echo "init overwrote without --force" >&2
  exit 1
fi
grep -q "Refusing to overwrite" overwrite.err

node "$repo_root/dist/index.js" init oss-cli smoke-app --force > force.json
node "$repo_root/dist/index.js" init agent-skill 'My Skill' --var PROJECT_DESCRIPTION='Does one thing: well.' > skill.json
grep -qx 'name: my-skill' 'My Skill/SKILL.md'
grep -q 'Does one thing: well.' 'My Skill/SKILL.md'
test -f 'My Skill/.github/workflows/ci.yml'
test -f 'My Skill/.gitignore'
[ ! -e 'My Skill/package.json' ] || { echo "agent-skill scaffold should not include npm files" >&2; exit 1; }
bash 'My Skill/scripts/validate.sh' > skill-validate.log
grep -q 'PASS: SKILL.md frontmatter' skill-validate.log
grep -q 'PASS: tests' skill-validate.log
printf '# No frontmatter\n' > 'My Skill/SKILL.md'
if bash 'My Skill/scripts/validate.sh' > skill-invalid.log 2>&1; then
  echo "agent-skill validation accepted a SKILL.md without frontmatter" >&2
  exit 1
fi
grep -q 'must start with frontmatter' skill-invalid.log
node "$repo_root/dist/index.js" init python-api py-api > py.json
test -f py-api/src/py_api/main.py
node "$repo_root/dist/index.js" init python-api 'My API' > python-spaced.json
test -f 'My API/src/my_api/main.py'
grep -q 'name = "my-api"' 'My API/pyproject.toml'
node "$repo_root/dist/index.js" init python-api '123 Weird.API!' > python-punctuated.json
test -f '123 Weird.API!/src/_123_weird_api/main.py'
grep -q 'name = "123-weird-api"' '123 Weird.API!/pyproject.toml'
python_interpreter="$("$repo_root/scripts/resolve-python.sh")"
"$python_interpreter" -m venv python-venv
python-venv/bin/python -m pip install './My API' './123 Weird.API!'
python-venv/bin/python -c 'from my_api.main import app; from _123_weird_api.main import app as numbered_app; assert app.title == "My API"; assert numbered_app.title == "123 Weird.API!"'
node "$repo_root/dist/index.js" init next-app web-app > next.json
test -f web-app/src/app/page.tsx
test -f web-app/eslint.config.mjs
test -f web-app/package-lock.json
test -f web-app/.gitignore
test -f web-app/next-env.d.ts
test -f web-app/tsconfig.json
node -e '
  const pkg = require("./web-app/package.json");
  const expected = {
    dependencies: { next: "16.5.3", react: "19.1.9", "react-dom": "19.1.9" },
    devDependencies: {
      "@types/node": "22.20.1",
      "@types/react": "19.1.17",
      "@types/react-dom": "19.1.11",
      eslint: "9.39.5",
      "eslint-config-next": "16.5.3",
      typescript: "5.9.3"
    },
    overrides: { postcss: "8.5.23", sharp: "0.35.5", "source-map-js": "1.2.2" }
  };
  for (const [field, values] of Object.entries(expected)) {
    if (JSON.stringify(pkg[field]) !== JSON.stringify(values)) {
      throw new Error(`unexpected next-app ${field}`);
    }
  }
'
(
  cd web-app
  git init -q
  git add .
  git -c user.name="StackForge Smoke" -c user.email="smoke@example.invalid" commit -qm "test: capture generated scaffold"
  npm ci --ignore-scripts
  npm run lint
  npm run build
  npm run audit
  bash scripts/validate.sh
  test -z "$(git status --porcelain)" || {
    echo "next-app verification modified generated scaffold files" >&2
    git status --short >&2
    exit 1
  }
)

echo "smoke-init ok"

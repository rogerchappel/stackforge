# {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

An agent skill: instructions in [SKILL.md](SKILL.md), plus scripts an agent can run.

## Try It

Needs Python 3.

```bash
python3 scripts/example.py "Ada"
```

## Install

Link this folder into the place your agent looks for skills. For Claude Code:

```bash
mkdir -p ~/.claude/skills
ln -s "$(pwd)" ~/.claude/skills/{{PACKAGE_NAME}}
```

## Layout

- `SKILL.md`: when to use the skill and how. Keep it short.
- `scripts/`: commands the skill runs.
- `tests/`: checks for those commands.
- `references/`: optional longer notes, linked from `SKILL.md` and read only when needed.

## Verification

```bash
{{PRIMARY_VERIFICATION_COMMAND}}
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## License

{{LICENSE}}. See [LICENSE](LICENSE).

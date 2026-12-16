#!/usr/bin/env bash
# PostToolUse (Edit|Write): format the changed .ts file with Prettier.
file=$(jq -r '.tool_input.file_path // empty')
[[ "$file" == *.ts ]] || exit 0
[[ -f "$file" ]] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
npx prettier --write --log-level warn "$file" >&2
exit 0

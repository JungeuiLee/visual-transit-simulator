#!/usr/bin/env bash
# PostToolUse (Edit|Write): lint the changed .ts file with ESLint.
file=$(jq -r '.tool_input.file_path // empty')
[[ "$file" == *.ts ]] || exit 0
[[ -f "$file" ]] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
if output=$(npx eslint --max-warnings 0 --no-warn-ignored "$file" 2>&1); then
  exit 0
fi
echo "$output" >&2
exit 2

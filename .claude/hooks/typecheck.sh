#!/usr/bin/env bash
# PostToolUse (Edit|Write): type-check the project (root, page and e2e configs) after a .ts file changes.
file=$(jq -r '.tool_input.file_path // empty')
[[ "$file" == *.ts ]] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
if output=$(npm run --silent typecheck 2>&1); then
  echo "typecheck: ok"
  exit 0
fi
echo "$output" >&2
exit 2

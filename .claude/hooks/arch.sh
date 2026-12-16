#!/usr/bin/env bash
# PostToolUse (Edit|Write): check the dependency rules after a file in src/ changes.
file=$(jq -r '.tool_input.file_path // empty')
[[ "$file" == "$CLAUDE_PROJECT_DIR/src/"* || "$file" == src/* ]] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
if output=$(npm run --silent arch 2>&1); then
  exit 0
fi
echo "$output" >&2
exit 2

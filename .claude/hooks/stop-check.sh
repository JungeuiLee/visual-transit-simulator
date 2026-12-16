#!/usr/bin/env bash
# Stop: check the whole project before Claude finishes, when there are uncommitted changes.
# The PostToolUse hooks only see Edit and Write; this one also catches files changed with Bash.

# Claude is already continuing because of this hook: let it stop, so it cannot loop forever.
[[ "$(jq -r '.stop_hook_active // false')" == "true" ]] && exit 0

cd "$CLAUDE_PROJECT_DIR" || exit 0
[[ -n "$(git status --porcelain)" ]] || exit 0

# Run every check, so that one block reports all the errors.
failed=()
for check in format:check lint typecheck arch test; do
  if ! output=$(npm run --silent "$check" 2>&1); then
    failed+=("$check")
    printf '== npm run %s failed ==\n%s\n\n' "$check" "$output" >&2
  fi
done
((${#failed[@]} == 0)) && exit 0

# Keep this line on stdout: with an empty stdout, Claude Code takes "No such file" in stderr (a test
# may print it) for a missing hook script and does not block.
echo "stop-check failed: ${failed[*]}"
exit 2

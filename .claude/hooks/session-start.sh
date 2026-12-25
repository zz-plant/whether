#!/usr/bin/env bash
set -euo pipefail

# SessionStart hook for Claude Code on the web: runs the setup every agent can run
# (`bun run setup`). Synchronous, so no check runs before node_modules exists.
#
# Local sessions manage their own environment, so this only runs in the remote
# (web) environment.
if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

setup="$(cd "$(dirname "$0")/../.." && pwd)/scripts/setup.sh"
cd "${CLAUDE_PROJECT_DIR:-$(pwd)}"
bash "$setup"

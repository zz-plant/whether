#!/usr/bin/env bash
set -euo pipefail

# `bun run setup`, or `bash scripts/setup.sh` where Bun isn't set up yet: everything a fresh clone
# needs, for any agent or person. Claude Code in the cloud runs it by itself at the start of a
# session (.claude/hooks/session-start.sh). Run it from the repository root; safe to run again.

if [ -f mise.toml ] && command -v mise >/dev/null 2>&1; then
  mise trust --quiet && mise install --quiet || echo "[setup] mise could not set up Bun and Node; using what is installed."
fi
if ! command -v bun >/dev/null 2>&1; then
  echo "[setup] Bun is not installed. package.json's packageManager names the version; https://bun.sh has the installer." >&2
  exit 1
fi

# A cloud clone is shallow, which truncates `git log` / `git blame`. Deepen it once;
# failure is harmless (offline, or already complete), so it never blocks the setup.
if [ "$(git rev-parse --is-shallow-repository 2>/dev/null)" = "true" ]; then
  echo "[setup] Unshallowing clone for full history..."
  # GIT_TERMINAL_PROMPT=0 keeps an unreachable remote from stalling on a
  # credential prompt no one can answer in a hook.
  # The fetch runs under a watchdog: a connection that neither answers nor
  # fails would hold the session start for the container's full network
  # timeout, so after ten seconds it is killed and the session proceeds
  # without the deeper history.
  GIT_TERMINAL_PROMPT=0 git fetch --unshallow --quiet 2>/dev/null &
  fetch_pid=$!
  ( sleep 10; kill -9 "$fetch_pid" 2>/dev/null ) &
  watchdog_pid=$!
  wait "$fetch_pid" 2>/dev/null || echo "[setup] unshallow skipped"
  kill "$watchdog_pid" 2>/dev/null || true
  wait "$watchdog_pid" 2>/dev/null || true
fi

# Near-instant once node_modules matches bun.lock. Its `prepare` step also turns on the git hooks.
echo "[setup] Installing dependencies with bun install..."
bun install

echo "[setup] Dependencies ready."

#!/bin/bash
# Sets up the weekly Safari check and backup copy on this Mac, or removes them with --remove.
# Asks for one Cloudflare key, which goes into the Keychain and nowhere else (../README.md).
set -euo pipefail

label="work.whether.upkeep"
home="$HOME/Library/Application Support/whether-upkeep"
plist="$HOME/Library/LaunchAgents/$label.plist"
here="$(cd "$(dirname "$0")" && pwd)"

if [ "${1:-}" = "--remove" ]; then
  launchctl bootout "gui/$(id -u)/$label" 2>/dev/null || true
  rm -f "$plist"
  security delete-generic-password -a whether -s whether-upkeep-key-id >/dev/null 2>&1 || true
  security delete-generic-password -a whether -s whether-upkeep-secret >/dev/null 2>&1 || true
  echo "Stopped, and the key is gone from the Keychain. Your backups are still in:"
  echo "  $home/backups"
  echo "Delete that folder too if you no longer want copies of subscribers' addresses on this Mac."
  exit 0
fi

node="$(command -v node || true)"
if [ -z "$node" ] || [ "$("$node" -p 'Number(process.versions.node.split(".")[0]) >= 20')" != "true" ]; then
  echo "This needs Node 20 or later. Install it from nodejs.org, then run this again." >&2
  exit 1
fi

# Copied out of the repository, so switching branches or moving the folder changes nothing.
mkdir -p "$home/app/mac" "$home/backups" "$HOME/Library/LaunchAgents"
chmod 700 "$home" "$home/backups"
cp "$here/../pages.mjs" "$home/app/"
cp "$here/r2.mjs" "$here/safari.mjs" "$here/run.mjs" "$home/app/mac/"
# Subscribers' addresses should not be kept for years in Time Machine.
tmutil addexclusion "$home/backups" 2>/dev/null || true

if ! security find-generic-password -a whether -s whether-upkeep-secret >/dev/null 2>&1; then
  echo "Paste the Access Key ID from Cloudflare, then the Secret Access Key. Each is asked for twice."
  echo "Access Key ID:"
  security add-generic-password -U -a whether -s whether-upkeep-key-id -w
  echo "Secret Access Key:"
  security add-generic-password -U -a whether -s whether-upkeep-secret -w
fi

echo "macOS may ask for your password, to let a script open Safari."
safaridriver --enable

cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key>
  <array><string>$node</string><string>$home/app/mac/run.mjs</string></array>
  <key>RunAtLoad</key><true/>
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>17</integer><key>Minute</key><integer>0</integer></dict>
  <key>ProcessType</key><string>Background</string>
  <key>StandardOutPath</key><string>$home/log.txt</string>
  <key>StandardErrorPath</key><string>$home/log.txt</string>
</dict>
</plist>
PLIST

echo "Running it once now. Safari opens for about a minute."
"$node" "$home/app/mac/run.mjs" --now
launchctl bootout "gui/$(id -u)/$label" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$plist"
echo "Done. It runs once a week, at 5 PM or when you next log in."

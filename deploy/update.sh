#!/usr/bin/env bash
# Pull the latest game from GitHub and restart the server:  sudo bash /opt/street-brawl/deploy/update.sh
# Matches in progress are cut off by the restart, so run it when nobody is playing.
set -euo pipefail
APP_DIR=/opt/street-brawl
BRANCH="${BRANCH:-main}"
GIT="git -c safe.directory=$APP_DIR -C $APP_DIR"
$GIT fetch --depth 1 origin "$BRANCH"
$GIT reset --hard "origin/$BRANCH"
cd "$APP_DIR"
npm ci --omit=dev --no-audit --no-fund
chown -R streetbrawl:streetbrawl "$APP_DIR"
systemctl restart street-brawl
sleep 1
PORT=$(systemctl show street-brawl -p Environment | grep -oE 'PORT=[0-9]+' | cut -d= -f2)
curl -fsS "http://127.0.0.1:${PORT:-8787}/sb/healthz" && echo
echo "Game ter-update ke $($GIT log -1 --format='%h %s')"

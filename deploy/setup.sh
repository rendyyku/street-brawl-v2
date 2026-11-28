#!/usr/bin/env bash
# One-shot setup of the Street Brawl online server on Ubuntu 22.04/24.04 or Debian 12.
#
#   curl -fsSL https://raw.githubusercontent.com/rendyyku/street-brawl-v2/main/deploy/setup.sh | sudo bash -s -- fight.renderixstudio.com
#
# Installs Node.js 22 and git, clones the repo into /opt/street-brawl and runs the server as the
# unprivileged user "streetbrawl" under systemd (127.0.0.1:$PORT, default 8787).
#
# Web server in front, chosen automatically (override with PROXY=nginx|caddy):
#   - nginx already running (VM shared with other sites): adds `location /sb/` to the server block of
#     $DOMAIN (backup + `nginx -t`, rolled back if the test fails). Static files stay as they are.
#   - otherwise: installs Caddy, which serves the whole game with automatic HTTPS.
# Safe to run again: it updates the code and restarts the service.
set -euo pipefail

DOMAIN="${1:-fight.renderixstudio.com}"
REPO="${REPO:-https://github.com/rendyyku/street-brawl-v2.git}"
BRANCH="${BRANCH:-main}"
APP_DIR=/opt/street-brawl
APP_USER=streetbrawl
PORT="${PORT:-8787}"

if [ "$(id -u)" -ne 0 ]; then
  echo "Jalankan dengan sudo: sudo bash setup.sh $DOMAIN" >&2
  exit 1
fi

if [ -z "${PROXY:-}" ]; then
  if systemctl is-active --quiet nginx 2>/dev/null; then PROXY=nginx; else PROXY=caddy; fi
fi
echo "==> Mode: $PROXY di depan server game (port $PORT)"

# The game's port must be free (or already ours, when re-running)
if ss -ltnH "sport = :$PORT" | grep -q . && ! systemctl is-active --quiet street-brawl; then
  echo "Port $PORT sudah dipakai aplikasi lain. Jalankan ulang dengan port lain, misalnya:" >&2
  echo "  curl -fsSL .../setup.sh | sudo PORT=8899 bash -s -- $DOMAIN" >&2
  exit 1
fi

echo "==> Paket dasar"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl gnupg git python3

echo "==> Node.js 22"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
node --version

echo "==> Kode game di $APP_DIR"
id -u "$APP_USER" >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
if [ -d "$APP_DIR/.git" ]; then
  # The checkout belongs to $APP_USER; tell git that root may update it
  git -c safe.directory="$APP_DIR" -C "$APP_DIR" fetch --depth 1 origin "$BRANCH"
  git -c safe.directory="$APP_DIR" -C "$APP_DIR" reset --hard "origin/$BRANCH"
else
  git clone --depth 1 --branch "$BRANCH" "$REPO" "$APP_DIR"
fi
cd "$APP_DIR"
npm ci --omit=dev --no-audit --no-fund
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

echo "==> Service systemd"
sed -e "s|__APP_DIR__|$APP_DIR|g" -e "s|__APP_USER__|$APP_USER|g" -e "s|__PORT__|$PORT|g" \
  "$APP_DIR/deploy/street-brawl.service" > /etc/systemd/system/street-brawl.service
systemctl daemon-reload
systemctl enable street-brawl >/dev/null
systemctl restart street-brawl

if [ "$PROXY" = nginx ]; then
  echo "==> nginx: location /sb/ untuk $DOMAIN"
  mkdir -p /etc/nginx/snippets
  sed -e "s|__PORT__|$PORT|g" "$APP_DIR/deploy/nginx-street-brawl.conf" > /etc/nginx/snippets/street-brawl.conf
  python3 "$APP_DIR/deploy/nginx_include.py" "$DOMAIN"
else
  echo "==> Caddy untuk $DOMAIN"
  if ! command -v caddy >/dev/null; then
    apt-get install -y debian-keyring debian-archive-keyring apt-transport-https
    curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
    apt-get update -y
    apt-get install -y caddy
  fi
  sed -e "s|__DOMAIN__|$DOMAIN|g" -e "s|__PORT__|$PORT|g" "$APP_DIR/deploy/Caddyfile" > /etc/caddy/Caddyfile
  caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
  systemctl enable caddy >/dev/null
  systemctl reload caddy || systemctl restart caddy
  if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
    echo "==> Firewall: buka port 80 dan 443"
    ufw allow 80/tcp
    ufw allow 443/tcp
  fi
fi

echo "==> Cek server"
for i in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:$PORT/sb/healthz" >/dev/null; then break; fi
  sleep 0.5
done
curl -fsS "http://127.0.0.1:$PORT/sb/healthz" && echo
echo
echo "Selesai! Tes dari luar: curl https://$DOMAIN/sb/healthz  (harus ada \"game\":\"street-brawl\")"
echo "Log server : journalctl -u street-brawl -f"
echo "Update game: sudo bash $APP_DIR/deploy/update.sh"

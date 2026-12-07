#!/usr/bin/env bash
# IponBot installer para sa bagong Ubuntu 22.04 / 24.04 VPS.
# Gamit:  curl -fsSL <url ng script na ito> | sudo REPO=<git url> bash
# Puwedeng patakbuhin ulit para mag-update (hindi nabubura ang settings at password).
set -euo pipefail

REPO="${REPO:-}"
DIR=/opt/iponbot
ENV_FILE=/etc/iponbot.env
DATA=/var/lib/iponbot

say() { printf '\n\033[1;32m==> %s\033[0m\n' "$1"; }
die() { printf '\n\033[1;31mERROR: %s\033[0m\n' "$1"; exit 1; }

[ "$(id -u)" = 0 ] || die "Patakbuhin gamit ang sudo (o bilang root)."
command -v apt-get >/dev/null || die "Ubuntu/Debian lang ang suportado ng installer na ito."

say "1/6 Ina-update ang system at ini-install ang mga kailangan..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q curl git ufw ca-certificates gnupg
if ! apt-get install -y -q caddy; then
  # Ubuntu 22.04: kunin ang Caddy sa opisyal nilang repository
  curl -fsSL 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -fsSL 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' >/etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q && apt-get install -y -q caddy
fi

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  say "2/6 Ini-install ang Node.js 22..."
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -q nodejs
else
  say "2/6 May Node.js na ($(node -v))."
fi

say "3/6 Kinukuha ang IponBot code..."
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" pull --ff-only
else
  [ -n "$REPO" ] || die "Walang REPO. Halimbawa: sudo REPO=https://github.com/USERNAME/iponbot.git bash install.sh"
  git clone --depth 1 "$REPO" "$DIR"
fi
cd "$DIR/server"
npm ci --omit=dev --no-audit --no-fund

say "4/6 Sine-setup ang settings at password..."
id iponbot >/dev/null 2>&1 || useradd --system --home "$DATA" --shell /usr/sbin/nologin iponbot
mkdir -p "$DATA" && chown iponbot:iponbot "$DATA" && chmod 700 "$DATA"
NEW_PASSWORD=""
if [ ! -f "$ENV_FILE" ]; then
  NEW_PASSWORD="$(head -c 96 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 16)"
  cat >"$ENV_FILE" <<EOF
# IponBot settings. Pagkatapos baguhin:  sudo systemctl restart iponbot
APP_PASSWORD=$NEW_PASSWORD
METAAPI_TOKEN=
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
HOST=127.0.0.1
PORT=8080
DATA_DIR=$DATA
EOF
fi
chown root:iponbot "$ENV_FILE" && chmod 640 "$ENV_FILE"

cat >/etc/systemd/system/iponbot.service <<EOF
[Unit]
Description=IponBot trading bot
After=network-online.target
Wants=network-online.target

[Service]
User=iponbot
WorkingDirectory=$DATA
EnvironmentFile=$ENV_FILE
ExecStart=/usr/bin/node $DIR/server/src/index.js
Restart=always
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=$DATA
ProtectHome=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now iponbot
systemctl restart iponbot

say "5/6 Sine-setup ang HTTPS (para encrypted ang koneksyon ng phone mo)..."
IP="$(curl -fsS4 https://api.ipify.org || curl -fsS4 https://ifconfig.me)"
DOMAIN="${DOMAIN:-$(echo "$IP" | tr . -).sslip.io}"
cat >/etc/caddy/Caddyfile <<EOF
$DOMAIN {
	reverse_proxy 127.0.0.1:8080
}
EOF
systemctl enable caddy >/dev/null 2>&1 || true
systemctl restart caddy

say "6/6 Firewall: SSH, HTTP at HTTPS lang ang bukas..."
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null

sleep 3
if systemctl is-active --quiet iponbot; then STATUS="✅ TUMATAKBO"; else STATUS="❌ may problema (tingnan: sudo journalctl -u iponbot -n 50)"; fi

printf '\n\033[1;32m================ TAPOS NA! ================\033[0m\n'
echo "IponBot server: $STATUS"
echo
echo "Ilagay ito sa IponBot app:"
echo "  Server address:  https://$DOMAIN"
if [ -n "$NEW_PASSWORD" ]; then
  echo "  Password:        $NEW_PASSWORD"
  echo
  echo "  ⚠️  I-SCREENSHOT o isulat ang password ngayon."
else
  echo "  Password:        (parehas pa rin ng dati; makikita sa: sudo cat $ENV_FILE)"
fi
echo
echo "Para ilagay ang MetaApi token mamaya:"
echo "  sudo nano $ENV_FILE      (tapos)  sudo systemctl restart iponbot"
echo "==========================================="

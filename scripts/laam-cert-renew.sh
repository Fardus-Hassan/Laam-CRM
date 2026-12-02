#!/usr/bin/env bash
# Renew the origin TLS certificate for nginx only.
# Never starts OpenLiteSpeed or Webuzo. Cloudflare Full mode stays as-is.
set -euo pipefail

export PATH="/usr/local/bin:/usr/bin:/bin:${PATH:-}"

DOMAIN=laamcrm.io
LIVE_DIR="/etc/letsencrypt/live/${DOMAIN}"
CRED_DIR=/etc/laam-cert
CRED_FILE="${CRED_DIR}/cloudflare.ini"
LOG=/var/log/laam-cert-renew.log

log() {
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $*" | tee -a "$LOG"
}

if [ -x /usr/sbin/nginx ]; then
  NGINX_BIN=/usr/sbin/nginx
elif [ -x /usr/bin/nginx ]; then
  NGINX_BIN=/usr/bin/nginx
else
  log "nginx missing; refusing to renew"
  exit 1
fi

if systemctl is-enabled lshttpd >/dev/null 2>&1 || systemctl is-active lshttpd >/dev/null 2>&1; then
  log "OpenLiteSpeed must stay masked; refusing renew"
  exit 1
fi

mkdir -p "$CRED_DIR"
chmod 700 "$CRED_DIR"

TOKEN=""
if [ -f /etc/laam-ha.env ]; then
  TOKEN="$(grep -E '^CF_API_TOKEN=' /etc/laam-ha.env | head -n1 | cut -d= -f2- | tr -d '\r')"
fi
if [ -z "$TOKEN" ] || [ "${#TOKEN}" -lt 20 ]; then
  log "CF_API_TOKEN missing in /etc/laam-ha.env"
  exit 1
fi

umask 077
cat > "$CRED_FILE" <<EOF
dns_cloudflare_api_token = ${TOKEN}
EOF
chmod 600 "$CRED_FILE"

ensure_certbot() {
  log "ensuring certbot and cloudflare dns plugin"
  if command -v dnf >/dev/null 2>&1; then
    dnf install -y certbot python3-certbot-dns-cloudflare
  elif command -v apt-get >/dev/null 2>&1; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -y
    apt-get install -y certbot python3-certbot-dns-cloudflare
  else
    log "no package manager for certbot"
    exit 1
  fi
  if ! certbot plugins 2>/dev/null | grep -q dns-cloudflare; then
    log "dns-cloudflare plugin missing after install"
    exit 1
  fi
}

ensure_certbot

# Use only our nginx-safe timer. The package timer has no deploy-hook for nginx.
systemctl disable --now certbot-renew.timer >/dev/null 2>&1 || true

# Wait out a concurrent certbot (package hooks / previous run), then clear stale locks.
for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  if pgrep -f '[c]ertbot' >/dev/null 2>&1; then
    sleep 2
  else
    break
  fi
done
rm -f /var/lib/letsencrypt/.certbot.lock 2>/dev/null || true
find /tmp -maxdepth 1 -name 'certbot-lock*' -delete 2>/dev/null || true

reload_nginx() {
  "$NGINX_BIN" -t
  systemctl reload nginx
  log "nginx reloaded"
}

issue_with_dns() {
  certbot certonly \
    --dns-cloudflare \
    --dns-cloudflare-credentials "$CRED_FILE" \
    --dns-cloudflare-propagation-seconds 30 \
    --agree-tos \
    --non-interactive \
    --cert-name "$DOMAIN" \
    -m "admin@${DOMAIN}" \
    -d "$DOMAIN" \
    -d "*.${DOMAIN}" \
    "$@"
}

# Webuzo-copied certs have live/archive files but no renewal conf. Certbot will not
# adopt that lineage. Move it aside, issue a clean lineage, restore on failure.
adopt_or_issue() {
  local bak="/root/laam-cert-import-$(date -u +%Y%m%d%H%M%S)"
  mkdir -p "$bak"
  if [ -d "$LIVE_DIR" ]; then
    cp -a "$LIVE_DIR" "$bak/live"
  fi
  if [ -d "/etc/letsencrypt/archive/${DOMAIN}" ]; then
    cp -a "/etc/letsencrypt/archive/${DOMAIN}" "$bak/archive"
  fi
  rm -rf "$LIVE_DIR" "/etc/letsencrypt/archive/${DOMAIN}" "/etc/letsencrypt/renewal/${DOMAIN}.conf"
  if issue_with_dns; then
    reload_nginx
    log "issued clean lineage for ${DOMAIN}"
    return 0
  fi
  log "issue failed; restoring previous certificate files"
  mkdir -p /etc/letsencrypt/live /etc/letsencrypt/archive
  if [ -d "$bak/live" ]; then
    rm -rf "$LIVE_DIR"
    mv "$bak/live" "$LIVE_DIR"
  fi
  if [ -d "$bak/archive" ]; then
    rm -rf "/etc/letsencrypt/archive/${DOMAIN}"
    mv "$bak/archive" "/etc/letsencrypt/archive/${DOMAIN}"
  fi
  return 1
}

if [ ! -f "${LIVE_DIR}/fullchain.pem" ]; then
  log "no existing cert; issuing new certificate"
  issue_with_dns
  reload_nginx
  log "issued ${DOMAIN}"
  exit 0
fi

END_RAW="$(openssl x509 -in "${LIVE_DIR}/fullchain.pem" -noout -enddate | cut -d= -f2-)"
END_EPOCH="$(date -u -d "$END_RAW" +%s)"
NOW_EPOCH="$(date -u +%s)"
LEFT_DAYS=$(( (END_EPOCH - NOW_EPOCH) / 86400 ))
log "certificate days left=${LEFT_DAYS}"

if [ "$LEFT_DAYS" -gt 30 ]; then
  log "still valid more than 30 days; skipping issue"
  openssl x509 -in "${LIVE_DIR}/fullchain.pem" -noout -dates | tee -a "$LOG"
  exit 0
fi

log "renewing ${DOMAIN} (under 30 days left)"
if [ -f "/etc/letsencrypt/renewal/${DOMAIN}.conf" ]; then
  set +e
  certbot renew \
    --cert-name "$DOMAIN" \
    --dns-cloudflare \
    --dns-cloudflare-credentials "$CRED_FILE" \
    --dns-cloudflare-propagation-seconds 30 \
    --deploy-hook "$NGINX_BIN -t && systemctl reload nginx" \
    --non-interactive
  RENEW_RC=$?
  set -e
  if [ "$RENEW_RC" -eq 0 ]; then
    log "cert renew finished"
    openssl x509 -in "${LIVE_DIR}/fullchain.pem" -noout -dates | tee -a "$LOG"
    exit 0
  fi
  log "certbot renew failed; falling back to clean issue"
fi

log "no usable renewal conf; adopting with dns-cloudflare"
adopt_or_issue
log "cert renew finished"
openssl x509 -in "${LIVE_DIR}/fullchain.pem" -noout -dates | tee -a "$LOG"

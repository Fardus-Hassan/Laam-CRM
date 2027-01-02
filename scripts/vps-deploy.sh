#!/usr/bin/env bash
# Production deploy.
# Writer: pull, migrate, build, restart the live app.
# Standby (--standby): pull and build the same code, leave the app stopped.
# --sync-ha: pull and install HA/deploy scripts only (no migrate, no app start).
# --auto: writer path if this DB is writable, otherwise standby path.
set -euo pipefail

export PATH="/usr/local/bin:/usr/bin:/bin:${PATH:-}"

APP=/opt/laam-crm
MODE=writer
if [ "${1:-}" = "--standby" ]; then
  MODE=standby
fi
if [ "${1:-}" = "--sync-ha" ]; then
  MODE=sync-ha
fi
if [ "${1:-}" = "--auto" ]; then
  MODE=auto
fi

psql_bin() {
  if [ -x /usr/pgsql-18/bin/psql ]; then
    echo /usr/pgsql-18/bin/psql
  else
    command -v psql
  fi
}

ensure_pm2_boot() {
  # After a full power-on, PM2 must come back without an SSH session or an HA tick.
  if [ ! -f /etc/systemd/system/pm2-root.service ]; then
    pm2 startup systemd -u root --hp /root >/dev/null
  fi
  if [ -f /etc/laam-ha.env ] && grep -q '^ROLE=preferred' /etc/laam-ha.env; then
    mkdir -p /etc/systemd/system/pm2-root.service.d
    cat > /etc/systemd/system/pm2-root.service.d/laam.conf <<'EOF'
[Unit]
After=postgresql-18.service
EOF
  elif [ -f /etc/laam-ha.env ] && grep -q '^ROLE=standby' /etc/laam-ha.env; then
    mkdir -p /etc/systemd/system/pm2-root.service.d
    cat > /etc/systemd/system/pm2-root.service.d/laam.conf <<'EOF'
[Unit]
After=postgresql.service
EOF
  fi
  systemctl daemon-reload
  systemctl enable pm2-root >/dev/null
  pm2 save >/dev/null 2>&1 || true
}

database_recovering() {
  local port=5432
  if [ -f /etc/laam-ha.env ]; then
    port="$(awk -F= '/^LAAM_PORT=/{print $2}' /etc/laam-ha.env)"
  fi
  sudo -u postgres "$(psql_bin)" -p "$port" -d postgres -tAc "SELECT pg_is_in_recovery();" 2>/dev/null | tr -d '[:space:]' || echo down
}

install_replica_status_fn() {
  # Writer only: a replica cannot create functions. The new function then copies to the spare.
  if [ "$(database_recovering)" != "f" ]; then
    return 0
  fi
  if [ ! -f "$APP/scripts/laam-replica-status.sql" ]; then
    return 0
  fi
  local port=5432
  if [ -f /etc/laam-ha.env ]; then
    port="$(awk -F= '/^LAAM_PORT=/{print $2}' /etc/laam-ha.env)"
  fi
  local app_role=""
  if [ -f "$APP/.env" ]; then
    app_role="$(
      node -e '
        const fs = require("fs");
        const line = fs.readFileSync(process.argv[1], "utf8").split(/\n/).find((l) => l.startsWith("DATABASE_URL="));
        if (!line) process.exit(0);
        let url = line.slice("DATABASE_URL=".length).trim();
        if ((url.startsWith("\"") && url.endsWith("\"")) || (url.startsWith("'\''") && url.endsWith("'\''"))) url = url.slice(1, -1);
        try { process.stdout.write(decodeURIComponent(new URL(url).username || "")); } catch {}
      ' "$APP/.env"
    )"
  fi
  sudo -u postgres "$(psql_bin)" -p "$port" -d laam -v ON_ERROR_STOP=1 -f "$APP/scripts/laam-replica-status.sql" >/dev/null
  if [[ "$app_role" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]]; then
    sudo -u postgres "$(psql_bin)" -p "$port" -d laam -v ON_ERROR_STOP=1 \
      -c "GRANT EXECUTE ON FUNCTION laam_replica_status() TO \"${app_role}\";" >/dev/null
  fi
}

install_ha_scripts() {
  if [ -f "$APP/scripts/vps-deploy.sh" ]; then
    install -m 755 "$APP/scripts/vps-deploy.sh" /usr/local/bin/laam-deploy.sh
  fi
  if [ -f "$APP/scripts/vps-deploy-standby.sh" ]; then
    install -m 755 "$APP/scripts/vps-deploy-standby.sh" /usr/local/bin/laam-deploy-standby.sh
  fi
  if [ -f "$APP/scripts/laam-ha.js" ]; then
    install -m 755 "$APP/scripts/laam-ha.js" /usr/local/bin/laam-ha.js
    install -m 755 "$APP/scripts/laam-ha-remote.sh" /usr/local/bin/laam-ha-remote.sh
    install -m 755 "$APP/scripts/laam-ha-run.sh" /usr/local/bin/laam-ha-run.sh
  fi
  if [ -f "$APP/scripts/laam-ha.service" ] && [ -f "$APP/scripts/laam-ha.timer" ]; then
    install -m 644 "$APP/scripts/laam-ha.service" /etc/systemd/system/laam-ha.service
    install -m 644 "$APP/scripts/laam-ha.timer" /etc/systemd/system/laam-ha.timer
    systemctl daemon-reload
    systemctl enable --now laam-ha.timer
  fi
  ensure_pm2_boot
  install_replica_status_fn
  if [ -f "$APP/scripts/laam-cert-renew.sh" ]; then
    install -m 755 "$APP/scripts/laam-cert-renew.sh" /usr/local/bin/laam-cert-renew.sh
  fi
  if [ -f "$APP/scripts/laam-cert-renew.service" ] && [ -f "$APP/scripts/laam-cert-renew.timer" ]; then
    install -m 644 "$APP/scripts/laam-cert-renew.service" /etc/systemd/system/laam-cert-renew.service
    install -m 644 "$APP/scripts/laam-cert-renew.timer" /etc/systemd/system/laam-cert-renew.timer
    systemctl daemon-reload
    systemctl enable --now laam-cert-renew.timer
  fi
  if [ -f "$APP/scripts/laam-ha-boot.service" ] && [ -f /etc/laam-ha.env ] && grep -q '^ROLE=preferred' /etc/laam-ha.env; then
    install -m 644 "$APP/scripts/laam-ha-boot.service" /etc/systemd/system/laam-ha-boot.service
    mkdir -p /etc/systemd/system/postgresql-18.service.d
    install -m 644 "$APP/scripts/postgresql-ha.conf" /etc/systemd/system/postgresql-18.service.d/laam-ha.conf
    systemctl daemon-reload
    systemctl enable laam-ha-boot.service
  fi
}

pull_main() {
  cd "$APP"
  test -f "$APP/.env"
  cp "$APP/.env" "/root/laam-crm.env.bak.$(date +%Y%m%d%H%M%S)"

  echo "=== before ($MODE) ==="
  git rev-parse --abbrev-ref HEAD
  git log -1 --oneline

  git remote set-url origin git@github.com:Laam-Git/Laam-CRM.git
  git config remote.origin.fetch '+refs/heads/*:refs/remotes/origin/*'
  GIT_SSH_COMMAND='ssh -i /root/.ssh/laam_github_deploy -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new' \
    git fetch origin main
  git checkout main
  git reset --hard origin/main
  git clean -fd -e .env -e uploads -e node_modules -e apps/web/.next -e apps/api/dist -e ecosystem.config.cjs

  echo '=== after pull ==='
  git rev-parse HEAD
  git log -1 --oneline
  test "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)"
}

RECOVERING="$(database_recovering)"
if [ "${1:-}" = "--role-check" ]; then
  echo "recovering=$RECOVERING"
  exit 0
fi

if [ "$MODE" = "auto" ]; then
  if [ "$RECOVERING" = "f" ]; then
    echo "auto: this database is the writer"
    exec bash "$0"
  fi
  echo "auto: this database is not the writer (recovering=$RECOVERING); standby path"
  exec bash "$0" --standby
fi

if [ "$MODE" = "writer" ] && [ "$RECOVERING" != "f" ]; then
  echo "Refusing writer deploy: this database is not the writer."
  exit 1
fi
if [ "$MODE" = "standby" ] && [ "$RECOVERING" = "f" ]; then
  echo "Refusing standby deploy: this database is writable."
  exit 1
fi

pull_main
install_ha_scripts

if [ "$MODE" = "sync-ha" ]; then
  echo "HA_SCRIPTS_SYNCED"
  echo "LIVE_COMMIT=$(git rev-parse --short HEAD)"
  echo DEPLOY_OK
  exit 0
fi

set -a
# shellcheck disable=SC1091
source "$APP/.env"
set +a
export NODE_ENV=production
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=8192}"
export CI=true
export NX_TUI=false
export NX_DAEMON=false

pnpm install --frozen-lockfile
pnpm db:generate

if [ "$MODE" = "writer" ]; then
  pnpm db:migrate:deploy
fi

pnpm --filter @laam/types build
pnpm exec nx run api:build --output-style=stream
pnpm exec nx run web:build --output-style=stream

test -f "$APP/apps/api/dist/main.js"
test -f "$APP/apps/web/.next/BUILD_ID"

if [ "$MODE" = "standby" ]; then
  pm2 stop laam-api >/dev/null 2>&1 || true
  pm2 stop laam-web >/dev/null 2>&1 || true
  pm2 save
  online="$(pm2 jlist | node -e "let s='';process.stdin.on('data',d=>s+=d);process.stdin.on('end',()=>{const j=JSON.parse(s||'[]'); for (const p of j) if (p.name==='laam-api'||p.name==='laam-web') if (p.pm2_env.status==='online') process.stdout.write(p.name+' ');});")"
  if [ -n "$online" ]; then
    echo "Standby app still running: $online"
    exit 1
  fi
  echo "STANDBY_APP_STOPPED"
  echo "LIVE_COMMIT=$(git rev-parse --short HEAD)"
  echo DEPLOY_OK
  exit 0
fi

if [ ! -f "$APP/ecosystem.config.cjs" ]; then
cat > "$APP/ecosystem.config.cjs" <<'EOF'
const fs = require('fs');
function loadEnv(filePath) {
  const env = {};
  for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const i = trimmed.indexOf('=');
    if (i < 0) continue;
    const key = trimmed.slice(0, i);
    let value = trimmed.slice(i + 1);
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}
const env = { ...loadEnv('/opt/laam-crm/.env'), NODE_ENV: 'production' };
module.exports = {
  apps: [
    { name: 'laam-api', cwd: '/opt/laam-crm', script: 'apps/api/dist/main.js', interpreter: 'node', env: { ...env, PORT: '3333' } },
    { name: 'laam-web', cwd: '/opt/laam-crm', script: 'pnpm', args: '--filter @laam/web exec next start -p 3000', interpreter: 'none', env: { ...env, PORT: '3000' } },
  ],
};
EOF
fi

pm2 describe laam-api >/dev/null 2>&1 && pm2 describe laam-web >/dev/null 2>&1 \
  && pm2 restart laam-api laam-web --update-env \
  || pm2 start "$APP/ecosystem.config.cjs"
pm2 save

healthy=0
for _ in $(seq 1 30); do
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 http://127.0.0.1:3333/api/health || true)"
  if [ "$code" = "200" ]; then
    healthy=1
    break
  fi
  sleep 2
done
if [ "$healthy" != "1" ]; then
  echo "Writer health check failed."
  exit 1
fi

pm2 status
curl -sI -o /dev/null -w 'login_apex:%{http_code}\n' https://laamcrm.io/login || true
curl -sI -o /dev/null -w 'api_health:%{http_code}\n' https://laamcrm.io/api/health || true
echo "LIVE_COMMIT=$(git rev-parse --short HEAD)"
echo DEPLOY_OK

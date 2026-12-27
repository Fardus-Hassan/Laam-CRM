#!/usr/bin/env bash
# Allowlisted commands for the other Laam server. Never touches Rose databases.
set -euo pipefail
export PATH="/usr/local/bin:/usr/bin:/bin:${PATH:-}"

CMD="${1:-${SSH_ORIGINAL_COMMAND:-}}"
ENV_FILE=/etc/laam-ha.env
# shellcheck disable=SC1090
set -a
source "$ENV_FILE"
set +a

if [ "$LAAM_DATA" = "/var/lib/postgresql/18/main" ]; then
  echo "refusing rose data directory" >&2
  exit 1
fi

psql_bin() {
  if [ -x /usr/pgsql-18/bin/psql ]; then
    echo /usr/pgsql-18/bin/psql
  else
    command -v psql
  fi
}

ctrl_bin() {
  if [ -x /usr/pgsql-18/bin/pg_controldata ]; then
    echo /usr/pgsql-18/bin/pg_controldata
  else
    echo /usr/lib/postgresql/18/bin/pg_controldata
  fi
}

running() {
  sudo -u postgres "$(psql_bin)" -p "$LAAM_PORT" -d postgres -tAc "SELECT 1" >/dev/null 2>&1
}

case "$CMD" in
  status|timeline)
    if running; then
      sudo -u postgres "$(psql_bin)" -p "$LAAM_PORT" -d postgres -tAc \
        "SELECT CASE WHEN pg_is_in_recovery() THEN 'recovering' ELSE 'writable' END || ' ' || timeline_id FROM pg_control_checkpoint();"
    else
      timeline="$(sudo -u postgres "$(ctrl_bin)" -D "$LAAM_DATA" | awk -F: '/TimeLineID/{gsub(/[^0-9]/,"",$2); print $2; exit}')"
      echo "down ${timeline:-0}"
    fi
    ;;
  quiesce)
    pm2 stop laam-api >/dev/null 2>&1 || true
    pm2 stop laam-web >/dev/null 2>&1 || true
    pm2 save >/dev/null
    echo quiesced
    ;;
  lsn)
    if ! running; then
      echo "database down" >&2
      exit 1
    fi
    sudo -u postgres "$(psql_bin)" -p "$LAAM_PORT" -d postgres -tAc \
      "SELECT CASE WHEN pg_is_in_recovery() THEN pg_last_wal_replay_lsn()::text ELSE pg_current_wal_lsn()::text END;"
    ;;
  start-app)
    if ! running; then
      echo "database down" >&2
      exit 1
    fi
    recovering="$(sudo -u postgres "$(psql_bin)" -p "$LAAM_PORT" -d postgres -tAc "SELECT pg_is_in_recovery();" | tr -d '[:space:]')"
    if [ "$recovering" != "f" ]; then
      echo "refusing to start app on a replica" >&2
      exit 1
    fi
    if [ -f /opt/laam-crm/.env ]; then
      set -a
      # shellcheck disable=SC1091
      source /opt/laam-crm/.env
      set +a
      export NODE_ENV=production
    fi
    # Keep PM2 under systemd. A daemon started from this HA tick used to die
    # when the oneshot service exited, which made the site flap after reboot.
    if systemctl cat pm2-root.service >/dev/null 2>&1; then
      if ! systemctl is-active --quiet pm2-root; then
        systemctl start pm2-root >/dev/null 2>&1 || true
      fi
    fi
    # Never bounce a managed process. HA ticks every ~10s; Nest boot takes longer.
    # online/launching/stopping/waiting restart must be left alone or we thrash.
    pm2_status() {
      local name="$1"
      pm2 jlist 2>/dev/null | node -e "
        let s='';
        process.stdin.on('data', (d) => { s += d; });
        process.stdin.on('end', () => {
          try {
            const list = JSON.parse(s || '[]');
            const app = list.find((p) => p.name === process.argv[1]);
            process.stdout.write(app && app.pm2_env ? String(app.pm2_env.status) : 'missing');
          } catch {
            process.stdout.write('missing');
          }
        });
      " "$name"
    }
    pm2_leave_alone() {
      case "$1" in
        online|launching|stopping|one-launch-at-a-time) return 0 ;;
        "waiting restart") return 0 ;;
      esac
      return 1
    }
    api_status="$(pm2_status laam-api)"
    web_status="$(pm2_status laam-web)"
    if pm2_leave_alone "$api_status" && pm2_leave_alone "$web_status"; then
      echo already-running
      exit 0
    fi
    started_any=0
    if [ "$api_status" = "missing" ] || [ "$web_status" = "missing" ]; then
      pm2 start /opt/laam-crm/ecosystem.config.cjs >/dev/null
      started_any=1
    else
      if ! pm2_leave_alone "$api_status"; then
        if [ "$api_status" = "stopped" ] || [ "$api_status" = "errored" ]; then
          pm2 restart laam-api --update-env >/dev/null || pm2 start laam-api --update-env >/dev/null
          started_any=1
        fi
      fi
      if ! pm2_leave_alone "$web_status"; then
        if [ "$web_status" = "stopped" ] || [ "$web_status" = "errored" ]; then
          pm2 restart laam-web --update-env >/dev/null || pm2 start laam-web --update-env >/dev/null
          started_any=1
        fi
      fi
    fi
    if [ "$started_any" -eq 0 ]; then
      echo already-running
      exit 0
    fi
    pm2 save >/dev/null
    echo started
    ;;
  fence)
    pm2 stop laam-api >/dev/null 2>&1 || true
    pm2 stop laam-web >/dev/null 2>&1 || true
    pm2 save >/dev/null
    systemctl stop "$LAAM_SERVICE"
    echo fenced
    ;;
  *)
    echo "denied" >&2
    exit 1
    ;;
esac

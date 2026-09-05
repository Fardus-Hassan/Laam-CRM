#!/usr/bin/env bash
# Production deploy on the VPS. Called by GitHub Actions (or manually).
set -euo pipefail

APP=/opt/laam-crm
cd "$APP"

test -f "$APP/.env"
cp "$APP/.env" "/root/laam-crm.env.bak.$(date +%Y%m%d%H%M%S)"

echo '=== before ==='
git rev-parse --abbrev-ref HEAD
git log -1 --oneline

# Ensure we pull from Laam org repo (private; uses deploy key)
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

# Keep system deploy entrypoint in sync with repo
if [ -f "$APP/scripts/vps-deploy.sh" ]; then
  install -m 755 "$APP/scripts/vps-deploy.sh" /usr/local/bin/laam-deploy.sh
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
pnpm db:migrate:deploy

# types must build before api (shared exports)
pnpm --filter @laam/types build
pnpm exec nx run api:build --output-style=stream
pnpm exec nx run web:build --output-style=stream

test -f "$APP/apps/api/dist/main.js"
test -f "$APP/apps/web/.next/BUILD_ID"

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

sleep 5
pm2 status
curl -sI -o /dev/null -w 'login_apex:%{http_code}\n' https://laamcrm.io/login || true
curl -sI -o /dev/null -w 'api_health:%{http_code}\n' https://laamcrm.io/api/health || true
echo "LIVE_COMMIT=$(git rev-parse --short HEAD)"
echo DEPLOY_OK

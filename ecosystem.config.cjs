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
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

const env = { ...loadEnv('/opt/laam-crm/.env'), NODE_ENV: 'production' };

module.exports = {
  apps: [
    {
      name: 'laam-api',
      cwd: '/opt/laam-crm',
      script: 'apps/api/dist/main.js',
      interpreter: 'node',
      env: { ...env, PORT: '3333' },
    },
    {
      name: 'laam-web',
      cwd: '/opt/laam-crm',
      script: 'pnpm',
      args: '--filter @laam/web exec next start -p 3000',
      interpreter: 'none',
      env: { ...env, PORT: '3000' },
    },
  ],
};

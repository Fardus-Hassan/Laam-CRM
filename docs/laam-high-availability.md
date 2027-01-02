# Laam CRM — production high availability

Last verified: 2 January 2027 — standby must return to a replica by itself, a long copy must not be killed at 30 minutes, and DNS must move when the spare is the only healthy writer.

This file is the source of truth for how the live site stays up on two servers. Read it before changing DNS, Postgres, deploys, or background jobs.

Do not put passwords, the Cloudflare API token, the replication password, or courier keys in git or in this file. Those live only on the servers.

## What the owner asked for

- One public site: `https://laamcrm.io`. Users stay logged in (JWT). A short refresh during a switch is acceptable.
- The new server is the normal writer. The old server is a live copy.
- If the main server goes down, traffic moves to the old server by itself. Orders keep being accepted there.
- When the main server comes back, it copies the new orders by itself and becomes the writer again.
- If the old server is down while the main server is up, the main server keeps taking orders. When the old server returns, it catches up by itself.
- Only one server writes at a time. SMS, Pathao, Carrybee, and Woo must not run twice.
- Companies are not a fixed list. `laamcrm.io` is the superadmin site. Each invited company is `{slug}.laamcrm.io` and sees only its own data. Any future slug must work.
- Do not change Hostinger nameservers. Do not move the domain off Hostinger. Do not create a Cloudflare Worker. Do not lock the origin firewall to Cloudflare IP ranges only.

## The two servers

| Role | IP | OS | What runs there |
| --- | --- | --- | --- |
| Preferred writer | `103.138.150.10` | AlmaLinux 10. Hostname `server.laamcrm.io` | Laam app + Laam Postgres. This is the server users normally hit. |
| Standby copy, plus Rose | `200.234.44.244` | Ubuntu 26. Hostname `srv1952536` | Laam Postgres copy on its own port. Laam app is stopped unless this server has taken over. Rose apps stay here and must keep running. |

App checkout on both: `/opt/laam-crm`.

Processes, PM2 fork mode:

- `laam-api` — NestJS, port 3333. Background jobs live inside this process. There is no separate worker to start.
- `laam-web` — Next.js, port 3000.
- On the old server only: `rose-glow` and `rose-glow-ecom`. Never restart these as part of a Laam deploy or a Laam failover.

`apps/worker` is a heartbeat only. Failover does not start it. Courier and SMS do not depend on it.

## DNS

The domain stays registered at Hostinger. DNS is hosted on Cloudflare.

The HA agent may change only these two records, both proxied, TTL auto (`ttl: 1`):

- `A` `laamcrm.io`
- `A` `*.laamcrm.io`

Normal target: `103.138.150.10`. During failover: `200.234.44.244`.

Never change:

- `files.laamcrm.io` — Cloudflare R2, the photo store.
- `www` — CNAME to the apex.
- MX, TXT, NS, or any other record.

A small helper on the old server, `/usr/local/bin/laam-ha-dns.js`, prints those two A records. With an IP argument it updates only those two. The agent’s own updater is `pointDns()` in `scripts/laam-ha.js`.

Tenant routing is not a hardcoded company list. `PLATFORM_DOMAIN` / `NEXT_PUBLIC_PLATFORM_DOMAIN` is `laamcrm.io`. The apex and `www` are the platform. The first label of any other host is the organization slug. Public check: `GET /api/public/tenants/:slug/branding`. Known orgs used in the drill: `laam` (Laam Ltd) and `demo` (Demo Company).

## Postgres — two different things on the old server

This is the mistake that already hurt Rose. Do not repeat it.

The old server’s normal Postgres is **not** the Laam copy.

| Instance | Server | Port | Data directory | systemd | Who uses it |
| --- | --- | --- | --- | --- | --- |
| Laam writer | `103.138.150.10` | 5432 | `/var/lib/pgsql/18/data` | `postgresql-18` | Laam app on the new server |
| Rose primary | `200.234.44.244` | 5432 | `/var/lib/postgresql/18/main` | `postgresql` | `rose-glow`, `rose-glow-ecom`. Also contains a `laam` database that must stay read-only. |
| Laam standby | `200.234.44.244` | 5433 | `/var/lib/postgresql/18/laam-standby` | `laam-standby` | Laam only. This is the copy that can be promoted. |

Rules:

- Never stop `postgresql.service` on the old server. That is Rose.
- Never rebuild, `pg_basebackup` into, or delete `/var/lib/postgresql/18/main`.
- Never point Laam’s `DATABASE_URL` at port 5432 on the old server. Laam on that machine uses `127.0.0.1:5433`.
- `ALTER DATABASE laam SET default_transaction_read_only = on` is set on the Rose instance so the old diverged `laam` database cannot be written.
- Fence, promote, and rebuild only `laam-standby` (port 5433) and the PM2 apps `laam-api` / `laam-web`.
- The code refuses `LAAM_DATA=/var/lib/postgresql/18/main` and any path containing `/18/main`.

Rose data that was lost, and must not be “fixed” by restoring the Laam copy over Rose: writes on the afternoon of 30 November 2026, from the Laam cutover until Rose was promoted back to a writable primary. Later Laam drills did not stop Rose Postgres.

Postgres is 18 on both sides (PGDG on the new server, Ubuntu packages on the old). `psql` on the new server is `/usr/pgsql-18/bin/psql`. On the old server it is `/usr/bin/psql`. Data checksums are on. Failback and a standby that fell behind try `pg_rewind` first, so only the changed blocks are copied. `replicator` may read those blocks, and `pg_hba` allows that role to connect to database `postgres` from the peer IP only. If rewind fails, the old full `pg_basebackup` still runs.

## Replication

Asynchronous. The standby being down must never block writes on the writer. When the standby comes back it copies again by itself.

- Replication user: `replicator` (SCRAM). Password is only in the postgres `.pgpass` files, mode 600.
- `.pgpass` database field must be `*`. A field of `replication` does not match, and `psql` prompts forever.
  - New server: `/var/lib/pgsql/.pgpass`
  - Old server: `/var/lib/postgresql/.pgpass`
  - Lines are `HOST:PORT:*:replicator:PASSWORD` for both directions.
- New server listens on `localhost,103.138.150.10`. `pg_hba` allows `replicator` from `200.234.44.244/32`. firewalld allows 5432 only from that IP.
- Old Laam copy listens on `localhost,200.234.44.244`, port 5433. `pg_hba` allows `replicator` from `103.138.150.10/32`. ufw allows that IP to 5432 and to 5433.
- Slots: `laam_standby` is the slot on the new primary, used by port 5433. `laam_preferred` is the slot created on the standby when the main server has to copy itself back. `max_slot_wal_keep_size` is 10GB. `wal_level` is `replica`.
- `pg_basebackup -C` fails if the slot already exists. `rebuildFromPeer()` retries once without `-C` **only when the error text includes `already exists`**. Timeout and other failures must not be treated as a slot conflict.
- Full copies write into `LAAM_DATA.incoming` while the previous data directory stays in place. On success the live dir is renamed to `LAAM_DATA.previous`, then incoming becomes live. The previous dir is deleted only after the new replica has been caught up for 2 ticks, or this node is a healthy writer. If the main dies mid-copy, only `.incoming` is discarded and the old copy can be started again.
- A copy is stopped when its byte count does not grow for 10 minutes, or after 3 hours. The old 30 minute cap killed a healthy copy of this database before it finished, and the standby then stayed writable instead of following. `laam-ha.service` uses `TimeoutStartSec=0` so systemd does not kill that long tick.
- The live API checks replication every minute. If the copy stops or falls more than 64MB behind, each super admin gets a notification in the panel. A recovery notice is sent when the copy is healthy again. The app database user cannot see replica state by itself, so deploy installs `laam_replica_status()` and the API reads that. Hidden or unreadable stats must not be treated as a stopped copy. Super admins see these alerts from the same top-bar bell as a company inbox. Those super-admin alerts are in English.
- The writer takes an encrypted database dump after 02:00 Asia/Dhaka, stores it in the existing object bucket under `db-backups/`, and keeps 14 days. The encryption key stays on the servers at `/etc/laam-backup.key`. Object names are unguessable because that bucket cannot mark one file private. A failed backup notifies super admins.
- Only one copy runs at a time (`/var/lock/laam-ha-copy.lock`). Progress is logged about every minute (`copy progress N bytes`). Starting Postgres after a copy uses `systemctl --ignore-dependencies` so `laam-ha-boot` cannot deadlock on the HA flock.
- A base backup copies `postgresql.auto.conf`, including a `primary_conninfo` that can point at the wrong host. `fixStandbyConfig()` drops `listen_addresses`, `port`, and any `primary_conninfo` whose host is this machine, then sets port, listen address, and hot standby. It must keep the conninfo that points at the peer.
- The new server’s `auto.conf` must not keep a stale `primary_conninfo` pointing at the old server, or a restart would follow the standby.
- The Rose data dir must not keep `listen_addresses` copied from the new server. Rose binds localhost only.

`standby.signal` plus `pg_is_in_recovery() = t` means replica. Promote uses `pg_promote` (or `pg_ctl promote`). Promotion creates a new timeline. The agent compares timeline numbers. A higher timeline on the peer means this copy is behind.

## How a switch decides

Both servers run the same program.

- Code: `scripts/laam-ha.js` installed as `/usr/local/bin/laam-ha.js`
- Lock + runner: `scripts/laam-ha-run.sh` → `/usr/local/bin/laam-ha-run.sh`
- Remote allowlist: `scripts/laam-ha-remote.sh` → `/usr/local/bin/laam-ha-remote.sh`
- Timer: `scripts/laam-ha.timer` → `laam-ha.timer` on both, `OnBootSec=45`, `OnUnitActiveSec=10` (about every 10 seconds)
- HA tick unit: `scripts/laam-ha.service` → `laam-ha.service`. `KillMode=process`, so a tick that starts PM2 cannot kill the app when the oneshot exits.
- PM2 boot: `pm2-root.service` on both servers. After a full power-on, PM2 resurrects the last `pm2 save` dump. Preferred waits for `postgresql-18`. Standby waits for Rose `postgresql`. A replica still must not keep `laam-api` / `laam-web` running: the recovering tick quiesces those two apps only.
- Env: `/etc/laam-ha.env`, mode 600. Not in git. Holds `CF_API_TOKEN`.
- State: `/var/lib/laam-ha/state.json`
- Log: `/var/log/laam-ha.log`
- SSH between the servers uses a forced command. The peer key in `authorized_keys` is `command="/usr/local/bin/laam-ha-remote.sh",restrict`. Do not remove the other keys (GitHub Actions, Rose deploy keys, the personal admin key).

`laam-ha-run.sh` always uses a non-blocking lock (including `--boot`). A second tick exits immediately. Never block on this lock: that deadlocked with `postgresql-18` → `laam-ha-boot` while a copy held the lock.

Remote commands, and nothing else:

| Command | Effect |
| --- | --- |
| `status` | `writable N`, `recovering N`, or `down N`. N is the timeline. |
| `quiesce` | `pm2 stop laam-api` and `laam-web`, then `pm2 save`. |
| `start-app` | Starts those two apps only if this Laam database is up and is not a replica. Never bounces an already managed process (see **App start — no restart loop**). |
| `fence` | Quiesce, then `systemctl stop` the Laam service only. On the old server that is `laam-standby`, not `postgresql`. |

### App start — no restart loop

HA ticks about every 10 seconds. Nest can take longer than that to become healthy. An older `start-app` called `pm2 start` on apps that were already online / launching, which killed Nest mid-boot and caused public `502` after failback.

Current rules (in git and installed on both servers):

- Leave PM2 alone when status is `online`, `launching`, `stopping`, or `waiting restart`. Reply `already-running`.
- Only start / restart when status is `missing`, `stopped`, or `errored`.
- After a start (or while waiting), `laam-ha.js` arms a **3-minute app grace** (`state.appGraceUntil`). Later ticks wait for `/api/health` instead of calling `start-app` again.
- Preferred writer and “writer holding” paths both use `ensureAppWithGrace()`. Promote also arms grace before health wait.
- Local health check: `http://127.0.0.1:3333/api/health`.
- `start-app` starts `pm2-root` if that unit is installed and inactive. It must not launch a one-off PM2 daemon inside the HA tick.
- After a full power-on, `laam-ha.service` without `KillMode=process` starts the app, health goes 200, then systemd kills PM2 when the tick ends. The log then alternates `starting app` / `healthy` and the public site stays `502`.

Status check (owner-facing):

```bash
/usr/local/bin/laam-ha-run.sh --status
```

Example:

```text
role=preferred
this_server=103.138.150.10
database=writable timeline=16
peer=recovering timeline=16
writer=103.138.150.10 (this server)
copy_in_progress=no
app_local=200
public_a=103.138.150.10
last_note=preferred writer healthy; ...
failures=0 caughtUp=0
```

Ask “এখন কেমন?” and read: `writer=`, `copy_in_progress` / `replica=`, `app_local=`, `public_a=`.

### Env keys

Preferred (`103.138.150.10`):

```text
ROLE=preferred
MY_IP=103.138.150.10
PEER_IP=200.234.44.244
LAAM_PORT=5432
PEER_PORT=5433
LAAM_DATA=/var/lib/pgsql/18/data
LAAM_SERVICE=postgresql-18
SLOT=laam_preferred
PSQL=/usr/pgsql-18/bin/psql
PGBIN=/usr/pgsql-18/bin
```

Standby (`200.234.44.244`):

```text
ROLE=standby
MY_IP=200.234.44.244
PEER_IP=103.138.150.10
LAAM_PORT=5433
PEER_PORT=5432
LAAM_DATA=/var/lib/postgresql/18/laam-standby
LAAM_SERVICE=laam-standby
SLOT=laam_standby
PSQL=/usr/bin/psql
PGBIN=/usr/lib/postgresql/18/bin
```

`SLOT` is the slot this node creates on the **peer** when it copies.

### Preferred server (the normal writer)

1. If this database is down, or it is writable but not actually serving, and the peer is writable on a **higher** timeline: this server is behind. Stop the Laam apps and copy from the peer. A normal tick waits 2 rounds (~20 seconds) so a short restart does not trigger a full copy. `--boot` copies immediately.
2. After the copy, Postgres is a replica. Each tick that is streaming with no lag increments `caughtUp`. At 6 (~1 minute), if the Cloudflare token is present and local app health is not 200: tell the peer to stop Laam apps, check lag again, fence the peer (stop its Laam database), promote this server, start the app, wait until `http://127.0.0.1:3333/api/health` is 200, refuse the peer is not still writable, then point both A records at this server. DNS changes log before/after IPs and only touch `laamcrm.io` and `*.laamcrm.io`.
3. If this server is already a healthy writable primary, the tick does nothing else.
4. `--boot` only does step 1. It does not promote and it does not move DNS. The following ticks do that after Postgres is in recovery.

Boot unit, **new server only**:

- `scripts/laam-ha-boot.service` → `/etc/systemd/system/laam-ha-boot.service`
- Drop-in `scripts/postgresql-ha.conf` → `/etc/systemd/system/postgresql-18.service.d/laam-ha.conf`
- `postgresql-18` `Requires=` and `After=` that boot service.
- `TimeoutStartSec=1800` because a copy can take 15–20 minutes. The site stays on the old server while this runs.
- Do not add this dependency to the old server’s `postgresql.service`. That would delay Rose.
- Installing the unit must `daemon-reload` and `enable` only. Do not restart `postgresql-18` while it is the live writer.
- If the peer is down or still a replica, `--boot` exits 0 and Postgres starts as the writer. A normal reboot of a healthy main server must not rebuild.

### Standby server

1. If its own Laam database is down and the peer is writable: first try to start the existing replica on disk. Only if that does not come back as `recovering`, after 3 ticks copy from the peer (`rebuildFromPeer`). Never start a second full copy while the copy lock is held. This is how the old server becomes a replica again after it was fenced.
2. If it is a replica and the preferred server is unreachable or its database is down: count a failure only when **both** the public `https://laamcrm.io/api/health` and a direct request to the preferred IP fail. At 3 failures, promote, start the Laam app, and move DNS here. If the public site is still 200, reset the counter. Do not promote while the world can still reach a writer.
3. Promoting does not try to SSH to the dead peer. The old primary is fenced later, when it comes back and sees that its timeline is behind.
4. If the preferred server is writable and this standby is writable and not newer, the standby is not a replica. After 2 ticks it copies from the preferred server again. A leftover `.incoming` directory with no copy process is deleted first. Do not leave the standby writable while the preferred server is healthy.
5. If this standby is already the only writable copy and the preferred server is down, start the app and point both A records here when public health is down or the A records still name the other server. Do not decide that from this server’s own health check alone. If the last seen preferred timeline is newer than this copy, refuse to serve the old orders.

### Direct health vs public health

`appHealth()` is `curl` to `http://127.0.0.1:3333/api/health`. A replica answers **503** with body `{"message":"database is read-only",...}` because a failed or false `pg_is_in_recovery` check is treated as not writable. `curl -fsS` treats 503 as failure, so a replica app does not block the return switch.

Public `https://laamcrm.io/api/health` goes through Cloudflare. After DNS changes, the edge can still hit the old origin for a short time. A 502/503 of under a minute during a switch has been observed and then cleared. Login pages are served by Next and can be 200 even while the API is 503.

## Deploys

`.github/workflows/deploy.yml` runs on every push to `main`.

1. Sync HA scripts on **both** servers (`laam-deploy.sh --sync-ha`): pull `origin/main` and install `laam-ha.js`, `laam-ha-run.sh`, `laam-ha-remote.sh`, `laam-ha.service`, `laam-ha.timer`, deploy helpers, cert renew units, and `pm2-root` boot. No migrate. No app start. This runs even when the site is on the spare, so GitHub `main` stays the source of truth for HA behavior.
2. `laam-deploy.sh --auto` on the preferred host: writer path if this DB is writable, otherwise standby path.
3. `laam-deploy.sh --auto` on the old host: same role detection.

Writer path: `prisma generate`, **migrate**, build, restart `laam-api` and `laam-web`. Local health on port 3333 must return 200 or the job fails.

Standby path: same pull and build. **No migrate. The Laam app is stopped and must still be stopped at the end.** Rose is not touched. Standby is allowed when the Laam DB is recovering **or** temporarily down (`recovering=down`); it refuses only when the Laam DB is writable.

Role checks use `LAAM_PORT` from `/etc/laam-ha.env` (5433 on the old server). Port 5432 there is Rose and is writable; it must not be treated as the Laam writer.

`git clean` keeps `.env`, `uploads`, `node_modules`, `.next`, `dist`, and `ecosystem.config.cjs`.

On the preferred host, sync also installs the boot unit and the Postgres drop-in, then `daemon-reload` and `enable`. It does not restart Postgres.

GitHub secrets used: `VPS_USER`, `VPS_SSH_PRIVATE_KEY`. `VPS_HOST` is not used. The same key is authorized on both servers. Do not print it.

A push to `main` while a failover test is running will restart the writer and race the HA timer. Do not push during a drill.

## Origin TLS (nginx only)

- Live files: `/etc/letsencrypt/live/laamcrm.io/`
- Renew: `/usr/local/bin/laam-cert-renew.sh` via `laam-cert-renew.timer` (twice daily)
- Uses Cloudflare DNS-01 with `CF_API_TOKEN` from `/etc/laam-ha.env`. Credentials file mode 600 at `/etc/laam-cert/cloudflare.ini`.
- On success: `nginx -t` and `systemctl reload nginx` only.
- Do **not** re-enable Webuzo `lets_encrypt` / OpenLiteSpeed. Keep `lshttpd` masked.
- Disable stock `certbot.timer` / `/etc/cron.d/certbot` on both servers so only `laam-cert-renew.timer` renews (nginx reload hook).
- Cloudflare SSL mode may stay **Full**. Renewing the origin cert is still required so direct-to-origin and future Full (strict) stay healthy.
- `laam-ha-run.sh --status` `public_a=` shows Cloudflare edge IPs when the record is proxied; that is normal.

## Hardening notes (2 December 2026)

These bugs blocked automatic return after one main reboot and must not return:

1. Disk free check used `df -PB1 --output=avail` (rejected on AlmaLinux). Use `df -B1 --output=avail`.
2. Copy wait used blocking `sleep` so Node never saw `pg_basebackup` exit; every attempt timed out at 30 minutes. Wait with `await`/`setTimeout`.
3. After a good copy, `systemctl start postgresql-18` pulled `laam-ha-boot`, which blocked on the HA flock held by the same agent. Start with `--ignore-dependencies`; HA run lock is always non-blocking.

`fardus` and `main` can show different commit hashes for the same file tree, because the HA work was cherry-picked onto `main` and then merged back (`c6eaf56`). Compare trees, not only the GitHub compare page. `git diff origin/main origin/fardus` was empty after that merge.

## Background jobs

They run inside `laam-api` on whichever server is the writer. They all call `databaseIsWritable()` (`apps/api/src/prisma/database-role.ts`), which is `SELECT pg_is_in_recovery()` cached for 3 seconds. A replica, or a failed check, skips the tick. The app is also stopped on the replica, so the timer is not running there at all.

When failover starts `laam-api` on the promoted server, these start with it:

- Pathao status sync — `pathao-sync.service.ts` (first pass ~15s after boot, then each org’s `syncIntervalSec`, at least 60s)
- Carrybee status sync — `carrybee-sync.service.ts` (first pass ~20s)
- Woo auto-sync — `woo-auto-sync.service.ts`
- SMS follow-up — `sms-followup.service.ts`
- Late SMS — `late-sms.service.ts`
- Order hold transitions — `order-hold-workflow.service.ts`
- Follow-up reminders — `followups.service.ts`
- Meta, Google, and TikTok ads sync
- Attendance late / exit alerts — `attendance.service.ts`
- Notification purge, staff-presence sweep, website ingest-log purge

Booking a courier or sending an SMS from a user action also hits the API of whichever server DNS points at. There is no second queue on the idle server.

Limit, and it is accepted: one SMS or one courier call that was mid-request at the second of the switch might not be retried. Pathao and Carrybee status, and Woo, catch up on the next tick (minutes, not hours). A sudden disk death of the writer can lose the last few seconds of commits that were not shipped yet. Replication is asynchronous on purpose, so a dead standby cannot stall orders.

`start-app` refuses to start the app when `pg_is_in_recovery()` is not `f`. It also `source`s `/opt/laam-crm/.env` before PM2 so failover does not keep a stale environment. That behavior is in git on `main`.

## Woo auto-sync

The screen label under **Sync from Woo** comes from `wooAutoSyncConfig()` in `apps/api/src/crm/woo-auto-sync.util.ts`.

- Unset, or any value other than `0` / `false`: on. Default interval 5 minutes. `LAAM_WOO_AUTO_SYNC_MINUTES` may be 2–60.
- `NODE_ENV=test` forces it off. Production is `NODE_ENV=production`.
- The manual **Sync from Woo** button is a different path. It still works when auto-sync is off.
- Webhooks remain the main way website orders arrive. Auto-sync is the safety net: every 5 minutes it pulls the last 2 hours, and about once an hour it reconciles the last 3 days.
- Each store is claimed with `autoSyncLeaseUntil` so two API processes cannot pull the same store. The claim expires after 15 minutes.

On 30 November 2026 the live API was logging `Woo auto-sync disabled` even though `/opt/laam-crm/.env` had no `LAAM_WOO_AUTO_SYNC` line. The running PM2 environment was stale. Both servers now have this line in `/opt/laam-crm/.env`:

```text
LAAM_WOO_AUTO_SYNC=true
```

Expected log after a healthy start:

```text
Woo auto-sync every 5 min (last 2 hours), reconcile last 3 days hourly
```

The standby `.env` has the same line. Its Laam app stays **stopped** while it is a replica.

### Woo store reachability (egress)

Auto-sync runs on whichever server is the **writer** (normally main). The writer must be able to open HTTPS to each store’s Woo REST host.

Checked 5 December 2026:

| From | `laambd.com` / other stores | `laam.bd` |
| --- | --- | --- |
| Main `103.138.150.10` | OK | TCP 443 **timeout** to Cloudflare IPs for `laam.bd` |
| Spare `200.234.44.244` | OK | OK |
| Office PC | OK | OK |

UI message when this happens: `Auto-sync failing: laam.bd: Could not reach the store (laam.bd)`.

`laam.bd` is **not** on the Laam CRM Cloudflare account (`laamcrm.io` only). Allow rules must be set on whatever Cloudflare/hosting account owns `laam.bd`:

- Allow `103.138.150.10` (main writer)
- Allow `200.234.44.244` (spare, so sync still works after failover)

If the same Woo shop is reachable under another hostname that already works from main (for example `laambd.com`), pointing that integration’s store URL at the working host is an alternative.

## Uploads

New product, employee, order, leave, alert, and attendance files go to Cloudflare R2 bucket `laam-uploads`, public base `https://files.laamcrm.io`. Branding logos still go to `/opt/laam-crm/uploads` and are served at `/api/uploads`. Old `/api/uploads` URLs still work from local disk.

Do not enable `laam-uploads-sync.timer`. It was an rsync that could `--delete` the writer’s uploads. `files.laamcrm.io` must not be pointed at either app server.

## What was proved on 30 November 2026

Times below are UTC.

Automatic failover, main stopped on purpose (`systemctl stop postgresql-18` and the Laam apps stopped; Rose not touched):

- 10:53 public health 502, DNS still on `103.138.150.10`.
- 10:54 DNS moved itself to `200.234.44.244`. Peer database became writable, then timeline 5.
- 10:55 public health 200 on the old server. `laam` and `demo` login pages 200.

Automatic return, no manual base backup:

- 10:56 the main server logged that it was copying.
- 11:01 it was a replica, caught up, fenced the standby, promoted, and moved DNS back to `103.138.150.10`.
- 11:02 public health 200. Apex, `laam`, and `demo` login pages 200. Rose still online. Laam apps on the old server stopped.
- One public 502 while DNS moved back. It cleared on the next check.

Standby rebuilt itself after that fence:

- 11:18 `pg_stat_wal_receiver` was `streaming`.
- 11:21 `standby local=recovering/6` and `preferred local=writable/6`. Rose still online. Laam apps still stopped on the old server.

The boot unit was installed and enabled. A full power-off reboot of the main machine was **not** part of this drill. The return path that was tested is the timer path (database stopped, machine left on) plus the same `rebuildFromPeer()` the boot path calls.

## Failover drill checklist

1. Confirm spare is `recovering` / following (`laam-ha-run.sh --status` on both).
2. Stop main Laam DB only (`systemctl stop postgresql-18`). Do not stop Rose on the old server.
3. Within about a minute: public site on the old IP, health 200, Laam apps running there.
4. Start main again (or reboot). Main copies into `.incoming`, then follows; after catch-up it fences spare, promotes, moves DNS back.
5. Spare recopies and returns to `recovering`. Rose still online.
6. Accepted limit: last few seconds of writes on a hard crash of the writer can be missing.
7. After return: main app must stay healthy without a start/healthy thrash every 10s. If public is `502` and HA log alternates `starting app` / `healthy`, the anti-thrash scripts are missing or outdated, or `laam-ha.service` is killing PM2 — reinstall from `main` (`laam-deploy.sh --sync-ha` on both). Confirm `systemctl is-enabled pm2-root` and `KillMode=process` on `laam-ha.service`.

### Later drills (December 2026)

- **3 Dec**: Main off → spare promoted + DNS moved → site `200` on spare → main returned, copied, switched back. Same day an app restart loop after failback caused `502`; fixed with non-bouncing `start-app` + health wait (PR #222), then leave-alone for launching/stopping + 3-minute grace (PR #223).
- **5 Dec**: Main unreachable again → spare took over (~05:09 UTC) → main returned, copied, switched back (~05:30 UTC). With grace installed, HA settled on `preferred writer healthy` and public `200`. Spare returned to `recovering` / `following_and_caught_up`.
- **27 Dec**: Main was powered off. Spare promoted and served. Main came back, copied, switched back, then public `502` because main had no `pm2-root` and `laam-ha.service` killed PM2 at the end of every tick. Spare stayed fenced, so neither side served.

## What is in git vs only on the servers

On `main` (HA hardening through December 2026):

- `scripts/laam-ha.js` — failover, automatic return, copy lock, DNS guards, owner `--status`, app-start grace
- `scripts/laam-ha-remote.sh` — `start-app` sources `.env`, refuses replica, does not bounce online/launching apps
- `scripts/laam-ha-run.sh` — non-blocking lock (including `--boot`)
- `scripts/laam-ha.service` and `scripts/laam-ha.timer` — HA tick must use `KillMode=process`
- `scripts/laam-ha-boot.service` and `scripts/postgresql-ha.conf`
- `scripts/laam-cert-renew.sh` + `.service` / `.timer` — nginx-only origin renew
- `scripts/vps-deploy.sh` — `--sync-ha`, `--auto`, writer, standby
- `scripts/vps-deploy-standby.sh`
- `.github/workflows/deploy.yml` — sync HA on both hosts, then `--auto` on each
- Replica guard in the API (`databaseIsWritable` on the jobs listed above) and health 503 when the database is read-only

Only on the servers, not in git:

- `/etc/laam-ha.env` (Cloudflare token and the role block)
- `/opt/laam-crm/.env` (`LAAM_WOO_AUTO_SYNC=true`, database URL, courier keys, R2 keys)
- postgres `.pgpass`, replication role, slots, firewall, SSH forced command
- live state `/var/lib/laam-ha/state.json` and log `/var/log/laam-ha.log`

## Do not

- Do not stop or rebuild Rose Postgres (`postgresql.service`, port 5432, `/var/lib/postgresql/18/main`).
- Do not start `laam-api` / `laam-web` on the old server unless that database has been promoted.
- Do not run migrations on a replica.
- Do not point DNS at the standby except during a real failover. The agent does that itself.
- Do not change `files.laamcrm.io`, `www`, or Hostinger nameservers.
- Do not create a Cloudflare Worker for this, and do not restrict origin firewalls to Cloudflare ranges only. The servers also talk to each other for replication, and a direct health check uses the origin IP.
- Do not print `/etc/laam-ha.env`, `.env`, or `.pgpass`.
- Do not `rsync --delete` uploads onto the writer.

## If the site is down

1. `curl -sS -o /dev/null -w '%{http_code}\n' https://laamcrm.io/api/health`
2. On each server: `/usr/local/bin/laam-ha-run.sh --status` and `tail -n 50 /var/log/laam-ha.log`.
3. The server whose Laam database is `writable` is the one that should run the app and own the two A records.
4. If the agent is mid-copy, wait. A copy of this database has taken from about 5 minutes (main copying back) to about 18 minutes (standby copying again). Public traffic should already be on the other server.
5. Emergency, only if the public site stays down: start `laam-api` and `laam-web` on the server whose Laam database is writable, and point the two A records at that IP with `/usr/local/bin/laam-ha-dns.js`. Do not start them on a replica. Do not touch Rose.
6. If the public site is fine but Incomplete shows `Could not reach the store (laam.bd)`: that is writer egress to that store (see **Woo store reachability**), not an HA DNS failure.

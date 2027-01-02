#!/usr/bin/env node
/**
 * Keeps one Laam writer.
 * Preferred server: 103.138.150.10
 * Standby Laam database: old server port 5433 (Rose stays on port 5432)
 */
const fs = require("fs");
const { execFileSync, spawn } = require("child_process");

process.env.PATH = "/usr/local/bin:/usr/bin:/bin:" + (process.env.PATH || "");

const ENV_PATH = "/etc/laam-ha.env";
const STATE_PATH = "/var/lib/laam-ha/state.json";
const LOG_PATH = "/var/log/laam-ha.log";
const COPY_LOCK_PATH = "/var/lock/laam-ha-copy.lock";
const ROSE_DATA = "/var/lib/postgresql/18/main";

function log(message) {
  fs.appendFileSync(LOG_PATH, new Date().toISOString() + " " + message + "\n");
}

function loadEnv(path) {
  const env = {};
  for (const line of fs.readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const i = trimmed.indexOf("=");
    if (i < 0) continue;
    env[trimmed.slice(0, i)] = trimmed.slice(i + 1);
  }
  return env;
}

function run(args, timeoutMs) {
  return execFileSync(args[0], args.slice(1), {
    encoding: "utf8",
    timeout: timeoutMs || 20000,
  }).trim();
}

function tryRun(args, timeoutMs) {
  try {
    return { ok: true, out: run(args, timeoutMs) };
  } catch (error) {
    return { ok: false, out: String(error.stderr || error.message || "") };
  }
}

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
  } catch {
    return { failures: 0, caughtUp: 0, note: "" };
  }
}

function saveState(state) {
  fs.mkdirSync("/var/lib/laam-ha", { recursive: true });
  fs.writeFileSync(STATE_PATH, JSON.stringify(state));
}

function note(state, message) {
  if (state.note === message) return;
  state.note = message;
  log(message);
}

function parseState(text) {
  const parts = text.trim().split(/\s+/);
  const mode = parts[0];
  const timeline = Number(parts[1] || 0);
  if (!["writable", "recovering", "down"].includes(mode)) return null;
  return { mode, timeline };
}

function localState(env) {
  const result = tryRun([
    "/usr/local/bin/laam-ha-remote.sh",
    "status",
  ]);
  if (!result.ok) return { mode: "down", timeline: 0 };
  return parseState(result.out) || { mode: "down", timeline: 0 };
}

function peerState(env) {
  const result = tryRun([
    "ssh",
    "-i",
    "/root/.ssh/laam_ha",
    "-o",
    "IdentitiesOnly=yes",
    "-o",
    "StrictHostKeyChecking=yes",
    "-o",
    "BatchMode=yes",
    "-o",
    "ConnectTimeout=5",
    "root@" + env.PEER_IP,
    "status",
  ]);
  if (!result.ok) return { mode: "unreachable", timeline: 0 };
  return parseState(result.out) || { mode: "unreachable", timeline: 0 };
}

function httpOk(resolveIp) {
  const args = [
    "curl",
    "-fsS",
    "-o",
    "/dev/null",
    "--max-time",
    "5",
  ];
  if (resolveIp) {
    args.push("--resolve", "laamcrm.io:443:" + resolveIp);
  }
  args.push("https://laamcrm.io/api/health");
  return tryRun(args).ok;
}

function caughtUp(env) {
  const result = tryRun([
    "sudo",
    "-u",
    "postgres",
    env.PSQL,
    "-p",
    env.LAAM_PORT,
    "-d",
    "postgres",
    "-tAc",
    "SELECT CASE WHEN status = 'streaming' AND pg_wal_lsn_diff(pg_last_wal_receive_lsn(), pg_last_wal_replay_lsn()) = 0 THEN 'yes' ELSE 'no' END FROM pg_stat_wal_receiver;",
  ]);
  return result.ok && result.out.trim() === "yes";
}

function appHealth() {
  const result = tryRun([
    "curl",
    "-fsS",
    "-o",
    "/dev/null",
    "--max-time",
    "3",
    "http://127.0.0.1:3333/api/health",
  ]);
  return result.ok;
}

async function cloudflare(token, method, path, body) {
  const response = await fetch("https://api.cloudflare.com/client/v4" + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await response.json();
  if (!json.success) {
    throw new Error("cloudflare " + method + " failed");
  }
  return json.result;
}

async function readDnsA(env) {
  const token = env.CF_API_TOKEN || "";
  if (token.length < 20) return {};
  const zones = await cloudflare(token, "GET", "/zones?name=laamcrm.io");
  if (!zones[0]) return {};
  const zoneId = zones[0].id;
  const records = await cloudflare(token, "GET", "/zones/" + zoneId + "/dns_records?per_page=100");
  const wanted = new Set(["laamcrm.io", "*.laamcrm.io"]);
  const out = {};
  for (const record of records) {
    if (record.type !== "A" || !wanted.has(record.name)) continue;
    out[record.name] = record.content;
  }
  return out;
}

async function pointDns(env, ip) {
  const token = env.CF_API_TOKEN || "";
  if (token.length < 20) {
    throw new Error("cloudflare token missing");
  }
  const before = await readDnsA(env);
  log(
    "dns before laamcrm.io=" +
      (before["laamcrm.io"] || "?") +
      " *=" +
      (before["*.laamcrm.io"] || "?") +
      "; want " +
      ip,
  );
  const zones = await cloudflare(token, "GET", "/zones?name=laamcrm.io");
  if (!zones[0]) throw new Error("zone missing");
  const zoneId = zones[0].id;
  const records = await cloudflare(token, "GET", "/zones/" + zoneId + "/dns_records?per_page=100");
  const wanted = new Set(["laamcrm.io", "*.laamcrm.io"]);
  let changed = 0;
  for (const record of records) {
    if (record.type !== "A" || !wanted.has(record.name)) continue;
    if (record.content === ip && record.proxied === true) continue;
    await cloudflare(token, "PATCH", "/zones/" + zoneId + "/dns_records/" + record.id, {
      type: "A",
      name: record.name,
      content: ip,
      proxied: true,
      ttl: 1,
    });
    changed += 1;
  }
  if (changed !== 0 && changed !== 2) {
    throw new Error("refusing partial dns change");
  }
  const after = await readDnsA(env);
  log(
    "dns after laamcrm.io=" +
      (after["laamcrm.io"] || "?") +
      " *=" +
      (after["*.laamcrm.io"] || "?"),
  );
  log("dns " + ip);
}

function remote(env, command) {
  const result = tryRun([
    "ssh",
    "-i",
    "/root/.ssh/laam_ha",
    "-o",
    "IdentitiesOnly=yes",
    "-o",
    "StrictHostKeyChecking=yes",
    "-o",
    "BatchMode=yes",
    "-o",
    "ConnectTimeout=8",
    "root@" + env.PEER_IP,
    command,
  ], 30000);
  if (!result.ok) throw new Error(command + " failed");
  return result.out;
}

function promote(env) {
  run([
    "sudo",
    "-u",
    "postgres",
    env.PSQL,
    "-p",
    env.LAAM_PORT,
    "-d",
    "postgres",
    "-c",
    "SELECT pg_promote(wait => true);",
  ], 60000);
  log("promoted " + env.MY_IP);
}

function waitHealth() {
  for (let i = 0; i < 30; i += 1) {
    if (appHealth()) return true;
    tryRun(["sleep", "2"]);
  }
  return false;
}

const APP_START_GRACE_MS = 180000;

function inAppGrace(state) {
  return Date.now() < Number(state.appGraceUntil || 0);
}

function armAppGrace(state, ms) {
  state.appGraceUntil = Date.now() + (ms || APP_START_GRACE_MS);
}

function clearAppGrace(state) {
  state.appGraceUntil = 0;
}

function ensureAppWithGrace(state, summary, label) {
  if (appHealth()) {
    clearAppGrace(state);
    return true;
  }
  if (inAppGrace(state)) {
    note(state, label + " app grace; waiting for health; " + summary);
    if (!waitHealth()) {
      note(state, label + " app started but not healthy yet; " + summary);
      return false;
    }
    clearAppGrace(state);
    return true;
  }
  const started = tryRun(["/usr/local/bin/laam-ha-remote.sh", "start-app"]);
  const startOut = String(started.out || "").trim();
  if (!started.ok) {
    note(state, label + " app start failed; " + summary);
    return false;
  }
  armAppGrace(state, APP_START_GRACE_MS);
  if (startOut.includes("already-running")) {
    note(state, label + " app online; waiting for health; " + summary);
  } else {
    note(state, label + " is up but app is down; starting app");
  }
  if (!waitHealth()) {
    note(state, label + " app started but not healthy yet; " + summary);
    return false;
  }
  clearAppGrace(state);
  return true;
}

function replicaOnDisk(env) {
  return fs.existsSync(env.LAAM_DATA + "/standby.signal");
}

function assertSafeDataDir(env) {
  if (!env.LAAM_DATA || env.LAAM_DATA === ROSE_DATA || env.LAAM_DATA.includes("/18/main")) {
    throw new Error("refusing to rebuild rose data");
  }
}

function postgresIds() {
  return {
    uid: Number(run(["id", "-u", "postgres"])),
    gid: Number(run(["id", "-g", "postgres"])),
  };
}

function prepareEmptyDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const ids = postgresIds();
  fs.chownSync(dir, ids.uid, ids.gid);
  fs.chmodSync(dir, 0o700);
}

function hasRoomForSecondCopy(env) {
  const parent = env.LAAM_DATA.replace(/\/[^/]+$/, "") || "/";
  const freeLine = run(["df", "-B1", "--output=avail", parent]).split("\n").pop();
  const free = Number(freeLine);
  let used = 0;
  if (fs.existsSync(env.LAAM_DATA)) {
    used = Number(run(["du", "-sb", env.LAAM_DATA]).split(/\s+/)[0]);
  }
  return Number.isFinite(free) && Number.isFinite(used) && free > used + 2 * 1024 * 1024 * 1024;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function copyLockHeldByOther() {
  try {
    if (!fs.existsSync(COPY_LOCK_PATH)) return false;
    const pid = Number(fs.readFileSync(COPY_LOCK_PATH, "utf8").trim());
    if (!pid || pid === process.pid) return false;
    return tryRun(["kill", "-0", String(pid)]).ok;
  } catch {
    return false;
  }
}

function acquireCopyLock() {
  if (copyLockHeldByOther()) {
    throw new Error("copy already running");
  }
  fs.mkdirSync("/var/lock", { recursive: true });
  fs.writeFileSync(COPY_LOCK_PATH, String(process.pid) + "\n");
}

function releaseCopyLock() {
  try {
    if (!fs.existsSync(COPY_LOCK_PATH)) return;
    const pid = Number(fs.readFileSync(COPY_LOCK_PATH, "utf8").trim());
    if (pid === process.pid) fs.rmSync(COPY_LOCK_PATH, { force: true });
  } catch {
    // ignore
  }
}

function incomingBytes(dir) {
  try {
    return Number(run(["du", "-sb", dir]).split(/\s+/)[0]) || 0;
  } catch {
    return 0;
  }
}

async function copyDatabase(env, dir, createSlot) {
  const args = [
    "sudo", "-u", "postgres", env.PGBIN + "/pg_basebackup",
    "-h", env.PEER_IP, "-p", env.PEER_PORT, "-U", "replicator",
    "-D", dir, "-Fp", "-Xs", "-R",
  ];
  if (createSlot) args.push("-C", "-S", env.SLOT);
  else args.push("-S", env.SLOT);
  const child = spawn(args[0], args.slice(1), {
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });
  let finished = false;
  let code = 1;
  child.on("exit", (exitCode) => {
    finished = true;
    code = exitCode === null ? 1 : exitCode;
  });
  const started = Date.now();
  let peerDown = 0;
  let lastProgressLog = 0;
  let lastBytes = incomingBytes(dir);
  let lastGrew = Date.now();
  while (!finished) {
    await sleep(5000);
    if (finished) break;
    const bytes = incomingBytes(dir);
    if (bytes > lastBytes) {
      lastBytes = bytes;
      lastGrew = Date.now();
    }
    // A full copy of this database is larger than the old 30 minute cap.
    // Stop only when the copy stops growing, or after a long hard ceiling.
    if (Date.now() - started > 3 * 60 * 60 * 1000) {
      tryRunKill(child.pid);
      throw new Error("copy timed out");
    }
    if (Date.now() - lastGrew > 10 * 60 * 1000) {
      tryRunKill(child.pid);
      throw new Error("copy stalled");
    }
    if (Date.now() - lastProgressLog >= 60 * 1000) {
      lastProgressLog = Date.now();
      log("copy progress " + bytes + " bytes; backup running");
    }
    const peer = peerState(env);
    if (peer.mode === "writable") peerDown = 0;
    else peerDown += 1;
    if (peerDown >= 3) {
      log("main went down during the copy; keeping the old copy");
      tryRunKill(child.pid);
      throw new Error("aborted copy because the main is down");
    }
  }
  log("copy finished with " + incomingBytes(dir) + " bytes; exit=" + code);
  if (code !== 0) throw new Error(stderr.trim().slice(-400) || "basebackup failed");
}

function tryRunKill(pid) {
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    tryRun(["kill", "-TERM", String(pid)]);
  }
}

function startDb(env, timeoutMs) {
  // Ignore unit deps so starting Postgres does not re-enter laam-ha-boot
  // while this process already holds the HA lock.
  run(
    ["systemctl", "--ignore-dependencies", "start", env.LAAM_SERVICE],
    timeoutMs || 120000,
  );
}

function tryStartDb(env, timeoutMs) {
  return tryRun(
    ["systemctl", "--ignore-dependencies", "start", env.LAAM_SERVICE],
    timeoutMs || 120000,
  );
}

function ensureOldCopyRunning(env) {
  const active = tryRun(["systemctl", "is-active", env.LAAM_SERVICE]);
  if (active.ok && active.out.trim() === "active") return;
  log("starting the old copy so the site can move");
  tryStartDb(env, 120000);
}

function swapIncoming(env, incoming) {
  const previous = env.LAAM_DATA + ".previous";
  run(["systemctl", "stop", env.LAAM_SERVICE], 120000);
  fs.rmSync(previous, { recursive: true, force: true });
  try {
    if (fs.existsSync(env.LAAM_DATA)) fs.renameSync(env.LAAM_DATA, previous);
    fs.renameSync(incoming, env.LAAM_DATA);
  } catch (error) {
    if (!fs.existsSync(env.LAAM_DATA) && fs.existsSync(previous)) {
      fs.renameSync(previous, env.LAAM_DATA);
    }
    throw error;
  }
  return previous;
}

function restorePrevious(env, previous) {
  if (fs.existsSync(env.LAAM_DATA)) {
    const failed = env.LAAM_DATA + ".failed-" + Date.now();
    fs.renameSync(env.LAAM_DATA, failed);
  }
  if (fs.existsSync(previous)) fs.renameSync(previous, env.LAAM_DATA);
}

function dropPreviousCopy(env) {
  const previous = env.LAAM_DATA + ".previous";
  if (!fs.existsSync(previous)) return;
  fs.rmSync(previous, { recursive: true, force: true });
  log("removed the previous copy");
}

function pgPassFile() {
  if (fs.existsSync("/var/lib/pgsql/.pgpass")) return "/var/lib/pgsql/.pgpass";
  return "/var/lib/postgresql/.pgpass";
}

function tryRewind(env, startService) {
  assertSafeDataDir(env);
  if (!fs.existsSync(env.LAAM_DATA + "/PG_VERSION")) return false;
  const peer = peerState(env);
  if (peer.mode !== "writable") return false;
  log("rewinding only the changed part from " + env.PEER_IP + ":" + env.PEER_PORT);
  tryRun(["/usr/local/bin/laam-ha-remote.sh", "quiesce"]);
  tryRun(["systemctl", "stop", env.LAAM_SERVICE], 120000);
  const source =
    "host=" + env.PEER_IP + " port=" + env.PEER_PORT + " user=replicator dbname=postgres";
  const result = tryRun(
    [
      "sudo",
      "-u",
      "postgres",
      "env",
      "PGPASSFILE=" + pgPassFile(),
      env.PGBIN + "/pg_rewind",
      "--target-pgdata=" + env.LAAM_DATA,
      "--source-server=" + source,
      "--write-recovery-conf",
    ],
    20 * 60 * 1000,
  );
  if (!result.ok) {
    log("rewind failed; full copy will run");
    return false;
  }
  try {
    fixStandbyConfig(env);
    if (!fs.existsSync(env.LAAM_DATA + "/standby.signal")) {
      fs.writeFileSync(env.LAAM_DATA + "/standby.signal", "");
      const ids = postgresIds();
      fs.chownSync(env.LAAM_DATA + "/standby.signal", ids.uid, ids.gid);
    }
    if (startService !== false) startDb(env, 120000);
  } catch (error) {
    log("rewind finished but the copy did not start; full copy will run");
    return false;
  }
  if (startService !== false && localState(env).mode !== "recovering") {
    log("rewind started but the database is not following; full copy will run");
    return false;
  }
  log("rewind finished");
  return true;
}

async function rebuildFromPeer(env, startService) {
  assertSafeDataDir(env);
  acquireCopyLock();
  try {
    if (tryRewind(env, startService)) {
      return;
    }
    if (!hasRoomForSecondCopy(env)) {
      throw new Error("not enough disk to keep the old copy while taking a new one");
    }
    const incoming = env.LAAM_DATA + ".incoming";
    log("copying into " + incoming + " from " + env.PEER_IP + ":" + env.PEER_PORT + "; the old copy stays");
    tryRun(["/usr/local/bin/laam-ha-remote.sh", "quiesce"]);
    prepareEmptyDir(incoming);
    try {
      try {
        await copyDatabase(env, incoming, true);
      } catch (error) {
        const message = String(error.message || "");
        if (message.includes("aborted copy") || !message.includes("already exists")) throw error;
        log("slot exists, copying into the current slot");
        prepareEmptyDir(incoming);
        await copyDatabase(env, incoming, false);
      }
    } catch (error) {
      fs.rmSync(incoming, { recursive: true, force: true });
      if (String(error.message).includes("aborted copy")) ensureOldCopyRunning(env);
      throw error;
    }
    const previous = swapIncoming(env, incoming);
    try {
      fixStandbyConfig(env);
      // Start without unit deps so we never re-enter laam-ha-boot while holding HA locks.
      if (startService !== false) startDb(env, 120000);
    } catch (error) {
      restorePrevious(env, previous);
      if (startService !== false) tryStartDb(env, 120000);
      throw error;
    }
    log("rebuild finished; previous copy kept until the new one catches up");
  } finally {
    releaseCopyLock();
  }
}

function fixStandbyConfig(env) {
  const auto = env.LAAM_DATA + "/postgresql.auto.conf";
  const lines = fs.readFileSync(auto, "utf8").split("\n").filter((line) => {
    if (line.startsWith("listen_addresses")) return false;
    if (line.startsWith("port ")) return false;
    if (line.startsWith("primary_conninfo") && line.includes("host=" + env.MY_IP)) return false;
    return true;
  });
  lines.push("port = " + env.LAAM_PORT);
  lines.push("listen_addresses = 'localhost," + env.MY_IP + "'");
  lines.push("hot_standby = on");
  lines.push("max_wal_senders = 10");
  lines.push("max_replication_slots = 10");
  lines.push("max_slot_wal_keep_size = '10GB'");
  fs.writeFileSync(auto, lines.filter(Boolean).join("\n") + "\n");
  fs.chownSync(auto, Number(run(["id", "-u", "postgres"])), Number(run(["id", "-g", "postgres"])));
}

function assertPeerNotWritable(env, reason) {
  const peer = peerState(env);
  if (peer.mode === "writable") {
    throw new Error(reason + "; peer is still writable");
  }
}

async function becomeWriter(env, state) {
  if ((env.CF_API_TOKEN || "").length < 20) {
    note(state, "waiting for cloudflare token before switch");
    return;
  }
  assertPeerNotWritable(env, "refusing to become writer");
  promote(env);
  armAppGrace(state, APP_START_GRACE_MS);
  const started = tryRun(["/usr/local/bin/laam-ha-remote.sh", "start-app"]);
  if (!started.ok || !waitHealth()) throw new Error("app health failed after promote");
  if (!appHealth()) throw new Error("app health failed after promote");
  clearAppGrace(state);
  assertPeerNotWritable(env, "refusing dns move");
  await pointDns(env, env.MY_IP);
  state.failures = 0;
  state.caughtUp = 0;
  note(state, "this server is now the writer");
}

function mustCopyFromPeer(env, local, peer) {
  if (env.ROLE !== "preferred" || peer.mode !== "writable") return false;
  if (local.mode === "down" && local.timeline === 0 && replicaOnDisk(env)) return false;
  if (peer.timeline <= local.timeline) return false;
  if (local.mode === "writable" && appHealth()) return false;
  return local.mode === "down" || local.mode === "writable";
}

function rememberPeer(state, peer) {
  if (peer.timeline > 0) state.lastPeerTimeline = peer.timeline;
}

function copyIsBehind(state, local) {
  return Number(state.lastPeerTimeline || 0) > Number(local.timeline || 0);
}

function copyProcessRunning() {
  return tryRun(["pgrep", "-x", "pg_basebackup"]).ok;
}

function clearStaleIncoming(env) {
  const incoming = env.LAAM_DATA + ".incoming";
  if (!fs.existsSync(incoming)) return;
  if (copyLockHeldByOther() || copyProcessRunning()) return;
  fs.rmSync(incoming, { recursive: true, force: true });
  log("removed a leftover incomplete copy");
}

async function dnsPointsHere(env) {
  const records = await readDnsA(env);
  return records["laamcrm.io"] === env.MY_IP && records["*.laamcrm.io"] === env.MY_IP;
}

async function ensureDnsHere(env, reason) {
  if (await dnsPointsHere(env)) return false;
  assertPeerNotWritable(env, reason);
  await pointDns(env, env.MY_IP);
  return true;
}

async function rebuildStandbyFromPeer(env, state, summary) {
  if (copyLockHeldByOther() || copyProcessRunning()) {
    note(state, "standby copy already running; " + summary);
    saveState(state);
    return;
  }
  tryRun(["/usr/local/bin/laam-ha-remote.sh", "quiesce"]);
  state.rebuildTicks = (state.rebuildTicks || 0) + 1;
  if (state.rebuildTicks < 2) {
    note(state, "standby is not a replica; waiting " + state.rebuildTicks + "; " + summary);
    saveState(state);
    return;
  }
  note(state, "standby is not a replica; copying again");
  await rebuildFromPeer(env);
  state.rebuildTicks = 0;
  state.downTicks = 0;
  saveState(state);
}

async function main() {
  const env = loadEnv(ENV_PATH);
  const statusOnly = process.argv.includes("--status");
  const boot = process.argv.includes("--boot");
  const state = loadState();
  const local = localState(env);
  const peer = peerState(env);
  const tokenReady = (env.CF_API_TOKEN || "").length >= 20;
  const summary = "local=" + local.mode + "/" + local.timeline + " peer=" + peer.mode + "/" + peer.timeline + " token=" + (tokenReady ? "yes" : "no");
  rememberPeer(state, peer);

  if (statusOnly) {
    printOwnerStatus(env, state, local, peer);
    return;
  }

  clearStaleIncoming(env);

  if (mustCopyFromPeer(env, local, peer)) {
    if (copyLockHeldByOther()) {
      note(state, "copy already running; " + summary);
      saveState(state);
      return;
    }
    if (!boot) state.returnTicks = (state.returnTicks || 0) + 1;
    if (boot || state.returnTicks >= 2) {
      note(state, "main came back behind the copy; copying new orders");
      await rebuildFromPeer(env, !boot);
      state.returnTicks = 0;
      state.caughtUp = 0;
    } else {
      note(state, "main is behind; waiting " + state.returnTicks);
    }
    saveState(state);
    return;
  }
  state.returnTicks = 0;
  if (boot) return;

  if (local.mode === "writable" && peer.mode === "writable" && peer.timeline > local.timeline) {
    note(state, "this copy is older; stopping laam app");
    tryRun(["/usr/local/bin/laam-ha-remote.sh", "quiesce"]);
    if (!appHealth()) {
      await rebuildFromPeer(env);
    }
    saveState(state);
    return;
  }

  // Preferred is healthy, but this standby is writable and not newer.
  // It must become a replica again, or the next outage cannot fail over.
  if (
    env.ROLE === "standby" &&
    local.mode === "writable" &&
    peer.mode === "writable" &&
    peer.timeline >= local.timeline
  ) {
    await rebuildStandbyFromPeer(env, state, summary);
    return;
  }
  state.rebuildTicks = 0;

  if (env.ROLE === "preferred" && local.mode === "writable") {
    state.failures = 0;
    if (!ensureAppWithGrace(state, summary, "preferred writer")) {
      saveState(state);
      return;
    }
    if (appHealth()) dropPreviousCopy(env);
    if (appHealth() && tokenReady && (peer.mode !== "writable" || peer.timeline <= local.timeline)) {
      await ensureDnsHere(env, "refusing dns move while preferred is healthy");
    }
    note(state, "preferred writer healthy; " + summary);
    saveState(state);
    return;
  }

  if (local.mode === "recovering" && peer.mode === "writable") {
    state.failures = 0;
    // A reboot can resurrect PM2 from the last dump. A replica must not serve.
    tryRun(["/usr/local/bin/laam-ha-remote.sh", "quiesce"]);
    if (caughtUp(env)) {
      state.caughtUp += 1;
      if (state.caughtUp >= 2) dropPreviousCopy(env);
    } else state.caughtUp = 0;
    if (env.ROLE === "preferred" && state.caughtUp >= 6 && tokenReady && !appHealth()) {
      note(state, "preferred copy is caught up; switching back");
      remote(env, "quiesce");
      if (!caughtUp(env)) throw new Error("copy fell behind before switch");
      const peerLsn = remote(env, "lsn").trim();
      const localLsn = run([
        "sudo", "-u", "postgres", env.PSQL, "-p", env.LAAM_PORT, "-d", "postgres", "-tAc",
        "SELECT pg_last_wal_replay_lsn()::text;",
      ]).trim();
      if (!peerLsn || peerLsn !== localLsn) {
        throw new Error("refusing to switch until the copy matches");
      }
      remote(env, "fence");
      await becomeWriter(env, state);
    } else {
      note(state, "replica following peer; " + summary);
    }
    saveState(state);
    return;
  }

  if (env.ROLE === "preferred" && local.mode === "down" && peer.mode === "writable" && replicaOnDisk(env)) {
    note(state, "main database is down after the copy; starting it, not switching yet");
    startDb(env, 120000);
    saveState(state);
    return;
  }

  if (env.ROLE === "standby" && local.mode === "down" && peer.mode === "writable") {
    if (copyLockHeldByOther()) {
      note(state, "standby copy already running; " + summary);
      saveState(state);
      return;
    }
    if (replicaOnDisk(env)) {
      note(state, "standby database is down; starting the existing copy first");
      tryStartDb(env, 120000);
      const after = localState(env);
      if (after.mode === "recovering") {
        state.downTicks = 0;
        note(state, "standby database restarted; local=recovering/" + after.timeline);
        saveState(state);
        return;
      }
    }
    state.downTicks = (state.downTicks || 0) + 1;
    if (state.downTicks >= 3) {
      note(state, "standby database is down; copying again");
      await rebuildFromPeer(env);
      state.downTicks = 0;
    } else {
      note(state, "standby database down " + state.downTicks);
    }
    saveState(state);
    return;
  }

  if (env.ROLE === "standby" && local.mode === "recovering" && (peer.mode === "unreachable" || peer.mode === "down")) {
    const worldDown = !httpOk("") && !httpOk(env.PEER_IP);
    if (worldDown) state.failures += 1;
    else state.failures = 0;
    if (state.failures >= 3 && tokenReady) {
      note(state, "preferred server is down; switching");
      await becomeWriter(env, state);
    } else {
      note(state, "preferred check failed " + state.failures + "; " + summary);
    }
    saveState(state);
    return;
  }

  if (local.mode === "writable" && peer.mode !== "writable") {
    if (env.ROLE === "standby" && copyIsBehind(state, local)) {
      tryRun(["/usr/local/bin/laam-ha-remote.sh", "quiesce"]);
      note(state, "standby copy is behind; refusing to serve old orders; " + summary);
      saveState(state);
      return;
    }
    const healthy = ensureAppWithGrace(state, summary, "writer holding");
    if (healthy && appHealth()) dropPreviousCopy(env);
    // Move DNS when this server is the only writer and the public site is
    // down, or when the A records still point at the other server.
    // Checking this server's own health is not enough: that check can pass
    // while Cloudflare still sends visitors to the dead writer.
    if (healthy && appHealth() && tokenReady && (!httpOk("") || !(await dnsPointsHere(env)))) {
      await ensureDnsHere(env, "refusing dns move while holding");
    }
    note(state, "writer holding; " + summary);
  } else {
    note(state, "watching; " + summary);
  }
  saveState(state);
}

function printOwnerStatus(env, state, local, peer) {
  let writer = "unknown";
  if (local.mode === "writable") writer = env.MY_IP + " (this server)";
  else if (peer.mode === "writable") writer = env.PEER_IP + " (peer)";
  else if (local.mode === "recovering") writer = env.PEER_IP + " (peer, this server is following)";
  const incoming = env.LAAM_DATA + ".incoming";
  let copyLine = "copy_in_progress=no";
  if (copyLockHeldByOther() || copyProcessRunning()) {
    copyLine =
      "copy_in_progress=yes bytes=" +
      (fs.existsSync(incoming) ? String(incomingBytes(incoming)) : "?");
  } else if (fs.existsSync(incoming)) {
    copyLine = "copy_in_progress=no stale_incoming=yes";
  } else if (local.mode === "recovering") {
    copyLine = caughtUp(env)
      ? "replica=following_and_caught_up"
      : "replica=following";
  }
  const dig = tryRun(["dig", "+short", "A", "laamcrm.io"]);
  const publicA = dig.ok
    ? dig.out
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => /^\d+\.\d+\.\d+\.\d+$/.test(line))
        .join(",")
    : "";
  const lines = [
    "role=" + env.ROLE,
    "this_server=" + env.MY_IP,
    "database=" + local.mode + " timeline=" + local.timeline,
    "peer=" + peer.mode + " timeline=" + peer.timeline,
    "writer=" + writer,
    copyLine,
    "app_local=" + (appHealth() ? "200" : "down"),
    "public_a=" + (publicA || "unknown"),
    "last_note=" + (state.note || ""),
    "failures=" + state.failures + " caughtUp=" + state.caughtUp,
  ];
  console.log(lines.join("\n"));
}

main().catch((error) => {
  log("error " + error.message);
  process.exit(1);
});

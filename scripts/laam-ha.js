#!/usr/bin/env node
/**
 * Keeps one Laam writer.
 * Preferred server: 103.138.150.10
 * Standby Laam database: old server port 5433 (Rose stays on port 5432)
 */
const fs = require("fs");
const { execFileSync } = require("child_process");

process.env.PATH = "/usr/local/bin:/usr/bin:/bin:" + (process.env.PATH || "");

const ENV_PATH = "/etc/laam-ha.env";
const STATE_PATH = "/var/lib/laam-ha/state.json";
const LOG_PATH = "/var/log/laam-ha.log";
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

async function pointDns(env, ip) {
  const token = env.CF_API_TOKEN || "";
  if (token.length < 20) {
    throw new Error("cloudflare token missing");
  }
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

function replicaOnDisk(env) {
  return fs.existsSync(env.LAAM_DATA + "/standby.signal");
}

function assertSafeDataDir(env) {
  if (!env.LAAM_DATA || env.LAAM_DATA === ROSE_DATA || env.LAAM_DATA.includes("/18/main")) {
    throw new Error("refusing to rebuild rose data");
  }
}

function baseBackup(env, createSlot) {
  const args = [
    "sudo", "-u", "postgres", env.PGBIN + "/pg_basebackup",
    "-h", env.PEER_IP, "-p", env.PEER_PORT, "-U", "replicator",
    "-D", env.LAAM_DATA, "-Fp", "-Xs", "-R",
  ];
  if (createSlot) args.push("-C", "-S", env.SLOT);
  else args.push("-S", env.SLOT);
  run(args, 30 * 60 * 1000);
}

function rebuildFromPeer(env, startService) {
  assertSafeDataDir(env);
  log("rebuilding " + env.LAAM_DATA + " from " + env.PEER_IP + ":" + env.PEER_PORT);
  tryRun(["/usr/local/bin/laam-ha-remote.sh", "quiesce"]);
  run(["systemctl", "stop", env.LAAM_SERVICE], 120000);
  const stamp = String(Date.now());
  const aside = env.LAAM_DATA + ".aside-" + stamp;
  run(["bash", "-lc", "if [ -d " + env.LAAM_DATA + " ]; then mv " + env.LAAM_DATA + " " + aside + "; fi; install -d -o postgres -g postgres -m 700 " + env.LAAM_DATA]);
  try {
    try {
      baseBackup(env, true);
    } catch (error) {
      log("slot exists, copying into the current slot");
      run(["bash", "-lc", "rm -rf " + env.LAAM_DATA + " && install -d -o postgres -g postgres -m 700 " + env.LAAM_DATA]);
      baseBackup(env, false);
    }
  } catch (error) {
    run(["bash", "-lc", "rm -rf " + env.LAAM_DATA + "; if [ -d " + aside + " ]; then mv " + aside + " " + env.LAAM_DATA + "; fi"]);
    throw error;
  }
  run(["bash", "-lc", "rm -rf " + aside]);
  fixStandbyConfig(env);
  if (startService !== false) run(["systemctl", "start", env.LAAM_SERVICE], 120000);
  log("rebuild finished");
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

async function becomeWriter(env, state) {
  if ((env.CF_API_TOKEN || "").length < 20) {
    note(state, "waiting for cloudflare token before switch");
    return;
  }
  promote(env);
  const started = tryRun(["/usr/local/bin/laam-ha-remote.sh", "start-app"]);
  if (!started.ok || !waitHealth()) throw new Error("app health failed after promote");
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

async function main() {
  const env = loadEnv(ENV_PATH);
  const statusOnly = process.argv.includes("--status");
  const boot = process.argv.includes("--boot");
  const state = loadState();
  const local = localState(env);
  const peer = peerState(env);
  const tokenReady = (env.CF_API_TOKEN || "").length >= 20;
  const summary = "local=" + local.mode + "/" + local.timeline + " peer=" + peer.mode + "/" + peer.timeline + " token=" + (tokenReady ? "yes" : "no");

  if (statusOnly) {
    console.log(env.ROLE + " " + summary + " failures=" + state.failures + " caughtUp=" + state.caughtUp);
    return;
  }

  if (mustCopyFromPeer(env, local, peer)) {
    if (!boot) state.returnTicks = (state.returnTicks || 0) + 1;
    if (boot || state.returnTicks >= 2) {
      note(state, "main came back behind the copy; copying new orders");
      rebuildFromPeer(env, !boot);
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
    if (!appHealth() && env.ROLE === "preferred") {
      rebuildFromPeer(env);
    }
    saveState(state);
    return;
  }

  if (env.ROLE === "preferred" && local.mode === "writable") {
    state.failures = 0;
    note(state, "preferred writer healthy; " + summary);
    saveState(state);
    return;
  }

  if (local.mode === "recovering" && peer.mode === "writable") {
    state.failures = 0;
    if (caughtUp(env)) state.caughtUp += 1;
    else state.caughtUp = 0;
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
    run(["systemctl", "start", env.LAAM_SERVICE], 120000);
    saveState(state);
    return;
  }

  if (env.ROLE === "standby" && local.mode === "down" && peer.mode === "writable") {
    state.downTicks = (state.downTicks || 0) + 1;
    if (state.downTicks >= 3) {
      note(state, "standby database is down; copying again");
      rebuildFromPeer(env);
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
    if (tokenReady && !httpOk(env.MY_IP)) {
      await pointDns(env, env.MY_IP);
    }
    if (!appHealth()) {
      tryRun(["/usr/local/bin/laam-ha-remote.sh", "start-app"]);
    }
    note(state, "writer holding; " + summary);
  } else {
    note(state, "watching; " + summary);
  }
  saveState(state);
}

main().catch((error) => {
  log("error " + error.message);
  process.exit(1);
});

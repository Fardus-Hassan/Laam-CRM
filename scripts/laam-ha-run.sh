#!/bin/bash
exec 9>/var/lock/laam-ha.lock
# Never block here (including --boot). If another HA run holds the lock, exit.
# Blocking caused a deadlock: HA held the lock, then systemctl start
# pulled laam-ha-boot, which waited forever for the same lock.
# Postgres starts use systemctl --ignore-dependencies from laam-ha.js.
flock -n 9 || exit 0
exec /usr/bin/node /usr/local/bin/laam-ha.js "$@"

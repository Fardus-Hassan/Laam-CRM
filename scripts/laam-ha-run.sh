#!/bin/bash
exec 9>/var/lock/laam-ha.lock
if [ "${1:-}" = "--boot" ]; then
  flock 9
else
  flock -n 9 || exit 0
fi
exec /usr/bin/node /usr/local/bin/laam-ha.js "$@"

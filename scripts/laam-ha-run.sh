#!/bin/bash
exec 9>/var/lock/laam-ha.lock
flock -n 9 || exit 0
exec /usr/bin/node /usr/local/bin/laam-ha.js "$@"

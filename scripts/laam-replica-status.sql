-- Lets the app read replica state without seeing other sessions' SQL.
-- Must be installed as the postgres superuser. The app role cannot see
-- pg_stat_replication.state or replay_lsn on its own.

CREATE OR REPLACE FUNCTION laam_replica_status()
RETURNS TABLE(state text, lag_bytes bigint)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT
    r.state::text,
    pg_wal_lsn_diff(pg_current_wal_lsn(), r.replay_lsn)::bigint
  FROM pg_stat_replication AS r;
$$;

REVOKE ALL ON FUNCTION laam_replica_status() FROM PUBLIC;

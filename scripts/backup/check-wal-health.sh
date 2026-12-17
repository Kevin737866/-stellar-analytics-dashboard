#!/bin/sh
set -eu

if [ -d "/backups/wal" ]; then
  DEFAULT_WAL_DIR="/backups/wal"
else
  DEFAULT_WAL_DIR="./backups/wal"
fi

WAL_DIR="${WAL_ARCHIVE_DIR:-$DEFAULT_WAL_DIR}"
MAX_AGE_MINUTES="${WAL_MAX_AGE_MINUTES:-60}"
ALERT_WEBHOOK="${BACKUP_ALERT_WEBHOOK:-}"
CHECK_PG_STAT="${WAL_CHECK_PG_STAT:-false}"

notify_failure() {
  message="$1"
  echo "$message" >&2
  if [ -n "$ALERT_WEBHOOK" ] && command -v curl >/dev/null 2>&1; then
    payload=$(printf '{"text":"%s"}' "$message")
    curl -sS -X POST -H "Content-Type: application/json" -d "$payload" "$ALERT_WEBHOOK" >/dev/null || true
  fi
}

if [ ! -d "$WAL_DIR" ]; then
  notify_failure "[wal-health] WAL archive directory does not exist: $WAL_DIR"
  exit 1
fi

if [ ! -r "$WAL_DIR" ]; then
  notify_failure "[wal-health] WAL archive directory is not readable: $WAL_DIR"
  exit 1
fi

# Match standard 24-character hexadecimal PostgreSQL WAL segment files
wal_files="$(find "$WAL_DIR" -maxdepth 1 -type f -name '[0-9A-Fa-f]*' ! -name '*.partial' ! -name '*.history' ! -name '*.backup' | sort || true)"

if [ -z "$wal_files" ]; then
  notify_failure "[wal-health] No archived WAL segments found in $WAL_DIR"
  exit 1
fi

wal_count="$(printf '%s\n' "$wal_files" | wc -l | tr -d ' ')"
latest_wal="$(ls -1t "$WAL_DIR"/[0-9A-Fa-f]* 2>/dev/null | grep -vE '\.(partial|history|backup)$' | head -n 1 || true)"

if [ -z "$latest_wal" ] || [ ! -s "$latest_wal" ]; then
  notify_failure "[wal-health] Latest WAL segment is missing or empty in $WAL_DIR"
  exit 1
fi

latest_mtime_epoch="$(date -r "$latest_wal" +%s)"
now_epoch="$(date +%s)"
age_minutes="$(( (now_epoch - latest_mtime_epoch) / 60 ))"

if [ "$age_minutes" -gt "$MAX_AGE_MINUTES" ]; then
  notify_failure "[wal-health] Latest WAL segment is stale: ${age_minutes}m > ${MAX_AGE_MINUTES}m ($latest_wal)"
  exit 1
fi

# Verify non-zero size for all archived WAL segments
empty_wal="$(find "$WAL_DIR" -maxdepth 1 -type f -name '[0-9A-Fa-f]*' ! -name '*.partial' ! -name '*.history' ! -name '*.backup' -size 0 | head -n 1 || true)"
if [ -n "$empty_wal" ]; then
  notify_failure "[wal-health] Found empty (0-byte) WAL segment: $empty_wal"
  exit 1
fi

# Check PostgreSQL pg_stat_archiver if requested and psql is available
if [ "$CHECK_PG_STAT" = "true" ] && command -v psql >/dev/null 2>&1 && [ -n "${POSTGRES_HOST:-}" ]; then
  archive_mode="$(psql -h "$POSTGRES_HOST" -p "${POSTGRES_PORT:-5432}" -U "${POSTGRES_USER:-stellar}" -d "${POSTGRES_DB:-stellar_analytics}" -tAc "SHOW archive_mode;" 2>/dev/null || true)"
  if [ "$archive_mode" != "on" ] && [ "$archive_mode" != "always" ]; then
    notify_failure "[wal-health] PostgreSQL archive_mode is not enabled (got: '${archive_mode:-unknown}')"
    exit 1
  fi

  failed_count="$(psql -h "$POSTGRES_HOST" -p "${POSTGRES_PORT:-5432}" -U "${POSTGRES_USER:-stellar}" -d "${POSTGRES_DB:-stellar_analytics}" -tAc "SELECT failed_count FROM pg_stat_archiver;" 2>/dev/null || true)"
  if [ -n "$failed_count" ] && [ "$failed_count" -gt 0 ] 2>/dev/null; then
    echo "[wal-health] Warning: pg_stat_archiver reports failed_count=$failed_count" >&2
  fi
fi

echo "[wal-health] WAL archive OK: $wal_count segment(s), latest ${age_minutes}m old ($(basename "$latest_wal"))"

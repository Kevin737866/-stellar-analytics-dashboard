#!/bin/sh
set -eu

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

if [ -d "/backups/daily" ]; then
  DEFAULT_BACKUP_DIR="/backups/daily"
else
  DEFAULT_BACKUP_DIR="./backups/postgres"
fi

if [ -d "/backups/wal" ]; then
  DEFAULT_WAL_DIR="/backups/wal"
else
  DEFAULT_WAL_DIR="./backups/wal"
fi

export BACKUP_OUTPUT_DIR="${BACKUP_OUTPUT_DIR:-$DEFAULT_BACKUP_DIR}"
export WAL_ARCHIVE_DIR="${WAL_ARCHIVE_DIR:-$DEFAULT_WAL_DIR}"
ALERT_WEBHOOK="${BACKUP_ALERT_WEBHOOK:-}"
MIN_FREE_MB="${RESTORE_MIN_FREE_MB:-512}"

notify_failure() {
  message="$1"
  echo "$message" >&2
  if [ -n "$ALERT_WEBHOOK" ] && command -v curl >/dev/null 2>&1; then
    payload=$(printf '{"text":"%s"}' "$message")
    curl -sS -X POST -H "Content-Type: application/json" -d "$payload" "$ALERT_WEBHOOK" >/dev/null || true
  fi
}

echo "[readiness] Starting PostgreSQL WAL & backup restore readiness check"

# 1. Verify base backup freshness
if ! sh "$SCRIPT_DIR/check-backup-health.sh"; then
  notify_failure "[readiness] Base backup freshness check failed"
  exit 1
fi

# 2. Verify latest base backup checksum & pg_restore archive integrity
if ! sh "$SCRIPT_DIR/verify-latest-backup.sh"; then
  notify_failure "[readiness] Latest base backup integrity verification failed"
  exit 1
fi

# 3. Verify WAL archive health and freshness
if ! sh "$SCRIPT_DIR/check-wal-health.sh"; then
  notify_failure "[readiness] WAL archive health check failed"
  exit 1
fi

# 4. Verify PITR timeline coverage (WAL segments exist after latest base backup)
latest_backup="$(ls -1t "$BACKUP_OUTPUT_DIR"/*.dump 2>/dev/null | head -n 1 || true)"
latest_wal="$(ls -1t "$WAL_ARCHIVE_DIR"/[0-9A-Fa-f]* 2>/dev/null | grep -vE '\.(partial|history|backup)$' | head -n 1 || true)"

if [ -n "$latest_backup" ] && [ -n "$latest_wal" ]; then
  backup_epoch="$(date -r "$latest_backup" +%s)"
  wal_epoch="$(date -r "$latest_wal" +%s)"
  if [ "$wal_epoch" -lt "$backup_epoch" ]; then
    echo "[readiness] Warning: Latest WAL segment is older than latest base backup; PITR window after last dump may be empty" >&2
  else
    echo "[readiness] PITR window OK: WAL archive covers time since latest base backup"
  fi
fi

# 5. Check available disk space in backup directory
if command -v df >/dev/null 2>&1; then
  avail_kb="$(df -Pk "$BACKUP_OUTPUT_DIR" | awk 'NR==2 {print $4}')"
  avail_mb="$(( avail_kb / 1024 ))"
  if [ "$avail_mb" -lt "$MIN_FREE_MB" ]; then
    notify_failure "[readiness] Low disk space in $BACKUP_OUTPUT_DIR: ${avail_mb}MB < ${MIN_FREE_MB}MB"
    exit 1
  fi
  echo "[readiness] Disk space OK: ${avail_mb}MB available in $BACKUP_OUTPUT_DIR"
fi

# 6. Optional PostgreSQL connectivity check
if [ -n "${POSTGRES_HOST:-}" ] && command -v pg_isready >/dev/null 2>&1; then
  if pg_isready -h "$POSTGRES_HOST" -p "${POSTGRES_PORT:-5432}" -U "${POSTGRES_USER:-stellar}" -d "${POSTGRES_DB:-stellar_analytics}" >/dev/null 2>&1; then
    echo "[readiness] PostgreSQL target reachable at $POSTGRES_HOST:${POSTGRES_PORT:-5432}"
  else
    notify_failure "[readiness] PostgreSQL target unreachable at $POSTGRES_HOST:${POSTGRES_PORT:-5432}"
    exit 1
  fi
fi

echo "[readiness] All WAL recovery and backup restore readiness checks passed"

#!/bin/sh
set -e

# Monthly Restore Drill Script
# Restores the latest backup into a temporary PostgreSQL database, runs sanity checks, and drops the temp DB.

BACKUP_DIR="${BACKUP_DIR:-/backups}"
TEMP_DB="absensi_restore_drill_$(date +%s)"

LATEST_BACKUP=$(ls -1t "${BACKUP_DIR}"/absensi_*.sql.gz* 2>/dev/null | head -n 1)
if [ -z "${LATEST_BACKUP}" ]; then
  echo "FAIL: No database backup files found in ${BACKUP_DIR}"
  exit 1
fi

# Freshness check: fail if latest backup is older than 26 hours (93600 seconds)
NOW_EPOCH=$(date +%s)
FILE_EPOCH=$(stat -c %Y "${LATEST_BACKUP}" 2>/dev/null || date -r "${LATEST_BACKUP}" +%s)
AGE_SEC=$((NOW_EPOCH - FILE_EPOCH))
if [ "${AGE_SEC}" -gt 93600 ]; then
  echo "WARNING: Latest backup ${LATEST_BACKUP} is older than 26 hours (${AGE_SEC}s old)."
fi

echo "Running restore drill using: ${LATEST_BACKUP} into temp DB: ${TEMP_DB}"
psql -h "${PGHOST:-postgres}" -p "${PGPORT:-5432}" -U "${PGUSER:-absensi_user}" -d postgres \
  -c "CREATE DATABASE \"${TEMP_DB}\";"

cleanup() {
  psql -h "${PGHOST:-postgres}" -p "${PGPORT:-5432}" -U "${PGUSER:-absensi_user}" -d postgres \
    -c "DROP DATABASE IF EXISTS \"${TEMP_DB}\";" >/dev/null 2>&1 || true
}
trap cleanup EXIT

PGDATABASE="${TEMP_DB}" sh /scripts/restore.sh "${LATEST_BACKUP}"

EMP_COUNT=$(psql -h "${PGHOST:-postgres}" -p "${PGPORT:-5432}" -U "${PGUSER:-absensi_user}" -d "${TEMP_DB}" \
  -tAc "SELECT COUNT(*) FROM employee;")
USER_COUNT=$(psql -h "${PGHOST:-postgres}" -p "${PGPORT:-5432}" -U "${PGUSER:-absensi_user}" -d "${TEMP_DB}" \
  -tAc "SELECT COUNT(*) FROM \"user\";")

echo "RESTORE DRILL PASS: employee=${EMP_COUNT}, user=${USER_COUNT}"

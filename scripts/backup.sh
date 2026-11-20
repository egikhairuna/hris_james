#!/bin/sh
set -e

# Backup script for Absensi PostgreSQL database
# Creates compressed timestamped dump and purges archives older than retention days

BACKUP_DIR="${BACKUP_DIR:-/backups}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-30}"
TIMESTAMP=$(date +"%Y-%m-%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/absensi_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

echo "[$(date -Iseconds)] Starting PostgreSQL database backup..."
pg_dump -h "${PGHOST:-localhost}" \
        -p "${PGPORT:-5432}" \
        -U "${PGUSER:-absensi_user}" \
        -d "${PGDATABASE:-absensi_db}" \
        --no-owner \
        --clean \
        --if-exists | gzip > "${BACKUP_FILE}"

echo "[$(date -Iseconds)] Backup completed successfully: ${BACKUP_FILE}"

# Retention cleanup
echo "[$(date -Iseconds)] Cleaning backups older than ${KEEP_DAYS} days..."
find "${BACKUP_DIR}" -type f -name "absensi_*.sql.gz" -mtime +"${KEEP_DAYS}" -exec rm -f {} \;
echo "[$(date -Iseconds)] Retention cleanup finished."

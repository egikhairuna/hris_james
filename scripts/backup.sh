#!/bin/sh
set -e

# Backup script for Absensi PostgreSQL database
# Creates compressed timestamped dump and purges archives older than retention days

BACKUP_DIR="${BACKUP_DIR:-/backups}"
UPLOADS_DIR="${UPLOADS_DIR:-/data/uploads}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-30}"
TIMESTAMP=$(date +"%Y-%m-%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/absensi_${TIMESTAMP}.sql.gz"
UPLOADS_BACKUP_FILE="${BACKUP_DIR}/absensi_uploads_${TIMESTAMP}.tar.gz"

mkdir -p "${BACKUP_DIR}"

echo "[$(date -Iseconds)] Starting PostgreSQL database backup..."
pg_dump -h "${PGHOST:-localhost}" \
        -p "${PGPORT:-5432}" \
        -U "${PGUSER:-absensi_user}" \
        -d "${PGDATABASE:-absensi_db}" \
        --no-owner \
        --clean \
        --if-exists | gzip > "${BACKUP_FILE}"

echo "[$(date -Iseconds)] Database backup completed: ${BACKUP_FILE}"

# Backup uploads volume if it exists and contains files
if [ -d "${UPLOADS_DIR}" ] && [ "$(ls -A "${UPLOADS_DIR}" 2>/dev/null)" ]; then
  echo "[$(date -Iseconds)] Starting uploads directory backup..."
  tar -czf "${UPLOADS_BACKUP_FILE}" -C "${UPLOADS_DIR}" .
  echo "[$(date -Iseconds)] Uploads backup completed: ${UPLOADS_BACKUP_FILE}"
else
  echo "[$(date -Iseconds)] Uploads directory is empty or not found; skipping tar."
fi

# Retention cleanup
echo "[$(date -Iseconds)] Cleaning database backups older than ${KEEP_DAYS} days..."
find "${BACKUP_DIR}" -type f -name "absensi_*.sql.gz" -mtime +"${KEEP_DAYS}" -exec rm -f {} \;
echo "[$(date -Iseconds)] Cleaning uploads backups older than ${KEEP_DAYS} days..."
find "${BACKUP_DIR}" -type f -name "absensi_uploads_*.tar.gz" -mtime +"${KEEP_DAYS}" -exec rm -f {} \;
echo "[$(date -Iseconds)] Retention cleanup finished."

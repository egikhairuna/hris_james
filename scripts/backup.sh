#!/bin/sh
set -e

# Encrypted Backup Script for Absensi PostgreSQL database and uploads volume
# Encrypts archives with OpenSSL AES-256-CBC PBKDF2 when BACKUP_ENCRYPTION_PASSPHRASE is set.

BACKUP_DIR="${BACKUP_DIR:-/backups}"
UPLOADS_DIR="${UPLOADS_DIR:-/data/uploads}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-30}"
TIMESTAMP=$(date +"%Y-%m-%d_%H%M%S")

mkdir -p "${BACKUP_DIR}"

if [ -n "${BACKUP_ENCRYPTION_PASSPHRASE:-}" ]; then
  BACKUP_FILE="${BACKUP_DIR}/absensi_${TIMESTAMP}.sql.gz.enc"
  UPLOADS_BACKUP_FILE="${BACKUP_DIR}/absensi_uploads_${TIMESTAMP}.tar.gz.enc"

  echo "[$(date -Iseconds)] Starting ENCRYPTED PostgreSQL database backup..."
  pg_dump -h "${PGHOST:-localhost}" \
          -p "${PGPORT:-5432}" \
          -U "${PGUSER:-absensi_user}" \
          -d "${PGDATABASE:-absensi_db}" \
          --no-owner \
          --clean \
          --if-exists \
    | gzip \
    | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_ENCRYPTION_PASSPHRASE -out "${BACKUP_FILE}"
  echo "[$(date -Iseconds)] Encrypted DB backup completed: ${BACKUP_FILE}"

  if [ -d "${UPLOADS_DIR}" ] && [ "$(ls -A "${UPLOADS_DIR}" 2>/dev/null)" ]; then
    echo "[$(date -Iseconds)] Starting ENCRYPTED uploads backup..."
    tar -czf - -C "${UPLOADS_DIR}" . \
      | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_ENCRYPTION_PASSPHRASE -out "${UPLOADS_BACKUP_FILE}"
    echo "[$(date -Iseconds)] Encrypted uploads backup completed: ${UPLOADS_BACKUP_FILE}"
  else
    echo "[$(date -Iseconds)] Uploads directory is empty or not found; skipping tar."
  fi
else
  BACKUP_FILE="${BACKUP_DIR}/absensi_${TIMESTAMP}.sql.gz"
  UPLOADS_BACKUP_FILE="${BACKUP_DIR}/absensi_uploads_${TIMESTAMP}.tar.gz"

  echo "[$(date -Iseconds)] WARNING: BACKUP_ENCRYPTION_PASSPHRASE not set; creating unencrypted backup."
  pg_dump -h "${PGHOST:-localhost}" \
          -p "${PGPORT:-5432}" \
          -U "${PGUSER:-absensi_user}" \
          -d "${PGDATABASE:-absensi_db}" \
          --no-owner \
          --clean \
          --if-exists | gzip > "${BACKUP_FILE}"
  echo "[$(date -Iseconds)] Database backup completed: ${BACKUP_FILE}"

  if [ -d "${UPLOADS_DIR}" ] && [ "$(ls -A "${UPLOADS_DIR}" 2>/dev/null)" ]; then
    tar -czf "${UPLOADS_BACKUP_FILE}" -C "${UPLOADS_DIR}" .
    echo "[$(date -Iseconds)] Uploads backup completed: ${UPLOADS_BACKUP_FILE}"
  fi
fi

# Retention cleanup
find "${BACKUP_DIR}" -type f \( -name "absensi_*.sql.gz" -o -name "absensi_*.sql.gz.enc" \) -mtime +"${KEEP_DAYS}" -exec rm -f {} \;
find "${BACKUP_DIR}" -type f \( -name "absensi_uploads_*.tar.gz" -o -name "absensi_uploads_*.tar.gz.enc" \) -mtime +"${KEEP_DAYS}" -exec rm -f {} \;
echo "[$(date -Iseconds)] Retention cleanup finished."

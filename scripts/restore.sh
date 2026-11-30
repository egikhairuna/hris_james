#!/bin/sh
set -e

# Restore script for Absensi PostgreSQL database and uploads volume
# Supports both plaintext (.sql.gz / .tar.gz) and OpenSSL encrypted (.enc) backups.
# Usage: sh scripts/restore.sh <backup_file.sql.gz[.enc]> [uploads_backup.tar.gz[.enc]]

if [ -z "$1" ]; then
  echo "Usage: $0 <path_to_backup_file.sql.gz[.enc]> [path_to_uploads_backup.tar.gz[.enc]]"
  exit 1
fi

BACKUP_FILE="$1"
UPLOADS_BACKUP="$2"
UPLOADS_DIR="${UPLOADS_DIR:-/data/uploads}"

if [ ! -f "${BACKUP_FILE}" ]; then
  echo "Error: Backup file not found: ${BACKUP_FILE}"
  exit 1
fi

echo "WARNING: Restoring will overwrite database '${PGDATABASE:-absensi_db}'."
case "${BACKUP_FILE}" in
  *.enc)
    if [ -z "${BACKUP_ENCRYPTION_PASSPHRASE:-}" ]; then
      echo "Error: BACKUP_ENCRYPTION_PASSPHRASE is required to decrypt ${BACKUP_FILE}"
      exit 1
    fi
    openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_PASSPHRASE -in "${BACKUP_FILE}" \
      | gunzip -c \
      | psql -h "${PGHOST:-localhost}" -p "${PGPORT:-5432}" -U "${PGUSER:-absensi_user}" -d "${PGDATABASE:-absensi_db}"
    ;;
  *)
    gunzip -c "${BACKUP_FILE}" \
      | psql -h "${PGHOST:-localhost}" -p "${PGPORT:-5432}" -U "${PGUSER:-absensi_user}" -d "${PGDATABASE:-absensi_db}"
    ;;
esac

echo "Database restore completed successfully."

if [ -n "${UPLOADS_BACKUP}" ] && [ -f "${UPLOADS_BACKUP}" ]; then
  mkdir -p "${UPLOADS_DIR}"
  case "${UPLOADS_BACKUP}" in
    *.enc)
      openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_PASSPHRASE -in "${UPLOADS_BACKUP}" \
        | tar -xzf - -C "${UPLOADS_DIR}"
      ;;
    *)
      tar -xzf "${UPLOADS_BACKUP}" -C "${UPLOADS_DIR}"
      ;;
  esac
  echo "Uploads volume restore completed successfully."
fi

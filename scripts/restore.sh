#!/bin/sh
set -e

# Restore script for Absensi PostgreSQL database and uploads volume
# Usage: ./restore.sh <path_to_backup_file.sql.gz> [path_to_uploads_backup.tar.gz]

if [ -z "$1" ]; then
  echo "Usage: $0 <path_to_backup_file.sql.gz> [path_to_uploads_backup.tar.gz]"
  exit 1
fi

BACKUP_FILE="$1"
UPLOADS_BACKUP="$2"
UPLOADS_DIR="${UPLOADS_DIR:-/data/uploads}"

if [ ! -f "${BACKUP_FILE}" ]; then
  echo "Error: Backup file not found: ${BACKUP_FILE}"
  exit 1
fi

echo "WARNING: Restoring will overwrite existing database data in '${PGDATABASE:-absensi_db}'."
echo "Restoring database from: ${BACKUP_FILE}"

gunzip -c "${BACKUP_FILE}" | psql -h "${PGHOST:-localhost}" \
                                 -p "${PGPORT:-5432}" \
                                 -U "${PGUSER:-absensi_user}" \
                                 -d "${PGDATABASE:-absensi_db}"

echo "Database restore completed successfully."

# Restore uploads if provided
if [ -n "${UPLOADS_BACKUP}" ] && [ -f "${UPLOADS_BACKUP}" ]; then
  echo "Restoring uploads volume to: ${UPLOADS_DIR}"
  mkdir -p "${UPLOADS_DIR}"
  tar -xzf "${UPLOADS_BACKUP}" -C "${UPLOADS_DIR}"
  echo "Uploads volume restore completed successfully."
fi

#!/bin/sh
set -e

# Restore script for Absensi PostgreSQL database
# Usage: ./restore.sh <path_to_backup_file.sql.gz>

if [ -z "$1" ]; then
  echo "Usage: $0 <path_to_backup_file.sql.gz>"
  exit 1
fi

BACKUP_FILE="$1"

if [ ! -f "${BACKUP_FILE}" ]; then
  echo "Error: Backup file not found: ${BACKUP_FILE}"
  exit 1
fi

echo "WARNING: Restoring will overwrite existing database data in '${PGDATABASE:-absensi_db}'."
echo "Restoring from: ${BACKUP_FILE}"

gunzip -c "${BACKUP_FILE}" | psql -h "${PGHOST:-localhost}" \
                                 -p "${PGPORT:-5432}" \
                                 -U "${PGUSER:-absensi_user}" \
                                 -d "${PGDATABASE:-absensi_db}"

echo "Database restore completed successfully."

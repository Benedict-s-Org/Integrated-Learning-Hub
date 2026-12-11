#!/usr/bin/env bash
# Restore a Learning Community voxel snapshot (PLAN 4.6 / D6).
#
# Usage: scripts/voxel-restore.sh <snapshot-dir>
#
# The snapshot must be a timestamped backup directory and a direct child of
# VOXEL_BACKUP_DIR, with a manifest whose hashes match the saved world and
# owners/ files. This script always takes a pre-restore safety backup of the
# live world before replacing it. If that safety backup fails, the live world
# is left unchanged and the script exits non-zero. There is no skip flag.
#
# Environment:
#   VOXEL_DATA_DIR     parent of the lc-mvp save (default ./data/worlds)
#   VOXEL_BACKUP_DIR   backup root (default <data parent>/backups/daily)
#   VOXEL_RESTORE_BIN  path to lc-voxel-server (default: search PATH)
#
# Stop the voxel server before restoring so it is not writing the save tree.

set -euo pipefail

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  echo "usage: voxel-restore.sh <snapshot-dir>" >&2
  exit 0
fi

if [[ $# -ne 1 || -z "${1}" ]]; then
  echo "usage: voxel-restore.sh <snapshot-dir>" >&2
  exit 2
fi

snapshot=$1

case "$snapshot" in
  -*)
    echo "refusing flag ${snapshot}; restore always takes a pre-restore backup" >&2
    exit 2
    ;;
  *".."*)
    echo "snapshot path must not contain .." >&2
    exit 2
    ;;
esac

if [[ -n "${VOXEL_RESTORE_BIN:-}" ]]; then
  bin=$VOXEL_RESTORE_BIN
elif command -v lc-voxel-server >/dev/null 2>&1; then
  bin=$(command -v lc-voxel-server)
else
  echo "lc-voxel-server not found. Build voxel-server and set VOXEL_RESTORE_BIN." >&2
  exit 127
fi

exec "$bin" --restore "$snapshot"

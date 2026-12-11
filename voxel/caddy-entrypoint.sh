#!/bin/sh
# Build VOXEL_ORIGIN_REGEXP from VOXEL_ALLOWED_ORIGINS, then start Caddy.
# Separators: comma or whitespace.
# http://localhost and https://localhost also match that host with any port.

set -eu

raw=${VOXEL_ALLOWED_ORIGINS:-https://learninghub.benedicttsang.uk}

set -f
old_ifs=$IFS
IFS=$(printf ',\n\t ')
# Intentional word-split of the allowlist.
set -- $raw
IFS=$old_ifs
set +f

alts=
for origin in "$@"; do
	if [ -z "$origin" ]; then
		continue
	fi
	if ! printf '%s' "$origin" | grep -Eq '^[A-Za-z][A-Za-z0-9+.-]*://[A-Za-z0-9._:-]+$'; then
		echo "caddy-entrypoint: refusing origin: $origin" >&2
		exit 1
	fi
	case "$origin" in
	http://localhost|https://localhost)
		piece="${origin}(:[0-9]+)?"
		;;
	*)
		piece=$(printf '%s' "$origin" | sed 's/[.+]/\\&/g')
		;;
	esac
	if [ -z "$alts" ]; then
		alts=$piece
	else
		alts="${alts}|${piece}"
	fi
done

if [ -z "$alts" ]; then
	echo "caddy-entrypoint: VOXEL_ALLOWED_ORIGINS is empty" >&2
	exit 1
fi

export VOXEL_ORIGIN_REGEXP="^(${alts})$"
echo "caddy-entrypoint: origin allowlist ${VOXEL_ORIGIN_REGEXP}"
exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile

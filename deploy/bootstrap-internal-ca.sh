#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
ENV_FILE="$ROOT_DIR/.env"
COMPOSE_FILE="$ROOT_DIR/compose.yaml"
DEST_DIR="$ROOT_DIR/data/host-control"
DEST="$DEST_DIR/caddy-root.crt"
PROJECT=cloudmeet
CONTAINER_ROOT=/data/caddy/pki/authorities/local/root.crt
PROSODY_STORAGE_DIR="$ROOT_DIR/data/jitsi/storage/prosody"

for required in "$ENV_FILE" "$COMPOSE_FILE"; do
  if [[ ! -f "$required" ]]; then
    echo "Required file not found: $required" >&2
    exit 1
  fi
done

if [[ -e "$DEST" || -L "$DEST" ]]; then
  echo "Refusing to overwrite existing CA file: $DEST" >&2
  exit 1
fi

mkdir -p -- "$DEST_DIR"
chmod 0750 -- "$DEST_DIR"

compose=(docker compose --project-name "$PROJECT" --env-file "$ENV_FILE" -f "$COMPOSE_FILE")
mkdir -p -- "$PROSODY_STORAGE_DIR"
chown 1000:1000 -- "$PROSODY_STORAGE_DIR"
"${compose[@]}" up -d cloudmeet-gateway

temporary=$(mktemp "$DEST_DIR/.caddy-root.XXXXXX")
cleanup() { rm -f -- "$temporary"; }
trap cleanup EXIT

deadline=$((SECONDS + 60))
while (( SECONDS < deadline )); do
  if timeout 5 "${compose[@]}" exec -T cloudmeet-gateway cat "$CONTAINER_ROOT" >"$temporary" 2>/dev/null \
      && openssl x509 -noout -in "$temporary" >/dev/null 2>&1; then
    chmod 0644 -- "$temporary"
    # Hard-link creation is atomic and fails rather than replacing a concurrent file.
    if ! ln -- "$temporary" "$DEST"; then
      echo "Refusing to overwrite a CA file created concurrently: $DEST" >&2
      exit 1
    fi
    rm -f -- "$temporary"
    trap - EXIT
    break
  fi
  sleep 2
done

if [[ ! -f "$DEST" ]]; then
  echo "Timed out waiting for a valid Caddy internal root certificate; remaining services were not started." >&2
  exit 1
fi

openssl x509 -noout -in "$DEST" >/dev/null
"${compose[@]}" up -d
echo "Caddy public root certificate installed; all Compose services started."

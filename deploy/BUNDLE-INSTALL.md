# CloudMeet deployment bundle installation

This bundle contains the Compose file, public Caddy TLS templates, image references, checksums, and client installers. Publishing this bundle does not install or start services on a server.

## Prepare the target host

- Install Docker Engine with the Docker Compose v2 plugin.
- Create a new, empty instance directory and extract the bundle there. For upgrades, back up the existing instance and follow its established upgrade procedure; do not replace its `.env` or data directories with this example.
- Use the bundled `Caddyfile`, already rendered for the deployment's public HTTPS origin.
- Copy `default.env.example` to `.env` and set `PUBLIC_URL` to the public HTTPS origin, `MEDIA_HOST` to the host's reachable public IPv4, and `MEDIA_PORT` to the allowed UDP port (default `10000`). Replace every example secret with a distinct cryptographically random value. Keep `.env` private and outside version control.
- For private CA mode, distribute and trust the generated root certificate according to the organization's device policy. Do not expose private keys or runtime secrets in this bundle.
- Configure the required Jigasi XMPP credentials and Bailian Beijing ASR key/Workspace ID in `.env`. ASR defaults to enabled; missing or invalid provider settings fail closed and do not fall back to Google. The minutes-generation Bailian key remains API-only.
- The Jigasi SIP telephony gateway (phone dial-in / dial-out) is disabled by default (`JIGASI_SIP_ENABLED=false`) and needs no SIP account. To enable it, set `JIGASI_SIP_ENABLED=true` and fill in `JIGASI_SIP_USER`, `JIGASI_SIP_PASSWORD` and `JIGASI_SIP_SERVER`.
- Jigasi stores final TXT/JSON transcripts under `data/jigasi/transcripts`; keep this directory on restricted persistent storage. Raw audio recording is disabled. Ensure backup/snapshot retention for this directory is no longer than seven days; the Jigasi cleanup service deletes transcript directories after their seven-day expiry.

## Verify and start

1. Verify the extracted files with `sha256sum -c SHA256SUMS`.
2. Confirm registry access for online bundles. For offline bundles, load the included image archives as described in `README.md` before starting Compose.
3. Check rendered configuration with `docker compose --env-file .env -f compose.yaml config --quiet`.
4. For a new instance, run `./bootstrap-internal-ca.sh`. It starts only Gateway first, exports and validates Caddy's public internal root certificate to the Prosody read-only trust mount, then starts the full Compose project. The CA private key remains in Caddy's persistent data volume; TLS peer verification remains enabled.
5. The bootstrap refuses to overwrite an existing root file. If it fails, inspect the Gateway logs and preserve its data volume; do not create a substitute certificate or disable verification. For a deliberate recovery, first inspect the instance and only remove/replace the CA file under an approved recovery procedure.
6. Inspect service health and logs, then verify HTTPS, certificate trust, sign-in, and meeting media in both directions from an external client.

The manual `docker compose --env-file .env -f compose.yaml up -d` command is only for recovery/operation after `data/host-control/caddy-root.crt` has been established. Do not use it as the initial start command.

Never place production credentials in this example, in a release asset, or in source control. Keep database volumes and application state on persistent storage. Do not remove volumes during routine upgrades.

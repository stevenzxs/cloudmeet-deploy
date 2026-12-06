# CloudMeet deployment bundle installation

This bundle contains the Compose file, public Caddy TLS templates, image references, checksums, and client installers. Publishing this bundle does not install or start services on a server.

## Prepare the target host

- Install Docker Engine with the Docker Compose v2 plugin.
- Create a new, empty instance directory and extract the bundle there. For upgrades, back up the existing instance and follow its established upgrade procedure; do not replace its `.env` or data directories with this example.
- Select exactly one Caddy template: `Caddyfile.public-acme` for a publicly trusted certificate, or `Caddyfile.private-ca` for private CA mode. Copy the selected file to `config/Caddyfile`.
- Copy `default.env.example` to `.env` and set `PUBLIC_URL` to the public HTTPS origin, `MEDIA_HOST` to the host's reachable public IPv4, and `MEDIA_PORT` to the allowed UDP port (default `10000`). Replace every example secret with a distinct cryptographically random value. Keep `.env` private and outside version control.
- For private CA mode, distribute and trust the generated root certificate according to the organization's device policy. Do not expose private keys or runtime secrets in this bundle.

## Verify and start

1. Verify the extracted files with `sha256sum -c SHA256SUMS`.
2. Confirm registry access for online bundles. For offline bundles, load the included image archives as described in `README.md` before starting Compose.
3. Check rendered configuration with `docker compose --env-file .env -f compose.yaml config --quiet`.
4. Start services with `docker compose --env-file .env -f compose.yaml up -d`.
5. Inspect service health and logs, then verify HTTPS, certificate trust, sign-in, and meeting media in both directions from an external client.

Never place production credentials in this example, in a release asset, or in source control. Keep database volumes and application state on persistent storage. Do not remove volumes during routine upgrades.

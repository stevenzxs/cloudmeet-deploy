# Caddy Internal CA Bootstrap Design

## Intent

Make first-time CloudMeet deployment bundles start reliably while preserving Prosody's strict TLS peer verification to the root CA created by Caddy's `tls internal` issuer.

## Goals

- Break the startup dependency cycle: Compose currently requires `data/host-control/caddy-root.crt` before it can create any service, but Caddy must start first to create its internal root certificate.
- Start only Gateway first, export only the public root certificate from its persistent Caddy data volume, then start the remaining seven services.
- Fail closed if the root certificate cannot be found or validated; do not disable TLS verification, fabricate a certificate, or expose the CA private key.
- Cover bundle assembly and installation instructions with regression tests.

## Non-goals

- Do not alter the external HTTPS certificate tooling, Caddy trust roots, or internal CA lifecycle/rotation.
- Do not clean or replace Docker volumes, publish/deploy automatically, or start services on a remote host.
- Do not change existing-instance upgrade behavior.

## Constraints

- Internal endpoint remains `https://cloudmeet-gateway:9443` with Caddy `tls internal`.
- Prosody continues to use `client_https_ssl.verify = "peer"` and the read-only `CLOUDMEET_HOST_CONTROL_CA` file.
- Caddy's persistent `caddy-data` volume remains the source of its internal CA (`pki/authorities/local/root.crt`).
- Public bundle contains scripts and instructions only, never generated CA material or secrets.

## Approaches

1. **Two-stage bootstrap (recommended):** Start `cloudmeet-gateway` alone; copy the public root certificate from the mounted `caddy-data` volume into the instance bind-mount path; verify it is a PEM certificate; then start all services. This preserves the existing PKI and strict verification.
2. Pre-provision a separate CA and configure Caddy and Prosody with it. Rejected because it changes the existing `tls internal` model and adds private-key provisioning and rotation concerns.
3. Disable certificate verification or make the mount optional. Rejected because it weakens the authenticated internal host-control channel.

## Design

Add a small, reviewed first-install bootstrap script to the bundle. It uses the named Compose project and persistent volume, refuses to overwrite an existing root file, starts only `cloudmeet-gateway`, waits for Caddy's local root certificate with a bounded timeout, copies the public certificate into `data/host-control/caddy-root.crt` with restrictive directory/file permissions, validates PEM parsing, and finally starts the complete Compose project. If any step fails, it exits non-zero and does not remove volumes or weaken verification. Installation documentation directs new installs through this script; it retains the plain Compose command as an advanced/recovery operation only after the CA file exists.

## Verification

Tests assert the script is staged in the release bundle and checks Gateway-first ordering, correct persistent-volume source and destination, bounded readiness, PEM validation, fail-closed behavior, and final full Compose startup. A local disposable Compose integration test (where Docker is available) verifies generated root export without contacting or changing any server. Existing bundle tests and `docker compose config --quiet` remain required.

## Builder decisions

- Exact script interface and shell style should follow current `deploy/` conventions.
- No remote deployment or release publication is included in implementation approval; those remain separately gated actions.

# Caddy Internal CA Bootstrap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make first-time deployment bootstrap Caddy's internal public CA before Prosody starts, preserving strict peer verification.

**Architecture:** Add a guarded bootstrap script staged in every deployment bundle. It starts Gateway alone, copies Caddy's generated public root from its named persistent volume to the existing read-only Prosody mount source, validates the PEM, then starts the complete Compose project. No CA private key is copied or bundled.

**Tech Stack:** Bash, Docker Compose v2, Node.js `node:test`, GitHub Actions bundle assembly.

**Spec:** `docs/superpowers/specs/2026-12-07-caddy-internal-ca-bootstrap-design.md`

## Global Constraints

- Keep Caddy `tls internal` and Prosody strict TLS peer verification.
- Never put generated CA material, secrets, or private keys in the bundle.
- Never delete/prune volumes or overwrite existing CA files.
- Do not deploy remotely or publish a release as part of implementation.

## Review Focus

- Existing root file or non-empty destination: bootstrap refuses overwrite; test pre-existing file.
- Caddy readiness timeout or missing root: fail non-zero before starting Prosody; test bounded wait and error path.
- Invalid PEM: fail before full Compose startup; test validation ordering.
- Wrong persistent-volume path: test exact named volume source and root path.
- Release omission: test workflow staging/checksum includes the bootstrap script.

---

### Task 1: Add failing bootstrap contract tests

**Files:**
- Modify: `deploy/release-bundle.test.cjs`
- Modify: `deploy/release-bundle-workflow.test.cjs`

**Interfaces:** Assert source script and release staging contract; tests inspect named commands and safety checks.

- [ ] Add tests for Gateway-only start, bounded root discovery, PEM validation, no-overwrite, final full startup, and error exit before remaining services.
- [ ] Add workflow assertion that `deploy/bootstrap-internal-ca.sh` is copied into staging before checksum collection.
- [ ] Run focused tests and confirm they fail because the script/staging are absent.

### Task 2: Implement the bootstrap script and stage it in bundles

**Files:**
- Create: `deploy/bootstrap-internal-ca.sh`
- Modify: `.github/workflows/release-deployment-bundle.yml`

**Interfaces:** `bash bootstrap-internal-ca.sh`; run from the extracted/installed bundle root. Uses `.env`, `compose.yaml`, Compose project `cloudmeet`, and volume `cloudmeet_caddy-data`.

- [ ] Implement strict shell mode, validate required files, reject existing destination, create `data/host-control` with mode `0750`, start only `cloudmeet-gateway`, poll `docker compose ... cp cloudmeet-gateway:/data/caddy/pki/authorities/local/root.crt -` for up to 60 seconds, and fail clearly on timeout.
- [ ] Validate extracted output with `openssl x509 -noout -in`; only then install as mode `0644` without overwriting. Start remaining/full services with Compose after successful validation.
- [ ] Stage the script into `staging/` before bundle file inventory and SHA256SUMS generation; preserve executable mode in the tar archive if current archive logic requires explicit handling.
- [ ] Run focused tests and shell syntax validation.

### Task 3: Update installation guide and user-facing bundle guidance

**Files:**
- Modify: `deploy/BUNDLE-INSTALL.md`
- Modify: `deploy/release-bundle.cjs` if generated README needs to point to bootstrap.
- Test: `deploy/release-bundle.test.cjs`

**Interfaces:** New-install instructions invoke `./bootstrap-internal-ca.sh` after env/image preparation; manual full `up -d` requires the CA file to already exist.

- [ ] Document that the script exports only Caddy's public root CA; private key remains in the persistent Caddy data volume and Prosody verification stays enabled.
- [ ] Clarify rerun behavior: existing CA destination causes a safe refusal; do not overwrite or reset volumes.
- [ ] Add/adjust assertion that bundle quick-start points to `INSTALL.md` bootstrap instructions.
- [ ] Run focused documentation contract tests.

### Task 4: Full verification and review

**Files:**
- Test: `deploy/*.test.cjs`
- Verify: workflow YAML, bundle checksums, Compose validation.

- [ ] Run `node --test deploy/*.test.cjs`.
- [ ] Parse workflow YAML and run Compose config validation with example env.
- [ ] Verify archive staging includes executable bootstrap script covered by SHA256SUMS.
- [ ] Review diff to confirm no remote commands, release dispatch, CA/private key material, cleanup, or unrelated edits.

## Release/deployment handoff

After implementation and verification, report the fix and ask separately before dispatching a new bundle release. Do not continue deployment automatically; the existing server has staged bundle 0.0.9, which lacks this fix.

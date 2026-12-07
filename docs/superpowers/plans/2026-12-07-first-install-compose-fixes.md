# First-install Compose fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prevent future CloudMeet bundles from failing because Prosody storage is root-owned or the app-web nginx `api` upstream cannot resolve.

**Architecture:** Keep API DNS compatibility in `deploy/compose.yaml`; initialize Prosody storage ownership in the first-install bootstrap before any service starts. Add executable bundle assertions in the release assembly workflow so missing alias or ownership preparation prevents publication.

**Tech Stack:** Docker Compose YAML, GitHub Actions YAML, Node.js bundle assembly validation.

**Spec:** `docs/superpowers/specs/2026-12-07-first-install-compose-fixes-design.md`

## Global Constraints

- Use `deploy/compose.yaml` as the only Compose source for bundle assembly.
- First-install bootstrap must create Prosody storage and set uid/gid `1000:1000` before starting Gateway or Prosody.
- API service must expose network alias `api` on network `meet`.
- Do not modify/release app-web image or change remote deployment state.

## Review Focus

- **Prosody directory initialization:** bootstrap must create and chown the host bind path before services start; assert in workflow validation.
- **API DNS compatibility:** rendered `cloudmeet-api` must expose `api` under `meet` aliases; assert in workflow validation.
- **Bundle environment compatibility:** existing sample environment must still render and pass `docker compose config --quiet`.

---

### Task 1: Fix Compose source and enforce bundle invariants

**Files:**
- Modify: `deploy/compose.yaml`
- Modify: `deploy/bootstrap-internal-ca.sh`
- Modify: `deploy/release-bundle.cjs`
- Test: `deploy/release-bundle.test.cjs`
- Modify: `.github/workflows/release-deployment-bundle.yml`
- Test: `deploy/release-bundle-workflow.test.cjs`

**Interfaces:**
- Consumes: `buildComposeBundle(...)` output as the finalized Compose string.
- Produces: Bundle assembly fails if Prosody storage initialization or API alias is missing.

- [ ] **Step 1: Add API alias and initialize Prosody storage ownership**

  Under `cloudmeet-api.networks.meet`, set `aliases: [api]`. In `deploy/bootstrap-internal-ca.sh`, define `PROSODY_STORAGE_DIR="$ROOT_DIR/data/jitsi/storage/prosody"`, then `mkdir -p` it and `chown 1000:1000` before any Compose service start. Docker Compose schema does not support bind uid/gid options.

- [ ] **Step 2: Add regression assertions in bundle assembly workflow**

  Implement `assertFirstInstallComposeContracts(compose, bootstrap)` in `deploy/release-bundle.cjs`, asserting API alias `api` and that bootstrap creates/chowns Prosody storage before `up -d cloudmeet-prosody` and full Compose startup. Call it immediately after `buildComposeBundle(...)` in workflow assembly. Add tests for valid contracts and for each missing invariant.

- [ ] **Step 3: Validate rendered Compose and workflow syntax**

  Run the repository's bundle tests and render a bundle with sample images/secrets; `docker compose ... config --quiet` must pass with the rendered API alias. Verify bootstrap ownership commands precede service startup and validate workflow syntax.

- [ ] **Step 4: Review the diff**

  Confirm only the Compose source and bundle assembly regression validation changed, with no public URL, image digest, or secret changes.

# Jitsi Web Transcription Config Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist the production Jitsi Web transcription enablement in the source deployment bundle so it survives future redeployments.

**Architecture:** Add `deploy/jitsi-web/custom-config.js`, bind-mount it read-only at `/config/custom-config.js`, and copy it into each generated bundle. Extend the existing Node test suite to assert the config content, exact Compose mount behavior, and workflow packaging.

**Tech Stack:** Docker Compose YAML, Jitsi custom config JavaScript, Node.js built-in test runner, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-12-jitsi-web-transcription-config-design.md`

## Global Constraints

- Set only `transcription.enabled: true`, preserving existing Jitsi defaults.
- Keep existing Compose service names and image references unchanged.
- Do not deploy or alter yt-149 as part of this local synchronization.
- Do not modify secrets or generated runtime config.
- Missing config asset must fail clearly rather than silently creating an empty host directory.

## Review Focus

- Missing custom-config asset must be rejected by Compose/bundle validation rather than silently mounted as a directory — assert `create_host_path: false` and workflow copy path.
- Existing Jitsi transcription defaults must remain intact — assert the config merges `config.transcription` and changes only `enabled`.
- Both online and offline bundles share the same Compose and config asset — assert workflow copies the config outside mode-specific branches.
- Compose source and generated deployment bundle paths must remain aligned — assert the mount target and staged destination in focused tests.
- No service/image contract changes — preserve and run the full existing deployment test suite.

---

### Task 1: Version and package the Jitsi Web custom config

**Files:**
- Create: `deploy/jitsi-web/custom-config.js`
- Modify: `deploy/compose.yaml:79`
- Modify: `.github/workflows/release-deployment-bundle.yml` bundle assembly step
- Test: `deploy/release-bundle.test.cjs`
- Test: `deploy/release-deployment-bundle-workflow.test.cjs`

**Interfaces:**
- Consumes: Existing Compose bind mount `./data/jitsi/web:/config` and image startup append mechanism.
- Produces: Source asset `deploy/jitsi-web/custom-config.js`, mounted to `/config/custom-config.js` and copied to `staging/jitsi-web/custom-config.js`.

- [ ] **Step 1: Write focused failing tests** asserting the custom config merges existing transcription settings and only enables transcription; Compose mounts the file read-only with `create_host_path: false`; workflow copies that file to the matching staged path.
- [ ] **Step 2: Run focused tests to verify failure**

Run: `node --test deploy/release-bundle.test.cjs deploy/release-deployment-bundle-workflow.test.cjs`
Expected: FAIL because the config asset and mount/copy wiring do not exist yet.

- [ ] **Step 3: Add the minimal custom config and Compose mount**

Create `deploy/jitsi-web/custom-config.js` with a `config.transcription` merge that preserves existing properties and sets only `enabled: true`. Add a Compose long-syntax bind mount from `./jitsi-web/custom-config.js` to `/config/custom-config.js`, read-only and with `create_host_path: false`.

- [ ] **Step 4: Include the config in generated deployment bundles**

In the common bundle assembly step, create `staging/jitsi-web` and copy `deploy/jitsi-web/custom-config.js` to `staging/jitsi-web/custom-config.js` before `docker compose config` and archive creation.

- [ ] **Step 5: Run focused tests to verify pass**

Run: `node --test deploy/release-bundle.test.cjs deploy/release-deployment-bundle-workflow.test.cjs`
Expected: PASS with all focused assertions green.

- [ ] **Step 6: Run the complete deployment test suite**

Run: `node --test deploy/*.test.cjs`
Expected: PASS with zero failures.

- [ ] **Step 7: Review the final diff and status**

Run: `git diff --check; git status --short; git diff -- deploy/compose.yaml deploy/jitsi-web/custom-config.js .github/workflows/release-deployment-bundle.yml deploy/release-bundle.test.cjs deploy/release-deployment-bundle-workflow.test.cjs`
Expected: no whitespace errors; only the planned files plus the already-created spec and plan are changed; no deploy or remote action occurs.

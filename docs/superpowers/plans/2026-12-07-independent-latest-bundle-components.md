# Independent Latest Bundle Components Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build each deployment bundle from the latest formal release of each of seven service images and two client installers, and show exactly what was selected.

**Architecture:** Resolve service releases independently using their configured source repositories; use release-published immutable image references except Prosody, whose latest stable GHCR version tag supplies its digest. Resolve APK/MSI independently from their latest formal client releases. Store selection metadata in the bundle manifest and workflow summary, and fail closed on missing/invalid data.

**Tech Stack:** GitHub Actions YAML, Bash/jq, Python 3, Node.js (`node:test`), Docker Buildx, Markdown.

**Spec:** `docs/superpowers/specs/2026-12-07-independent-latest-bundle-components-design.md`

## Global Constraints

- Do not require all components to come from one coordinated deployment batch.
- Use the latest formal release independently for each component.
- Pin images to immutable digests and verify the requested architecture.
- Prosody uses its latest formal numeric GHCR tag and package `created_at` because no formal GitHub Release exists.
- Missing or invalid release metadata fails the bundle; never use stale fallback versions.
- Keep online/offline semantics, existing inputs, bundle naming, and explicit publication/deployment approvals unchanged.
- Do not modify upstream repositories, publish a release, deploy, or change a server.

## Review Focus

- Missing/malformed image reference in a formal service Release must fail; test invalid digest and wrong repository per service metadata parsing.
- Releases API pagination or ordering must not silently select a stale release; test sorting formal releases by `published_at` and filtering draft/prerelease.
- GHCR returns multiple tags on a package version: select the latest stable numeric tag by package version creation time and use that version's digest; test newer nonnumeric tags are ignored.
- Client release with zero or multiple expected assets must fail; test `.apk`/`.msi` exact-one behavior.
- Digest exists but lacks selected architecture; test platform validation fails without falling back.

---

### Task 1: Independent release resolution and image/client inventory

**Files:**
- Modify: `.github/workflows/release-deployment-bundle.yml`
- Modify: `deploy/release-bundle.cjs`
- Test: `deploy/release-bundle-workflow.test.cjs`
- Test: `deploy/release-bundle.test.cjs`

**Interfaces:**
- Consumes: `SOURCE_REPOSITORIES`, `SERVICES`, existing `selectFormalRelease`, `selectClientAsset`, and `validateDigestPlatform` helpers.
- Produces: a per-component inventory at `staging/component-releases.json` with service `{repository, tag, published_at, url, digest, reference}` and client `{repository, tag, published_at, url, asset}` records; service identity values populate `staging/service-images.json`.

- [ ] **Step 1: Write tests for independent formal release selection**

  Add unit tests proving each service's release metadata is independent of any deployment batch mapping; formal release selection sorts by `published_at` and excludes drafts/prereleases; service reference parsing accepts only the expected GHCR repository plus a valid SHA-256 digest; missing reference fails. Add cases for six GitHub Release services and the separate Prosody GHCR source. Keep client exact-one expected asset checks for APK/MSI.

- [ ] **Step 2: Run focused tests and confirm failure**

  Run: `node --test deploy/release-bundle.test.cjs deploy/release-bundle-workflow.test.cjs`
  Expected: FAIL because the independent metadata extraction/selection contract is not implemented.

- [ ] **Step 3: Implement service identity extraction helpers**

  In `deploy/release-bundle.cjs`, add helpers to extract a documented immutable image reference from each formal release body, verify it starts with `serviceImageRepository(service) + '@sha256:'`, and return the digest/reference plus release metadata. Reject absent or ambiguous references. Reuse the existing exact-one client asset selector.

- [ ] **Step 4: Change workflow resolution from batch mapping to per-repository releases**

  Replace the `DEPLOYMENT_REPOSITORY`/`images.json`/build-evidence selection block in `.github/workflows/release-deployment-bundle.yml`. For each of gateway, app-web, API, web, Jicofo, and JVB, query the repository in `SOURCE_REPOSITORIES`, select its latest formal release by publication time, extract/validate its immutable image reference, and save release metadata. For Prosody, select the newest stable numeric GHCR tag and retain `created_at` plus digest. For Android and Electron, select each latest formal release and exactly one expected installer asset. Write all nine identities to `staging/component-releases.json` and service image identities to `staging/service-images.json`.

- [ ] **Step 5: Test latest formal release and failure-closed behavior**

  Run: `node --test deploy/release-bundle.test.cjs deploy/release-bundle-workflow.test.cjs`
  Expected: PASS, including release ordering, malformed/missing digest, wrong repository, and missing/ambiguous APK/MSI cases.

### Task 2: Package provenance, selected-image display, and help documentation

**Files:**
- Modify: `.github/workflows/release-deployment-bundle.yml`
- Modify: `deploy/release-bundle.cjs`
- Modify: `deploy/release-bundle.test.cjs`
- Modify: `skills/cloudmeet-deploy-help/SKILL.md`

**Interfaces:**
- Consumes: `staging/component-releases.json` from Task 1 and verified `staging/service-images.json`.
- Produces: `manifest.components` preserving all nine selected component records; a GitHub Actions step summary listing service image references/digests and publication times, plus client versions/times/assets.

- [ ] **Step 1: Test manifest component provenance**

  Extend manifest tests to assert `manifest.components` retains service Release URL/tag/publication time/digest and client Release URL/tag/publication time/asset filename. Ensure no client binary contents or secrets enter metadata.

- [ ] **Step 2: Run focused test and confirm failure**

  Run: `node --test deploy/release-bundle.test.cjs`
  Expected: FAIL because manifest does not yet include selected component provenance.

- [ ] **Step 3: Store component inventory in manifest and bundle**

  Update `buildManifest()`/workflow assembly to include the validated component inventory in `manifest.json`; ensure this file remains included before checksum generation. Produce a readable summary using the same inventory, not a second resolution path.

- [ ] **Step 4: Add GitHub Actions summary and help instructions**

  Append a Markdown table to `$GITHUB_STEP_SUMMARY`: component, selected version/tag, publication/creation time, image reference (including `@sha256:...`) or installer asset, and source Release URL. Update `skills/cloudmeet-deploy-help/SKILL.md` to explain independent selection, Prosody GHCR exception, fail-closed behavior, and that summaries show the actual chosen digest and timestamp; preserve release/deployment approval wording.

- [ ] **Step 5: Verify focused tests and documentation contract**

  Run: `node --test deploy/*.test.cjs`
  Expected: all deployment bundle tests pass, including an assertion that skill docs describe independent component selection and the displayed image/time information.

### Task 3: End-to-end workflow and Compose validation

**Files:**
- Test: `deploy/release-bundle-workflow.test.cjs`
- Verify: `.github/workflows/release-deployment-bundle.yml`
- Verify: `deploy/compose.yaml`

**Interfaces:**
- Consumes: component inventory, image identities, Compose renderer, and bundle assembly from Tasks 1–2.
- Produces: verified workflow syntax and online/offline Compose outputs using selected independent identities.

- [ ] **Step 1: Add workflow source-selection contract tests**

  Assert the workflow no longer downloads/reads a deployment-batch `images.json` to choose service digests; it iterates all seven image services independently, resolves both clients independently, validates requested architecture, and writes the inventory and summary.

- [ ] **Step 2: Run full automated suite**

  Run: `node --test deploy/*.test.cjs`
  Expected: all tests pass with 0 failures.

- [ ] **Step 3: Validate workflow syntax and Compose rendering**

  Validate GitHub Actions YAML using the repository's available YAML/workflow checker. Render representative online and offline Compose bundles with deterministic test images; run `docker compose ... config --quiet` for each and verify online images are digest-pinned while offline images use local architecture tags.

- [ ] **Step 4: Review final diff and scope**

  Run: `git diff --check` and inspect `git diff --stat` plus full diff. Confirm no workflow was dispatched, no release published, no server changed, and no upstream repository modified.

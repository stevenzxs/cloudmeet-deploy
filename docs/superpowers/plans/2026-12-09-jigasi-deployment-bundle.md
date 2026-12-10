# Jigasi Deployment Bundle Integration Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the provider-capable CloudMeet Jigasi release to Compose and the online/offline deployment bundle with safe runtime configuration.

**Architecture:** Treat `stevenzxs/cloudmeet-jigasi` as the source of truth for Jigasi releases and GHCR image. Extend the existing service image contract from seven to eight services so bundle assembly selects the latest formal release, verifies immutable digest/platform, pins online references, and archives the exact selected image offline. Compose passes XMPP/SIP and Bailian ASR runtime values only to Jigasi and mounts a dedicated seven-day transcript volume; API minutes configuration remains API-only.

**Tech Stack:** Docker Compose, Node.js release-bundle tooling/tests, GitHub Actions, GHCR multi-platform manifests, `.env` runtime configuration.

**Spec:** `docs/superpowers/specs/2026-12-09-jigasi-compose-bundle-design.md`; ASR/persistence implementation: `D:\code\jitsi\ui\docs\superpowers\plans\2026-12-09-bailian-jigasi-asr.md`.

## Global Constraints

- Jigasi image source/release owner: `stevenzxs/cloudmeet-jigasi`; image `ghcr.io/stevenzxs/cloudmeet-jigasi`.
- Bundle selects the latest formal Jigasi release and uses its immutable image digest.
- Online and offline bundles include Jigasi; offline image selection must match the Compose image environment exactly.
- ASR enable defaults to `true`; missing provider settings/key/Workspace ID must fail closed, never fall back to Google.
- Pass ASR key and Workspace ID only to Jigasi. Bailian minutes key/endpoint/model remain only on `cloudmeet-api`.
- Beijing streaming model: `qwen-audio-3.0-asr-flash-streaming`; endpoint is derived/configured for Beijing Workspace ID.
- Persist TXT/JSON under a dedicated volume for seven days after meeting end; do not persist audio. Jigasi image must provide the cleaner from the Jigasi ASR plan.
- Runtime secrets are supplied via target `.env`, never checked in or baked into images.
- Do not commit, publish, or deploy.

## Review Focus

- Bundle source-release key, service name, GHCR repository and `IMAGE_JIGASI` must be consistent; test generated image identity and env name.
- Jigasi release may lack a formal release or immutable GHCR reference; assembly must fail rather than silently use `latest`; test missing/ambiguous release image refs.
- Selected digest may lack requested `linux/amd64` or `linux/arm64`; platform validation must fail; test both architectures.
- Offline archive count/tags and Compose references must include exactly one Jigasi image; test omission/extra/mismatched archive cases.
- ASR secret leakage across services: assert Jigasi-only key/Workspace wiring and ensure API/Prosody never receive ASR key; test service-scoped environment.

---

### Task 1: Extend formal bundle service/image contract

**Files:**
- Modify: `deploy/release-bundle.cjs`
- Modify: `deploy/release-bundle.test.cjs`

**Interfaces:**
- `SERVICES` becomes `['gateway','app-web','api','web','prosody','jicofo','jvb','jigasi']`.
- `SOURCE_REPOSITORIES.jigasi` is `stevenzxs/cloudmeet-jigasi`.
- Existing `serviceImageRepository`, `imageReferenceFromRelease`, `buildImageEnvironment`, `resolveComposeImages`, `buildComposeBundle`, and `validateBundleLayout` continue to derive all eight service contracts from `SERVICES`.

- [ ] **Step 1: Write failing tests** for Jigasi source mapping, required immutable image identity, generated online `IMAGE_JIGASI`, offline local image tag/archive, and rejection of missing Jigasi archive/reference.
- [ ] **Step 2: Run focused node tests to verify RED**.
- [ ] **Step 3: Add Jigasi to `SERVICES` and `SOURCE_REPOSITORIES`**; update error text and expected service/archive counts to be derived from the service list rather than hard-coded seven.
- [ ] **Step 4: Run focused and full `node --test deploy/release-bundle.test.cjs`**; expected all pass and online/offline fixtures include Jigasi.

### Task 2: Extend workflow release selection and image acquisition

**Files:**
- Modify: `.github/workflows/release-deployment-bundle.yml`
- Modify: `.github/workflows` validation tests or add `deploy/release-deployment-bundle-workflow.test.cjs`

**Interfaces:**
- Workflow service list must exactly equal `release-bundle.cjs` `SERVICES`.
- Jigasi release record has the same fields as other release-published services: component, repository, tag, published time, URL, digest, immutable reference, platform set.

- [ ] **Step 1: Add a workflow contract assertion/test** that the Python service list, generated image-reference/archive lists, docker-load list, and JavaScript source list all contain Jigasi and are identical.
- [ ] **Step 2: Run the assertion to verify RED** against the current seven-service workflow list.
- [ ] **Step 3: Add Jigasi to release lookup and digest/platform validation**; use repository mapping from `SOURCE_REPOSITORIES`, not a second divergent hard-coded source.
- [ ] **Step 4: Ensure offline pull/tag/save loops include Jigasi through the shared service inventory** and online env generation emits digest-pinned `IMAGE_JIGASI`.
- [ ] **Step 5: Validate workflow YAML and run bundle tests**; test or inspect both amd64 and arm64 selection paths without publishing.
- [ ] **Step 6: Replace every hard-coded seven-service array/list** in workflow assembly, `image-references.json`, archive validation, and offline `docker load` with the canonical eight-service list; retain PostgreSQL as the separate database image.

### Task 3: Add Jigasi Compose service and runtime configuration

**Files:**
- Modify: `deploy/compose.yaml`
- Modify: `deploy/bundle.env.example`
- Modify: `deploy/release-bundle.test.cjs`
- Modify: `deploy/BUNDLE-INSTALL.md`
- Modify: `deploy/bootstrap-internal-ca.sh` if it prepares per-service persistent directories/ownership

**Interfaces:**
- Compose `cloudmeet-jigasi.image` consumes `${IMAGE_JIGASI:?required}`.
- Service joins `meet`, waits for Prosody/Jicofo as supported by Compose health/dependency contracts, and uses `meet.jitsi`, `auth.meet.jitsi`, `internal-muc.meet.jitsi`, and configured brewery room consistent with existing Jicofo/Prosody settings.
- Env names must match the actual Jigasi Docker templates from the Jigasi ASR plan: `JIGASI_XMPP_PASSWORD`, SIP settings as required by the image, `JIGASI_BAILIAN_ASR_ENABLED=true`, `JIGASI_BAILIAN_API_KEY`, Workspace ID, model and Beijing endpoint.
- Mount a dedicated transcript host directory to the exact output directory configured by the Jigasi image; do not mount an audio directory.

- [ ] **Step 1: Inspect released Jigasi image Docker templates and Task 3 retention output**; record exact required XMPP/SIP and transcript-volume paths. Do not invent env names.
- [ ] **Step 2: Write failing Compose contract tests** checking required image, network/dependencies, default-true ASR flag, Jigasi-only ASR secret/Workspace, model/endpoint defaults, dedicated transcript volume and no audio mount; verify API/Prosody sections do not contain ASR credentials.
- [ ] **Step 3: Run tests to verify RED**.
- [ ] **Step 4: Add service and blank/explicit `.env` example values**; mark required secrets without real values and ensure examples never expose a secret.
- [ ] **Step 5: Update install guidance** for required SIP/XMPP values, ASR credential setup, transcript volume permissions/backup expiry and seven-day cleanup; state missing ASR credentials prevent provider use and no Google fallback is allowed.
- [ ] **Step 6: Run node tests and `docker compose --env-file deploy/bundle.env.example -f deploy/compose.yaml config --quiet`** using safe sample values for required Compose variables; assert rendered environment scoping without printing secrets.

### Task 4: Full bundle verification and handoff

**Files:**
- Modify: release-bundle tests/fixtures only if verification reveals missing contract coverage.

**Interfaces:**
- Requires a formal Jigasi release from `stevenzxs/cloudmeet-jigasi` containing the immutable GHCR reference for real assembly; do not fabricate or publish one in this task.

- [ ] **Step 1: Run full deployment bundle unit/contract tests and Compose rendering**.
- [ ] **Step 2: Validate a fixture online and offline bundle** with eight service images plus PostgreSQL, ensuring exact image reference/archive parity.
- [ ] **Step 3: Run `git diff --check`, inspect status/diff, and verify no secrets entered tracked files**.
- [ ] **Step 4: Record readiness and blockers**: latest formal Jigasi release availability, supported architecture, provider implementation/image release dependency, data-policy approval, and no publish/deploy performed.

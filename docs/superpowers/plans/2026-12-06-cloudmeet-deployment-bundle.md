# CloudMeet Deployment Bundle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a separately versioned `cloudmeet-deploy` release workflow that assembles one online/offline deployment bundle for one architecture from each upstream project's latest formal release without rebuilding upstream projects.

**Architecture:** A Node.js allocator under `deploy/` advances the deployment bundle SemVer ledger. A new manually dispatched GitHub Actions workflow resolves each source independently, validates/downloads release assets and GHCR images, packages only the selected architecture/mode, validates checksums and contents, and publishes one Release. Focused Node tests validate allocator and packaging/resolution behavior; the help skill documents invocation and operational boundaries.

**Tech Stack:** GitHub Actions YAML, Node.js built-ins, GitHub CLI (`gh`), Docker CLI/Buildx, GNU tar/checksum tools, existing Compose configuration.

**Spec:** `docs/superpowers/specs/2026-12-06-deployment-bundle-design.md`

## Global Constraints

- Each run selects exactly one `architecture` (`amd64` or `arm64`) and one `mode` (`online` or `offline`).
- Resolve latest formal releases independently; do not align source versions or trigger upstream builds.
- Prosody is resolved from its latest formal published GHCR image because its current workflow does not publish a GitHub Release.
- Offline includes the seven service images and pinned PostgreSQL image for the selected architecture; online includes references only.
- Include the latest Android APK and Electron MSI in every mode/architecture bundle; these are client attachments, not server runtime dependencies.
- Keep instance secrets, signing materials, database contents, and private keys out of the release.
- New release/version logic lives under `deploy/`; new skill is `skills/cloudmeet-deploy-help/SKILL.md`.
- Do not modify or invoke existing service/client build workflows as part of deployment-bundle creation.

## Review Focus

- Missing, draft-only, prerelease-only, or malformed upstream Releases must fail before publishing.
- Missing/ambiguous client/service assets or malformed checksum metadata must fail without selecting an arbitrary file.
- Private/inaccessible GHCR packages or missing target-architecture manifests must fail clearly; never fall back to another tag or architecture.
- Offline archives must include every Compose image, including pinned PostgreSQL, and load tags must match the generated Compose environment.
- Failed/concurrent ledger updates must not overwrite `main`, reuse a version, or publish a partial bundle.

---

## File map

- Create `deploy/version-ledger.json`: independent deployment-bundle SemVer and last allocation metadata.
- Create `deploy/version-ledger.cjs`: validate/advance ledger atomically and emit allocation JSON, following the API allocator's CLI style.
- Create `deploy/version-ledger.test.cjs`: allocator schema, validation, increment, concurrency/lock and failure tests.
- Create `deploy/release-bundle.cjs`: testable pure/helper logic for input validation, release selection, required asset selection, manifest generation, output layout checks, and checksums; workflow invokes explicit subcommands.
- Create `deploy/release-bundle.test.cjs`: fixture-driven tests for resolver metadata/asset contracts, online/offline layouts, architecture filtering, and failure cases.
- Create `.github/workflows/release-deployment-bundle.yml`: one-combination dispatch, serialized allocation, source acquisition, assembly, validation and publication.
- Create `skills/cloudmeet-deploy-help/SKILL.md`: trigger and operational instructions, package contents, GHCR access prerequisites, verification and no-deploy boundary.
- Modify only if needed: `README.md` to link the new workflow/skill and clarify the new bundle release path without rewriting historical guidance.
- Package inputs are the existing `config/docker-compose.yml` and an explicit allowlist of required public Caddy/config templates; package path is normalized to `compose.yaml` without relocating the tracked source file.

## Task 1: Deployment-bundle version ledger

**Files:**
- Create: `deploy/version-ledger.json`
- Create: `deploy/version-ledger.cjs`
- Test: `deploy/version-ledger.test.cjs`

**Interfaces:**
- Produces `allocateNextVersion({ ledgerPath, runId, now? }) -> Promise<{ version, ledger }>` and CLI `node deploy/version-ledger.cjs --ledger=PATH --run-id=ID --output=PATH`.

- [ ] **Step 1: Write failing allocator tests** for schema rejection, numeric SemVer increment, max component overflow, run metadata, concurrent allocation serialization, and malformed JSON.
- [ ] **Step 2: Run `node --test deploy/version-ledger.test.cjs`** and confirm tests fail because allocator files do not exist.
- [ ] **Step 3: Implement allocator and initialize ledger at `0.0.0`**; use exclusive lock creation, stale-lock recovery after five minutes, atomic temp-file rename, schema version `1`, and record `runId` plus ISO `allocatedAt`.
- [ ] **Step 4: Run `node --test deploy/version-ledger.test.cjs`**; require all tests pass and verify CLI emits JSON to the requested output path.
- [ ] **Step 5: Commit** as `feat: add deployment bundle version ledger`.

## Task 2: Release-resolution and bundle assembly contracts

**Files:**
- Create: `deploy/release-bundle.cjs`
- Test: `deploy/release-bundle.test.cjs`

**Interfaces:**
- Produces helper functions consumed by the workflow: `validateSelection({ architecture, mode })`, `selectFormalRelease(releases)`, `selectRequiredAssets({ repository, release, assetContract })`, `buildManifest(input)`, and `validateBundleLayout({ root, architecture, mode, expectedServices })`.
- Release data is supplied from `gh api` JSON rather than making network calls inside testable helpers.

- [ ] **Step 1: Write tests** for allowed/rejected architecture and mode values; latest non-draft/non-prerelease selection; no fallback when no formal release exists; exact-one asset matching; per-repository independent versions; Prosody image identity; and Android/MSI client assets.
- [ ] **Step 2: Add mode/layout tests** proving Online rejects any `images/*.tar`, Offline requires gateway/app-web/api/web/prosody/jicofo/jvb plus postgres archives, service references cover all seven `IMAGE_*` values, client artifacts exist in both modes, and architecture is recorded.
- [ ] **Step 3: Run `node --test deploy/release-bundle.test.cjs`** and confirm expected failures.
- [ ] **Step 4: Implement pure helpers** with no upstream dispatch/build calls; reject ambiguous assets and missing release/image/architecture metadata. Generate deterministic JSON and SHA256 manifest data.
- [ ] **Step 5: Run `node --test deploy/release-bundle.test.cjs`** and require all contract tests pass.
- [ ] **Step 6: Commit** as `feat: define deployment bundle release contracts`.

## Task 3: Selected-combination release workflow

**Files:**
- Create: `.github/workflows/release-deployment-bundle.yml`
- Modify if needed: `deploy/release-bundle.cjs` and tests for workflow-called helper commands.

**Interfaces:**
- Dispatch inputs: required choice `architecture: amd64|arm64`; required choice `mode: online|offline`.
- Uses Task 1 allocator and Task 2 release/assembly contract.
- Source repository map: API, App Web, Gateway, Jicofo, JVB, Prosody, Web, Electron, Android. Confirm repository slugs and exact asset contracts from the source workflows before hard-coding.

- [ ] **Step 1: Add static workflow-contract tests** asserting one architecture/mode per run, workflow concurrency, read access to upstream contents/packages, write only for this repo's version commit and Release, and absence of upstream workflow dispatch/build actions.
- [ ] **Step 2: Run the workflow-contract tests** and confirm they fail before workflow exists.
- [ ] **Step 3: Implement allocate job** on `main` using checkout depth sufficient for safe push; allocate and commit the ledger; if push is not fast-forward, stop without publication. Serialize through a fixed workflow concurrency group.
- [ ] **Step 4: Implement resolve/download job** querying each formal Release independently via `gh api`, ignoring drafts/prereleases; resolve Prosody latest formal image tag/digest separately. Select exact assets according to verified contracts, validate checksums, and fail on missing/ambiguous assets.
- [ ] **Step 5: Implement image preparation** for all seven service references using release-corresponding image tags and immutable digests. Verify selected architecture availability. Online writes digest references only. Offline pulls the selected platform for all seven plus the pinned PostgreSQL digest and saves exactly eight Docker archives with deterministic local tags.
- [ ] **Step 6: Implement assembly** from allowlisted config templates. Emit `compose.yaml`, mode-specific README, `manifest.json`, `IMAGE-REFERENCES`, clients, offline images only when requested, and `SHA256SUMS`. Do not copy `.env`, instance data, credentials, or unrelated `config/` files.
- [ ] **Step 7: Validate before publication** with helper tests/commands: run `docker compose config` using generated safe sample values where possible; verify package path layout, image counts/tags/platform, client assets, and checksums. Upload a workflow artifact only as an intermediate if needed.
- [ ] **Step 8: Publish one Release** in `stevenzxs/cloudemeet-deploy` (confirm actual canonical repo slug with `gh repo view` during implementation), attaching the archive and checksum/manifest as appropriate. Release notes state bundle version, architecture, mode, independent source versions and `NOT_DEPLOYED`; never call an upstream build workflow.
- [ ] **Step 9: Run static verification**: strict YAML parse, `actionlint`, all `node --test deploy/*.test.cjs`, and offline/online assembly fixture tests. No workflow dispatch during implementation verification.
- [ ] **Step 10: Commit** as `feat: publish selectable deployment bundles`.

## Task 4: User-facing skill and repository guidance

**Files:**
- Create: `skills/cloudmeet-deploy-help/SKILL.md`
- Modify: `README.md` only to add a concise link/description if consistent with current governance text.

**Interfaces:**
- Skill must explicitly route package-build requests to `release-deployment-bundle.yml`; separate server/client build skills remain separate and are not prerequisites.

- [ ] **Step 1: Write skill contract checks** for triggers, architecture/mode selection, independent latest release semantics, Prosody GHCR exception, PostgreSQL in Offline, package access prerequisites, verification evidence, and deployment authorization boundary.
- [ ] **Step 2: Run skill contract tests** and confirm failures before writing the skill.
- [ ] **Step 3: Write the skill** including the exact run inputs, outputs, failure behavior, and that deployment requires a separate explicit request.
- [ ] **Step 4: Run skill tests and full relevant test suite**; check Markdown links and workflow names resolve.
- [ ] **Step 5: Commit** as `docs: add cloudmeet deployment bundle help skill`.

## Self-review

- **Spec coverage:** selected architecture/mode, independent latest formal release selection, Prosody GHCR exception, seven service images, PostgreSQL, two clients, online/offline contents, independent bundle version, new workflow, checksums, package access and skill are assigned to Tasks 1–4.
- **Step clarity:** each implementation step names a file/action and a checkable test or command. Source slugs and asset naming are explicitly verified against existing repository workflows before encoding.
- **Interfaces:** Task 1 exposes allocator API; Task 2 exposes pure contract helpers; Task 3 consumes both; Task 4 documents the workflow interface.
- **Review Focus coverage:** selection/release absence and ambiguity are tested in Task 2; private access/platform failures in Task 3; offline completeness and ledger concurrency in Tasks 1–3.
- **Proportion:** tasks group cohesive ledger, contract, workflow, and documentation deliverables with independent test gates.

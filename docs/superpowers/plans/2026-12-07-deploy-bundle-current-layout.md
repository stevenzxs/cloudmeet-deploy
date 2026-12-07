# Current-Layout Deployment Bundle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore deployment-bundle publishing on the cleaned repository layout and make each bundle use the operator-provided HTTPS origin and media IPv4.

**Architecture:** Treat `deploy/compose.yaml` and `deploy/Caddyfile` as the only surviving runtime templates. Validate origin and media inputs before bundle version allocation, render them only into staging outputs, and preserve existing image-resolution, checksum, and publication contracts.

**Tech Stack:** GitHub Actions workflow_dispatch, Node.js built-in test runner, existing `deploy/release-bundle.cjs` helpers, YAML and Caddyfile templates.

**Spec:** `docs/superpowers/specs/2026-12-07-deploy-bundle-current-layout-design.md`

## Global Constraints

- Do not restore deleted `config/` or `deploy/skills/` files.
- Workflow inputs are HTTPS origin, reachable media IPv4, architecture (`amd64` or `arm64`), and mode (`online` or `offline`).
- Invalid or missing deployment inputs must fail before bundle version allocation and publication.
- Bundle generation must not modify tracked templates with deployment-specific values.
- Publishing a bundle is not deployment; no SSH/server mutation is part of this plan.
- Runtime secrets must not be requested, committed, or printed.

## Review Focus

- URL with a path, credentials, query, or non-HTTPS scheme — validation must reject it before allocation; test in Task 1.
- Invalid IPv4, IPv6, or hostname passed as media address — validation must reject it before allocation; test in Task 1.
- Valid non-default domain/IP — generated Compose, Caddyfile, and safe env example must all agree and contain no old literals; test in Task 2.
- Removed source files or unexpected template contracts — assembly must fail clearly before publication; test in Task 2.
- PostgreSQL reference mismatch — generated online/offline bundles must use expected immutable or local image reference; test in Task 2.

---

### Task 1: Validate required deployment-specific release inputs

**Files:**
- Modify: `deploy/release-bundle.cjs`
- Test: `deploy/release-bundle.test.cjs`
- Modify: `.github/workflows/release-deployment-bundle.yml`
- Test: `deploy/release-bundle-workflow.test.cjs`

**Interfaces:**
- Produce `validateDeploymentConfig({ publicUrl, mediaHost }) -> { publicUrl, hostname, mediaHost }`.
- `publicUrl` must be an HTTPS origin with hostname and no credentials, path beyond `/`, query, or fragment. `mediaHost` must be a valid IPv4 address.
- Workflow dispatch adds required `public_url` and `media_host` inputs. An early validation job/step must run before the version-ledger allocation job can mutate the ledger.

- [ ] **Step 1: Write failing unit tests** for valid HTTPS origin/IPv4 and rejection of missing values, HTTP, URL paths, credentials, query/fragment, malformed IPv4, IPv6, and hostname media values.
- [ ] **Step 2: Run `node --test deploy/release-bundle.test.cjs`** and confirm the new tests fail because the validator is not implemented.
- [ ] **Step 3: Implement `validateDeploymentConfig`** using Node built-ins only; normalize only the URL trailing slash and preserve the supplied hostname/IP.
- [ ] **Step 4: Add failing workflow tests** asserting required inputs are declared and validation gates ledger allocation.
- [ ] **Step 5: Implement workflow input declarations and pre-allocation validation gate.** Ensure invalid inputs cannot run the allocator job.
- [ ] **Step 6: Run `node --test deploy/release-bundle.test.cjs deploy/release-bundle-workflow.test.cjs`**; expect all tests pass.

### Task 2: Generate bundle from surviving templates and render deployment values

**Files:**
- Modify: `deploy/compose.yaml`
- Modify: `deploy/Caddyfile`
- Modify: `deploy/release-bundle.cjs`
- Modify: `.github/workflows/release-deployment-bundle.yml`
- Test: `deploy/release-bundle.test.cjs`
- Test: `deploy/release-bundle-workflow.test.cjs`

**Interfaces:**
- Extend `buildComposeBundle({ compose, images, architecture, mode, publicUrl, mediaHost })` to return rendered `compose`, `env`, `references`, and `serviceReferences`.
- The Compose template uses `${PUBLIC_URL:?required}`, `${MEDIA_HOST:?required}`, and `${IMAGE_API_POSTGRES:?required}`; service image placeholders remain unchanged.
- Bundle environment generation adds the validated `PUBLIC_URL` and `MEDIA_HOST` alongside image references and safe secret placeholders.

- [ ] **Step 1: Write failing assembly tests** that load `deploy/compose.yaml` and assert the generated sample origin/IP are rendered in Compose and env, no old domain/IP remains, and PostgreSQL receives immutable online/local offline references.
- [ ] **Step 2: Run `node --test deploy/release-bundle.test.cjs`** and confirm failures against the old hard-coded templates/generator.
- [ ] **Step 3: Parameterize `deploy/compose.yaml` and PostgreSQL image** using the exact variables in the interface.
- [ ] **Step 4: Update `deploy/Caddyfile` to use a stable substitution token** for the site hostname instead of the checked-in production hostname; keep routing/security behavior unchanged.
- [ ] **Step 5: Implement bundle rendering** for Compose and Caddy hostname, generate the environment values from validated inputs, and retain bundle image resolution and Caddy mount normalization.
- [ ] **Step 6: Update assembly workflow** to read only `deploy/compose.yaml`, copy `deploy/Caddyfile`, render using validated workflow inputs, and stop referencing deleted `config/` files.
- [ ] **Step 7: Add workflow contract tests** proving no `config/` source path remains, required surviving files are used, and failed rendering blocks Release publication.
- [ ] **Step 8: Run `node --test deploy/release-bundle.test.cjs deploy/release-bundle-workflow.test.cjs`**; expect all tests pass.

### Task 3: Align deployment skill copies and full regression suite

**Files:**
- Modify: `skills/cloudmeet-deploy-help/SKILL.md`
- Modify: `C:\Users\ZL\.config\opencode\skills\cloudmeet-deploy-help\SKILL.md`
- Modify: `deploy/release-bundle-skill.test.cjs`

**Interfaces:**
- Skill instructions must require `public_url`, `media_host`, `architecture`, and `mode` before preparing a release; point to `deploy/compose.yaml` and `deploy/Caddyfile` only.
- Skill must explicitly prohibit dispatching/publishing until the user provides required values and explicitly authorizes release; bundle publication never authorizes deployment.
- Repository/global skill copies must have identical content.

- [ ] **Step 1: Update skill contract tests** to assert current source paths, four required inputs, URL/IP validation, no hard-coded target values, publish authorization boundary, and separate deployment confirmation.
- [ ] **Step 2: Run `node --test deploy/release-bundle-skill.test.cjs`** and confirm the updated assertions fail before skill edits.
- [ ] **Step 3: Update repository skill** with cleaned-layout prepare/build/release instructions, precise input collection and validation, safe rendering, release verification, and existing online/offline plus deployment approval boundaries.
- [ ] **Step 4: Copy the exact repository skill content to the global installed skill path** and verify byte-for-byte equality; do not alter unrelated global skill files.
- [ ] **Step 5: Run `node --test deploy/*.test.cjs`**; expect all tests pass and no test reads deleted paths.
- [ ] **Step 6: Review `git diff --check` and the full diff**, verifying no production secrets or obsolete source paths were introduced. Do not commit, push, or dispatch a release as part of implementation unless separately requested.

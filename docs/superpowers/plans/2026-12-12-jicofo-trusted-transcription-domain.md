# Jicofo Trusted Transcription Domain Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the production Jicofo trusted-domain fix in the local deployment bundle source.

**Architecture:** Pass both trusted domains through Jicofo's supported `JICOFO_TRUSTED_DOMAINS` environment variable in the deployment Compose template. Extend the existing deployment bundle test to pin the exact setting.

**Tech Stack:** Docker Compose YAML; Node.js assertion-based test (`node:test`).

**Spec:** `docs/superpowers/specs/2026-12-12-jicofo-trusted-transcription-domain-design.md`

## Global Constraints

- Trust `hidden.meet.jitsi` and `auth.meet.jitsi`; do not remove the existing domain.
- Do not deploy or change production as part of this local synchronization.
- Do not modify secrets or unrelated service settings.

## Review Focus

- Domain omission or spelling/order drift: test asserts the exact comma-separated value.
- Wrong configuration surface: test asserts `JICOFO_TRUSTED_DOMAINS`, not a generated config or a similarly named variable.
- Unintended scope expansion: inspect the final diff; only the Jicofo Compose setting and its focused test should change (plus this plan/spec).

---

### Task 1: Persist Jicofo trusted domains in deployment source

**Files:**
- Modify: `deploy/compose.yaml` (Jicofo environment)
- Modify: `deploy/release-bundle.test.cjs` (Jicofo Compose assertions)

**Interfaces:**
- Consumes: Jicofo image support for `JICOFO_TRUSTED_DOMAINS`.
- Produces: deployment template value `hidden.meet.jitsi,auth.meet.jitsi` and a regression assertion for it.

- [ ] **Step 1: Add a focused regression assertion**

In the existing Jicofo Compose test, assert the service block contains `JICOFO_TRUSTED_DOMAINS: hidden.meet.jitsi,auth.meet.jitsi`.

- [ ] **Step 2: Run the focused test and confirm it fails before the template change**

Run: `node --test deploy/release-bundle.test.cjs`
Expected: fail because the Compose source does not yet contain `JICOFO_TRUSTED_DOMAINS`.

- [ ] **Step 3: Add the supported environment setting**

Add `JICOFO_TRUSTED_DOMAINS: hidden.meet.jitsi,auth.meet.jitsi` under `cloudmeet-jicofo.environment` in `deploy/compose.yaml`, keeping all existing values unchanged.

- [ ] **Step 4: Run deployment bundle tests**

Run: `node --test deploy/release-bundle.test.cjs`
Expected: all tests pass.

- [ ] **Step 5: Review the scoped diff**

Run: `git diff --check` and `git diff -- deploy/compose.yaml deploy/release-bundle.test.cjs`
Expected: no whitespace errors; only the intended environment setting and focused assertion appear.

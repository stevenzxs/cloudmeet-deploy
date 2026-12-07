# CloudMeet Deploy Test Skill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a reusable CloudMeet post-deployment test skill for web-client and server functionality.

**Architecture:** Add one standalone OpenCode-compatible `SKILL.md` under the repository's existing `skills/` structure. The skill stages read-only SSH preflight, browser web workflow validation, then signaling/media checks and produces an evidence-based status report.

**Tech Stack:** Markdown skill file; `ssh-mcp-server`; available browser automation tools where configured.

**Spec:** `docs/superpowers/specs/2026-12-07-cloudmeet-deploy-test-design.md`

## Global Constraints

- Test only CloudMeet web client and server; exclude Electron and Android.
- Connect to servers only through `ssh-mcp-server`, using a user-specified SSH profile.
- Default to read-only testing. Any remediation or state-changing operation requires separate explicit authorization.
- Never expose credentials or secrets.
- Mark external-client media acceptance unverified unless a real external client completes bidirectional audio/video.

## Review Focus

- Missing/ambiguous SSH profile or host: must stop before remote commands; verify in the SSH tool.
- Limited browser/test-account access: report affected web checks as unverified, not passed.
- A requested check appears to need mutation: stop and ask for separate authorization before it.
- Containers are running but components are disconnected: do not infer functionality from process state; inspect signaling evidence.
- Media path is only server-side inspected: do not claim end-to-end media acceptance.

---

### Task 1: Add the CloudMeet deployment test skill

**Files:**
- Create: `skills/cloudmeet-deploy-test/SKILL.md`
- Reference: `skills/cloudmeet-deploy-help/SKILL.md` for existing repository terminology and deployment topology.

**Interfaces:**
- Consumes: user-provided target, SSH profile, and any required browser/test-account access.
- Produces: staged test workflow and a report with `通过 / 失败 / 未验证`, evidence, impact, and next step.

- [ ] **Step 1: Draft skill metadata and trigger description**

Name the skill `cloudmeet-deploy-test`; description should trigger for testing/validating an already deployed CloudMeet site, meeting flow, or server functionality, including when the user does not say “skill”. Explicitly state web + server scope and Electron/Android exclusions.

- [ ] **Step 2: Document safe target selection and SSH preflight**

Require a named SSH profile or ask for it; call `ssh_monitor` with `action: "test"` first, then use only `ssh-mcp-server` for remote commands. On a non-ready connection, stop and report the state. Read deployment path/project from user input or read-only server evidence; do not guess.

- [ ] **Step 3: Document phased checks and report rules**

Include read-only container/health/restart inspection; HTTPS, certificate, web/API reachability; Prosody-Jicofo-JVB signaling; UDP media-listener check; browser tests for page load and meeting create/join/host-auth flows when access is available. Mark unavailable checks unverified. State that real external-client bidirectional media is required for full media acceptance.

- [ ] **Step 4: Document authorization boundary**

State that test authorization does not authorize config/data changes, restart/recreate/upgrade, cleanup, or remediation. For such findings, report evidence and proposed minimal action, then request separate explicit approval. Keep test data scoped and avoid exposing secrets.

- [ ] **Step 5: Validate the skill file**

Run a frontmatter/structure check and manually verify every Global Constraint and Review Focus condition is represented in the skill. Confirm only the intended new skill file is added beyond the approved design and plan documents.

Expected: valid YAML frontmatter with required `name` and `description`, clear phased workflow, correct SSH tool boundary, scope exclusions, and explicit read-only authorization rules.

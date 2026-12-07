---
name: cloudmeet-deploy-test
description: Use whenever the user asks to test, verify, validate, or diagnose a deployed CloudMeet instance, meeting flow, web client, or server functionality. Covers the browser-based web client and CloudMeet server only; explicitly excludes Electron and Android clients. Connect to remote hosts only through ssh-mcp-server and run staged, evidence-based acceptance checks.
---

# CloudMeet Deployment Test

Test an already deployed CloudMeet web client and its server-side services in stages. The purpose is to establish what works, what fails, and what remains unverified—not to silently repair or change the deployment.

## Scope

- In scope: browser-based CloudMeet web client and server services supporting it.
- Out of scope: Electron/Windows desktop client and Android client.
- Do not treat a running container, a successful homepage response, or a listening media port alone as proof that meetings work end to end.

## Safety and access

1. Establish the target host and SSH profile from the user's request or ask for the missing value. Do not guess a host or profile, or switch profiles after a connection failure.
2. Before any remote command on a host not yet checked in this task, call `ssh_monitor` with `action: "test"` using the named `ssh-mcp-server` profile. If the state is not `ready`, stop and report it. Use `ssh-mcp-server` for all remote SSH operations; do not fall back to a local SSH client or another profile.
3. Use read-only checks by default. Testing authorization does not authorize configuration or data changes, cleanup, restarts/recreates, upgrades, deployments, or remediation. If a test appears to require one of these, stop before that operation, report the evidence and proposed minimal action, and request separate explicit authorization.
4. Never request or print passwords, private keys, JWTs, API tokens, or secret environment values. When inspecting configuration, show only relevant non-secret names/statuses and redact values.
5. Determine the Compose project, instance directory, service names, and public URL from the user's inputs or read-only server evidence. If multiple candidates remain ambiguous, ask instead of choosing.
6. Avoid creating persistent test users, rooms, or data without explicit approval. Prefer a user-provided disposable test account and a uniquely named test room; clean up only if cleanup is explicitly authorized. Never record meeting tokens in the report.

## Phase 1 — Read-only server preflight

Run the minimum checks needed to identify the deployment and its current health. Respect host-specific commands and existing Compose paths discovered from labels or user input; do not assume a fixed directory.

- Record host identity, Compose project/config path, requested site origin, and observation time without exposing secrets.
- Inspect Compose service/container state, health, restart counts, image references, and recent relevant error logs.
- Check Prosody health and whether Jicofo and JVB have successfully connected/authenticated and joined their expected MUC/brewery components. A log excerpt showing historical failures is not enough; check for a later successful connection.
- Check the web page and applicable API/health endpoints over the intended origin. Verify the HTTPS certificate hostname and chain when the endpoint is reachable.
- Check whether the configured JVB media UDP port is listening and whether the expected host/network mapping is present. A listener proves only server-side readiness, not external reachability or media flow.
- Do not print `.env`, rendered Compose secrets, authorization headers, or unredacted credentials while gathering evidence.

If server preflight reveals a blocker, continue only with non-invasive checks that remain meaningful; identify dependent checks as blocked or unverified rather than attempting a fix.

## Phase 2 — Browser web-client checks

Use the available browser automation tool for the public web app, not a source-code-only inference. If browser automation is unavailable, the site is inaccessible, or valid test access is unavailable, mark the affected checks `未验证` and state the missing condition.

When access is available, verify and record observable evidence for:

1. The public meeting page loads without a fatal browser error and serves the expected CloudMeet UI.
2. A disposable test meeting can be opened or created using the supported web flow.
3. A second browser context/user can join the same meeting, where a second test identity is available.
4. The host identity/authentication path succeeds with an authorized test account and valid meeting. For a failure, correlate the browser-visible result with relevant server/API/Prosody logs; do not infer the cause solely from a generic UI message.
5. Basic in-meeting web controls render and respond where safely testable (for example, join/leave and available audio/video controls). Do not claim audio/video media is flowing just because a control toggles.

Do not bypass authentication, forge or expose JWTs, weaken validation, or use production users' credentials. A meeting-specific token, host secret, or expiry value is sensitive: inspect only through a safe application path and report validity/status, never the value.

## Phase 3 — Signaling and media evidence

- Correlate the test attempt time and test room identifier with web/API, Prosody, Jicofo, and JVB logs, redacting JIDs or identifiers if they are sensitive in the deployment context.
- Verify that the web client reached the signaling path, host authentication was accepted or rejected for a specific evidenced reason, and Jicofo selected/observed a bridge when those events are expected.
- Report server-side bridge status and UDP listener/mapping separately from actual media acceptance.
- Mark end-to-end media `未验证` unless real external browser clients joined and exchanged bidirectional audio/video in a non-P2P path. Do not claim media acceptance based on container health, an open UDP socket, or a single client.
- If one participant or a real external test client is unavailable, say exactly which media direction/path was not tested.

## Diagnosis

For each failure, give the exact observed evidence and the narrowest supported explanation. Distinguish confirmed root cause from plausible causes. For a host-authentication error, trace the request from browser/web app to the relevant API or token validation and then the Prosody/Jicofo side as applicable; compare issuer/audience/expiry/role expectations without revealing token or secret contents. Check clock skew and meeting validity only with safe metadata. Do not change secrets or configuration as a diagnostic shortcut.

## Report format

Return a concise report with these sections:

1. **Target and scope** — host/profile, instance/project, public origin, observation time; state “Web + server only; Electron and Android excluded”.
2. **Summary** — overall result and whether the test is complete or partial.
3. **Results by phase** — for every check use `通过`, `失败`, `未验证`, or `受阻`; include evidence and impact. Do not convert missing evidence into a pass.
4. **Host-authentication findings** — if relevant, identify the validated failing boundary and likely cause; otherwise state not exercised. Never include token/secret values.
5. **Media acceptance** — explicitly separate server readiness from external end-to-end media acceptance.
6. **Recommended next step** — propose the smallest next diagnostic or remediation action. Ask separately before any state-changing action.

Do not report a clean bill of health if any critical web, host-authentication, signaling, or media acceptance area is unverified. State limitations plainly.

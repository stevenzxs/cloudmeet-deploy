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
2. The CloudMeet login page at `/cm/login` loads and matches the expected login experience. Check the page title and visible identity, the expected form fields and primary actions, labels/help/error text where present, and links/navigation. Record missing, duplicated, malformed, or misleading elements as findings rather than assuming the route is correct because it returned HTTP 200.
3. Check login-flow completeness without authenticating: verify required static assets load, browser console/page errors are captured, and the login-related endpoint is reachable or returns the expected unauthenticated response. Do not send credentials, submit the form, or interpret an expected unauthenticated `401`/`403` as a defect. If endpoint expectations cannot be established safely, mark that part `未验证`.
4. A disposable test meeting can be opened or created using the supported web flow.
5. A second browser context/user can join the same meeting, where a second test identity is available.
6. The host identity/authentication path succeeds with an authorized test account and valid meeting. For a failure, correlate the browser-visible result with relevant server/API/Prosody logs; do not infer the cause solely from a generic UI message.
7. Basic in-meeting web controls render and respond where safely testable (for example, join/leave and available audio/video controls). Do not claim audio/video media is flowing just because a control toggles.

Do not bypass authentication, forge or expose JWTs, weaken validation, or use production users' credentials. A meeting-specific token, host secret, or expiry value is sensitive: inspect only through a safe application path and report validity/status, never the value.

For the login-page check, treat correctness and completeness as distinct: correctness means the expected login page and behavior are presented without fatal UI or resource errors; completeness means all expected fields, actions, guidance, and navigation are present and usable. Compare expectations against observable product behavior or supplied requirements; do not invent an expected design or disclose implementation secrets. A real successful login is a separate check and remains `未验证` unless an authorized test account is explicitly provided.

## Phase 3 — Signaling and media evidence

- Correlate the test attempt time and test room identifier with web/API, Prosody, Jicofo, and JVB logs, redacting JIDs or identifiers if they are sensitive in the deployment context.
- Verify that the web client reached the signaling path, host authentication was accepted or rejected for a specific evidenced reason, and Jicofo selected/observed a bridge when those events are expected.
- Report server-side bridge status and UDP listener/mapping separately from actual media acceptance.
- Mark end-to-end media `未验证` unless real external browser clients joined and exchanged bidirectional audio/video in a non-P2P path. Do not claim media acceptance based on container health, an open UDP socket, or a single client.
- If one participant or a real external test client is unavailable, say exactly which media direction/path was not tested.

## Diagnosis

For each failure, give the exact observed evidence and the narrowest supported explanation. Distinguish confirmed root cause from plausible causes. For a host-authentication error, trace the request from browser/web app to the relevant API or token validation and then the Prosody/Jicofo side as applicable; compare issuer/audience/expiry/role expectations without revealing token or secret contents. Check clock skew and meeting validity only with safe metadata. Do not change secrets or configuration as a diagnostic shortcut.

## Report format

Use this fixed, itemized format instead of a narrative summary. Keep the precondition concise and put the actual observations in test-result rows.

```markdown
前置条件：<目标 IP/域名已部署 CloudMeet；记录 SSH profile、实例路径、Compose project、测试时间>
测试范围：网页客户端 + 服务端（不包括 Electron 和 Android）

测试内容：部署功能验收

| 测试目标 | 测试结果 |
|---|---|
| 容器状态 | `cloudmeet-gateway`：运行中；`cloudmeet-app-web`：运行中；`cloudmeet-api`：运行中；`cloudmeet-api-postgres`：运行中（healthy）；`cloudmeet-web`：运行中；`cloudmeet-prosody`：运行中；`cloudmeet-jicofo`：运行中；`cloudmeet-jvb`：运行中。**汇总：8/8 个容器运行。** |
| Prosody 健康检查 | 通过 — `/health` 返回 `OK`。 |
| HTTPS/TLS | 通过 — 首页 HTTP 状态 `200`；证书域名和证书链校验成功。 |
| `/cm/login` 页面正确性与完整性 | 未验证 — <页面标题/身份、登录字段和操作、提示文案/导航、静态资源、控制台错误及未认证接口响应的逐项证据；未提交凭据>。 |
| 登录成功流程 | 未验证 — 未提供授权测试账号；未提交登录。 |
| 网页会议/主持人验证 | 未验证 — 尚未使用授权测试身份实际创建/加入会议。 |
| 媒体端到端 | 未验证 — 未完成两个外部浏览器客户端双向音视频测试。 |

注意项：<只列有证据的错误/风险；没有则写“未发现阻断项”>
下一步：<具体、最小的下一步；若需任何状态变更，先单独请求授权>
```

List all discovered containers separately in the container-status row (or in one sub-row per container if the report format supports nested rows), then state the aggregate count. Example:

```text
测试目标：容器状态
测试结果：
- cloudmeet-gateway-1：运行中
- cloudmeet-app-web-1：运行中
- cloudmeet-api-1：运行中
- cloudmeet-api-postgres-1：运行中（healthy）
- cloudmeet-web-1：运行中
- cloudmeet-prosody-1：运行中
- cloudmeet-jicofo-1：运行中
- cloudmeet-jvb-1：运行中
汇总：8 个容器均运行
```

Reporting rules:

- Start with **前置条件** and **测试内容**. For each individual check, use one row with **测试目标** and **测试结果**; do not bury the findings in prose before the rows.
- For container status, take each actual container name from the `NAMES` column of `docker ps -a` (or the equivalent Docker inspection output), list every container by that name (for example, `cloudmeet-prosody-1`) and state individually. Then give the count, such as `8/8 个容器运行`. Do not substitute Compose service names for container names, or a bare claim like “8 个容器均运行” for the per-container list. If a container is stopped, restarting, unhealthy, or missing, state that explicitly and do not count it as running.
- Distinguish Docker container names from Compose service names when useful, e.g. `cloudmeet-prosody-1（Compose service: prosody）`.
- Mark each result `通过`, `失败`, `未验证`, or `受阻`, followed by concise evidence. Never convert missing evidence into a pass.
- For `/cm/login`, report page correctness/completeness separately from successful authentication. List observed fields/actions/resources and any missing or broken items; do not submit credentials. Treat an unauthenticated `401`/`403` as expected only when that endpoint is documented or otherwise evidenced to require authentication; otherwise mark the interpretation `未验证`.
- Give separate rows for service readiness and external end-to-end media acceptance. A UDP listener or JVB brewery membership is not proof of media flow.
- If host authentication failed, include a dedicated row identifying the evidenced boundary and likely cause; never include token or secret values.
- Put warnings in **注意项**, and keep confirmed facts separate from hypotheses. End with a concrete **下一步**.
- Do not report a clean bill of health if any critical web meeting, host-authentication, signaling, or media acceptance area is unverified. State the limitations plainly.

Do not report a clean bill of health if any critical web, host-authentication, signaling, or media acceptance area is unverified. State limitations plainly.

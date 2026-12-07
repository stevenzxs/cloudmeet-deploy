---
name: cloudmeet-deploy-help
description: Use when preparing, building, publishing, checking, or explicitly deploying a CloudMeet deployment bundle through release-deployment-bundle.yml.
---

# CloudMeet Deployment Bundle

This skill follows the current cleaned repository layout. The only bundle Compose source is `deploy/compose.yaml`; the Caddy template is `deploy/Caddyfile`. Do not refer to deleted `config/` or `deploy/skills/` deployment templates and do not restore them as a workaround. Publishing a bundle is not deployment.

## Required release inputs

Before preparing or dispatching a bundle, obtain any missing values:

- `public_url`: exact public HTTPS origin, such as `https://meet.example.com` (hostname only; no path, credentials, query, or fragment).
- `media_host`: reachable public media IPv4 address of the target deployment host. Do not infer it from the domain or use a private address unless the operator explicitly confirms that deployment network contract.
- `architecture`: `amd64` or `arm64`.
- `mode`: `online` or `offline`.

Do not guess these values. Validate URL and IPv4 before editing, staging, or dispatching. The workflow validates them before bundle-version allocation. TLS mode is not a workflow input in the current cleaned-layout release path; do not promise private-CA support based on deleted files. If the surviving bundle assets do not satisfy the requested TLS contract, stop and explain the missing material.

### 完整构建发布提示词

用户要开始完整构建并发布 deployment bundle 时，可请其按以下格式一次提供全部信息。示例里的 URL、TLS 模式和架构是示例值；必须替换为本次目标的真实值。`caddy-public-acme` 是期望的 TLS 约定，不是 workflow 输入；当前 workflow 只接收 `public_url`、`media_host`、`architecture`、`mode`。媒体 IPv4 和 `online`/`offline` 模式不可从域名或 TLS 模式推断。只有提示词明确写出发布授权后才触发发布；部署授权需另行确认。

```text
请构建并发布 CloudMeet deployment bundle：
- 公开 HTTPS origin： https://meet.stevenzxs.cn
- TLS 模式： caddy-public-acme
- 架构： amd64
- `media_host`（媒体服务器公网 IPv4）： <必填>
- `mode`（bundle 模式）： <online 或 offline，必填>
- 授权：我确认按以上参数构建并发布 deployment bundle（是/否）
```

收到后仍须验证 HTTPS origin、媒体 IPv4、架构和模式；TLS 约定必须与当前实际 bundle 文件相符。未填齐或未明确授权时，只询问缺项，不得 dispatch。

Runtime secrets are generated on the target host. Never ask for them in chat, put them into tracked files, include them in artifacts, command arguments, or logs.

## Prepare and validate

1. Inspect `git status`, branch, and current diff. Preserve all user changes, including unrelated deletions and ignored instance artifacts. Do not restore deleted files.
2. Use only `deploy/compose.yaml` and `deploy/Caddyfile` for bundle configuration. Keep deployment-specific values as substitution placeholders in tracked templates; render the provided HTTPS origin and media IPv4 into the generated bundle only. Never write the user's values back into tracked templates.
3. PostgreSQL must be resolved through the bundle's `IMAGE_API_POSTGRES` image contract just like the seven service image references. Confirm generated online Compose uses immutable digest references and offline Compose uses local archive tags.
4. Validate template paths, rendered Compose/Caddy configuration, all eight image references (seven services plus PostgreSQL), checksums, and relevant tests. Run `node --test deploy/*.test.cjs`. Fail closed if a required surviving input is absent, a placeholder remains unresolved, or any generated value differs from the user-provided values.
5. Stage only the intended files. Review staged diff for secrets and unrelated cleanup. Commit and `git push` only when the user explicitly requested those actions and the target branch is unambiguous. Otherwise stop after local validation and report the needed approval.

Do not claim these steps configure a live site; they prepare a release bundle only.

## Build and publish

The workflow is `.github/workflows/release-deployment-bundle.yml`. It accepts exactly `architecture`, `mode`, `public_url`, and `media_host`. The current workflow uses `main` for ledger allocation and assembly; confirm the validated changes are on that branch before dispatch. Never dispatch invalid/missing inputs.

The workflow selects the latest formal release independently for each of the seven service images and both clients; components do not need to share a deployment batch. Gateway, App Web, API, Web, Jicofo, and JVB image digests come from their own formal GitHub Release metadata. Prosody has no formal GitHub Release, so its newest stable numeric GHCR version tag supplies its digest and package creation time. Android and Electron each use the latest formal release and exactly one expected APK/MSI asset. Every selected service digest must be immutable and support the requested architecture. Missing or invalid release metadata, digest, platform, or client asset fails the bundle; never fall back to an older batch or image. The bundle manifest and GitHub Actions run summary show each selected version, publication/creation time, source URL, and image reference or installer asset, for example `image: ghcr.io/stevenzxs/cloudmeet-app-web@sha256:<digest>` with its release publication time. Inspect exact failed job/logs before proposing a correction.

**Do not dispatch or publish until the operator provides all four required values and explicitly authorizes the release/build.** Merely asking to repair the skill/configuration, or supplying deployment values, is not release authorization. A request to build/publish is authorization for that release only, not deployment.

Track the run to completion. On failure, inspect the failed job's `失败日志`, report the exact job and cause, and do not claim a release exists. On success, verify the GitHub Release tag, archive asset, matching `.sha256` asset and checksum, then report the commit, run, architecture, mode, `public_url`, `media_host`, and release URL. State explicitly that no server has been changed. Ask `是否继续部署到 <public_url>？` only after successful publication.

## Deployment approval and prerequisites

Bundle publication never authorizes deployment and does not authorize deployment implicitly; **publishing is not authorization to deploy**. Do not connect to or mutate a server until the user explicitly confirms deployment. “继续部署” authorizes only the named target and established path; it does not authorize wiping, replacing, upgrading, installing Docker, changing firewalls, pruning, or deleting data.

Before any remote command, require:

- The verified published bundle tag and mode; target SSH profile/host; absolute instance directory.
- Exact origin, media IPv4/port, matching target architecture, and a TLS setup supported by files actually present in that published bundle.
- Explicit first-install versus upgrade classification.
- Explicit deployment authorization and successful connection test of the named SSH profile.

If anything is missing or conflicts with the bundle, ask; do not guess. Use the configured SSH MCP profile and do not silently switch hosts/authentication paths. Never put credentials in commands, files, history, or logs.

### Read-only preflight

After authorization and SSH connection test, inspect host identity/OS/architecture/disk, Docker/Compose availability, containers/projects/ports/volumes, target path contents/ownership/permissions, and bundle-to-target origin/TLS/architecture compatibility. Stop before mutation if the host/path is ambiguous, architecture mismatches, Docker is absent, a first-install destination is non-empty, existing CloudMeet state is found for a first install, or state cannot be confidently classified. Do not clean or initialize an ambiguous target.

### First install

Proceed only for an explicitly authorized first install on a confirmed clean target with all inputs established and the online bundle verified (offline bundles must use their included images and offline instructions). Create only the confirmed-empty directory. Use only bundle files; select a TLS configuration that is genuinely included/supported. Generate unique secrets on-host, restrict `.env` permissions, and set `PUBLIC_URL`, `MEDIA_HOST`, and media port to approved values. Validate rendered Compose without printing secrets, then start only the bundle's services. Never run `down`, remove volumes, prune, or replace unrelated containers. Verify service health, HTTPS/certificate, web/API, signaling, and JVB readiness. Without an external-client call and non-P2P media test, report media acceptance as **not accepted**.

### Existing instance / upgrade

Do not apply first-install steps to an existing instance. Identify its Compose project/path, version, persistent data, local overrides, and established backup/rollback procedure using read-only inspection. If these are unclear, stop. Present the planned changes, backup/rollback, and restart impact, and obtain explicit approval for that upgrade before mutation. Preserve `.env`, databases, application state, certificates, and overrides. Never perform destructive cleanup or implicit migrations.

## Completion report

For a release, report exact inputs, source commit, workflow run, release tag/URL, assets/checksum verification, and state that deployment was not performed. For deployment, report SSH profile/host, path, release, architecture/mode, origin, media endpoint, first-install/upgrade classification, and each check actually completed; separate failures/skips and do not equate running containers with media acceptance.

## Bundle contents and image semantics

- Online bundles use digest-pinned references for seven services and pinned PostgreSQL; target needs registry access.
- Offline bundles contain architecture-specific archives for seven services plus PostgreSQL; load the included images before Compose startup.
- Bundle includes generated Compose, the supported Caddy config, safe env example, installation instructions, manifest, Android APK, Windows MSI, and checksums. It excludes instance `.env`, database data, signing material, private keys, and runtime secrets.
- Manifest records independent component versions, source URLs, publication/creation times, service image digests, and client asset names. Each service image digest comes from that service's latest formal Release metadata, except Prosody which is resolved from GHCR; no common deployment batch is required.

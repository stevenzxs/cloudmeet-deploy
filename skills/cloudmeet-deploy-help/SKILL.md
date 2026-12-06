---
name: cloudmeet-deploy-help
description: Use when preparing, publishing, checking, or deploying a CloudMeet deployment bundle through release-deployment-bundle.yml.
---

# CloudMeet Deployment Bundle

This workflow prepares the repository Compose configuration for the requested site, commits and pushes it, then runs `.github/workflows/release-deployment-bundle.yml` to assemble and publish a deployment bundle containing `compose.yaml`. A successful bundle release is **not a deployment**. After verifying publication, ask whether the user wants the separate deployment procedure.

## Collect required inputs

Before editing files, collect any missing values:

- `PUBLIC_URL`: full public site origin, for example `https://meet.example.com`. Use the hostname as the deployment entry and preserve the scheme.
- `architecture`: `amd64` or `arm64`.
- `mode`: `online` or `offline`.

Do not ask again for values already explicitly supplied. Do not infer architecture or mode from the domain. The current `workflow_dispatch` contract accepts only `architecture` and `mode`; `PUBLIC_URL` is repository Compose configuration, not an Actions input.

Collect these only when preparing to deploy, not as a prerequisite to build the bundle:

- TLS mode and the matching Caddy configuration (`public-acme` or `private-ca`).
- Reachable public media IPv4 (`MEDIA_HOST`) and UDP media port (`MEDIA_PORT`, default `10000`).
- Runtime secrets are generated on the target host; never request them in chat, commit them, or include them in the bundle.

## Prepare Compose and push

1. Inspect `git status`, current branch, and the existing `config/docker-compose.yml` before editing. Preserve unrelated user changes and ignored deployment-instance files.
2. Set the Compose `PUBLIC_URL` through its existing environment contract (`${PUBLIC_URL:?required}`); do not hard-code the user's domain into the tracked Compose file. Update the appropriate safe example/configuration source if the requested change requires it. The deployed `.env` value must equal the collected origin.
3. Validate Compose syntax and variable contracts. Run relevant repository tests, including `node --test deploy/*.test.cjs`.
4. Stage only the intended Compose/configuration and test changes. Review the staged diff for secrets and unrelated files, commit with a descriptive message, and push the intended branch. If the branch, dirty state, or remote target makes the push ambiguous, stop and ask before pushing.
5. Confirm the pushed commit is present on the remote branch after `git push` and before dispatching Actions.

Do not claim this step configures the live site: it prepares the release's Compose configuration only.

## Build and publish

Dispatch `.github/workflows/release-deployment-bundle.yml` on the pushed branch with exactly:

- `architecture`: the user's selected value.
- `mode`: the user's selected value.

This workflow selects the latest formal published deployment batch that contains `images.json` and all required service build-evidence files, records its `deployment_tag`, validates each service's `source_commit`/batch evidence, and pins service images from that batch's `images.json`. It independently resolves the latest formal Prosody GHCR version and latest Android APK / Windows MSI. It does not rebuild upstream services or require each image to match the newest source-only Release. Do not ask the user to repair a mapping merely because automatic resolution failed. Inspect the failing job and logs first, identify the exact source lookup or workflow defect, then make the smallest justified correction within the requested scope. If a required artifact is genuinely absent or fixing it needs a separate release, source-repo change, or authorization not granted, report the evidence and ask how to proceed; do not fabricate evidence or silently substitute versions.

Track the run to completion. On failure, inspect and report the exact failed job and `失败日志` cause; do not claim a release exists. On success, verify the GitHub Release tag, archive asset, matching `.sha256` asset and checksum, and report architecture, mode, commit, run, and release URL. After release publication succeeds, ask `是否继续部署到 <PUBLIC_URL>？`.

## Deployment handoff

After a successful published release is verified, state clearly that publication has not deployed anything, then ask the user `是否继续部署到 <PUBLIC_URL>？`. Until that explicit confirmation, `禁止部署`: do not connect to or modify a server. Deployment also requires the target/server details and applicable deployment procedure to be established.

For deployment, obtain/verify TLS mode, `MEDIA_HOST`, `MEDIA_PORT`, target server/profile and instance path as required by the applicable deployment skill. Generate runtime secrets on the target host; never put them in the bundle, Git, chat, or shell history. Preserve existing instance data and follow the applicable install-versus-upgrade procedure.

## Package contents and modes

- **Online:** Compose uses immutable digest-pinned service image references; the host needs registry access.
- **Offline:** includes architecture-specific archives for seven services plus PostgreSQL; load them before Compose startup.
- Both include Compose, public Caddy templates, safe environment example, installation instructions, manifest, latest Android APK and Windows MSI, and checksums. They exclude instance `.env`, database data, signing material, private keys, and runtime secrets.

The manifest records independently selected service/client source versions and the Prosody image digest. Source Release tags are not assumed to be image tags; service digests come from the matching published deployment batch's `images.json`.

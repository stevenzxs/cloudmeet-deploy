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

## Online deployment workflow

A successful bundle publication is not a deployment. After verifying the Release assets and checksum, state that nothing has been installed yet and ask `是否继续部署到 <PUBLIC_URL>？`. Do not connect to or mutate a server before the user explicitly confirms deployment. A later explicit instruction such as “继续部署” authorizes deployment only to the named target and within the established instance path; it does not authorize wiping, replacing, or upgrading an unknown instance.

### Required deployment inputs

Before making changes, establish all of the following (reuse values already explicitly supplied):

- Published bundle Release tag and exact mode; for this workflow, `online` means registry-pulled immutable digest-pinned images.
- SSH profile/host and the absolute instance directory.
- Exact public HTTPS origin, TLS mode (`public-acme` or `private-ca`), reachable public media IPv4 (`MEDIA_HOST`) and UDP port (`MEDIA_PORT`, default `10000`). Do not infer TLS mode or media address from the hostname.
- Whether the target is a first install or an upgrade. If it is unclear, perform only read-only preflight and stop before mutation.

If a required value is missing or conflicts with the published bundle/configuration, ask for it; do not guess. Runtime credentials must be generated on the target host and must never appear in chat, tracked files, workflow logs, or shell command arguments/history.

### SSH selection and authentication

- Prefer the SSH profile explicitly named by the user and verify it with the configured SSH tool's connection test before any remote command. Use `ssh-mcp-server` when that profile is available there; do not silently switch to local OpenSSH, another profile, or another host after an authentication failure.
- If a connection test reports `ready`, proceed with remote commands through that same profile. If it reports `rejected` or `no-route`, stop and report the exact blocker; do not try credentials from chat or change SSH configuration without authorization.
- Never place a password or private-key material in command text, shell history, repository files, or logs. Do not set up passwordless SSH as an implicit deployment step; it is a separate host-access change requiring explicit authorization.

### Read-only preflight (both first install and upgrade)

After explicit deployment authorization and successful SSH test, inspect read-only:

1. Host identity, Linux distribution/version, CPU architecture, disk capacity, Docker Engine and Compose plugin availability.
2. Existing containers, Compose projects, listening ports (`80/tcp`, `443/tcp`, `10000/udp`), and likely CloudMeet directories/volumes.
3. The requested absolute instance path, including existence, contents, owner and permissions.
4. Bundle Release tag/mode versus requested origin/TLS mode and the target architecture.

Stop before mutation if the host/path is ambiguous, architecture is not `amd64` for an amd64 bundle, Docker is unavailable, the destination is non-empty for a first install, CloudMeet state already exists for a first install, or any existing state cannot confidently be classified. Do not install Docker, clean directories, prune images/volumes, change firewall rules, or modify certificate trust as part of this workflow.

### First install

Proceed only when the target is confirmed clean, the user explicitly authorized first installation on that host/path, all inputs above are established, and the `online` Release is published and verified.

1. Create only the confirmed-empty instance directory; do not overwrite existing files. Place the published bundle's `compose.yaml`, Caddy templates and installation materials there. Choose the exact user-approved Caddy TLS template and install it as the bundle expects.
2. Create the instance `.env` on the host with `PUBLIC_URL` equal to the approved origin, `MEDIA_HOST`/`MEDIA_PORT` set to the approved media endpoint, and unique cryptographically random runtime secrets. Restrict `.env` permissions to the administrator (for example `0600`). Never upload or copy a prefilled production `.env` from the workstation.
3. Confirm the online host can authenticate to the required image registry without exposing credentials in command arguments or logs. Use the bundle's immutable image references only; do not build images or substitute floating tags.
4. Run Compose config validation with the instance `.env`. Review the rendered service set and image references; do not print secret values.
5. Start only the services defined by the published bundle using `docker compose --env-file .env -f compose.yaml up -d`. Do not run `down`, remove volumes, prune, or replace unrelated containers.
6. Verify container state/health, HTTPS certificate hostname and chain, and web/API reachability. Check Prosody/Jicofo signaling and JVB network readiness. Unless a real external-client call and non-P2P media test are completed, report media acceptance as **not accepted**.

### Existing instance / upgrade

Do not use first-install instructions on an existing deployment. Before an upgrade, identify its exact Compose project/path, current Release/version, persistent data locations, and established backup/rollback procedure. If those cannot be established from read-only inspection, stop and ask. Preserve `.env`, database/application volumes, certificates and local overrides; do not replace them with bundle examples. Present the planned version change, backup/rollback steps and service restart impact, and obtain explicit approval for that upgrade before changing files or services. Never perform destructive cleanup or an implicit database/data migration.

### Completion report

Report the host/profile, instance path, bundle Release tag, online mode, origin, selected TLS mode, and the checks actually completed. Separate successful checks from skipped/failed checks; do not equate running containers with end-to-end media acceptance. State explicitly whether this was a first install or upgrade and whether any step was not run. Do not claim deployment succeeded if a command or verification failed.

## Package contents and modes

- **Online:** Compose uses immutable digest-pinned service image references; the host needs registry access.
- **Offline:** includes architecture-specific archives for seven services plus PostgreSQL; load them before Compose startup.
- Both include Compose, public Caddy templates, safe environment example, installation instructions, manifest, latest Android APK and Windows MSI, and checksums. They exclude instance `.env`, database data, signing material, private keys, and runtime secrets.

The manifest records independently selected service/client source versions and the Prosody image digest. Source Release tags are not assumed to be image tags; service digests come from the matching published deployment batch's `images.json`.

---
name: cloudmeet-deploy-help
description: Use when assembling, publishing, or checking a CloudMeet deployment bundle through the deployment-bundle GitHub Actions workflow.
---

# CloudMeet Deployment Bundle

Use this workflow to assemble a deployment archive from already-published CloudMeet service and client releases. It does not rebuild upstream projects and does not deploy to a server.

## Run

Start `.github/workflows/release-deployment-bundle.yml` with exactly one value for each input:

- `architecture`: `amd64` or `arm64` (server containers only).
- `mode`: `online` or `offline`.

Each run resolves the newest non-draft, non-prerelease GitHub Release independently for Gateway, App Web, API, Web, Jicofo, and JVB, then finds the latest published deployment-batch release whose `*-build-evidence.json` and notes map to each selected source tag. The workflow records that batch as `deployment_tag`; its `images.json` supplies the exact immutable GHCR image digests. Source-release tags are not assumed to be image tags. Android and Electron releases are selected independently for their client assets. Prosody is resolved from its newest formal versioned GHCR image because its source repository does not publish a GitHub Release. The versions do not need to align.

The package contains both the latest Android APK and Windows MSI as distribution attachments. They are not server runtime dependencies and do not vary with the selected server architecture.

## Package modes

- **Online:** includes Compose configuration with immutable digest-pinned references to all seven service images; it has no service image archives. The target host needs access to the referenced registry packages.
- **Offline:** includes architecture-specific Docker archives for the seven service images and the pinned PostgreSQL image. Load the archives before Compose startup; no registry access is needed for Compose images.

Both modes include the Compose file, public Caddy configuration templates, safe environment example, install instructions, release manifest, client assets, and SHA256 checksums. The bundle contains no instance `.env`, database data, signing material, private key, or runtime secret.

## Verify and report

Before reporting a bundle as published, confirm the workflow completed successfully, identify the GitHub Release tag and archive, verify its external `.sha256` file, and report the selected architecture and mode. The manifest records each independent source release/tag, Prosody image digest, and bundle version. A failed source lookup, ambiguous/missing asset, unauthorized image package, unsupported image architecture, Compose validation failure, or checksum mismatch blocks publication.

The workflow publishes an artifact only. **It does not deploy**; server installation or upgrade requires a separate explicit request and the applicable deployment procedure.

# CloudMeet Deployment Bundle Design

## Intent

Add a release workflow to `cloudmeet-deploy` that assembles a deployable bundle from the latest formal release of each of the eight release-publishing service/client repositories plus the latest formal Prosody GHCR image. This gives the maintainer one artifact for a selected target architecture and connectivity mode without rebuilding any service or client.

## Goals

- Build exactly one bundle per workflow run, selected by architecture (`amd64` or `arm64`) and mode (`online` or `offline`).
- Resolve the latest formal (non-draft, non-prerelease) GitHub Release independently in each repository that publishes a Release; resolve Prosody as the latest formal published GHCR image because its current workflow has no GitHub Release. Do not align versions into a shared batch or compare their dates/versions.
- Include the latest Android APK and Windows MSI client release assets in both modes, subject to verified asset contracts.
- Online bundles include deployment configuration and digest-pinned references to the seven service images, but no service image archives.
- Offline bundles include the same configuration and selected-architecture service images plus the pinned PostgreSQL image as Docker archives, verified before publication, so installation does not require access to GHCR or another registry.
- Allocate a deployment-bundle version in this repository using a ledger and script under `deploy/`, following the version-ledger approach in `cloudmeet-api`.
- Add `skills/cloudmeet-deploy-help/SKILL.md` describing package builds, outputs, prerequisites, verification, and boundaries.
- Publish only the assembled deployment bundle as a GitHub Release in `cloudmeet-deploy`.

## Non-goals

- Do not trigger, invoke, or rebuild any of the nine upstream projects.
- Do not deploy to a server or claim runtime/media acceptance.
- Do not retire or rewrite the existing service/client build workflows as part of this feature. They may be removed later as a separate change.
- Do not require upstream releases/images to share a version, date, or coordinated batch.
- Do not include database contents, runtime secrets, or instance-specific configuration.

## Existing context and constraints

- The existing server workflow `.github/workflows/build-server.yml` builds services from source and is not suitable as the deployment-bundle implementation.
- Client workflows independently publish Android and Electron releases. Their formal asset names and attachment layouts must be validated by the new workflow rather than assumed.
- The active Compose configuration is currently `config/docker-compose.yml`; a prior request referred to `deploy/compose.yaml`. This design treats the active tracked Compose file as the source of truth and requires the implementation to verify/resolve the desired packaged path without moving existing files as an incidental cleanup.
- Compose consumes `IMAGE_*` variables. Online and offline bundles must both carry a complete Compose environment/sample with exact service image references. Online references must be immutable digests; offline installation must load image archives and provide references usable by the same Compose file.
- GHCR packages may be private. The workflow requires read access to each package (for example, package `Manage Actions access` grants to this repository) or another approved authentication path. It must fail clearly when unauthorized; no credentials are embedded in outputs.
- Offline archives are architecture-specific and can be large. A run downloads only the selected architecture's seven service images and PostgreSQL image.
- `api-postgres` is a pinned Compose dependency outside the seven CloudMeet service images. It must be included in offline bundles or offline deployment would still require a registry connection.
- Android APK and Windows MSI are client distribution attachments, not server runtime dependencies. The selected architecture applies to server images, not these client deliverables; include the same latest client assets in either architecture/mode bundle.
- Keep secrets, signing materials, `.env` instance values, databases, and private keys out of the release assets.

## Approaches considered

1. **One run builds all four combinations.** Rejected: it downloads large image sets for both architectures and needlessly increases runtime and failure coupling.
2. **One selected combination per run.** Selected: a workflow input chooses one architecture and one mode; it resolves current latest releases independently, assembles only that bundle, and limits offline downloads to the selected architecture. Separate runs may naturally resolve different upstream release heads, which is acceptable for a single maintainer.
3. **Reuse existing service/client build workflows.** Rejected: it rebuilds sources and violates the artifact-only assembly requirement.

## Proposed workflow behavior

1. Dispatch on `main` with required choices `architecture: amd64|arm64` and `mode: online|offline`.
2. Allocate the next deployment-bundle version from a `deploy/` ledger using a script patterned after `cloudmeet-api/deploy/version-ledger.cjs`; persist the allocation in the repository with the workflow's normal guarded commit/push behavior.
3. For each GitHub Release-backed repository, query its latest formal Release independently and record repository, release tag/version, source release URL, selected asset names, and downloaded asset checksums in a machine-readable manifest. For Prosody, resolve and record its latest formal published GHCR image version/digest. Ignore drafts and prereleases for Release-backed repositories; fail if a required release, image, or asset is unavailable.
4. Obtain the seven service images corresponding to their independently selected versions, resolve and record immutable digests, and include references only for online mode. For offline mode, pull each image for the selected architecture, save it as an archive, and verify the archive checksum. Also include the architecture-matched pinned PostgreSQL image.
5. Download and verify Android and Electron release deliverables; include both clients in the output.
6. Assemble a versioned directory/archive containing the active Compose file, required Caddy/config templates and install/readme instructions, release manifest, checksum file, and mode-specific payload. Include no instance secrets.
7. Validate archive contents, architecture/mode metadata, all expected seven image references, both client deliverables, and checksums before publishing.
8. Create a GitHub Release in this repository with the bundle archive and concise release notes listing the deployment-bundle version, architecture, mode, and independent upstream release versions. Do not deploy.

## Bundle shape

```text
cloudmeet-deploy-<version>-<architecture>-<mode>/
  compose.yaml
  config/                         # required public templates only
  clients/
    android/<release asset>
    electron/<release asset>
  images/                         # offline only; seven services + PostgreSQL, selected architecture
  manifest.json                   # Release identities/assets + Prosody image identity
  IMAGE-REFERENCES                # exact IMAGE_* values for Compose
  README.md                       # mode-specific installation steps
  SHA256SUMS
```

The implementation may use another archive layout if existing installer contracts require it, but it must preserve these contents and distinguish online/offline behavior explicitly.

## Versioning

- Maintain an independent SemVer ledger for deployment bundles under `deploy/`; it is not derived from upstream service/client versions.
- Allocate exactly one new bundle version per accepted workflow run, recording run ID and timestamp, following the API ledger's atomic update and validation pattern.
- A failed later assembly may leave an allocated version unused; never reuse or silently decrement it.
- Serialize ledger allocation/push operations with workflow concurrency. If a push is not fast-forward, fail safely and require a new run rather than overwriting main.

## Skill

Add `skills/cloudmeet-deploy-help/SKILL.md` with triggers for building/checking a deployment bundle. It must explain the one-combination-per-run inputs, independent latest-release resolution, online/offline contents, architecture constraints, package-access prerequisites, verification evidence, and that a bundle release does not authorize deployment. It must explicitly state that this workflow assembles existing releases and does not rebuild upstream projects.

## Acceptance criteria

- Tests prove selection validation, semantic version allocation, independent formal release resolution, the Prosody GHCR exception, required asset failure behavior, mode-specific contents, selected-architecture image handling, checksum manifest generation, and no upstream build/dispatch behavior.
- Workflow YAML passes strict parsing and `actionlint` where available.
- Online assembly contains no image archives but includes all seven digest-pinned service references and both client artifacts.
- Offline assembly includes the seven selected-architecture service images plus the pinned PostgreSQL image and the same client/configuration/manifests.
- Offline Compose startup requires no registry access because every Compose image is present in the bundle.
- Missing/ambiguous required assets, inaccessible GHCR packages, unsupported architecture manifests, or checksum mismatches fail the run before publication.
- No runtime secrets or per-instance `.env` values enter the release.

## Implementation details to validate

The exact published asset contract for Release-backed services and clients must be confirmed during implementation. Prosody image tag/digest discovery and architecture availability must be verified against its image-publishing workflow. If an Android or Electron release lacks the expected client asset, fail rather than rebuilding it. Validate the pinned PostgreSQL reference for both target architectures.

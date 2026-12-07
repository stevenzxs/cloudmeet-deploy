# Independent latest releases in deployment bundles

## Intent

Ensure each deployment bundle uses the latest formally published release for each of its seven service images and two client installers, rather than taking six service digests from one older deployment batch. Show exactly which component versions, image digests/assets, and publication times were selected.

## Goals and non-goals

- Resolve gateway, app-web, API, web, Jicofo, and JVB independently from each repository's latest formal GitHub Release.
- Resolve Prosody independently from the latest formal version tag in GHCR because its repository currently has no formal GitHub Releases.
- Resolve Android APK and Electron MSI independently from each client's latest formal GitHub Release.
- Pin service images to immutable digests and verify each digest has the requested architecture; never fall back to a prior release or deployment batch.
- Record and display component, version/tag, publication/creation time, source URL, and selected digest or asset filename in bundle metadata and build output.
- Preserve online/offline packaging semantics and existing deployment approval boundaries.
- Do not require all components to come from one coordinated deployment batch; do not build upstream components or deploy to servers.

## Approaches

1. **Independent component releases (approved).** Select each service and client from its own latest formal release; select Prosody from GHCR's latest formal version tag. This meets the request and avoids stale batch mappings, at the cost of no single cross-service batch compatibility guarantee.
2. Keep selecting the latest complete deployment batch. This preserves batch coherence but does not meet the requirement that an independently released component immediately appears in a bundle.
3. Use floating `latest` tags or silently fall back to an older digest. Rejected because it is not immutable, traceable, or fail-closed.

## Design

Update `.github/workflows/release-deployment-bundle.yml` to query each service's configured source repository in `SOURCE_REPOSITORIES`, choose its latest non-draft, non-prerelease formal release by `published_at`, extract the published immutable image reference from release metadata, and validate the repository/digest and requested architecture. For gateway, use its documented immutable digest from release notes (or its formal release metadata if available); do not infer a container digest from unrelated build assets. Prosody remains GHCR-version based: select the latest stable numeric container tag and retain its package `created_at` and digest. Android/Electron continue selecting exactly one expected `.apk`/`.msi` asset from their independently selected latest formal Release.

Remove the deployment-batch `images.json`/build-evidence selector as the source of service image versions. Preserve individual Release identities in the generated manifest. Add a machine-readable component inventory containing selected service image references, tags, source release URLs/times, and client release URLs/times plus asset names. Print the same inventory in the workflow run summary. Bundle assembly fails if a release, digest, expected client asset, or platform is absent or invalid; there is no stale-version fallback.

Update `skills/cloudmeet-deploy-help/SKILL.md` to document the independent selection policy, Prosody GHCR exception, fail-closed behavior, and the summary format, with examples of `image: ghcr.io/...@sha256:...` plus publication time. Preserve its existing requirements for explicit release authorization and no implicit deployment.

## Validation

Add workflow/unit regression tests proving each service is resolved independently, no deployment batch mapping is consumed, release timestamps and digest references are recorded, both clients select the latest expected asset, and missing/invalid metadata fails rather than falling back. Test online digest references and offline archives from the same selected identities. Run `node --test deploy/*.test.cjs`, workflow syntax validation, and Compose render validation. Do not dispatch a release or modify any server as part of implementation.

## Constraints

- Preserve the current CLI inputs, bundle naming, online/offline behavior, architecture validation, and explicit publish/deploy approvals.
- Do not change upstream repositories or images.
- Do not update the knowledgebase without separate explicit confirmation.

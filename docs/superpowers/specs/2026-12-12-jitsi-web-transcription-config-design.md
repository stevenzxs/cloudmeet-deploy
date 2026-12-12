# Jitsi Web Transcription Config Design

## Intent

Keep the production Jitsi Web transcription enablement in the deployment source so future deployment bundles and Compose recreations do not lose it.

## Goals

- Version the custom Jitsi Web config alongside the deployment Compose file.
- Mount the config read-only at the path consumed by the image startup script.
- Preserve existing Jitsi defaults and set only `transcription.enabled: true`.
- Validate that the deployment bundle contains the referenced config file.

## Non-goals

- Change App Web minutes/transcription behavior or Jicofo/Jigasi configuration.
- Re-deploy or alter yt-149 as part of this local-source synchronization.
- Modify secrets or generated runtime config.

## Approaches

1. **Versioned custom config + Compose bind mount (selected):** maintain `deploy/jitsi-web/custom-config.js` and mount it to `/config/custom-config.js` read-only. This matches the Jitsi Web image's supported config-append mechanism and is portable with deployment bundles.
2. Keep only the server-side generated file: rejected because container recreation or a fresh deployment can discard it.
3. Bake the setting into a custom Jitsi Web image: rejected as unnecessary image maintenance for a one-line config override.

## Design

Add a custom config that merges the existing config object and enables transcription. Add a read-only Compose bind mount with `create_host_path: false` so a missing deployment asset fails loudly instead of creating an empty directory. Verify the bundle workflow includes the asset and add/adjust a focused test if the packager does not already guarantee this.

## Constraints and remaining implementation calls

- Keep existing Compose service names and image references unchanged.
- Do not deploy this local change without separate authorization.
- The implementer may choose the narrowest existing test hook in the deployment repository.

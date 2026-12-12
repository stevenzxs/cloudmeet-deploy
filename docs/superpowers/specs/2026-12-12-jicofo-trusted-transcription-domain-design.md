# Jicofo Trusted Transcription Domain Design

## Intent

Keep the production Jicofo trusted-domain fix in local deployment source so future bundles and Compose recreations retain the service trust required for transcription.

## Goals

- Configure Jicofo to trust both `hidden.meet.jitsi` and `auth.meet.jitsi`.
- Use the Jicofo image's existing `JICOFO_TRUSTED_DOMAINS` environment variable.
- Verify the deployment Compose template continues to carry the exact setting.

## Non-goals

- Change Jicofo source defaults or other service configuration.
- Deploy or otherwise change the production host as part of this local sync.
- Change credentials, tokens, or any other secrets.

## Approaches

1. **Set `JICOFO_TRUSTED_DOMAINS` in the Jicofo Compose service (selected):** directly expresses the production configuration using the image's supported environment variable and keeps the change in the deployment source.
2. Add a versioned `custom-jicofo.conf` and bind mount: rejected because it duplicates a supported environment setting and adds another bundle asset to manage.
3. Change the upstream Jicofo default template: rejected because it changes a shared image default beyond the production deployment's specific trust relationship.

## Design

Add `JICOFO_TRUSTED_DOMAINS: hidden.meet.jitsi,auth.meet.jitsi` to the Jicofo service in `deploy/compose.yaml`, preserving the existing hidden domain. Add a focused assertion to the existing deployment Compose test. Do not deploy this local change without separate authorization.

## Constraints

- Keep service names, image references, and unrelated environment values unchanged.
- The test must assert both trusted domains and their configuration through the supported variable.

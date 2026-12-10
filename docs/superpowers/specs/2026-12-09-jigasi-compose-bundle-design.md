# Jigasi Compose and Bundle Integration Design

## Intent

Implement and deploy CloudMeet's Bailian streaming ASR integration: add the provider to Jigasi, then include the matching Jigasi release in the deployment Compose topology and online/offline release bundle. Persist Jigasi TXT/JSON transcripts for seven days, but do not persist raw audio.

## Goals

- Add a `cloudmeet-jigasi` Compose service on the existing `meet` network, configured to connect to Prosody and Jicofo using the existing XMPP domains and brewery conventions.
- Add a required Jigasi image identity to bundle release selection, immutable digest/platform validation, generated Compose, and offline image archives.
- Implement the Bailian Beijing streaming ASR provider and route final results through the existing Jigasi-to-Prosody transcript delivery path.
- Set the Bailian streaming ASR enable flag to true by default. Pass its API key and Workspace ID only to Jigasi; use Beijing endpoint/model defaults from `.env`-driven variables.
- Persist generated TXT/JSON transcript files in a dedicated Jigasi volume for seven days after the meeting ends; automatically delete them after expiry.
- Do not persist raw audio. Explicitly keep audio recording disabled in the effective Jigasi configuration.
- Use restrictive ownership/permissions, opaque meeting identifiers in filenames, and cleaning/backup behavior consistent with the seven-day transcript retention window.
- Keep minutes-model credentials and configuration scoped to `cloudmeet-api`.
- Preserve online/offline install validation and document any required SIP/XMPP settings without embedding secrets.

## Non-goals

- Change the API minutes provider except where existing endpoint contracts require it.
- Publish or deploy.
- Change Prosody's existing uncommitted modifications.
- Claim end-to-end ASR acceptance or provider data-policy approval.

## Approaches

1. Add Jigasi as a first-class bundle image/service (selected): bundle release selection and validation guarantee online/offline parity and immutable image provenance.
2. Reference a manually supplied Jigasi image only in Compose: smaller diff, but no release selection, digest/platform validation, or offline archive guarantee; rejected because the request explicitly includes the deployment bundle.

## Configuration and safety

- `JIGASI_BAILIAN_ASR_ENABLED=true` by default, as requested. Runtime initialization must fail closed if provider configuration or credentials are missing; it must never silently fall back to Google ASR or another provider.
- `JIGASI_BAILIAN_API_KEY` and `BAILIAN_WORKSPACE_ID` are blank in examples and passed only to Jigasi.
- Beijing WebSocket endpoint defaults to `wss://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/api-ws/v1/inference`; ASR model defaults to `qwen-audio-3.0-asr-flash-streaming`.
- Jigasi TXT/JSON saving is enabled and scoped to a dedicated persistent volume; retention is seven days after meeting end. Audio recording remains explicitly disabled.
- Meeting completion time must drive deletion; cleanup must account for interrupted meetings, restart recovery, temporary files, and backup/snapshot expiry.
- Required XMPP/SIP credentials remain runtime `.env` values; no credentials are committed or baked into images.

## Validation

- Add provider protocol/selection/failure tests and verify final-result-only delivery, safe logging, streaming buffer cleanup, and no audio persistence.
- Extend bundle contract tests for the eighth service image, online digest selection, offline archive, and Jigasi-only ASR secret wiring.
- Verify transcript-file retention and cleanup after seven days; verify no audio file is written.
- Render Compose from the example environment and validate with `docker compose config --quiet`.
- Build/test Jigasi because its Java provider will change; do not publish or deploy.
- Do not publish or deploy.

## Open implementation detail

The existing Compose bundle has no Jigasi service and the existing `bundle.env.example` may not include all mandatory SIP/XMPP values. During implementation, map the service against the current Jigasi image's actual required environment variables and fail closed on missing mandatory runtime credentials; do not invent a meeting-audio ingestion workflow beyond the existing Jigasi gateway behavior. Confirm the existing Jigasi transcript writer's path/naming and implement a reliable meeting-end-based seven-day cleanup that survives restarts. Raw audio must remain unrecorded and must not be captured in logs or temporary persistent files.

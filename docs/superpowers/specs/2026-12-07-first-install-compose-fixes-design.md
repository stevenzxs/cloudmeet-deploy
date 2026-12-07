# First-install Compose fixes

## Intent

Prevent future CloudMeet deployment bundles from reproducing two failures observed during first installation: Prosody cannot write its newly created host storage directory, and the app-web nginx configuration cannot resolve its `api` upstream.

## Goals and non-goals

- Ensure first-install bootstrap creates `data/jitsi/storage/prosody` writable by Prosody uid/gid `1000:1000` before starting Prosody.
- Give the API service the `api` DNS alias on the `meet` network for compatibility with the released app-web image.
- Add bundle regression assertions so packaging fails if either contract is removed.
- Do not change/release the app-web image, alter existing running hosts, or change credentials/runtime defaults.

## Approaches

- **Approved: deployment-template compatibility.** Create and chown Prosody storage in the first-install bootstrap, add the API network alias in `deploy/compose.yaml`, then assert both in bundle assembly validation. This addresses directory initialization and the existing image's expected hostname in every new bundle.
- **Image-side nginx fix.** Change the app-web image's hard-coded upstream and release a new image. Not chosen because it requires a separate repository and release and does not fix Prosody's first-start storage ownership.
- **Host-specific post-extraction repair.** Add `chown` and DNS workarounds to install commands. Not chosen because it duplicates runtime configuration and permits new bundles to remain broken.

## Constraints and design

`deploy/compose.yaml` is the sole Compose input to `.github/workflows/release-deployment-bundle.yml`; add the `cloudmeet-api` network alias `api` there. Docker Compose rejects `bind.uid/gid` in its supported schema, so `deploy/bootstrap-internal-ca.sh` must create the Prosody storage directory and chown it to `1000:1000` before starting Gateway or Prosody. The workflow must validate the finalized Compose alias and bootstrap ownership/order before publication. Preserve existing service/image names and bundle layout.

## Verification

Run the focused bundle tests and workflow validation, render Compose with representative bundle environment values, and confirm the rendered alias plus bootstrap ownership/order. Do not deploy or modify the remote instance as part of this local source change.

# Current-Layout Deployment Bundle Design

## Intent

Make `cloudmeet-deploy-help` and the deployment-bundle release workflow operate on the cleaned repository layout, and require the operator to supply each deployment's HTTPS origin and reachable media IPv4 rather than inheriting the current site's values.

## Goals

- Use `deploy/compose.yaml` and the surviving deployment material as the bundle inputs; do not restore deleted `config/` or `deploy/skills/` files.
- Collect HTTPS origin, media IPv4, architecture, and online/offline mode before bundle publication; reject missing or malformed values.
- Render the supplied origin and media IP into the bundle's Compose and Caddy configuration, without writing deployment-specific values back into tracked templates.
- Make PostgreSQL's image reference compatible with the bundle's existing image resolution and validation contract.
- Update workflow and skill tests to assert the cleaned-layout paths, variable contract, input validation, and no-release-on-invalid-input behavior.
- Keep publication distinct from deployment. Do not dispatch a release or connect to a server without explicit authorization for that action.

## Non-goals

- Do not restore the removed legacy configuration trees or alter unrelated build workflows.
- Do not select or infer a TLS mode unsupported by surviving files. The current surviving `deploy/Caddyfile` is the Caddy input; the workflow must use that existing contract and fail if it is absent.
- Do not deploy, change server state, allocate production secrets, or delete local build artifacts as part of bundle preparation.

## Approaches

1. Change only the skill text. Rejected because the current workflow and tests reference deleted files, so bundle publication remains broken.
2. Use the cleaned `deploy/` files as the bundle source, add explicit dispatch inputs for origin and media IP, render them into generated bundle files, and update tests and both skill copies. Selected because it fixes both the operational paths and the per-server configuration contract without restoring old configuration.
3. Restore `config/` or old site-specific files. Rejected because it reverses the repository cleanup and preserves competing sources of truth.

## Design

- `deploy/compose.yaml` is the only Compose template used by bundle assembly. Replace its hard-coded origin and media IPv4 with required `${PUBLIC_URL}` and `${MEDIA_HOST}` contracts; make PostgreSQL use required `${IMAGE_API_POSTGRES}` like other bundle images.
- The workflow accepts `public_url` and `media_host` in addition to the existing `architecture` and `mode`. Validate origin as an HTTPS origin and media host as an IPv4 address before allocating a bundle version or assembling files.
- Bundle assembly resolves image references using the existing image mapping, generates the environment example with the validated origin and media IP, and writes `compose.yaml` from `deploy/compose.yaml` with the bundle's existing Caddy mount path normalization. It copies `deploy/Caddyfile` as the bundle Caddyfile and substitutes its site hostname from the validated origin. Missing inputs or required source files fail the workflow before publication.
- Keep the release's existing source selection, architecture checks, checksums, and publish steps. Do not introduce server deployment into the release workflow.
- Update the repository skill copy and the global installed skill copy so their instructions match current paths, input fields, release behavior, and approval boundaries.

## Acceptance

- Repository tests pass using the current surviving files; no test or workflow reads removed `config/` paths.
- A bundle generated for `https://meet.example.com` and `203.0.113.9` contains those values in its Compose/Caddy/configuration, contains no `meet.stevenzxs.cn` or `149.104.22.198` literals, and uses the selected bundle's immutable service and PostgreSQL image references.
- Invalid/missing URL or IPv4 prevents version allocation/publication.
- No build or release is triggered until the operator supplies values and explicitly asks to publish.

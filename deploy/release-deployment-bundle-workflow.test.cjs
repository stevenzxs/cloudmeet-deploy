const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { SERVICES } = require('./release-bundle.cjs');

test('workflow release, archive and docker-load inventories match the bundle service contract', () => {
  const workflow = fs.readFileSync('.github/workflows/release-deployment-bundle.yml', 'utf8');
  for (const service of SERVICES) {
    assert.match(workflow, new RegExp(`'${service}'`), `workflow must include ${service}`);
    assert.match(workflow, new RegExp(`\\b${service}\\b`), `workflow must process ${service}`);
  }
  assert.match(workflow, /for service in gateway app-web api web prosody jicofo jvb jigasi; do docker load/);
  assert.match(workflow, /for service in gateway app-web api web prosody jicofo jvb jigasi; do docker image inspect/);
  assert.match(workflow, /IMAGE_JIGASI: ghcr\.io\/stevenzxs\/cloudmeet-jigasi:validation@sha256:/);
  assert.match(workflow, /JIGASI_BAILIAN_API_KEY=validation-placeholder/);
  assert.match(workflow, /BAILIAN_WORKSPACE_ID=validation-workspace/);
});

test('deployment bundle copies the versioned Jitsi Web custom config into staging', () => {
  const workflow = fs.readFileSync('.github/workflows/release-deployment-bundle.yml', 'utf8');
  assert.match(workflow, /mkdir -p staging\/jitsi-web[\s\S]*?cp deploy\/jitsi-web\/custom-config\.js staging\/jitsi-web\/custom-config\.js/);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  validateSelection,
  selectFormalRelease,
  imageReferenceFromRelease,
  serviceReleaseIdentity,
  selectLatestGhcrVersion,
  selectRequiredAssets,
  buildManifest,
  validateBundleLayout,
  resolveComposeImages,
  imageForRelease,
  serviceImageRepository,
  validateDigestPlatform,
  buildImageEnvironment,
  buildComposeBundle,
  validateDeploymentConfig,
  selectClientAsset,
  buildBundleReadme,
  renderCaddyfile,
} = require('./release-bundle.cjs');

const composeTemplate = fs.readFileSync(path.join(__dirname, 'compose.yaml'), 'utf8');

test('first-install Compose contract validator enforces API alias and Prosody storage preparation', () => {
  const { assertFirstInstallComposeContracts } = require('./release-bundle.cjs');
  const bootstrap = fs.readFileSync(path.join(__dirname, 'bootstrap-internal-ca.sh'), 'utf8');
  assert.equal(assertFirstInstallComposeContracts(composeTemplate, bootstrap), true);
  assert.throws(() => assertFirstInstallComposeContracts(composeTemplate, bootstrap.replace('chown 1000:1000 -- "$PROSODY_STORAGE_DIR"', '# chown omitted')), /chown Prosody storage to uid\/gid 1000/);
  assert.throws(() => assertFirstInstallComposeContracts(composeTemplate.replace('aliases: [api]', 'aliases: [wrong]'), bootstrap), /cloudmeet-api must expose the api alias/);
});

test('wires transcript delivery module, HTTPS API endpoint and shared optional service token', () => {
  const prosodyTemplate = fs.readFileSync(path.join(__dirname, '../../cloudmeet-prosody/docker/prosody/rootfs/defaults/conf.d/jitsi-meet.cfg.lua'), 'utf8');
  const apiCompose = composeTemplate.split('  cloudmeet-api:\n')[1].split('\n  api-postgres:')[0];
  const prosodyCompose = composeTemplate.split('  cloudmeet-prosody:\n')[1].split('\n  cloudmeet-jicofo:')[0];
  const envExample = fs.readFileSync(path.join(__dirname, 'bundle.env.example'), 'utf8');
  const caddyTemplate = fs.readFileSync(path.join(__dirname, 'Caddyfile'), 'utf8');
  const publicGatewayCompose = composeTemplate.split('  cloudmeet-gateway:\n')[1]?.split('\n  cloudmeet-app-web:')[0] || '';
  const prosodyDockerfile = fs.readFileSync(path.join(__dirname, '../../cloudmeet-prosody/docker/prosody/Dockerfile'), 'utf8');
  const prosodyReleaseWorkflow = fs.readFileSync(path.join(__dirname, '../../cloudmeet-prosody/.github/workflows/release-prosody.yml'), 'utf8');

  assert.match(prosodyTemplate, /"muc_meeting_id";[\s\S]*?"transcript_delivery";/);
  assert.match(prosodyDockerfile, /COPY jitsi-plugins\/cloudmeet\/ \/prosody-plugins\//);
  assert.match(prosodyReleaseWorkflow, /context: \./);
  assert.match(prosodyReleaseWorkflow, /file: docker\/prosody\/Dockerfile/);
  assert.match(prosodyTemplate, /transcript_delivery_endpoint\s*=\s*"\{\{ \.Env\.TRANSCRIPT_DELIVERY_ENDPOINT \}\}"/);
  assert.match(prosodyTemplate, /transcript_delivery_service_token\s*=\s*"\{\{ \.Env\.TRANSCRIPT_INGEST_SERVICE_TOKEN \}\}"/);
  assert.match(apiCompose, /TRANSCRIPT_INGEST_SERVICE_TOKEN:\s*\$\{TRANSCRIPT_INGEST_SERVICE_TOKEN:-\}/);
  assert.match(prosodyCompose, /TRANSCRIPT_INGEST_SERVICE_TOKEN:\s*\$\{TRANSCRIPT_INGEST_SERVICE_TOKEN:-\}/);
  assert.match(prosodyCompose, /TRANSCRIPT_DELIVERY_ENDPOINT:\s*https:\/\/cloudmeet-gateway:9443\/internal\/transcripts\/v1/);
  assert.match(caddyTemplate, /method POST[\s\S]*?path[^\n]*\/internal\/transcripts\/v1/);
  assert.match(caddyTemplate, /rewrite \* \/mapi\{uri\}[\s\S]*?reverse_proxy cloudmeet-api:9000/);
  assert.match(caddyTemplate, /@internal path \/internal \/internal\/\* \/mapi\/internal \/mapi\/internal\/\*/);
  assert.doesNotMatch(publicGatewayCompose, /reverse_proxy[^\n]*api:9000|JIGASI_BAILIAN_API_KEY|BAILIAN_WORKSPACE_ID/);
  assert.match(envExample, /^TRANSCRIPT_INGEST_SERVICE_TOKEN=$/m);
  assert.doesNotMatch(envExample, /TRANSCRIPT_INGEST_SERVICE_TOKEN=\S+/);
});

test('wires Bailian minutes to API with enabled defaults, kill switches, and no checked-in API key', () => {
  const apiCompose = composeTemplate.split('  cloudmeet-api:\n')[1].split('\n  api-postgres:')[0];
  const envExample = fs.readFileSync(path.join(__dirname, 'bundle.env.example'), 'utf8');
  assert.match(apiCompose, /MEETING_MINUTES_BAILIAN_ENABLED:\s*\$\{MEETING_MINUTES_BAILIAN_ENABLED:-true\}/);
  assert.match(apiCompose, /MEETING_MINUTES_SCHEDULER_ENABLED:\s*\$\{MEETING_MINUTES_SCHEDULER_ENABLED:-true\}/);
  assert.match(apiCompose, /MEETING_MINUTES_FINALIZER_ENABLED:\s*\$\{MEETING_MINUTES_FINALIZER_ENABLED:-true\}/);
  assert.match(apiCompose, /BAILIAN_API_KEY:\s*\$\{BAILIAN_API_KEY:-\}/);
  assert.doesNotMatch(apiCompose, /JIGASI_BAILIAN_API_KEY|BAILIAN_WORKSPACE_ID/);
  assert.match(apiCompose, /BAILIAN_MINUTES_MODEL:\s*\$\{BAILIAN_MINUTES_MODEL:-qwen3\.7-flash\}/);
  assert.match(envExample, /^MEETING_MINUTES_BAILIAN_ENABLED=true$/m);
  assert.match(envExample, /^MEETING_MINUTES_SCHEDULER_ENABLED=true$/m);
  assert.match(envExample, /^MEETING_MINUTES_FINALIZER_ENABLED=true$/m);
  assert.match(envExample, /^BAILIAN_API_KEY=$/m);
  assert.doesNotMatch(envExample, /^BAILIAN_API_KEY=\S+/m);
});

test('wires Jigasi Bailian ASR credentials only to Jigasi with transcript-only storage', () => {
  const jigasiCompose = composeTemplate.split('  cloudmeet-jigasi:\n')[1]?.split('\n  cloudmeet-jvb:')[0];
  const apiCompose = composeTemplate.split('  cloudmeet-api:\n')[1].split('\n  api-postgres:')[0];
  const prosodyCompose = composeTemplate.split('  cloudmeet-prosody:\n')[1].split('\n  cloudmeet-jicofo:')[0];
  const envExample = fs.readFileSync(path.join(__dirname, 'bundle.env.example'), 'utf8');

  assert.ok(jigasiCompose, 'Compose must define cloudmeet-jigasi');
  assert.match(jigasiCompose, /image:\s*\$\{IMAGE_JIGASI:\?required\}/);
  assert.match(jigasiCompose, /JIGASI_BAILIAN_ASR_ENABLED:\s*\$\{JIGASI_BAILIAN_ASR_ENABLED:-true\}/);
  assert.doesNotMatch(jigasiCompose, /JIGASI_BAILIAN_API_KEY|BAILIAN_WORKSPACE_ID/);
  assert.match(jigasiCompose, /JIGASI_BAILIAN_ASR_MODEL:\s*\$\{JIGASI_BAILIAN_ASR_MODEL:-qwen-audio-3\.0-asr-flash-streaming\}/);
  assert.match(jigasiCompose, /JIGASI_BAILIAN_ASR_CONFIG_URL:\s*http:\/\/api:9000\/mapi\/internal\/jigasi\/v1\/asr-config/);
  assert.doesNotMatch(jigasiCompose, /JIGASI_BAILIAN_ASR_ENDPOINT/);
  assert.match(jigasiCompose, /JIGASI_SIP_ENABLED:\s*\$\{JIGASI_SIP_ENABLED:-false\}/);
  assert.match(jigasiCompose, /JIGASI_BREWERY_ENABLED:\s*"true"/);
  assert.match(jigasiCompose, /JIGASI_TRANSCRIPT_DIR:\s*\/var\/lib\/jigasi\/transcripts/);
  assert.match(jigasiCompose, /\.\/data\/jigasi\/transcripts:\/var\/lib\/jigasi\/transcripts/);
  assert.doesNotMatch(jigasiCompose, /\/audio|\/recording/i);
  assert.doesNotMatch(prosodyCompose, /JIGASI_BAILIAN_API_KEY|BAILIAN_WORKSPACE_ID/);
  assert.match(prosodyCompose, /JIGASI_XMPP_PASSWORD:\s*\$\{JIGASI_XMPP_PASSWORD:\?required\}/);
  const jicofoCompose = composeTemplate.split('  cloudmeet-jicofo:\n')[1].split('\n  cloudmeet-jigasi:')[0];
  assert.match(jicofoCompose, /JIGASI_BREWERY_MUC:\s*JigasiBrewery/);
  assert.match(jicofoCompose, /ENABLE_TRANSCRIPTIONS:\s*"1"/);
  assert.match(jicofoCompose, /JICOFO_TRUSTED_DOMAINS:\s*hidden\.meet\.jitsi,auth\.meet\.jitsi,jigasi/);
  assert.match(envExample, /^JIGASI_BAILIAN_ASR_ENABLED=true$/m);
  assert.doesNotMatch(envExample, /JIGASI_BAILIAN_ASR_ENDPOINT/);
  assert.match(envExample, /^JIGASI_SIP_ENABLED=false$/m);
  assert.match(envExample, /^JIGASI_BAILIAN_API_KEY=$/m);
  assert.match(envExample, /^BAILIAN_WORKSPACE_ID=$/m);
  assert.doesNotMatch(envExample, /^JIGASI_BAILIAN_API_KEY=\S+/m);
});

test('keeps Jitsi transcription enabled in a versioned custom config mounted read-only', () => {
  const customConfig = fs.readFileSync(path.join(__dirname, 'jitsi-web/custom-config.js'), 'utf8');
  const webCompose = composeTemplate.split('  cloudmeet-web:\n')[1].split('\n  cloudmeet-prosody:')[0];

  assert.match(customConfig, /config\.transcription\s*=\s*\{\s*\.\.\.\(config\.transcription\s*\|\|\s*\{\}\),\s*enabled:\s*true,?\s*\}/);
  assert.doesNotMatch(customConfig, /disableClosedCaptions|preferredLanguage|translationLanguages|autoCaptionOnRecord/);
  assert.match(webCompose, /type:\s*bind[\s\S]*?source:\s*\.\/jitsi-web\/custom-config\.js[\s\S]*?target:\s*\/config\/custom-config\.js[\s\S]*?read_only:\s*true[\s\S]*?create_host_path:\s*false/);
});

test('validates an HTTPS origin and public media IPv4 without changing their values', () => {
  assert.deepEqual(validateDeploymentConfig({ publicUrl: 'https://meet.example.com', mediaHost: '203.0.113.9' }), {
    publicUrl: 'https://meet.example.com', hostname: 'meet.example.com', mediaHost: '203.0.113.9',
  });
  assert.deepEqual(validateDeploymentConfig({ publicUrl: 'https://meet.example.com/', mediaHost: '203.0.113.9' }), {
    publicUrl: 'https://meet.example.com', hostname: 'meet.example.com', mediaHost: '203.0.113.9',
  });
});

test('rejects incomplete or non-origin deployment configuration', () => {
  for (const publicUrl of [undefined, '', 'http://meet.example.com', 'https://user:pass@meet.example.com', 'https://meet.example.com/path', 'https://meet.example.com?x=1', 'https://meet.example.com/#frag']) {
    assert.throws(() => validateDeploymentConfig({ publicUrl, mediaHost: '203.0.113.9' }), /HTTPS origin/);
  }
  for (const mediaHost of [undefined, '', '203.0.113.999', '203.0.113', '2001:db8::1', 'media.example.com']) {
    assert.throws(() => validateDeploymentConfig({ publicUrl: 'https://meet.example.com', mediaHost }), /IPv4/);
  }
});


test('accepts only supported architecture and package mode', () => {
  assert.deepEqual(validateSelection({ architecture: 'amd64', mode: 'online' }), { architecture: 'amd64', mode: 'online' });
  assert.throws(() => validateSelection({ architecture: 'armv7', mode: 'online' }), /architecture/);
  assert.throws(() => validateSelection({ architecture: 'arm64', mode: 'hybrid' }), /mode/);
});

test('selects latest formal release and rejects absence of one', () => {
  const releases = [
    { tag_name: 'v3', draft: false, prerelease: true, published_at: '2026-12-03T00:00:00Z' },
    { tag_name: 'v2', draft: false, prerelease: false, published_at: '2026-12-02T00:00:00Z' },
    { tag_name: 'v4', draft: true, prerelease: false, published_at: '2026-12-04T00:00:00Z' },
  ];
  assert.equal(selectFormalRelease(releases).tag_name, 'v2');
  assert.throws(() => selectFormalRelease(releases.slice(0, 1)), /formal release/);
});

test('extracts only the selected service immutable reference from its own release', () => {
  const release = { tag_name: 'v0.0.3', html_url: 'https://example/release', published_at: '2026-12-06T10:35:10Z', body: 'Image: ghcr.io/stevenzxs/cloudmeet-app-web@sha256:' + 'a'.repeat(64) };
  assert.deepEqual(imageReferenceFromRelease({ service: 'app-web', release }), {
    repository: 'ghcr.io/stevenzxs/cloudmeet-app-web', tag: 'v0.0.3', digest: `sha256:${'a'.repeat(64)}`,
    reference: `ghcr.io/stevenzxs/cloudmeet-app-web@sha256:${'a'.repeat(64)}`,
  });
  assert.throws(() => imageReferenceFromRelease({ service: 'app-web', release: { ...release, body: 'no image reference' } }), /exactly one immutable image reference/);
  assert.throws(() => imageReferenceFromRelease({ service: 'app-web', release: { ...release, body: `ghcr.io/stevenzxs/cloudmeet-api@sha256:${'b'.repeat(64)}` } }), /expected repository/);
  assert.throws(() => imageReferenceFromRelease({ service: 'app-web', release: { ...release, body: `ghcr.io/stevenzxs/cloudmeet-app-web@sha256:${'c'.repeat(64)} ghcr.io/stevenzxs/cloudmeet-app-web@sha256:${'d'.repeat(64)}` } }), /exactly one immutable image reference/);
  assert.throws(() => serviceReleaseIdentity({ service: 'app-web', release: { ...release, published_at: '' } }), /metadata is incomplete/);
});

test('records release URL and publication time with an independently selected service digest', () => {
  const release = { tag_name: 'v0.0.3', html_url: 'https://example/release', published_at: '2026-12-06T10:35:10Z', body: `ghcr.io/stevenzxs/cloudmeet-app-web@sha256:${'a'.repeat(64)}` };
  assert.deepEqual(serviceReleaseIdentity({ service: 'app-web', release }), {
    component: 'app-web', repository: 'ghcr.io/stevenzxs/cloudmeet-app-web', tag: 'v0.0.3',
    published_at: release.published_at, url: release.html_url, digest: `sha256:${'a'.repeat(64)}`,
    reference: `ghcr.io/stevenzxs/cloudmeet-app-web@sha256:${'a'.repeat(64)}`,
  });
});

test('selects newest stable numeric GHCR tag by package creation time', () => {
  const versions = [
    { name: `sha256:${'a'.repeat(64)}`, created_at: '2026-12-01T00:00:00Z', metadata: { container: { tags: ['1.2.0', 'latest'] } } },
    { name: `sha256:${'b'.repeat(64)}`, created_at: '2026-12-06T00:00:00Z', metadata: { container: { tags: ['1.3.0-rc.1', 'edge'] } } },
    { name: `sha256:${'c'.repeat(64)}`, created_at: '2026-12-05T00:00:00Z', metadata: { container: { tags: ['1.2.1'] } } },
  ];
  assert.deepEqual(selectLatestGhcrVersion(versions), { tag: '1.2.1', digest: `sha256:${'c'.repeat(64)}`, created_at: '2026-12-05T00:00:00Z' });
  assert.throws(() => selectLatestGhcrVersion(versions.slice(1, 2)), /stable numeric GHCR version/);
  assert.throws(() => selectLatestGhcrVersion([{ name: `sha256:${'d'.repeat(64)}`, created_at: 'not-a-date', metadata: { container: { tags: ['1.4.0'] } } }]), /stable numeric GHCR version/);
});

test('requires exactly one matching release asset', () => {
  const release = { tag_name: 'v1', html_url: 'https://github.com/example/repo/releases/tag/v1', assets: [{ name: 'app.tar.gz', browser_download_url: 'https://example/app.tar.gz' }] };
  assert.equal(selectRequiredAssets({ repository: 'example/repo', release, assetContract: /^app\.tar\.gz$/ }).length, 1);
  assert.throws(() => selectRequiredAssets({ repository: 'example/repo', release: { ...release, assets: [] }, assetContract: /^app\.tar\.gz$/ }), /required asset/);
  assert.throws(() => selectRequiredAssets({ repository: 'example/repo', release: { ...release, assets: [...release.assets, release.assets[0]] }, assetContract: /^app\.tar\.gz$/ }), /ambiguous/i);
});

test('records independently selected source versions and Prosody image identity', () => {
  const manifest = buildManifest({
    architecture: 'arm64', mode: 'online', bundleVersion: '0.1.0',
    releases: { api: { tag: 'v1' }, android: { tag: 'r3' }, electron: { tag: 'r9' } },
    prosody: { tag: 'stable-11248.2', digest: `sha256:${'a'.repeat(64)}` },
  });
  assert.equal(manifest.releases.api.tag, 'v1');
  assert.equal(manifest.releases.android.tag, 'r3');
  assert.equal(manifest.releases.electron.tag, 'r9');
  assert.deepEqual(manifest.prosody, { tag: 'stable-11248.2', digest: `sha256:${'a'.repeat(64)}` });
  assert.equal(manifest.architecture, 'arm64');
});

test('preserves independent component release provenance in the bundle manifest', () => {
  const components = {
    'app-web': { component: 'app-web', repository: 'ghcr.io/stevenzxs/cloudmeet-app-web', tag: 'v0.0.3', published_at: '2026-12-06T10:35:10Z', url: 'https://example/app-web', digest: `sha256:${'a'.repeat(64)}`, reference: `ghcr.io/stevenzxs/cloudmeet-app-web@sha256:${'a'.repeat(64)}` },
    android: { component: 'android', repository: 'stevenzxs/jm', tag: 'android-v1.0.5', published_at: '2026-12-04T02:27:52Z', url: 'https://example/android', asset: 'cloudmeet-android.apk' },
  };
  const manifest = buildManifest({ architecture: 'amd64', mode: 'online', bundleVersion: '0.2.0', releases: { 'app-web': { tag: 'v0.0.3' } }, prosody: { tag: '1.2.1', digest: `sha256:${'b'.repeat(64)}` }, components });
  assert.equal(manifest.components['app-web'].reference, components['app-web'].reference);
  assert.equal(manifest.components['app-web'].published_at, components['app-web'].published_at);
  assert.equal(manifest.components.android.asset, 'cloudmeet-android.apk');
  assert.equal(JSON.stringify(manifest).includes('secret'), false);
});

test('requires eight service references and client payloads in both modes', () => {
  const services = ['gateway', 'app-web', 'api', 'web', 'prosody', 'jicofo', 'jvb', 'jigasi'];
  const online = { files: ['clients/android/app.apk', 'clients/electron/app.msi'], imageArchives: [], imageReferences: services.map(s=>`IMAGE_${s.replaceAll('-','_').toUpperCase()}`) };
  assert.equal(validateBundleLayout({ root: online, architecture: 'amd64', mode: 'online', expectedServices: services }), true);
  assert.throws(() => validateBundleLayout({ root: { ...online, imageArchives: ['images/api.tar'] }, architecture: 'amd64', mode: 'online', expectedServices: services }), /online.*image archive/i);
  const offline = { files: online.files, imageArchives: [...services.map(s => `images/${s}.tar`), 'images/postgres.tar'], imageReferences: services, imageTags:[...services.map(s=>`cloudmeet-bundle/${s}:arm64`),'cloudmeet-bundle/postgres:arm64'] };
  assert.equal(validateBundleLayout({ root: offline, architecture: 'arm64', mode: 'offline', expectedServices: services }), true);
  assert.throws(() => validateBundleLayout({ root: { ...offline, imageArchives: offline.imageArchives.slice(1) }, architecture: 'arm64', mode: 'offline', expectedServices: services }), /image archive/i);
  assert.throws(() => validateBundleLayout({root:{...offline,imageTags:[]},architecture:'arm64',mode:'offline',expectedServices:services}),/local tag/i);
});

test('rewrites Compose image references to immutable digests and local archive tags', () => {
  const compose = `services:\n  gateway:\n    image: \u0024{IMAGE_GATEWAY:?required}\n  api-postgres:\n    image: \u0024{IMAGE_API_POSTGRES:?required}\n`;
  const result = resolveComposeImages(compose, {
    ...Object.fromEntries(['gateway','app-web','api','web','prosody','jicofo','jvb','jigasi'].map(name=>[name,{repository:`ghcr.io/stevenzxs/cloudmeet-${name}`,tag:'v1',reference:`ghcr.io/stevenzxs/cloudmeet-${name}:v1@sha256:${'b'.repeat(64)}`,digest:`sha256:${'b'.repeat(64)}`}]))
  }, { mode: 'offline', architecture: 'amd64' });
  assert.match(result.compose, /image: cloudmeet-bundle\/gateway:amd64/);
  assert.match(result.compose, /image: cloudmeet-bundle\/postgres:amd64/);
  assert.equal(result.images.length, 9);
  assert.match(result.references.join('\n'), /cloudmeet-bundle\/postgres:amd64/);
});

test('maps source release tags to the expected CloudMeet images and validates digest platforms', () => {
  assert.equal(serviceImageRepository('gateway'), 'ghcr.io/stevenzxs/cloudmeet-gateway');
  assert.equal(imageForRelease({ repository: 'ghcr.io/stevenzxs/cloudmeet-api', tag: 'v0.0.6', digest: `sha256:${'d'.repeat(64)}` }).reference,
    `ghcr.io/stevenzxs/cloudmeet-api:v0.0.6@sha256:${'d'.repeat(64)}`);
  assert.equal(validateDigestPlatform({ digest: `sha256:${'d'.repeat(64)}`, platforms: ['linux/amd64', 'linux/arm64'], architecture: 'arm64' }), true);
  assert.throws(() => validateDigestPlatform({ digest: `sha256:${'d'.repeat(64)}`, platforms: ['linux/amd64'], architecture: 'arm64' }), /platform/);
});

test('selects only the expected installable client artifact extension', () => {
  const release={tag_name:'v1',assets:[{name:'cloudmeet-android.apk'},{name:'SHA256SUMS'}]};
  assert.equal(selectClientAsset({release,client:'android'}).name,'cloudmeet-android.apk');
  assert.throws(()=>selectClientAsset({release:{...release,assets:[...release.assets,{name:'other.apk'}]},client:'android'}),/ambiguous/i);
  assert.throws(()=>selectClientAsset({release,client:'electron'}),/required.*asset/i);
});

test('generates exact image environment for online digests and offline local tags', () => {
  const images=Object.fromEntries(['gateway','app-web','api','web','prosody','jicofo','jvb','jigasi'].map(name=>[name,{repository:`ghcr.io/stevenzxs/cloudmeet-${name}`,tag:'test-tag',reference:`ghcr.io/stevenzxs/cloudmeet-${name}:test-tag@sha256:${'e'.repeat(64)}`,digest:`sha256:${'e'.repeat(64)}`}]))
  const online=buildImageEnvironment({images,architecture:'amd64',mode:'online',publicUrl:'https://meet.example.com',mediaHost:'203.0.113.9'});
  assert.match(online,/IMAGE_GATEWAY=ghcr.io\/stevenzxs\/cloudmeet-gateway:test-tag@sha256:/);
  assert.match(online,/IMAGE_API_POSTGRES=postgres:16\.13@sha256:/);
  const offline=buildImageEnvironment({images,architecture:'arm64',mode:'offline',publicUrl:'https://meet.example.com',mediaHost:'203.0.113.9'});
  assert.match(offline,/IMAGE_PROSODY=cloudmeet-bundle\/prosody:arm64/);
  assert.match(offline,/IMAGE_API_POSTGRES=cloudmeet-bundle\/postgres:arm64/);
  assert.match(online,/^PUBLIC_URL=https:\/\/meet\.example\.com$/m);
  assert.match(online,/^MEDIA_HOST=203\.0\.113\.9$/m);
});

test('renders current layout Compose and Caddy templates for the selected deployment', () => {
  const source=require('node:fs').readFileSync('deploy/compose.yaml','utf8');
  const caddy=require('node:fs').readFileSync('deploy/Caddyfile','utf8');
  const images=Object.fromEntries(['gateway','app-web','api','web','prosody','jicofo','jvb','jigasi'].map(name=>[name,{repository:`ghcr.io/stevenzxs/cloudmeet-${name}`,tag:'test-tag',reference:`ghcr.io/stevenzxs/cloudmeet-${name}:test-tag@sha256:${'f'.repeat(64)}`,digest:`sha256:${'f'.repeat(64)}`}]))
  const result=buildComposeBundle({compose:source,images,architecture:'arm64',mode:'offline',publicUrl:'https://meet.example.com',mediaHost:'203.0.113.9'});
  const bootstrap = require('node:fs').readFileSync('deploy/bootstrap-internal-ca.sh','utf8');
  assert.equal(require('./release-bundle.cjs').assertFirstInstallComposeContracts(result.compose,bootstrap),true);
  assert.match(result.compose,/cloudmeet-bundle\/gateway:arm64/);
  assert.match(result.compose,/cloudmeet-bundle\/postgres:arm64/);
  assert.match(result.compose,/\.\/Caddyfile:/);
  assert.match(result.compose,/PUBLIC_URL: https:\/\/meet\.example\.com/);
  assert.match(result.compose,/JVB_ADVERTISE_IPS: 203\.0\.113\.9/);
  assert.doesNotMatch(result.compose,/meet\.stevenzxs\.cn|149\.104\.22\.198/);
  assert.match(result.env,/IMAGE_GATEWAY=cloudmeet-bundle\/gateway:arm64/);
  assert.match(result.env,/^IMAGE_API_POSTGRES=cloudmeet-bundle\/postgres:arm64$/m);
  assert.equal(result.env.split('\n').filter(Boolean).length,11);
  assert.equal(result.serviceReferences.length,8);
  assert.ok(result.references.includes('cloudmeet-bundle/postgres:arm64'));
  const renderedCaddy=renderCaddyfile(caddy,{publicUrl:'https://meet.example.com'});
  assert.match(renderedCaddy,/meet\.example\.com \{/);
  assert.doesNotMatch(renderedCaddy,/meet\.stevenzxs\.cn/);
  const online=buildComposeBundle({compose:source,images,architecture:'amd64',mode:'online',publicUrl:'https://meet.example.com',mediaHost:'203.0.113.9'});
  assert.match(online.compose,/image: ghcr\.io\/stevenzxs\/cloudmeet-app-web:test-tag@sha256:/);
  assert.match(online.compose,/image: postgres:16\.13@sha256:/);
  assert.match(online.env,/^IMAGE_API_POSTGRES=postgres:16\.13@sha256:/m);
});

test('internal CA bootstrap starts gateway first and fails closed before full startup', () => {
  const script=require('node:fs').readFileSync('deploy/bootstrap-internal-ca.sh','utf8');
  const prepareStorage=script.indexOf('chown 1000:1000 -- "$PROSODY_STORAGE_DIR"');
  const gatewayStart=script.indexOf('up -d cloudmeet-gateway');
  const rootSource=script.indexOf('exec -T cloudmeet-gateway cat "$CONTAINER_ROOT"');
  const pemValidation=script.indexOf('openssl x509 -noout',rootSource);
  const fullStart=script.indexOf('"${compose[@]}" up -d\n');
  assert.ok(prepareStorage>=0 && gatewayStart>prepareStorage && rootSource>gatewayStart && pemValidation>rootSource && fullStart>pemValidation);
  assert.match(script,/mkdir -p -- "\$PROSODY_STORAGE_DIR"/);
  assert.match(script,/timeout|deadline|attempt/i);
  assert.match(script,/\[\[ -e "\$DEST" \|\| -L "\$DEST" \]\]/);
  assert.match(script,/--project-name "\$PROJECT"/);
  assert.match(script,/cloudmeet-gateway cat "\$CONTAINER_ROOT"/);
  assert.doesNotMatch(script,/docker compose[^\n]*down|volume rm|prune/);
});

test('bundle installation documentation directs first installs through the CA bootstrap', () => {
  const install=require('node:fs').readFileSync('deploy/BUNDLE-INSTALL.md','utf8');
  assert.match(install,/bootstrap-internal-ca\.sh/);
  assert.match(install,/public root|root certificate/i);
  assert.match(install,/private key.*(remain|stay)|private key.*volume/i);
  assert.match(install,/bundled `Caddyfile`/);
  assert.doesNotMatch(install,/Caddyfile\.public-acme|Caddyfile\.private-ca|config\/Caddyfile/);
});


test('gives mode-specific and correct local startup guidance', () => {
  assert.match(buildBundleReadme({bundleVersion:'1.2.3',architecture:'amd64',mode:'offline'}),/docker load -i images/);
  assert.match(buildBundleReadme({bundleVersion:'1.2.3',architecture:'amd64',mode:'online'}),/registries/);
  assert.match(buildBundleReadme({bundleVersion:'1.2.3',architecture:'amd64',mode:'online'}),/bootstrap-internal-ca\.sh/);
});

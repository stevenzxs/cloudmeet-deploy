const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');

const SERVICES = ['gateway', 'app-web', 'api', 'web', 'prosody', 'jicofo', 'jvb', 'jigasi'];
const SOURCE_REPOSITORIES = {
  gateway: 'stevenzxs/caddy', 'app-web': 'stevenzxs/jitsi-meet-web', api: 'stevenzxs/jitsi-meet-api',
  web: 'stevenzxs/jitsi-meet', prosody: 'stevenzxs/jitsi-meet-prosody', jicofo: 'stevenzxs/jicofo', jvb: 'stevenzxs/jvb', jigasi: 'stevenzxs/cloudmeet-jigasi',
  android: 'stevenzxs/jm', electron: 'stevenzxs/jitsi-meet-electron',
};
const DEPLOYMENT_REPOSITORY = 'stevenzxs/cloudmeet-deploy';
const POSTGRES_IMAGE = { repository: 'postgres', tag: '16.13', digest: 'sha256:5d143123fdf80462d1778cd4f24b9f7ca13c87174bca19141fb194c5a1ebca59', reference: 'postgres:16.13@sha256:5d143123fdf80462d1778cd4f24b9f7ca13c87174bca19141fb194c5a1ebca59' };

function validateSelection({ architecture, mode }) {
  if (!['amd64', 'arm64'].includes(architecture)) throw new Error(`Unsupported architecture: ${architecture}`);
  if (!['online', 'offline'].includes(mode)) throw new Error(`Unsupported mode: ${mode}`);
  return { architecture, mode };
}

function validateDeploymentConfig({ publicUrl, mediaHost }) {
  if (typeof publicUrl !== 'string' || !publicUrl.trim()) throw new Error('A public HTTPS origin is required');
  let parsed;
  try { parsed = new URL(publicUrl.trim()); } catch { throw new Error('A valid public HTTPS origin is required'); }
  if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
    throw new Error('PUBLIC_URL must be an HTTPS origin without credentials, path, query, or fragment');
  }
  if (typeof mediaHost !== 'string' || net.isIP(mediaHost.trim()) !== 4) throw new Error('MEDIA_HOST must be a valid IPv4 address');
  return { publicUrl: parsed.origin, hostname: parsed.hostname, mediaHost: mediaHost.trim() };
}

function selectFormalRelease(releases) {
  const formal = releases.filter(release => !release.draft && !release.prerelease && release.published_at)
    .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at));
  if (!formal.length) throw new Error('No formal release is available');
  return formal[0];
}

function selectRequiredAssets({ repository, release, assetContract }) {
  const matches = release.assets.filter(asset => assetContract.test(asset.name));
  if (!matches.length) throw new Error(`Missing required asset for ${repository} ${release.tag_name}`);
  if (matches.length !== 1) throw new Error(`Ambiguous required asset for ${repository} ${release.tag_name}`);
  return matches;
}

function selectClientAsset({ release, client }) {
  const extension = client === 'android' ? '.apk' : client === 'electron' ? '.msi' : null;
  if (!extension) throw new Error(`Unknown client: ${client}`);
  const matches = release.assets.filter(asset => asset.name.toLowerCase().endsWith(extension));
  if (!matches.length) throw new Error(`Missing required ${client} asset for ${release.tag_name}`);
  if (matches.length !== 1) throw new Error(`Ambiguous ${client} asset for ${release.tag_name}`);
  return matches[0];
}

function buildManifest({ architecture, mode, bundleVersion, releases, prosody, components }) {
  validateSelection({ architecture, mode });
  if (!bundleVersion || !releases || !prosody?.tag || !/^sha256:[a-f0-9]{64}$/.test(prosody.digest)) {
    throw new Error('Bundle version, release identities, and Prosody tag/digest are required');
  }
  return { schemaVersion: 1, bundleVersion, architecture, mode, releases, prosody, ...(components ? { components } : {}) };
}

function serviceImageRepository(service) {
  if (!SERVICES.includes(service)) throw new Error(`Unknown service: ${service}`);
  return `ghcr.io/stevenzxs/cloudmeet-${service}`;
}

function imageReferenceFromRelease({ service, release }) {
  const repository = serviceImageRepository(service);
  const allReferences = [...String(release?.body ?? '').matchAll(/ghcr\.io\/stevenzxs\/cloudmeet-[\w-]+@sha256:[a-f0-9]{64}/g)].map(match => match[0]);
  const matches = [...new Set(allReferences.filter(reference => reference.startsWith(`${repository}@`)))];
  if (matches.length !== 1 || allReferences.length !== 1) {
    throw new Error(`Release ${release?.tag_name ?? ''} must contain exactly one immutable image reference for ${service} in the expected repository`);
  }
  const reference = matches[0];
  return { repository, tag: release.tag_name, digest: reference.slice(reference.lastIndexOf('@') + 1), reference };
}

function serviceReleaseIdentity({ service, release }) {
  if (!release?.tag_name || !release?.published_at || !release?.html_url) throw new Error(`Release metadata is incomplete for ${service}`);
  return { component: service, ...imageReferenceFromRelease({ service, release }), published_at: release.published_at, url: release.html_url };
}

function selectLatestGhcrVersion(versions) {
  const candidates = versions.flatMap(version => (version.metadata?.container?.tags ?? [])
    .filter(tag => /^\d+\.\d+\.\d+$/.test(tag) && /^sha256:[a-f0-9]{64}$/.test(version.name) && version.created_at)
    .map(tag => ({ tag, digest: version.name, created_at: version.created_at })))
    .filter(version => Number.isFinite(Date.parse(version.created_at)))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  if (!candidates.length) throw new Error('No stable numeric GHCR version with a valid digest is available');
  return candidates[0];
}

function imageForRelease({ repository, tag, digest }) {
  if (!repository || !tag || !/^sha256:[a-f0-9]{64}$/.test(digest)) throw new Error('Release image requires repository, tag, and immutable SHA256 digest');
  return { repository, tag, digest, reference: `${repository}:${tag}@${digest}` };
}

function buildImageEnvironment({ images, architecture, mode, publicUrl, mediaHost }) {
  validateSelection({ architecture, mode });
  const deployment = validateDeploymentConfig({ publicUrl, mediaHost });
  return SERVICES.map(service => {
    const image = images[service];
    if (!image || !/^sha256:[a-f0-9]{64}$/.test(image.digest) || typeof image.tag !== 'string' || !image.tag || typeof image.repository !== 'string' || typeof image.reference !== 'string' || !image.reference.endsWith(`@${image.digest}`)) throw new Error(`Missing image identity for ${service}`);
    const value = mode === 'offline' ? `cloudmeet-bundle/${service}:${architecture}` : image.reference;
    return `IMAGE_${service.replaceAll('-', '_').toUpperCase()}=${value}`;
  }).join('\n') + `\nIMAGE_API_POSTGRES=${mode === 'offline' ? `cloudmeet-bundle/postgres:${architecture}` : POSTGRES_IMAGE.reference}\nPUBLIC_URL=${deployment.publicUrl}\nMEDIA_HOST=${deployment.mediaHost}\n`;
}

function renderCaddyfile(caddyfile, { publicUrl }) {
  const { hostname } = validateDeploymentConfig({ publicUrl, mediaHost: '127.0.0.1' });
  const token = '__CLOUDMEET_PUBLIC_HOST__';
  if (!caddyfile.includes(token)) throw new Error('Caddyfile is missing the public-host substitution token');
  return caddyfile.replaceAll(token, hostname);
}

function buildComposeBundle({ compose, images, architecture, mode, publicUrl, mediaHost }) {
  const deployment = validateDeploymentConfig({ publicUrl, mediaHost });
  const result = resolveComposeImages(compose, images, { architecture, mode });
  const bundledCompose = result.compose.replace('./config/Caddyfile', './Caddyfile').replaceAll('__CLOUDMEET_PUBLIC_URL__', deployment.publicUrl).replaceAll('__CLOUDMEET_MEDIA_HOST__', deployment.mediaHost);
  if (bundledCompose.includes('__CLOUDMEET_')) throw new Error('Compose template contains unresolved deployment placeholders');
  const environment = buildImageEnvironment({ images, architecture, mode, publicUrl: deployment.publicUrl, mediaHost: deployment.mediaHost });
  return { compose: bundledCompose, env: environment, references: result.references, serviceReferences: SERVICES.map(service => `IMAGE_${service.replaceAll('-', '_').toUpperCase()}`) };
}

function assertFirstInstallComposeContracts(compose, bootstrap) {
  const services = compose.split(/^  (?=[\w-]+:\s*$)/m);
  const apiService = services.find(section => section.startsWith('cloudmeet-api:\n'));
  const prosodyService = services.find(section => section.startsWith('cloudmeet-prosody:\n'));
  if (!apiService || !/meet:\n\s+aliases:\s*\[api\]/.test(apiService)) {
    throw new Error('cloudmeet-api must expose the api alias on the meet network');
  }
  if (!prosodyService || !/\.\/data\/jitsi\/storage\/prosody:\/var\/lib\/prosody/.test(prosodyService)) {
    throw new Error('Prosody storage bind is missing');
  }
  const prepareStorage = bootstrap?.indexOf('chown 1000:1000 -- "$PROSODY_STORAGE_DIR"') ?? -1;
  const fullStart = bootstrap?.indexOf('"${compose[@]}" up -d', prepareStorage + 1) ?? -1;
  if (prepareStorage < 0 || fullStart < 0 || prepareStorage > fullStart) {
    throw new Error('First-install bootstrap must chown Prosody storage to uid/gid 1000 before starting Prosody');
  }
  return true;
}

function buildBundleReadme({ bundleVersion, architecture, mode }) {
  validateSelection({ architecture, mode });
  const modeSteps = mode === 'offline'
    ? 'Load every archive with `docker load -i images/<name>.tar` before starting Compose. All Compose images, including PostgreSQL, are included.'
    : 'Ensure the target host can access the digest-pinned GHCR images and the pinned PostgreSQL image from their registries.';
  return `# CloudMeet deployment bundle ${bundleVersion}\n\nArchitecture: ${architecture}\nMode: ${mode}\n\n1. Verify files with \`sha256sum -c SHA256SUMS\`.\n2. Copy \`default.env.example\` to \`.env\` and create unique secrets locally.\n3. ${modeSteps}\n4. Review \`INSTALL.md\`, validate configuration with \`docker compose --env-file .env -f compose.yaml config\`, then run \`./bootstrap-internal-ca.sh\` for a first install.\n\nThis bundle assembles existing releases and does not deploy automatically.\n`;
}

function validateDigestPlatform({ digest, platforms, architecture }) {
  if (!/^sha256:[a-f0-9]{64}$/.test(digest)) throw new Error('Invalid image digest');
  if (!platforms.includes(`linux/${architecture}`)) throw new Error(`Image digest has no linux/${architecture} platform`);
  return true;
}

function resolveComposeImages(compose, images, { mode, architecture }) {
  validateSelection({ architecture, mode });
  const imageMap = { ...images, prosody: images.prosody };
  const postgres = POSTGRES_IMAGE;
  if (!compose.includes('${IMAGE_API_POSTGRES:?required}')) throw new Error('Required PostgreSQL image variable not found in Compose configuration');
  for (const service of SERVICES) {
    const image = imageMap[service];
    if (!image || !/^sha256:[a-f0-9]{64}$/.test(image.digest) || typeof image.tag !== 'string' || !image.tag || typeof image.repository !== 'string' || typeof image.reference !== 'string' || !image.reference.endsWith(`@${image.digest}`)) {
      throw new Error(`Missing immutable image identity for ${service}`);
    }
  }
  const result = compose.replace(/image:\s*\$\{IMAGE_([A-Z_]+):\?required\}/g, (whole, key) => {
    const service = key.toLowerCase().replaceAll('_', '-');
    if (key === 'API_POSTGRES') return whole;
    const selected = imageMap[service];
    if (!selected || !/^sha256:[a-f0-9]{64}$/.test(selected.digest)) throw new Error(`Missing immutable image identity for ${service}`);
    return mode === 'offline' ? `image: cloudmeet-bundle/${service}:${architecture}` : `image: ${selected.reference}`;
  });
  const postgresReference = mode === 'offline' ? `cloudmeet-bundle/postgres:${architecture}` : postgres.reference;
  const output = result.replace(/image:\s*\$\{IMAGE_API_POSTGRES:\?required\}/, `image: ${postgresReference}`);
  const references = [...output.matchAll(/^\s*image:\s*([^\s]+)$/gm)].map(match => match[1]);
  return { compose: output, images: mode === 'offline' ? [...SERVICES, 'postgres'] : [], references };
}

function validateBundleLayout({ root, architecture, mode, expectedServices = SERVICES }) {
  validateSelection({ architecture, mode });
  const requiredClients = ['clients/android/', 'clients/electron/'];
  for (const prefix of requiredClients) if (!root.files.some(file => file.startsWith(prefix))) throw new Error(`Missing client payload: ${prefix}`);
  const refs = [...new Set(root.imageReferences)].map(ref => ref.replace(/^IMAGE_/, '').toLowerCase().replaceAll('_', '-')).sort();
  const expected = [...expectedServices].map(ref => ref.replace(/^IMAGE_/, '').toLowerCase().replaceAll('_', '-')).sort();
  if (JSON.stringify(refs) !== JSON.stringify(expected)) throw new Error(`Expected exactly ${expected.length} service image references`);
  const archives = root.imageArchives;
  if (mode === 'online' && archives.length) throw new Error('Online bundle must not contain an image archive');
  if (mode === 'offline') {
    const expectedArchives = [...expectedServices, 'postgres'].sort();
    const archiveNames = archives.map(file => path.basename(file, '.tar')).sort();
    if (JSON.stringify(archiveNames) !== JSON.stringify(expectedArchives)) throw new Error(`Offline bundle requires exactly ${expectedServices.length} service image archives and one postgres image archive`);
    for (const service of expectedServices) {
      if (!root.imageTags?.includes(`cloudmeet-bundle/${service}:${architecture}`)) throw new Error(`Offline image archive is missing local tag for ${service}`);
    }
    if (!root.imageTags?.includes(`cloudmeet-bundle/postgres:${architecture}`)) throw new Error('Offline image archive is missing local tag for postgres');
  }
  return true;
}

async function checksumFile(filePath) {
  const bytes = await fs.readFile(filePath);
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

module.exports = { SERVICES, SOURCE_REPOSITORIES, DEPLOYMENT_REPOSITORY, POSTGRES_IMAGE, validateSelection, validateDeploymentConfig, renderCaddyfile, selectFormalRelease, selectRequiredAssets, selectClientAsset, buildManifest, buildBundleReadme, serviceImageRepository, imageReferenceFromRelease, serviceReleaseIdentity, selectLatestGhcrVersion, imageForRelease, buildImageEnvironment, buildComposeBundle, assertFirstInstallComposeContracts, validateDigestPlatform, validateBundleLayout, checksumFile, resolveComposeImages };

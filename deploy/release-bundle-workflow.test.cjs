const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/release-deployment-bundle.yml'), 'utf8');

test('dispatches one architecture and mode, serializing ledger/release mutation', () => {
  assert.match(workflow, /architecture:[\s\S]*options:\s*\[amd64, arm64\]/);
  assert.match(workflow, /mode:[\s\S]*options:\s*\[online, offline\]/);
  assert.match(workflow, /concurrency:/);
  assert.match(workflow, /cancel-in-progress:\s*false/);
  assert.match(workflow, /group:\s*cloudmeet-deployment-ledger/);
});

test('grants package permissions only where needed and never dispatches upstream builds', () => {
  assert.match(workflow, /packages:\s*read/);
  assert.match(workflow, /contents:\s*write/);
  assert.doesNotMatch(workflow, /workflow_dispatches|gh workflow run|repository_dispatch/);
});

test('uses main for ledger allocation and publishes to the canonical repository', () => {
  assert.match(workflow, /ref:\s*main/);
  assert.match(workflow, /stevenzxs\/cloudmeet-deploy/);
});

test('requires and validates deployment origin and media IP before allocating a version', () => {
  assert.match(workflow, /public_url:[\s\S]*?required:\s*true/);
  assert.match(workflow, /media_host:[\s\S]*?required:\s*true/);
  assert.match(workflow, /validateDeploymentConfig/);
  assert.ok(workflow.indexOf('Validate deployment configuration') < workflow.indexOf('Allocate bundle version'));
  assert.match(workflow, /needs:\s*validate-config/);
  assert.match(workflow,/PUBLIC_URL: \$\{\{ inputs\.public_url \}\}/);
  assert.match(workflow,/MEDIA_HOST: \$\{\{ inputs\.media_host \}\}/);
  assert.match(workflow,/buildComposeBundle\(\{compose:fs\.readFileSync\('deploy\/compose\.yaml'/);
  assert.match(workflow,/renderCaddyfile/);
});

test('keeps the validation step as a valid YAML block scalar', () => {
  assert.match(workflow,/run:\s*>-\s*\n\s+node -e "require\('\.\/deploy\/release-bundle\.cjs'\)\.validateDeploymentConfig\(/);
});

test('resolves each service and client from its own latest formal release', () => {
  assert.match(workflow,/SOURCE_REPOSITORIES/);
  assert.match(workflow,/Workflow image services do not match the release-bundle service contract/);
  assert.match(workflow,/max\(formal,key=lambda r:r\['published_at'\]\)/);
  assert.match(workflow,/latest_release\(repositories\[service\]\)/);
  assert.match(workflow,/stable numeric GHCR version/);
  assert.match(workflow,/re.fullmatch\(r'\\d\+\\\.\\d\+\\\.\\d\+'/);
  assert.match(workflow,/component-releases\.json/);
  assert.match(workflow,/docker login ghcr\.io/);
  assert.match(workflow,/component\/image identity mismatch/);
  assert.match(workflow,/Downloaded \$\{client\} asset does not match release metadata/);
  assert.match(workflow,/assets=\[a for a in release\.get\('assets',\[\]\) if a\.get\('name',''\)\.lower\(\)\.endswith\(extension\)\]/);
  assert.doesNotMatch(workflow,/batch-images\.json|deployment_tag|build-evidence\.json|DEPLOYMENT_REPOSITORY/);
});

test('keeps embedded Python workflow scripts syntactically valid', () => {
  const parsed = spawnSync('python', ['-c', [
    'import sys, yaml',
    'workflow = yaml.safe_load(open(sys.argv[1], encoding="utf-8"))',
    'for step in workflow["jobs"]["assemble"]["steps"]:',
    '    run = step.get("run", "")',
    '    marker = "python3 - <<\'PY\'\\n"',
    '    if marker in run:',
    '        source = run.split(marker, 1)[1].split("\\nPY", 1)[0]',
    '        compile(source, step.get("name", "workflow-step"), "exec")',
  ].join('\n'), path.join(__dirname, '../.github/workflows/release-deployment-bundle.yml')], { encoding: 'utf8' });
  assert.equal(parsed.status, 0, parsed.stderr || parsed.stdout);
});

test('documents independent latest selection and displayed digest timestamps', () => {
  const skill = fs.readFileSync(path.join(__dirname, '../skills/cloudmeet-deploy-help/SKILL.md'), 'utf8');
  assert.match(skill,/latest formal release independently for each/);
  assert.match(skill,/Prosody[\s\S]*GHCR version tag/);
  assert.match(skill,/publication\/creation time/);
  assert.match(skill,/image: ghcr\.io\/stevenzxs\/cloudmeet-app-web@sha256/);
  assert.match(workflow,/GITHUB_STEP_SUMMARY/);
  assert.match(workflow,/const manifest=buildManifest\(\{[^\n]*components\}\)/);
});

test('validates generated archive size only after creating the archive', () => {
  assert.ok(workflow.indexOf('tar -czf') < workflow.indexOf('size=$(stat -c'));
  assert.match(workflow,/test "\$size" -lt 2147483648/);
});

test('checks both OCI and Docker manifest/index media types for image platforms', () => {
  assert.match(workflow,/image\.index\.v1\+json/);
  assert.match(workflow,/manifest\.list\.v2\+json/);
  assert.match(workflow,/image\.manifest\.v1\+json/);
  assert.match(workflow,/manifest\.v2\+json/);
  assert.match(workflow,/docker','manifest','inspect','--verbose'/);
});

test('bundle assembly does not depend on deleted skill directories', () => {
  assert.match(workflow,/cp deploy\/bundle\.env\.example staging\/default\.env\.example/);
  assert.match(workflow,/cp deploy\/BUNDLE-INSTALL\.md staging\/INSTALL\.md/);
  assert.match(workflow,/deploy\/compose\.yaml/);
  assert.match(workflow,/deploy\/Caddyfile/);
  assert.doesNotMatch(workflow,/config\/(docker-compose\.yml|Caddyfile\.)/);
  assert.doesNotMatch(workflow,/skills\/server-build-deploy/);
});

test('bundle stages the internal CA bootstrap before checksumming files', () => {
  const stage=workflow.indexOf('cp deploy/bootstrap-internal-ca.sh staging/bootstrap-internal-ca.sh');
  const checksums=workflow.indexOf("fs.writeFileSync('staging/SHA256SUMS'");
  assert.ok(stage>=0 && checksums>stage);
  assert.match(workflow,/chmod \+x staging\/bootstrap-internal-ca\.sh/);
});

test('bundle assembly guards Prosody storage ownership and the app-web API alias', () => {
  assert.match(workflow,/assertFirstInstallComposeContracts\(compose,fs\.readFileSync\('deploy\/bootstrap-internal-ca\.sh'/);
  const helper=fs.readFileSync(path.join(__dirname, 'release-bundle.cjs'),'utf8');
  assert.match(helper,/function assertFirstInstallComposeContracts\(compose, bootstrap\)/);
});

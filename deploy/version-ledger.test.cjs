const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { allocateNextVersion, nextVersion } = require('./version-ledger.cjs');

async function fixture(ledger) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cloudmeet-deploy-ledger-'));
  const ledgerPath = path.join(dir, 'ledger.json');
  if (ledger !== undefined) await fs.writeFile(ledgerPath, JSON.stringify(ledger));
  return { dir, ledgerPath };
}

test('increments numeric SemVer and records allocation metadata', async () => {
  const { dir, ledgerPath } = await fixture({ schemaVersion: 1, version: '0.0.0' });
  try {
    const result = await allocateNextVersion({ ledgerPath, runId: 'run-1', now: '2026-12-06T00:00:00.000Z' });
    assert.equal(result.version, '0.0.1');
    assert.deepEqual(result.ledger.lastAllocation, { runId: 'run-1', allocatedAt: '2026-12-06T00:00:00.000Z' });
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test('rolls patch and minor components and rejects unsafe overflow', () => {
  assert.equal(nextVersion('1.2.9'), '1.2.10');
  assert.equal(nextVersion('1.2.9007199254740991'), '1.3.0');
  assert.throws(() => nextVersion('9007199254740991.9007199254740991.9007199254740991'), /maximum/);
  assert.throws(() => nextVersion('01.2.3'), /Invalid numeric version/);
});

test('rejects unsupported ledger schema and malformed JSON', async () => {
  const badSchema = await fixture({ schemaVersion: 2, version: '0.0.0' });
  const malformed = await fixture();
  try {
    await assert.rejects(allocateNextVersion({ ledgerPath: badSchema.ledgerPath, runId: 'x' }), /schemaVersion/);
    await fs.writeFile(malformed.ledgerPath, '{');
    await assert.rejects(allocateNextVersion({ ledgerPath: malformed.ledgerPath, runId: 'x' }));
  } finally {
    await fs.rm(badSchema.dir, { recursive: true, force: true });
    await fs.rm(malformed.dir, { recursive: true, force: true });
  }
});

test('serializes concurrent allocations without losing an increment', async () => {
  const { dir, ledgerPath } = await fixture({ schemaVersion: 1, version: '0.0.0' });
  try {
    const results = await Promise.all(['a', 'b', 'c'].map(runId => allocateNextVersion({ ledgerPath, runId })));
    assert.deepEqual(results.map(result => result.version).sort(), ['0.0.1', '0.0.2', '0.0.3']);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test('initializes a missing ledger without skipping the first bundle version', async () => {
  const {dir,ledgerPath}=await fixture();
  try {
    const result=await allocateNextVersion({ledgerPath,runId:'first'});
    assert.equal(result.version,'0.0.1');
    assert.equal(JSON.parse(await fs.readFile(ledgerPath,'utf8')).schemaVersion,1);
  } finally { await fs.rm(dir,{recursive:true,force:true}); }
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('documents workflow inputs, independent resolution, offline completeness and deployment boundary', () => {
  const skill=fs.readFileSync('skills/cloudmeet-deploy-help/SKILL.md','utf8');
  for(const phrase of ['release-deployment-bundle.yml','amd64','arm64','online','offline','Prosody','PostgreSQL','images.json','does not deploy','deployment_tag']) assert.ok(skill.toLowerCase().includes(phrase.toLowerCase()),`missing ${phrase}`);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('documents compose prepare-publish-deploy handoff without changing workflow input contract', () => {
  const skill=fs.readFileSync('skills/cloudmeet-deploy-help/SKILL.md','utf8');
  for(const phrase of ['release-deployment-bundle.yml','amd64','arm64','online','offline','Prosody','PostgreSQL','images.json','deployment_tag','PUBLIC_URL','compose.yaml','git push','是否继续部署','失败日志','禁止部署']) assert.ok(skill.toLowerCase().includes(phrase.toLowerCase()),`missing ${phrase}`);
  assert.match(skill,/workflow_dispatch[^\n]*architecture[^\n]*mode|architecture[^\n]*mode[\s\S]*workflow_dispatch/i);
  assert.match(skill,/After release publication succeeds[\s\S]*是否继续部署/);
  assert.match(skill,/bundle release.*not a deployment/i);
});

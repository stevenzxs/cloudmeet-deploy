const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('documents current-layout build inputs, safe rendering, and publication/deployment approvals', () => {
  const skill=fs.readFileSync('skills/cloudmeet-deploy-help/SKILL.md','utf8');
  for(const phrase of ['release-deployment-bundle.yml','amd64','arm64','online','offline','Prosody','PostgreSQL','images.json','deployment_tag','public_url','media_host','deploy/compose.yaml','deploy/Caddyfile','git push','是否继续部署','失败日志','publishing is not authorization to deploy']) assert.ok(skill.toLowerCase().includes(phrase.toLowerCase()),`missing ${phrase}`);
  assert.match(skill,/public_url[\s\S]*media_host[\s\S]*architecture[\s\S]*mode/i);
  assert.match(skill,/validates them before bundle-version allocation/i);
  assert.match(skill,/\bpublic_url\b[\s\S]*\bmedia_host\b[\s\S]*\barchitecture\b[\s\S]*\bmode\b/i);
  assert.match(skill,/Publishing a bundle is not deployment/i);
  assert.match(skill,/Do not dispatch[\s\S]*explicitly authorizes? (?:the )?release/i);
  assert.match(skill,/完整构建发布提示词[\s\S]*https:\/\/meet\.stevenzxs\.cn[\s\S]*caddy-public-acme[\s\S]*amd64[\s\S]*media_host[\s\S]*mode[\s\S]*授权/i);
  assert.match(skill,/caddy-public-acme[^\n]*不是 workflow 输入/i);
  assert.doesNotMatch(skill,/config\/docker-compose\.yml|config\/Caddyfile\./);
});

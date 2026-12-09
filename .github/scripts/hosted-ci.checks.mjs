import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../workflows/ci.yml',import.meta.url),'utf8');
test('all CI uses pinned read-only hosted jobs, never private runners',()=>{
 assert.deepEqual([...source.matchAll(/^\s+runs-on: (.+)$/gm)].map(x=>x[1]),['ubuntu-latest','ubuntu-latest','ubuntu-latest']);
 assert.match(source,/permissions:\n  contents: read/);
 assert.doesNotMatch(source,/self-hosted|ditrois-ci-ovh|pull_request_target|secrets\./);
 assert.equal([...source.matchAll(/uses: actions\/checkout@/g)].length,[...source.matchAll(/persist-credentials: false/g)].length);
 for(const action of source.matchAll(/uses: [^\s]+@([^\s]+)/g))assert.match(action[1],/^[a-f0-9]{40}$/);
});
test('application checks, evidence and Lighthouse budgets remain enforced',()=>{
 for(const command of ['npm ci','npx prisma validate','npm run lint','npm run typecheck','npm test','npm run build','npm run audit:web','npm audit'])assert.ok(source.includes(command),command);
 assert.doesNotMatch(source,/npm audit.*--omit/);
 assert.match(source,/name: Preserve Lighthouse evidence\n\s+if: always\(\)/);
 const config=JSON.parse(readFileSync(new URL('../../lighthouserc.json',import.meta.url)));
 assert.equal(config.ci.assert.assertions['categories:performance'][1].minScore,0.9);
 assert.equal(config.ci.assert.assertions['categories:accessibility'][1].minScore,0.95);
 assert.equal(config.ci.collect.url.length,7);
 assert.doesNotMatch(source,/continue-on-error|npm audit.*\|\|/);
});
test('initial navigation does not eagerly prefetch unrelated routes',()=>{
 for(const path of ['app/layout.tsx','app/page.tsx','components/job-card.tsx']){
  const source=readFileSync(new URL('../../'+path,import.meta.url),'utf8');
  const links=[...source.matchAll(/<Link\b[^>]*>/g)];
  assert.ok(links.length,path);
  for(const link of links)assert.match(link[0],/prefetch=\{false\}/,path);
 }
});

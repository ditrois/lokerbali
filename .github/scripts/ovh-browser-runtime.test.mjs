import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../workflows/ci.yml',import.meta.url),'utf8');
test('Lighthouse selects executable preinstalled Chrome and retains reports without lowering budgets',()=>{
 assert.match(source,/name: Select preinstalled isolated Chromium\n\s+if: runner.environment == 'self-hosted'/);
 assert.match(source,/test -n "\$browser" && test -x "\$browser"/);
 const selected=source.indexOf('echo "CHROME_PATH=$browser" >> "$GITHUB_ENV"');
 assert.ok(selected>0&&selected<source.indexOf('run: npm run audit:web'));
 assert.match(source,/name: Preserve Lighthouse evidence\n\s+if: always\(\)/);
 const config=JSON.parse(readFileSync(new URL('../../lighthouserc.json',import.meta.url)));
 assert.equal(config.ci.assert.assertions['categories:performance'][1].minScore,0.9);
 assert.equal(config.ci.collect.url.length,7);
});

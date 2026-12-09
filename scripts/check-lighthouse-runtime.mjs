import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

// Verify the exact API consumed by LHCI after replacing its obsolete launcher.
// Node 24 supports require(ESM); do not fall back to the vulnerable old package.
const fromProject = createRequire(import.meta.url);
const fromLhci = createRequire(fromProject.resolve('@lhci/cli/package.json'));
const { Launcher } = fromLhci('chrome-launcher');
assert.equal(typeof Launcher?.getInstallations, 'function');
assert.equal(typeof fromLhci('./src/utils.js').determineChromePath, 'function');
console.log('Lighthouse launcher compatibility verified');

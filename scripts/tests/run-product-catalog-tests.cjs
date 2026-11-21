const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const apiRequire = createRequire(path.join(root, 'artifacts/api-server/package.json'));
const { build } = apiRequire('esbuild');

// Run only against development: the integration cases create temporary catalog
// metadata and remove their own rows in an after hook. No personal data is used.
(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'swatch-catalog-'));
  try {
    const outfile = path.join(temp, 'catalog.test.mjs');
    await build({
      entryPoints: [path.join(root, 'artifacts/api-server/src/lib/product-catalog.test.ts')],
      outfile, platform: 'node', format: 'esm', bundle: true, external: ['pg-native'],
      banner: { js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);" },
    });
    const reportsFile = path.join(temp, 'reports.test.mjs');
    await build({
      entryPoints: [path.join(root, 'artifacts/api-server/src/lib/product-reports.test.ts')],
      outfile: reportsFile, platform: 'node', format: 'esm', bundle: true, external: ['pg-native'],
      banner: { js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);" },
    });
    const purchaseLinksFile = path.join(temp, 'purchase-links.test.mjs');
    await build({
      entryPoints: [path.join(root, 'artifacts/api-server/src/lib/purchase-links.test.ts')],
      outfile: purchaseLinksFile, platform: 'node', format: 'esm', bundle: true, external: ['pg-native'],
      banner: { js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);" },
    });
    const feedbackFile = path.join(temp, 'feedback.test.mjs');
    await build({
      entryPoints: [path.join(root, 'artifacts/api-server/src/lib/feedback.test.ts')],
      outfile: feedbackFile, platform: 'node', format: 'esm', bundle: true, external: ['pg-native'],
      banner: { js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);" },
    });
    const listingFile = path.join(temp, 'listing.test.mjs');
    await build({
      entryPoints: [path.join(root, 'artifacts/api-server/src/lib/product-listing.test.ts')],
      outfile: listingFile, platform: 'node', format: 'esm', bundle: true, external: ['pg-native'],
      banner: { js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);" },
    });
    const reviewModerationFile = path.join(temp, 'review-moderation.test.mjs');
    await build({
      entryPoints: [path.join(root, 'artifacts/api-server/src/lib/review-moderation.test.ts')],
      outfile: reviewModerationFile, platform: 'node', format: 'esm', bundle: true, external: ['pg-native'],
      banner: { js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);" },
    });
    const run = spawnSync(process.execPath, ['--test', path.join(__dirname, 'product-identity.test.cjs'), outfile, reportsFile, purchaseLinksFile, feedbackFile, listingFile, reviewModerationFile], { cwd: root, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production' } });
    if (run.error) throw run.error;
    process.exitCode = run.status ?? 1;
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });

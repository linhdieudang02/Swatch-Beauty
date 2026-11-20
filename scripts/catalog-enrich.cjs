const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const { build } = createRequire(path.join(root, 'artifacts/api-server/package.json'))('esbuild');
(async () => {
  const [action = 'all', ...flags] = process.argv.slice(2);
  if (!['all', 'fragrances', 'snapshots'].includes(action)) throw new Error('Expected all, fragrances, or snapshots');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'swatch-enrich-'));
  try {
    let input = path.join(root, `artifacts/api-server/catalog/${action === 'snapshots' ? 'listing-snapshots' : 'fragrances'}.json`);
    if (action === 'all') {
      const seed = path.join(temp, 'seed.cjs');
      await build({ entryPoints: [path.join(root, 'artifacts/swatch/src/lib/data.ts')], outfile: seed,
        bundle: true, platform: 'node', format: 'cjs', define: { 'import.meta.env.BASE_URL': '"/"' } });
      input = path.join(temp, 'catalog.json');
      fs.writeFileSync(input, JSON.stringify(require(seed).PRODUCTS));
    }
    const entry = path.join(temp, 'enrich.mjs');
    await build({ entryPoints: [path.join(root, 'artifacts/api-server/src/scripts/enrich-catalog.ts')], outfile: entry,
      bundle: true, platform: 'node', format: 'esm', external: ['pg-native'],
      banner: { js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);" } });
    const run = spawnSync(process.execPath, [entry, action, input, ...flags], { stdio: 'inherit', cwd: root, env: { ...process.env, NODE_ENV: 'production' } });
    process.exitCode = run.status ?? 1;
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
})().catch(() => { console.error('Catalog enrichment could not start.'); process.exitCode = 1; });

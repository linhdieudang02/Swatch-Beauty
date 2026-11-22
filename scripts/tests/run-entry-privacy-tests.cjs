const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const apiRequire = createRequire(path.join(root, 'artifacts/api-server/package.json'));
const { build } = apiRequire('esbuild');
(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'swatch-entry-privacy-'));
  try {
    const outfile = path.join(temp, 'entries.test.mjs');
    await build({
      entryPoints: [path.join(root, 'artifacts/api-server/src/lib/entries.test.ts')],
      outfile, platform: 'node', format: 'esm', bundle: true, external: ['pg-native'],
      banner: { js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);" },
    });
    const result = spawnSync(process.execPath, ['--test', outfile], { cwd: root, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production' } });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });

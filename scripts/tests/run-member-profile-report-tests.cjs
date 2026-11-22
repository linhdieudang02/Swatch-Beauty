const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const apiRequire = createRequire(path.join(root, 'artifacts/api-server/package.json'));
const { build } = apiRequire('esbuild');

(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'swatch-member-reports-'));
  try {
    const outfile = path.join(temp, 'member-profile-reports.test.mjs');
    await build({
      entryPoints: [path.join(root, 'artifacts/api-server/src/lib/member-profile-reports.test.ts')],
      outfile, platform: 'node', format: 'esm', bundle: true, external: ['pg-native'],
      banner: { js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);" },
    });
    const run = spawnSync(process.execPath, ['--test', outfile], {
      cwd: root, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production' },
    });
    if (run.error) throw run.error;
    process.exitCode = run.status ?? 1;
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });

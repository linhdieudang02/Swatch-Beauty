const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const { build } = createRequire(path.join(root, 'artifacts/api-server/package.json'))('esbuild');

(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'swatch-auth-'));
  try {
    const outfile = path.join(temp, 'auth.test.mjs');
    await build({
      entryPoints: [path.join(root, 'artifacts/api-server/src/lib/auth.test.ts')],
      outfile, platform: 'node', format: 'esm', bundle: true, external: ['pg-native'],
      banner: { js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);" },
    });
    const result = spawnSync(process.execPath, ['--test', outfile, path.join(root, 'artifacts/api-server/scripts/migrate-auth.test.mjs')], {
      cwd: root, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production' },
    });
    process.exitCode = result.status ?? 1;
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
})().catch(() => { console.error('Authentication regression runner failed.'); process.exitCode = 1; });

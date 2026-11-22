const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const { build } = createRequire(path.join(root, 'artifacts/api-server/package.json'))('esbuild');

(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'swatch-member-directory-'));
  try {
    const outfile = path.join(temp, 'member-directory.test.mjs');
    await build({
      entryPoints: [path.join(root, 'artifacts/api-server/src/lib/member-directory.test.ts')],
      outfile,
      platform: 'node',
      format: 'esm',
      bundle: true,
    });
    const result = spawnSync(process.execPath, ['--test', outfile], { cwd: root, stdio: 'inherit' });
    process.exitCode = result.status ?? 1;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
})().catch(() => {
  console.error('Member directory regression tests failed.');
  process.exitCode = 1;
});

const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const { build } = createRequire(path.join(root, 'artifacts/api-server/package.json'))('esbuild');

(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'swatch-admin-roles-'));
  try {
    const outfile = path.join(temp, 'admin-roles.test.mjs');
    await build({
      entryPoints: [path.join(root, 'artifacts/api-server/src/routes/admin-roles.test.ts')],
      outfile, platform: 'node', format: 'esm', bundle: true, external: ['pg-native'],
      banner: { js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);" },
      plugins: [{
        name: 'role-test-auth-boundary',
        setup(build) {
          build.onResolve({ filter: /^\.\.\/middlewares\/clerk-auth$/ }, () => ({
            path: 'role-test-auth', namespace: 'role-test-auth',
          }));
          build.onLoad({ filter: /.*/, namespace: 'role-test-auth' }, () => ({
            contents: "export function getAuth(req) { return { userId: req.get('x-test-user') ?? null }; }",
            loader: 'ts',
          }));
        },
      }],
    });
    const result = spawnSync(process.execPath, ['--test', outfile], {
      cwd: root, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production' },
    });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });

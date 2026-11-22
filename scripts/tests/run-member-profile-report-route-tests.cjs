const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const apiRequire = createRequire(path.join(root, 'artifacts/api-server/package.json'));
const { build } = apiRequire('esbuild');

(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'swatch-member-report-routes-'));
  try {
    const outfile = path.join(temp, 'member-profile-report-routes.test.mjs');
    await build({
      entryPoints: [path.join(root, 'artifacts/api-server/src/routes/member-profile-report-routes.test.ts')],
      outfile,
      platform: 'node',
      format: 'esm',
      bundle: true,
      external: ['pg-native'],
      banner: { js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);" },
      plugins: [{
        name: 'route-test-auth',
        setup(build) {
          build.onResolve({ filter: /^\.\.\/middlewares\/clerk-auth$/ }, () => ({
            path: 'clerk-auth-test-double',
            namespace: 'route-test',
          }));
          build.onLoad({ filter: /.*/, namespace: 'route-test' }, () => ({
            contents: 'export function getAuth(req) { return { userId: req.header("x-test-user") || null }; }',
            loader: 'js',
          }));
          build.onResolve({ filter: /^\.\.\/lib\/app-access$/ }, () => ({
            path: 'app-access-test-double',
            namespace: 'route-test-app-access',
          }));
          build.onLoad({ filter: /.*/, namespace: 'route-test-app-access' }, () => ({
            contents: 'export async function verifiedAppAccess(req) { return { access: { canReview: req.header("x-test-reviewer") === "true" } }; }',
            loader: 'js',
          }));
          build.onResolve({ filter: /^\.\.\/lib\/member-profile-report-notifications$/ }, () => ({
            path: 'report-notifications-test-double',
            namespace: 'route-test-notifications',
          }));
          build.onLoad({ filter: /.*/, namespace: 'route-test-notifications' }, () => ({
            contents: 'export async function notifyMemberProfileReportReviewers() {}',
            loader: 'js',
          }));
        },
      }],
    });
    const run = spawnSync(process.execPath, ['--test', outfile], {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, NODE_ENV: 'production' },
    });
    if (run.error) throw run.error;
    process.exitCode = run.status ?? 1;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

// Operator-only command. Never exposed by HTTP or run automatically at startup.
import pg from 'pg';

const [action, email, ...extra] = process.argv.slice(2);
if (!['grant', 'revoke'].includes(action) || !email?.includes('@') || extra.length) {
  console.error('Usage: node artifacts/api-server/scripts/catalog-reviewer.mjs grant|revoke <verified-email>');
  process.exit(1);
}
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
try {
  await client.query('BEGIN');
  const result = await client.query('SELECT id FROM auth_user WHERE lower(email) = $1 AND email_verified = true FOR UPDATE', [email.trim().toLowerCase()]);
  if (result.rows.length !== 1) throw new Error('Expected one verified account');
  const id = result.rows[0].id;
  const current = await client.query('SELECT roles FROM auth_access WHERE user_id = $1 FOR UPDATE', [id]);
  const roles = new Set(current.rows[0]?.roles ?? []);
  if (action === 'grant') roles.add('catalog_reviewer'); else roles.delete('catalog_reviewer');
  await client.query(`INSERT INTO auth_access (user_id, roles) VALUES ($1, $2::jsonb)
    ON CONFLICT (user_id) DO UPDATE SET roles = EXCLUDED.roles, updated_at = now()`, [id, JSON.stringify([...roles])]);
  await client.query('COMMIT');
  console.info(action === 'grant' ? 'Catalog reviewer access granted.' : 'Catalog reviewer access revoked. Other permissions were preserved.');
} catch {
  await client.query('ROLLBACK');
  console.error('Could not change access. Check the target database and existing verified account.');
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}

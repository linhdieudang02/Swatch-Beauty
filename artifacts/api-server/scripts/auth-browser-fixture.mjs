// Local test fixtures only; never exposed over HTTP.
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';

if (process.env.NODE_ENV === 'production') throw new Error('Browser fixtures are development-only.');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
try {
  const action = process.argv[2];
  if (action === 'create') {
    const suffix = randomUUID();
    const password = `QA-only-${randomUUID()}`;
    const hash = await hashPassword(password);
    const accounts = [];
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const label of ['a', 'b']) {
        const id = `qa-auth-browser-${suffix}-${label}`;
        const email = `delivered+${suffix}-${label}@resend.dev`;
        await client.query('INSERT INTO auth_user (id,name,email,email_verified) VALUES ($1,$2,$3,true)', [id, `QA ${label.toUpperCase()}`, email]);
        await client.query('INSERT INTO auth_account (id,account_id,provider_id,user_id,password) VALUES ($1,$2,$3,$2,$4)', [randomUUID(), id, 'credential', hash]);
        accounts.push({ id, email, password });
      }
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
    console.info(JSON.stringify({ suffix, accounts }));
  } else if (action === 'cleanup' && /^[0-9a-f-]{36}$/.test(process.argv[3] ?? '')) {
    const suffix = process.argv[3];
    await pool.query('DELETE FROM auth_user WHERE id = ANY($1::text[])', [[`qa-auth-browser-${suffix}-a`, `qa-auth-browser-${suffix}-b`]]);
    console.info('Browser test accounts removed.');
  } else throw new Error('Expected create or cleanup <fixture-suffix>');
} finally {
  await pool.end();
}

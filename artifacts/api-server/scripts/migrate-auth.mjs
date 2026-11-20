// Operator-only DML migration. Apply the schema through development/Publish first.
// No passwords, session tokens, local browser content, or raw records are exported.
import pg from 'pg';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const knownRoles = ['admin', 'developer', 'catalog_reviewer'];
export function normalizeLegacyAccount(user) {
  const primary = user.email_addresses?.find(e => e.id === user.primary_email_address_id);
  if (!primary?.email_address || !user.id) throw new Error('A legacy account has no primary email; resolve it before cutover.');
  const email = primary.email_address.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('A legacy primary email is invalid; resolve it before cutover.');
  const metadata = user.public_metadata ?? {};
  const roles = new Set([metadata.role, ...(Array.isArray(metadata.roles) ? metadata.roles : [])]);
  return {
    id: user.id,
    email,
    emailVerified: primary.verification?.status === 'verified',
    name: [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username || 'Beauty lover',
    image: user.image_url || null,
    roles: knownRoles.filter(role => roles.has(role)),
    createdAt: new Date(user.created_at || Date.now()),
  };
}

export async function migrateAuth(action = 'check') {
  if (!['check', 'apply'].includes(action)) throw new Error('Usage: node artifacts/api-server/scripts/migrate-auth.mjs check|apply');
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  try {
    const completed = await client.query("SELECT key FROM auth_migration WHERE key = 'clerk-to-better-auth'");
    if (completed.rowCount) {
      console.info('Account migration already completed. No accounts or permissions changed.');
      return;
    }
    if (!process.env.CLERK_SECRET_KEY) throw new Error('The original Clerk connection is required for the one-time identity import.');
    const accounts = [];
    for (let offset = 0; ; offset += 100) {
      const response = await fetch(`https://api.clerk.com/v1/users?limit=100&offset=${offset}`, {
        headers: { Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}` },
      });
      if (!response.ok) throw new Error('Legacy accounts could not be read. Check the original Clerk environment. No migration completed.');
      const users = await response.json();
      if (!Array.isArray(users)) throw new Error('Unexpected legacy account response. No migration completed.');
      accounts.push(...users.map(normalizeLegacyAccount));
      if (users.length < 100) break;
    }
    if (new Set(accounts.map(a => a.email)).size !== accounts.length) throw new Error('Legacy primary emails conflict. Resolve duplicate accounts before cutover.');
    console.info(`Validated ${accounts.length} legacy accounts; ${accounts.filter(a => a.emailVerified).length} already have verified primary emails.`);
    if (action === 'check') return;
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(734928162)');
    const locked = await client.query("SELECT key FROM auth_migration WHERE key = 'clerk-to-better-auth'");
    if (locked.rowCount) { await client.query('ROLLBACK'); return; }
    for (const account of accounts) {
      const existing = await client.query('SELECT id, email FROM auth_user WHERE id = $1 OR lower(email) = $2', [account.id, account.email]);
      if (existing.rows.some(row => row.id !== account.id || row.email.toLowerCase() !== account.email)) {
        throw new Error('An identity conflict requires operator review. Nothing was merged or reassigned.');
      }
      await client.query(`INSERT INTO auth_user (id, name, email, email_verified, image, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, now()) ON CONFLICT (id) DO NOTHING`,
      [account.id, account.name, account.email, account.emailVerified, account.image, account.createdAt]);
      await client.query(`INSERT INTO auth_access (user_id, roles) VALUES ($1, $2::jsonb)
        ON CONFLICT (user_id) DO NOTHING`, [account.id, JSON.stringify(account.roles)]);
    }
    await client.query("INSERT INTO auth_migration (key) VALUES ('clerk-to-better-auth')");
    await client.query('COMMIT');
    console.info('Account migration completed. Original IDs and permissions were preserved. Users must set a new password through email recovery.');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  migrateAuth(process.argv[2]).catch(() => {
    // Never dump DB/API errors: they can include identities or credentials.
    console.error('Account migration did not complete. Check schema availability, original Clerk access, and duplicate or missing primary emails. No existing data was reassigned.');
    process.exitCode = 1;
  });
}

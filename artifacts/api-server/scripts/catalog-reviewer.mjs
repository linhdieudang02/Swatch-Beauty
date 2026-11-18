// Operator-only command. Never exposed by HTTP or run automatically at startup.
import { clerkClient } from '@clerk/express';

const [action, email, ...extra] = process.argv.slice(2);
if (!['grant', 'revoke'].includes(action) || !email?.includes('@') || extra.length) {
  console.error('Usage: node artifacts/api-server/scripts/catalog-reviewer.mjs grant|revoke <verified-email>');
  process.exit(1);
}
try {
  const users = await clerkClient.users.getUserList({ emailAddress: [email], limit: 10 });
  const exact = users.data.filter(user => user.emailAddresses.some(address =>
    address.emailAddress.toLowerCase() === email.toLowerCase() && address.verification?.status === 'verified',
  ));
  if (exact.length !== 1) throw new Error('Expected one existing account with this verified email. No role changed.');
  const user = exact[0];
  if (action === 'grant' && user.publicMetadata.role && user.publicMetadata.role !== 'catalog_reviewer')
    throw new Error('This account already has another role. No role changed.');
  if (action === 'grant') {
    await clerkClient.users.updateUserMetadata(user.id, { publicMetadata: { role: 'catalog_reviewer' } });
  } else if (user.publicMetadata.role === 'catalog_reviewer') {
    await clerkClient.users.updateUserMetadata(user.id, { publicMetadata: { role: null } });
  }
  console.info(action === 'grant' ? 'Catalog reviewer access granted.' : 'Catalog reviewer access revoked.');
} catch {
  // Avoid printing user records, email addresses or authentication details.
  console.error('Could not change access. Check the target Clerk environment, verified account and existing role.');
  process.exitCode = 1;
}

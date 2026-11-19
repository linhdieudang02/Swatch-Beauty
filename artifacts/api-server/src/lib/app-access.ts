import { clerkClient, getAuth } from '@clerk/express';
import type { Request } from 'express';
import { appPermissions } from './app-permissions';
import { grantConfiguredOwner } from './owner-bootstrap';

export class AppError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export async function verifiedAppAccess(req: Request) {
  const userId = getAuth(req).userId;
  if (!userId) throw new AppError(401, 'Sign in to continue.');
  // Privileges come only from a fresh server-side provider lookup.
  const user = await grantConfiguredOwner(await clerkClient.users.getUser(userId));
  return { userId, access: appPermissions(user.publicMetadata) };
}

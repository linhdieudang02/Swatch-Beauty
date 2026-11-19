import type { AppAccess } from '@workspace/api-zod';

const knownRoles = ['admin', 'developer', 'catalog_reviewer'] as const;
export function appPermissions(metadata: Record<string, unknown>): AppAccess {
  const values = new Set([metadata.role, ...(Array.isArray(metadata.roles) ? metadata.roles : [])]);
  const roles = knownRoles.filter(role => values.has(role));
  const canAdmin = roles.includes('admin') || roles.includes('developer');
  return { roles, canAdmin, canDevelop: roles.includes('developer'), canReview: canAdmin || roles.includes('catalog_reviewer') };
}

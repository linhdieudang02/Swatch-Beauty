import { getAuth as getClerkAuth } from '@clerk/express';
import type { Request } from 'express';

export function getAuth(req: Request) {
  return { userId: getClerkAuth(req).userId ?? null };
}

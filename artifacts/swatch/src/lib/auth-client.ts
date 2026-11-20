import { createAuthClient } from 'better-auth/react';

export const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
export const authClient = createAuthClient({
  baseURL: `${window.location.origin}${basePath}`,
  basePath: '/api/auth',
  fetchOptions: { credentials: 'include' },
});

export function useUser() {
  const session = authClient.useSession();
  return {
    user: session.data?.user ?? null,
    isSignedIn: !!session.data?.user?.emailVerified,
    isLoaded: !session.isPending,
    error: session.error,
    refetch: session.refetch,
  };
}

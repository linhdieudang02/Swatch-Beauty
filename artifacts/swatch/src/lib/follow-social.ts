import type { QueryClient } from '@tanstack/react-query';
import { getGetMemberSocialQueryKey } from '@workspace/api-client-react';

export async function refreshMemberFollowSocial(
  queryClient: Pick<QueryClient, 'invalidateQueries'>,
  viewerId: string,
  memberId: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: getGetMemberSocialQueryKey(viewerId) }),
    queryClient.invalidateQueries({ queryKey: getGetMemberSocialQueryKey(memberId) }),
  ]);
}

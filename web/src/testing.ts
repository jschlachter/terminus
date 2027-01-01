import { QueryClient } from '@tanstack/react-query';
import { meQuery, type User } from './api';

// Shared by the tests.

export const sam: User = {
  username: 'sam', email: 'sam@example.com', firstName: 'Sam', lastName: 'Lee',
  theme: 'system', startPage: 'today', issueView: 'all', singleKeyShortcuts: true, timeZone: 'America/Chicago',
};

/** A query client with this user signed in, for tests that render pages without Layout. */
export function signedInClient(me = sam) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(meQuery.queryKey, me);
  return queryClient;
}

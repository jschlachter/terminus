import { QueryClient } from '@tanstack/react-query';
import { meQuery, type Unseen, type User } from './api';

// Shared by the tests.

export const sam: User = {
  username: 'sam', email: 'sam@example.com', firstName: 'Sam', lastName: 'Lee',
  theme: 'system', startPage: 'today', issueView: 'all', singleKeyShortcuts: true, timeZone: 'America/Chicago',
};

/**
 * Stands in for the API's operations on unseen items. Its answer is undefined for
 * any other request. sent holds the bodies of the requests that marked something.
 */
export function unseenApi(unseen: Partial<Unseen> = {}) {
  const api = {
    unseen: { events: [], issues: [], asOf: '2026-07-15T19:30:00.123456Z', ...unseen } as Unseen,
    down: false,
    sent: [] as { path: string; body: unknown }[],
    answer(path: string, init?: RequestInit) {
      const [, kind, id] = path.match(/^\/api\/(events|issues)\/(\d+)\/seen$/) ?? [];
      if (!kind && path !== '/api/unseen' && path !== '/api/seen') return undefined;
      if (api.down) return Response.json({ detail: 'Marks are down' }, { status: 500 });
      if (path === '/api/unseen') return Response.json(api.unseen);
      api.sent.push({ path, body: JSON.parse(init!.body as string) });
      if (kind === 'events' || kind === 'issues') api.unseen = { ...api.unseen, [kind]: api.unseen[kind].filter(other => other !== Number(id)) };
      else api.unseen = { ...api.unseen, events: [], issues: [] };
      return new Response(null, { status: 204 });
    },
  };
  return api;
}

/** A query client with this user signed in, for tests that render pages without Layout. */
export function signedInClient(me = sam) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(meQuery.queryKey, me);
  return queryClient;
}

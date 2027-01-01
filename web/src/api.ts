import { MutationCache, QueryCache, QueryClient, queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { components } from './api-types';

type Schemas = components['schemas'];
export type Event = Schemas['Event'];
export type EventInput = Schemas['EventInput'];
export type EventUpdate = Schemas['EventUpdate'];
export type Issue = Schemas['Issue'];
export type IssueInput = Schemas['IssueInput'];
export type IssueUpdate = Schemas['IssueUpdate'];
export type IssuePatch = Schemas['IssuePatch'];
export type Unseen = Schemas['Unseen'];
export type User = Schemas['User'];
export type UserPatch = Schemas['UserPatch'];
export type Registration = Schemas['Registration'];
export type Credentials = Schemas['Credentials'];
export type PasswordChange = Schemas['PasswordChange'];

export class ApiError extends Error {
  status: number;
  /** Messages by field name, for errors in the request body. */
  fields: Record<string, string>;

  constructor(status: number, problem: Schemas['ErrorModel']) {
    super(problem.detail ?? 'Something went wrong. Please try again.');
    this.status = status;
    this.fields = Object.fromEntries(
      (problem.errors ?? [])
        .filter(e => e.location?.startsWith('body.'))
        .map(e => [e.location!.slice('body.'.length), e.message ?? 'Invalid value']),
    );
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Network error. Please try again.');
  }
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => ({})));
  return res.status === 204 ? (undefined as T) : res.json();
}

/** True when a request was refused because nobody is signed in. */
export const isSignedOut = (error: Error | null) => error instanceof ApiError && error.status === 401;

export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: () => request<User>('GET', '/api/me'),
});

export function createQueryClient() {
  // Asks again who is signed in, so that Layout notices when the session has ended.
  const onError = (error: Error) => {
    if (isSignedOut(error)) void client.invalidateQueries({ queryKey: meQuery.queryKey });
  };
  const client = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.queryKey[0] !== meQuery.queryKey[0]) onError(error);
      },
    }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      // An error response from the API won't change on a retry; a network error might.
      queries: { retry: (failures, error) => !(error instanceof ApiError) && failures < 3 },
    },
  });
  return client;
}

/** Whoever is signed in. Layout loads it, and shows pages only once it has. */
export const useMe = () => useQuery({ ...meQuery, enabled: false }).data!;

/** Creates an account or signs in to one. */
function useStartSession<Input>(path: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input) => request<User>('POST', path, input),
    onSuccess: user => {
      queryClient.setQueryData(meQuery.queryKey, user);
    },
  });
}

export const useRegister = () => useStartSession<Registration>('/api/auth/register');
export const useLogin = () => useStartSession<Credentials>('/api/auth/login');

/** Signs out, and forgets what was loaded so that the next person doesn't see it. */
export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      request<void>('POST', '/api/auth/logout').catch((error: Error) => {
        if (!isSignedOut(error)) throw error; // Otherwise the session had already ended.
      }),
    onSuccess: () => queryClient.removeQueries(),
  });
}

/** Changes only the given parts of the profile and preferences. */
export function usePatchMe() {
  const queryClient = useQueryClient();
  return useMutation({
    scope: { id: 'me' }, // One at a time, so that the last choice wins.
    mutationFn: (patch: UserPatch) => request<User>('PATCH', '/api/me', patch),
    onSuccess: async (user, patch) => {
      await queryClient.cancelQueries({ queryKey: meQuery.queryKey }); // A refresh may hold the old values.
      queryClient.setQueryData(meQuery.queryKey, user);
      if (patch.timeZone) queryClient.removeQueries({ queryKey: ['events'] }); // They hold times in the old zone.
    },
  });
}

export const useChangePassword = () =>
  useMutation({ mutationFn: (change: PasswordChange) => request<void>('POST', '/api/me/password', change) });

export const eventsQuery = (from: string, to: string) =>
  queryOptions({
    queryKey: ['events', { from, to }],
    queryFn: () => request<Event[]>('GET', `/api/events?from=${from}&to=${to}`),
    refetchInterval: 60_000, // Pauses while the page is hidden.
  });

export const eventQuery = (id: string) =>
  queryOptions({
    queryKey: ['events', id],
    queryFn: () => request<Event>('GET', `/api/events/${encodeURIComponent(id)}`),
  });

export const issuesQuery = queryOptions({
  queryKey: ['issues'],
  queryFn: () => request<Issue[]>('GET', '/api/issues'),
  refetchInterval: 60_000, // Pauses while the page is hidden.
});

export const issueQuery = (id: string) =>
  queryOptions({
    queryKey: ['issues', id],
    queryFn: () => request<Issue>('GET', `/api/issues/${encodeURIComponent(id)}`),
  });

/** The IDs of events and issues that someone else added or changed since this account last saw them. */
export const unseenQuery = queryOptions({
  queryKey: ['unseen'],
  queryFn: () => request<Unseen>('GET', '/api/unseen'),
  refetchInterval: 60_000, // Pauses while the page is hidden.
});

/** Also refreshes while no page shows marks, so that going back to a list doesn't briefly show an old one. */
const refreshUnseen = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: unseenQuery.queryKey, refetchType: 'all' });

/** Marks an item as seen while its details show, and again when they change. If that fails, the next opening tries again. */
export function useMarkSeen(kind: 'events' | 'issues', { id, updatedAt }: { id: number; updatedAt: string }) {
  const queryClient = useQueryClient();
  const { mutate } = useMutation({
    mutationFn: (version: { updatedAt: string }) => request<void>('PUT', `/api/${kind}/${id}/seen`, version),
    onSuccess: () => void refreshUnseen(queryClient),
  });
  // updatedAt goes back as it came, because a Date would drop the microseconds.
  useEffect(() => mutate({ updatedAt }), [mutate, updatedAt]);
}

/** Marks everything as seen, except what changed after the given list was made. */
export function useMarkAllSeen(onMarked: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ asOf }: Unseen) => request<void>('POST', '/api/seen', { asOf }),
    onSuccess: () => {
      onMarked();
      return refreshUnseen(queryClient);
    },
  });
}

/** Shows a saved item everywhere right away, then refreshes the affected queries. */
function storeSaved<Item extends { id: number }>(queryClient: QueryClient, kind: 'events' | 'issues', item: Item) {
  queryClient.setQueryData([kind, String(item.id)], item);
  queryClient.setQueryData<Item[]>([kind], items => items?.map(other => (other.id === item.id ? item : other)));
  void queryClient.invalidateQueries({ queryKey: [kind] });
  void refreshUnseen(queryClient); // Saving an item marks it as seen.
}

/** Creates an item, or updates it when id is given, and refreshes the affected queries. */
function useSave<Input, Item extends { id: number }>(kind: 'events' | 'issues', id?: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input) =>
      id === undefined
        ? request<Item>('POST', `/api/${kind}`, input)
        : request<Item>('PUT', `/api/${kind}/${id}`, input),
    onSuccess: item => storeSaved(queryClient, kind, item),
    // Returned, so the save stays pending until the latest version is loaded.
    onError: error => (isConflict(error) ? queryClient.invalidateQueries({ queryKey: [kind] }) : undefined),
  });
}

export const useSaveEvent = (id?: number) => useSave<EventInput | EventUpdate, Event>('events', id);
export const useSaveIssue = (id?: number) => useSave<IssueInput | IssueUpdate, Issue>('issues', id);

/** Changes only the given fields of an issue. */
export function usePatchIssue(id: number, onSaved?: (issue: Issue) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: IssuePatch) => request<Issue>('PATCH', `/api/issues/${id}`, patch),
    // Not left to mutate's own onSuccess, which is skipped if the change removes the component.
    onSuccess: issue => {
      storeSaved(queryClient, 'issues', issue);
      onSaved?.(issue);
    },
  });
}

export function useDelete(kind: 'events' | 'issues', id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => request<void>('DELETE', `/api/${kind}/${id}`),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: [kind, String(id)] });
      void queryClient.invalidateQueries({ queryKey: [kind] });
    },
  });
}

/** True when a save was refused because the item has changed since it was loaded. */
export const isConflict = (error: Error | null) => error instanceof ApiError && error.status === 409;

/** True when a detail page's ID doesn't match anything, including one that isn't a number. */
export const isMissing = (error: Error | null) =>
  error instanceof ApiError && (error.status === 404 || error.status === 422);

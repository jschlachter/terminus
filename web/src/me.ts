import type { User } from './api';

// What the signed-in account means for the rest of the app.

/** The name used for Reporter and "My issues". */
export const fullName = (me: User) => `${me.firstName} ${me.lastName}`;

/** The issues assigned to this person. */
export const myIssuesPath = (me: User) => `/issues?${new URLSearchParams({ assignee: fullName(me) })}`;

/** The issue list, in the view that the account prefers. */
export const issuesPath = (me: User) => (me.issueView === 'mine' ? myIssuesPath(me) : '/issues');

/** The page that the account starts with. */
export const startPath = (me: User) => (me.startPage === 'issues' ? issuesPath(me) : `/${me.startPage}`);

/** Where to go after signing in: the page given in the URL if it is on this site, or else the start page. */
export function safeNext(next: string | null) {
  if (!next?.startsWith('/') || !URL.canParse(next, location.origin)) return '/';
  const { origin, pathname, search, hash } = new URL(next, location.origin);
  // Browsers take a path that starts with // as another site.
  return origin === location.origin && !pathname.startsWith('//') ? pathname + search + hash : '/';
}

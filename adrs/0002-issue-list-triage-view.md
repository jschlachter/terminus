# 0002: Make the issue list a triage view, filtered in the browser

- **Status:** Accepted
- **Date:** 2026-12-27

## Context

People open Terminus throughout the day to check what needs attention. The issue list doesn't answer that. It shows every issue, closed ones included, newest first, with no search, filters or overdue flag.

`GET /api/issues` returns every issue in full. That is about 15 KB for the 10 sample issues.

## Decision

- **Default view:** show active issues only, meaning open and in progress. Sort them overdue first, then by priority, then oldest first.
- **Where the work happens:** search, filter and sort in the browser, using the list the API already returns.
- **Where the state lives:** in the URL, so a view can be bookmarked and shared. A bookmarked assignee filter serves as "my issues" without a login.
- **Freshness:** refetch the list every minute while the page is visible.

## Alternatives

- **Only hide closed issues.** The simplest option. Not chosen because newest first would still bury old, urgent and overdue issues.
- **Filter and sort in PostgreSQL.** Scales further, but adds query parameters, SQL and a request per keystroke for a list this small.
- **Remember filters in the browser instead of the URL.** Views couldn't be shared, and a forgotten filter could hide issues on a later visit.
- **Push updates from the server.** Faster than a minute, but needs a long-lived connection and change tracking that a status check doesn't justify.

## Consequences

- Filtering needs no API change and responds instantly.
- Every open list downloads all issues, bodies included, every minute. If that becomes slow, filtering moves to the server, and the URLs can stay the same.
- Rows get shorter by dropping the description, tags and reporter. These stay searchable and appear on the issue page.

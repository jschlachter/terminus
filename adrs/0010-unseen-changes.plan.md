# Plan: mark what changed since you last saw it

- **Status:** Done
- **Decision:** [ADR 0010](0010-unseen-changes.md)
- **Issue:** [#11](https://github.com/jschlachter/terminus/issues/11)

## Goal

Issues and events that someone else added or changed carry a badge until you open them or choose "Mark all as seen". The marks are the same in every browser you sign in to.

**Out of scope:** what changed or who changed it, marks for deleted items, notifications, a count in the header or tab title, filtering by unseen. The calendar refresh and the "Updated just now" label, which are the rest of #11, are already done.

## Design

| Operation | Does |
| --- | --- |
| `GET /api/unseen` | Returns `events` and `issues`, the IDs of unseen items, and `asOf`, the database's time |
| `PUT /api/issues/{id}/seen` and `PUT /api/events/{id}/seen` | Records the `updatedAt` of the version that was shown |
| `POST /api/seen` | Marks everything up to `asOf` as seen |

An item is unseen when its `updated_at` is later than both the account's `seen_until` and the version it last saw. Sending back `updatedAt` and `asOf`, rather than using the time of the request, keeps a change that arrives in between marked.

## Tasks

### 1. Store what was seen
- [x] **Change:** add a migration, `00005` if that number is still free, with `seen_until timestamptz NOT NULL DEFAULT now()` on `users`, and tables `issue_seen` and `event_seen`. Each has `user_id`, the item's ID and `seen_at`, a primary key on the two IDs, and `ON DELETE CASCADE` on both references.
- Add queries to `internal/db/queries.sql`: list unseen event and issue IDs with the time, in one statement so that the time isn't later than the lists, mark one issue, mark one event, and mark all. Marking never moves a time backward, so an old tab can't bring a mark back. Marking one selects from the item's table, so a missing item affects no rows. Run `go generate ./internal/db`.
- **Verify:** covered by the API tests in task 2.

### 2. API
- [x] **Change:** add the four operations in a new `internal/api/seen.go` and register them in `api.go`. Marking a missing item returns 404.
- After a successful create, `PUT` or `PATCH` in `issues.go` and `events.go`, mark the returned version as seen for the current account. If only that fails, log it and still return the saved item, as the change itself was stored.
- Run `pnpm generate:api` in `web/`.
- **Verify:** Go tests with two accounts: an item that one creates is unseen for the other and not for its author; opening it clears it for that account only; a later change marks it again; marking an older version leaves it marked; "mark all" leaves a change made after `asOf` marked; an account registered later starts with nothing marked; a missing item gives 404.

### 3. Clear marks by opening an item
- [x] **Change:** in `web/src/api.ts`, add `unseenQuery`, refreshed every minute like the lists, and mutations for marking one item and all items. Each refreshes `unseenQuery` when it succeeds. `storeSaved` does too, for your own changes.
- In `IssuePage.tsx` and `EventPage.tsx`, mark the item as seen when its details show, and again when a refresh brings a newer `updatedAt`. An open edit form doesn't show a newer version, so that one is marked only once the form closes. Send `updatedAt` exactly as received, because JavaScript dates drop the microseconds. If marking fails, show nothing: the badge stays and the next opening tries again.
- **Verify:** tests: opening an item sends its `updatedAt` unchanged, and a refresh with a newer version sends that one.

### 4. Show the marks
- [x] **Change:** add a badge that says "New" if `createdAt` equals `updatedAt` and "Updated" otherwise, as Today's "Recently changed" already does. Show it in `IssueRow.tsx`, `EventRow.tsx` and the "Recently changed" rows in `TodayPage.tsx`. Use the named colors from `index.css`.
- Put a "Mark all as seen" button next to the `Updated` label on the three pages, only while the page shows a marked item. Move focus somewhere sensible when it goes away, as "Clear filters" does. If marking fails, say so next to the button.
- If the unseen request fails, show the lists without badges.
- **Verify:** tests: only unseen items have a badge; going back from an opened item shows it without one; "Mark all as seen" clears the badges and the button; the lists still show when `/api/unseen` fails. The `fetch` stubs in the page tests need to answer `/api/unseen`.

### 5. Final check
- [x] **Change:** add the marks to the README's feature list.
- **Verify:** `go vet ./... && go test ./...` with `TEST_DATABASE_URL` set, and `pnpm test && pnpm build` in `web/`. In a real browser with a separate test database and two accounts, change an item as one and watch its badge appear for the other within a minute, then clear it both ways. Check the badges in both themes and at 390 pixels wide.

## Open questions

None.

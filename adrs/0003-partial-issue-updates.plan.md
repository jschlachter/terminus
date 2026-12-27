# Plan: change issues in place

- **Status:** Done
- **Decision:** [ADR 0003](0003-partial-issue-updates.md)

## Goal

People can change an issue's status from the list, and its status, priority and assignee from the issue page, without opening the form. Nobody's saved work is silently overwritten by a full save.

**Depends on:** [the issue list plan](0002-issue-list-triage-view.plan.md), for the compact rows and filters.

**Out of scope:** events, editing other fields in place, bulk changes, merging conflicts, change history.

## Tasks

### 1. PATCH endpoint
- [x] **Change:** add a `PatchIssue` query to `internal/db/queries.sql` that keeps the current value of any field not given and sets `updated_at`. Add a `patch-issue` operation to `internal/api/issues.go` with optional `status`, `priority` and `assignee`. An empty `priority` or `assignee` clears it.
- **Verify:** Go tests cover changing one field without touching the rest, clearing priority and assignee, an invalid status, and a missing issue.

### 2. Conflict check on PUT
- [x] **Change:** require `updatedAt` in the `PUT` body, using a new input type so that create and the Markdown importer, which share `IssueInput`, don't change. Match on it in the `UpdateIssue` query. If no row matches, return 409 when the issue exists and 404 when it doesn't. Document 409 on the operation.
- Regenerate the sqlc code and `web/src/api-types.ts`.
- **Verify:** Go tests cover a save with the current `updatedAt`, a save with a stale one (409, and nothing changes), and a full save after a `PATCH` (409).

### 3. Conflicts in the forms
- [x] **Change:** in `web/src/components/IssueForm.tsx`, keep the issue as it was when editing began and send that `updatedAt`. The `issue` prop refreshes in the background while the inputs keep their old values, so reading it when saving would defeat the check. The hidden resolution fields come from the same copy.
- After a 409, keep everything typed. Explain that the issue has changed, with a link that opens the latest version in a new tab.
- `ResolveDialog` only adds to the issue, so it uses the latest `issue` prop. After a 409, refetch the issue, keep what was typed, and ask the person to check it and try again.
- **Verify:** a test refreshes the issue while the form is open and confirms the original `updatedAt` is sent. In two browser windows, make conflicting edits and confirm that the second is refused with its text intact.

### 4. Status menu
- [x] **Change:** add a `StatusMenu` component: the status badge becomes a button that opens a menu of the four statuses. Support arrow keys, Enter and Escape, and return focus to the button on closing. Don't use a plain `<select>`, because arrow keys can change it, and so save, without it being opened.
- Choosing Resolved opens `ResolveDialog`, which starts from any resolution kept from before a reopen. Other choices save with `PATCH`. Disable the button while saving, and show an error beside it if the save fails.
- On the issue page, use it in place of the status badge. Hide the control while the full form is open, and show the resolution panel only for resolved and closed issues.
- **Verify:** tests cover choosing a status by keyboard, Resolved opening the dialog instead of saving, a failed save keeping the old status, and a reopened issue hiding its resolution.

### 5. Status in the list
- [x] **Change:** a row is currently one link, which can't contain a button. Make only the title a link, stretch its click area over the row, and place the status button above it.
- When a change removes an issue from the current view, show a message with a link to it, announce it to screen readers, and move focus to the next row. If no row is left, focus the search box. Keep `ResolveDialog` in the page and not the row, so a refresh that removes the row doesn't lose what was typed. Reuse the message that quick add shows after saving, if it exists by then.
- **Verify:** a test closes an issue in the default view and sees the row leave and the message appear. In a browser, check that the row still opens on click and that the menu isn't cut off on the last row or at 390 pixels wide.

### 6. Priority and assignee on the issue page
- [x] **Change:** reuse the menu for priority, including "None". Show assignee as a button that becomes a text field suggesting existing assignees. Enter saves, Escape cancels, and an empty value unassigns. Clicking away closes the field unless something was typed. Show "Unassigned" and "No priority" when they aren't set, so there is something to click.
- **Verify:** tests cover setting and clearing the assignee, and cancelling.

### 7. Final check
- **Verify:** `go vet ./...`, `go test ./...` with `TEST_DATABASE_URL`, `pnpm test` and `pnpm build` pass. Repeat the main flows in a browser with only the keyboard.

## Open questions

None.

# Plan: issue list triage view

- **Status:** Implemented
- **Decision:** [ADR 0002](0002-issue-list-triage-view.md)

## Goal

Opening Issues shows what needs attention first, without a click. People can search and filter the list, share the view, and return to it after opening an issue.

**Out of scope:** API changes, changing issues from the list, quick add, a priority filter, saved views, the calendar.

## Design

### URL parameters

| Parameter | Values | When absent |
|---|---|---|
| `status` | `open`, `in-progress`, `resolved`, `closed`, `all` | Active issues |
| `assignee` | A name, ignoring case. Present but empty means unassigned. | Everyone |
| `q` | Search text | No search |
| `sort` | `newest` | Attention order |

An unknown `status` or `sort` value is treated as absent.

### Rules

- **Active:** status is `open` or `in-progress`.
- **Overdue:** active, with a due date before `today()` in `web/src/dates.ts`, which is US Central. An issue due today is not overdue.
- **Attention order:** active issues before finished ones. Active issues go overdue first, then critical, high, medium, low, none, then oldest submitted. Finished issues go newest first.
- **Search:** ignores case. Every word must appear somewhere in the title, description, tags, reporter, assignee or `#id`. The body is left out, because a match there would be unexplained in the row.

## Tasks

### 1. Filtering and sorting rules
- [x] **Change:** add `web/src/issues.ts` with plain functions for the rules above, taking today's date as an argument.
- **Verify:** Vitest covers the attention order, the overdue boundary (yesterday, today, finished issue), unassigned, and a search matching words in different fields.

### 2. List page
- [x] **Change:** in `web/src/pages/IssueListPage.tsx`, read the filters from `useSearchParams` and add a toolbar:
  - a labelled search box that updates the URL with `replace`, so typing doesn't fill the browser history
  - status, assignee and sort selects, with assignee options built from the issues, plus "Everyone" and "Unassigned"
  - a "Clear filters" button when any filter is set
- Keep the scroll position when a filter changes. On narrow screens, let the toolbar wrap onto a second line.
- Show the shown and total counts, and announce changes to screen readers. "No issues match" with a clear button is separate from "No issues yet". With no filters set, a list of only finished issues says "No active issues" and offers to show all.
- **Verify:** a test opens the list with parameters and sees the right issues, and a test changes a filter and clears it.

### 3. Compact rows
- [x] **Change:** use two lines per row. The first has status and title. The second has ID, priority, category, assignee or "Unassigned", and the due date. Overdue dates include the word "Overdue", so color isn't the only signal. Format due dates like other dates, here and on the issue page. Use text colors with at least 4.5:1 contrast.
- Change the "shown in the issue list" hint in `web/src/components/IssueForm.tsx`, which will no longer be true.
- **Verify:** compare screenshots at 1280 and 390 pixels wide. No row scrolls sideways, and at least 12 rows fit in a 1280 by 1300 window.

### 4. Keep the view when returning
- [x] **Change:** pass the list's query string in router state when opening an issue. Use it for "Back to issues" and after deleting, in `web/src/pages/IssuePage.tsx`. Router state keeps "Copy Link" clean.
- **Verify:** tests go from a filtered list to an issue and back, and through deletion. An issue opened directly goes back to the default list.

### 5. Refresh every minute
- [x] **Change:** set `refetchInterval` to 60 seconds on `issuesQuery` in `web/src/api.ts`. If a refresh fails, keep showing the last list with a short notice that it may be out of date.
- **Verify:** leave the list visible, change an issue in another window, and see it update within a minute without losing the search text or scroll position.

### 6. Final check
- [x] **Change:** mention search and filters in the README's feature list.
- **Verify:** `pnpm test` and `pnpm build` pass in `web/`. Use the toolbar and open an issue with only the keyboard.

## Open questions

None.

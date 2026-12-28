# Plan: "Today" home page

- **Status:** Done
- **Decision:** [ADR 0005](0005-today-home-page.md)
- **Issue:** [#10](https://github.com/jschlachter/terminus/issues/10)

## Goal

Opening Terminus shows what's left today and which issues need attention, without a click. Opening an item and going back returns to Today.

**Out of scope:** API changes, changing issues from Today, change history, "Updated just now" and changes since your last visit (the rest of [#11](https://github.com/jschlachter/terminus/issues/11)), browser tab titles ([#15](https://github.com/jschlachter/terminus/issues/15)).

## Design

From top to bottom:

1. **Heading:** today's date.
2. **Today's events:** those whose end time is after the current time. One that has started is marked "Now". When none are left, say "No more events today". Links to the calendar.
3. **Needs attention:** the issue list's rows, with a plain status badge instead of the menu.
   - With a name set, "Assigned to you" comes first, with an "All my issues" link to the filtered issue list. "Everyone else" follows and includes unassigned issues. Without a name, there is one list.
   - An empty group says so in one line. Links to the issue list.
4. **Recently changed:** 5 issues of any status, latest first, as short rows: title, status, and "Added" or "Updated" with a relative time, such as "5 minutes ago".

Events and issues load separately, so if one fails the other still shows. After a failed refresh, keep the last data and say it may be out of date, as the issue list does.

## Tasks

### 1. Move the calendar to `/calendar`
- [x] **Change:** update the route in `web/src/main.tsx`, the Calendar tab in `Layout.tsx`, and the calendar links in `EventPage.tsx` and `NewEventPage.tsx`. Redirect `/?date=…` to `/calendar?date=…`.
- **Verify:** update the calendar tests to the new address. Add one for the redirect.

### 2. Add the rules
- [x] **Change:** in `web/src/issues.ts`, add which issues need attention, reusing `isOverdue` and `sortByAttention`, and which changed last. An issue is "Added" when its created and updated times are equal.
- In `web/src/dates.ts`, add the current US Central time as `HH:MM`, made the same way as `today()`. It compares as text with event times, so no time zone math is needed.
- **Verify:** unit tests for issues due yesterday, today, in 3 days and in 4 days; a critical issue with no due date; and a resolved critical issue, which must not appear.

### 3. Build the page
- [x] **Change:** add `web/src/pages/TodayPage.tsx` at `/` and a Today tab before Calendar.
- Move `IssueRow` and `EventRow` out of their pages into `web/src/components/` so both pages share them.
- Refresh `eventsQuery` every minute, as `issuesQuery` does. This also keeps the calendar current, which is part of #11. Render after every refresh, so events drop off as they end and the page rolls over at midnight.
- **Verify:** with a fixed clock, tests cover an event that has ended, one under way and one to come; the split with and without a name; and one request failing while the other section still shows.

### 4. Go back to where you came from
- [x] **Change:** issues and events opened from Today link "Back to today", and deleting one returns there. Replace the `listSearch` link state in `IssuePage.tsx` and `IssueListPage.tsx` with the full address to go back to, and use the same state in `EventPage.tsx`. Without it, the links go to the issue list and calendar as now.
- **Verify:** tests cover returning to Today from an issue and an event. The existing tests for returning to a filtered list and to the right week still pass.

### 5. Final check
- [x] **Change:** add Today to the README's feature list.
- **Verify:** `pnpm test` and `pnpm build` pass in `web/`. In a real browser, using a separate test database, check the page with and without a name, with nothing to show, and using only the keyboard. At 390 pixels wide, the three tabs and quick add must fit in the header.

## Open questions

None. Approving the ADR settles the 3-day limit and the new home page.

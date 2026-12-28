# 0005: Open on a "Today" page

- **Status:** Accepted
- **Date:** 2026-12-27
- **Issue:** [#10](https://github.com/jschlachter/terminus/issues/10)

## Context

People open Terminus many times a day to check what needs attention. The app opens on the week's calendar, and issues are on a separate page, so one check means visiting both.

The calendar's address is `/`, with the week in `?date=`. People may have bookmarked or shared those links.

Issues have a created time and a last-updated time. Nothing records what changed or who changed it.

## Decision

- **Address:** Today becomes the home page at `/`, and the calendar moves to `/calendar`. Old `/?date=…` links redirect there.
- **Events:** show today's events that haven't ended, in US Central.
- **Issues:** show one "Needs attention" list of active issues that are overdue, critical, or due within 3 days. Three days means Friday's list includes Monday. The order is the issue list's attention order.
- **Your own work:** if this browser has a remembered name, split that list into "Assigned to you" and "Everyone else". Nothing is hidden.
- **Recent changes:** show the 5 issues changed last, each marked only as added or updated, and when.
- **Purpose:** Today is for checking. Changes are made on the pages it links to, or with quick add in the header.
- **Data:** use the existing API and work out the lists in the browser, refreshed every minute.

## Alternatives

- **Put today's issues above the calendar.** The simplest option, with no address changes. Not chosen because it pushes the week down for anyone planning, and mixes a changing "now" with whichever week is on screen.
- **Add Today at `/today` and keep the calendar as home.** Breaks nothing, but the quick check would still start with a click.
- **Separate overdue, due-soon and critical sections.** Closer to the issue's wording, but an overdue critical issue would appear twice.
- **Show only your own issues when a name is set.** Shorter, but would hide unassigned critical issues.
- **A summary endpoint in the API.** Less to download, but it moves rules the browser already has to a second place.
- **Record a change history.** Would show what changed and by whom. It needs a new table, and without a login the "who" couldn't be trusted.

## Consequences

- No API or database change is needed.
- The calendar is one click further away for people who mostly use it.
- As with the issue list ([ADR 0002](0002-issue-list-triage-view.md)), every open page downloads all issues each minute. If that becomes slow, both move to the server together.
- "Updated" can mean a trivial edit. Deleted issues and event changes don't appear in recent changes.
- Active issues that are neither critical nor due soon don't appear under "Needs attention", so the page links to the full issue list.

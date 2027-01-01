# Plan: event times in each user's time zone

- **Status:** Done
- **Decision:** [ADR 0008](0008-user-time-zones.md)

## Goal

Each person enters and sees event times in the time zone on their account, and "today" is their own day.

**Out of scope:** recurring events, storing the zone an event was created in, events over 24 hours, showing several zones at once, and detecting that someone has traveled.

## Tasks

All tasks ship in one pull request. The web app can't save events between tasks 2 and 4.

### 1. Time zone preference in the API
- [x] **Change:** add the migration `00003_time_zone.sql` with `users.time_zone text NOT NULL DEFAULT 'America/Chicago'`. Add the column to `CreateUser` and `PatchUser` in `internal/db/queries.sql`, then run `go generate ./internal/db`.
- Add `timeZone` to `User` and `UserPatch` in `internal/api/me.go`, and as an optional field to `Registration` in `internal/api/auth.go`.
- In `internal/api/time.go`, add a function that loads a zone by name. It refuses `""` and `Local`, which `time.LoadLocation` accepts. `PATCH /api/me` answers an unknown zone with 422 at `body.timeZone`. Registering uses US Central instead, so that an odd browser setting can't stop someone from signing up.
- **Verify:** tests cover registering with a zone, without one and with an unknown one, and changing the zone to a valid one, an unknown one, `""` and `Local`.

### 2. Events in the account's zone
- [x] **Change:** in `internal/api/events.go`, add the required fields `endDate` and `timeZone` to `EventInput`. `Params` reads the dates and times in `timeZone`, and refuses an unknown zone, an end that isn't after the start, and an event over 24 hours, each at the right field.
- `eventFromRow` takes the account's zone, from `currentSession(ctx).user`, and fills in `endDate` and `timeZone`. `list-events` uses the same zone for `from` and `to`. It selects events that take place in the range, including one that began the day before.
- A day starts at 01:00 where the clocks skip midnight, as in Santiago. Go gives 23:00 on the day before, which would put events on the wrong day's list, so `time.go` corrects it.
- In `internal/importer/importer.go`, set `timeZone` to US Central and `endDate` to `date`. Both have `yaml:"-"`, so the file format stays the same.
- Remove US Central from the descriptions in `events.go` and `api.go`. Then run `pnpm generate:api`.
- **Verify:** keep `TestEventTimesAreCentral` for the default zone, and the importer tests. New tests cover:
  - An event created in Chicago, read by an account in New York and one in Kolkata (a half-hour offset), in winter and summer.
  - An event that crosses midnight only for the reader, which the reader can then save unchanged without moving it.
  - Saving with the old `timeZone` after the account's zone has changed doesn't move the event.
  - `from` and `to` follow the account's days, including the day the clocks change.
  - An end before the start, an event of exactly 24 hours, and one that is longer.

### 3. Choosing a zone in the web app
- [x] **Change:** send `Intl.DateTimeFormat().resolvedOptions().timeZone` in `RegisterPage.tsx`, as is done for the theme.
- Add a "Time zone" select to `ProfilePage.tsx`, with the zones from `Intl.supportedValuesOf('timeZone')`, plus UTC and the account's own zone if they are missing. Browsers differ in which names they list.
- In `usePatchMe` in `web/src/api.ts`, remove the cached events when the zone changes, so that the old times don't show first.
- **Verify:** tests cover the zone sent when registering, saving another zone, an account zone that the browser doesn't list, and events loading again after a change.

### 4. Showing and entering times
- [x] **Change:** give `today` and `timeNow` in `web/src/dates.ts` a required `timeZone` argument, and pass `useMe().timeZone` wherever they are called. The type check finds every call. This covers overdue issues and the default dates on issue forms too.
- **`EventForm.tsx`:** add an "End date" field, which follows "Date" until they are set apart. Say which zone the times are in. Send the zone that the form opened with: the event's when editing, or the account's when creating.
- **`EventRow.tsx` and `EventPage.tsx`:** when `endDate` differs from `date`, show "+1 day" beside the end time in lists and the full end date on the event page. The event page also names the zone.
- **`CalendarPage.tsx`:** list an event on each day it covers. After the first day, say when it began. Count it once in the week's total.
- **`TodayPage.tsx`:** show events that haven't ended, including one that began yesterday. Compare the date and time together, both for "ended" and for "Now". "No more events today" must not count events that ended yesterday.
- **Verify:** tests with a fixed clock cover:
  - Two zones where "today" is a different day, on the Today page, the calendar and an overdue issue.
  - An event that began yesterday and is still going, one that ended yesterday, and one that ends tomorrow.
  - "End date" following "Date", and keeping its own value once changed.
  - Editing while the account's zone changes, which sends the original zone.

### 5. Documentation and final check
- [x] **Change:** replace the US Central rule in `README.md`, `CLAUDE.md` and `AGENTS.md`: times are entered and shown in the account's time zone, Go does the conversion, and the frontend does no time zone math.
- **Verify:** `go vet ./...`, `go test ./...` with `TEST_DATABASE_URL`, `pnpm test` and `pnpm build` pass.
- In a real browser with a separate test database, sign in as two people, in Chicago and in Kolkata. Create an evening event as one and check the calendar, Today and the event page as the other. Edit it as the other, and check that the first still sees the right time. Check the event form and the profile page at 390 pixels wide and in both themes.

## Open questions

None.

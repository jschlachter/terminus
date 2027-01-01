# 0008: Show event times in each user's time zone

- **Status:** Accepted
- **Date:** 2026-12-31
- **Related:** [#34](https://github.com/jschlachter/terminus/issues/34), replaces the US Central rule in [ADR 0001](0001-go-api-react-spa-postgres.md), and adds a preference to the accounts from [ADR 0007](0007-user-accounts.md)

## Context

Event times are entered and shown in US Central for everyone, so people elsewhere have to convert them. Events are stored as `timestamptz`, which is an absolute moment, so the stored data is already right. Only entering, showing and filtering need to change.

Two things make this more than swapping one zone for another:

- An event has a single `date`. An event from 21:00 to 23:00 in Chicago runs from 22:00 to 00:00 in New York, which that can't describe.
- Someone can change their zone while an event form is open in another tab. Saving that form must not move the event.

## Decision

- **Preference:** each account has a time zone, stored as an IANA name such as `America/New_York`. It is changed on the profile page.
- **Default:** existing accounts keep US Central. A new account starts with the zone its browser reports, or US Central if the server doesn't know that zone. The welcome page shows it, so it can be corrected.
- **Conversion:** stays in Go. The API returns events in the account's zone and filters them by that zone's days. The frontend still does no time zone math; it only asks the browser for the current date and time in the account's zone.
- **Explicit zone:** events carry a `timeZone` that says which zone their dates and times are in. The API reads a saved event in the zone sent with it, not the account's current one, so an open form keeps its meaning.
- **Crossing midnight:** events get an `endDate`, and may end on a later day than they start. They can last 24 hours at most. The calendar lists an event on each day it covers for the viewer, marks an end on the next day, and says when a listed event began the day before. An event that ends at midnight isn't on the day that begins then. Today works the same way, until the event ends.
- **Original zone:** not stored. `timeZone` describes a request or response, not the event.
- **Issue dates:** stay plain dates that never shift. "Today", and so whether an issue is overdue, follows the viewer's zone.
- **Imported Markdown:** is still read as US Central.

## Alternatives

- **Show the zone's name beside US Central times.** The simplest option. It removes the doubt but not the converting, which is what the issue is about.
- **Always use the browser's zone, with no preference.** Needs no setting, but the API would need the zone with every request, and people couldn't keep their home zone while traveling.
- **Return UTC and convert in the frontend.** The usual choice for an API with many clients. Here it would move working, tested code out of Go, and JavaScript has no simple way to turn a local time in another zone into UTC without a library.
- **Keep one `date`, and treat an end before the start as the next day.** Needs no new field, but typing 09:00 instead of 19:00 would silently make a 23-hour event.
- **List an event only on the day it starts.** Simpler, and tried first, but the next day gave no sign of an event still going on.
- **Store the zone an event was created in.** Recurring events will need it, but nothing would use it now. The design for recurring events can add it.

## Consequences

- A short event that crosses midnight takes up a row on both days.
- Two people can see the same event on different days, and the same issue as overdue or not, for a few hours a day.
- Times written in an event's title or description aren't converted.
- People outside US Central who already have an account must change their zone themselves.
- Creating or updating an event now requires `endDate` and `timeZone`. Only the web app calls the API, and it ships with the server. A tab left open during the update must be reloaded before it can save an event.
- Overnight events become possible, but events over 24 hours still aren't.
- In the hour that repeats when clocks go back, a local time is ambiguous, and saving an event then can move it by an hour. This is already so in US Central.
